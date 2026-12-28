import { MediaItem } from '../../types';
import { vscode } from '../vscode';

const THUMB_MAX_DIM = 360;
const WORKER_POOL_SIZE = 3;
const MAX_L1_ENTRIES = 220;
const SMALL_RASTER_BYPASS_BYTES = 64 * 1024; // 64 KB
const ANIMATED_BYPASS_BYTES = 512 * 1024; // 512 KB for GIF/APNG
const WORKER_HANDSHAKE_TIMEOUT_MS = 600;
const JOB_TIMEOUT_MS = 10000;
const HEAD_OF_LINE_MAX_HOLD_MS = 350;
const MAX_CONSECUTIVE_FETCH_ERRORS = 3;

export interface ResolvedThumbnail {
  src: string;
  width?: number;
  height?: number;
  isCachedThumb: boolean;
}

interface L1Entry {
  objectUrl: string;
  width: number;
  height: number;
  refCount: number;
}

type JobState = 'queued' | 'in_flight' | 'ready' | 'done' | 'cancelled';

interface PendingJob {
  jobId: string;
  item: MediaItem;
  orderIndex: number;
  isPriority: boolean;
  state: JobState;
  listeners: Set<(res: ResolvedThumbnail) => void>;
  abortController?: AbortController;
  assignedSlot?: WorkerSlot;
  dispatchId?: string;
  sentToWorker?: boolean;
  timeoutId?: number;
  readyAt?: number;
  readyWidth?: number;
  readyHeight?: number;
  readyWebpBuffer?: ArrayBuffer;
  readyWebpBase64?: string;
  readyFallback?: boolean;
}

interface WorkerSlot {
  worker: Worker;
  busyDispatchId: string | null;
  dead: boolean;
}

/**
 * Pure comparator for deterministic sequential thumbnail scheduling:
 * 1) Visible-in-viewport cards before off-screen overscan cards
 * 2) Ascending visual orderIndex (top-left -> bottom-right)
 */
export function compareThumbnailJobs(
  a: { isPriority: boolean; orderIndex: number },
  b: { isPriority: boolean; orderIndex: number }
): number {
  if (a.isPriority !== b.isPriority) {
    return a.isPriority ? -1 : 1;
  }
  return a.orderIndex - b.orderIndex;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function shouldBypassThumbnailWorker(item: MediaItem): boolean {
  if (item.type !== 'image') return true;
  if (item.extension === '.svg' || item.extension === '.ico') return true;
  if (item.extension === '.tiff' || item.extension === '.tif') return true;
  if (item.extension === '.gif' || item.extension === '.apng') {
    return item.size < ANIMATED_BYPASS_BYTES;
  }
  return item.size < SMALL_RASTER_BYPASS_BYTES;
}

class ThumbnailManager {
  private readonly _l1Cache = new Map<string, L1Entry>();
  private readonly _pendingQueue: PendingJob[] = [];
  private readonly _activeJobs = new Map<string, PendingJob>();
  private readonly _dispatchMap = new Map<string, PendingJob>();
  private readonly _fallbackResolvers = new Map<
    string,
    (data: { mimeType: string; base64?: string; error?: string }) => void
  >();

  private _workerBlobUrl: string | null = null;
  private _workerInitPromise: Promise<void> | null = null;
  private _workersDisabled = false;
  private _workers: WorkerSlot[] = [];
  private _activeMainThreadJobs = 0;
  private _fallbackReqSeq = 0;
  private _dispatchSeq = 0;
  private _readyJobCount = 0;
  private _pumpScheduled = false;
  private _waitingForWorkers = false;
  private _mainThreadFetchFailed = false;
  private _mainThreadFetchSucceeded = false;
  private _consecutiveFetchErrors = 0;
  private _holTimer: number | undefined;
  private _holDeadlineMs = 0;

  private _disableWorkers(): void {
    this._workersDisabled = true;
    for (const slot of this._workers) {
      slot.dead = true;
      try {
        slot.worker.terminate();
      } catch {
        // ignore
      }
    }
    this._workers = [];
    if (this._workerBlobUrl) {
      URL.revokeObjectURL(this._workerBlobUrl);
      this._workerBlobUrl = null;
    }
  }

  private async _ensureWorkers(): Promise<void> {
    if (this._workersDisabled || this._workers.length > 0) return;
    if (this._workerInitPromise) return this._workerInitPromise;

    this._workerInitPromise = (async () => {
      try {
        const rootEl = document.getElementById('root');
        const workerUri = rootEl?.getAttribute('data-worker-uri');
        if (
          !workerUri ||
          typeof Worker === 'undefined' ||
          typeof OffscreenCanvas === 'undefined'
        ) {
          this._disableWorkers();
          return;
        }

        const resp = await fetch(workerUri);
        if (!resp.ok) {
          this._disableWorkers();
          return;
        }
        const scriptText = await resp.text();
        const blob = new Blob([scriptText], { type: 'application/javascript' });
        this._workerBlobUrl = URL.createObjectURL(blob);

        const verifiedFirst = await this._spawnAndVerifyWorker();
        if (!verifiedFirst) {
          this._disableWorkers();
          return;
        }
        this._workers.push(verifiedFirst);

        // Spawn remaining worker slots in parallel after verifying worker support
        const extraPromises: Promise<WorkerSlot | null>[] = [];
        for (let i = 1; i < WORKER_POOL_SIZE; i++) {
          extraPromises.push(this._spawnAndVerifyWorker());
        }
        const extras = await Promise.all(extraPromises);
        for (const slot of extras) {
          if (slot && !this._workersDisabled) {
            this._workers.push(slot);
          } else if (slot) {
            try {
              slot.worker.terminate();
            } catch {
              // ignore
            }
          }
        }
      } catch {
        this._disableWorkers();
      }
    })();

    return this._workerInitPromise;
  }

  private _spawnAndVerifyWorker(): Promise<WorkerSlot | null> {
    return new Promise((resolve) => {
      if (!this._workerBlobUrl) {
        resolve(null);
        return;
      }

      let settled = false;
      let worker: Worker;
      try {
        worker = new Worker(this._workerBlobUrl);
      } catch {
        resolve(null);
        return;
      }

      let slot: WorkerSlot | null = null;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            worker.terminate();
          } catch {
            // ignore
          }
          resolve(null);
        }
      }, WORKER_HANDSHAKE_TIMEOUT_MS);

      worker.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try {
            worker.terminate();
          } catch {
            // ignore
          }
          resolve(null);
        } else if (slot) {
          this._onWorkerError(slot);
        }
      };

      worker.onmessage = (ev) => {
        if (!settled && ev.data?.type === 'ready') {
          settled = true;
          clearTimeout(timer);
          slot = { worker, busyDispatchId: null, dead: false };
          const activeSlot = slot;
          worker.onmessage = (msgEv) => this._onWorkerMessage(activeSlot, msgEv.data);
          resolve(activeSlot);
          return;
        }
        if (settled && slot) {
          this._onWorkerMessage(slot, ev.data);
        }
      };

      worker.postMessage({ type: 'ping' });
    });
  }

  public getImmediate(item: MediaItem): ResolvedThumbnail | null {
    const l1 = this._l1Cache.get(item.id);
    if (l1) {
      this._l1Cache.delete(item.id);
      this._l1Cache.set(item.id, l1);
      return {
        src: l1.objectUrl,
        width: l1.width,
        height: l1.height,
        isCachedThumb: true,
      };
    }

    if (item.thumbWebviewUri) {
      return {
        src: item.thumbWebviewUri,
        width: item.width,
        height: item.height,
        isCachedThumb: true,
      };
    }

    if (shouldBypassThumbnailWorker(item)) {
      return {
        src: item.webviewUri,
        width: item.width,
        height: item.height,
        isCachedThumb: false,
      };
    }

    return null;
  }

  public retain(
    item: MediaItem,
    onResolved: (res: ResolvedThumbnail) => void,
    orderIndex = 0,
    isPriority = true
  ): () => void {
    const l1 = this._l1Cache.get(item.id);
    if (l1) {
      l1.refCount++;
      this._l1Cache.delete(item.id);
      this._l1Cache.set(item.id, l1);
      onResolved({
        src: l1.objectUrl,
        width: l1.width,
        height: l1.height,
        isCachedThumb: true,
      });
      return () => this._releaseL1(item.id);
    }

    if (item.thumbWebviewUri) {
      onResolved({
        src: item.thumbWebviewUri,
        width: item.width,
        height: item.height,
        isCachedThumb: true,
      });
      return () => {};
    }

    if (shouldBypassThumbnailWorker(item)) {
      onResolved({
        src: item.webviewUri,
        width: item.width,
        height: item.height,
        isCachedThumb: false,
      });
      return () => {};
    }

    let job = this._activeJobs.get(item.id);
    if (!job) {
      job = {
        jobId: item.id,
        item,
        orderIndex,
        isPriority,
        state: 'queued',
        listeners: new Set(),
      };
      this._activeJobs.set(item.id, job);
      this._pendingQueue.push(job);
    } else {
      job.orderIndex = orderIndex;
      job.isPriority = job.isPriority || isPriority;
    }

    job.listeners.add(onResolved);
    this._schedulePump();

    let released = false;
    return () => {
      if (released) return;
      released = true;

      if (this._l1Cache.has(item.id)) {
        this._releaseL1(item.id);
      }

      const active = this._activeJobs.get(item.id);
      if (active) {
        active.listeners.delete(onResolved);
        if (active.listeners.size === 0) {
          this._cancelJob(active);
        }
      }
    };
  }

  public updatePriority(itemId: string, orderIndex: number, isPriority: boolean): void {
    const job = this._activeJobs.get(itemId);
    if (!job || job.state === 'cancelled' || job.state === 'done') return;
    if (job.orderIndex === orderIndex && job.isPriority === isPriority) return;
    const demotedFromPriority = job.isPriority && !isPriority;
    job.orderIndex = orderIndex;
    job.isPriority = isPriority;
    if ((job.state === 'ready' || demotedFromPriority) && this._readyJobCount > 0) {
      this._flushOrderedCommits();
    }
  }

  public invalidateDiskEntry(item: MediaItem): void {
    vscode.postMessage({
      type: 'invalidateThumbnail',
      path: item.path,
      size: item.size,
      mtime: item.mtime,
    });
  }

  public handleFallbackData(msg: {
    requestId: string;
    mimeType: string;
    base64?: string;
    error?: string;
  }): void {
    const resolver = this._fallbackResolvers.get(msg.requestId);
    if (resolver) {
      this._fallbackResolvers.delete(msg.requestId);
      resolver(msg);
    }
  }

  public trimIdleMemory(): void {
    for (const [key, entry] of this._l1Cache.entries()) {
      if (entry.refCount <= 0) {
        URL.revokeObjectURL(entry.objectUrl);
        this._l1Cache.delete(key);
      }
    }
  }

  public clearAll(): void {
    if (this._holTimer !== undefined) {
      clearTimeout(this._holTimer);
      this._holTimer = undefined;
    }
    this._holDeadlineMs = 0;
    // Zero ready count before cancelling so _cancelJob never triggers _flushOrderedCommits
    // and wastes blob URLs/IPC messages for the discarded folder.
    this._readyJobCount = 0;

    for (const job of Array.from(this._activeJobs.values())) {
      this._cancelJob(job);
    }
    this._pendingQueue.length = 0;
    this._dispatchMap.clear();
    this._readyJobCount = 0;

    // Resolve any pending fallback requests immediately so timers/closures release
    for (const [, resolver] of this._fallbackResolvers.entries()) {
      resolver({ mimeType: 'application/octet-stream', error: 'Cancelled' });
    }
    this._fallbackResolvers.clear();

    for (const entry of this._l1Cache.values()) {
      URL.revokeObjectURL(entry.objectUrl);
    }
    this._l1Cache.clear();
  }

  private _releaseL1(id: string): void {
    const entry = this._l1Cache.get(id);
    if (entry && entry.refCount > 0) {
      entry.refCount--;
    }
  }

  private _evictLruIfNeeded(): void {
    if (this._l1Cache.size <= MAX_L1_ENTRIES) return;
    for (const [key, entry] of this._l1Cache.entries()) {
      if (this._l1Cache.size <= MAX_L1_ENTRIES) break;
      if (entry.refCount <= 0) {
        URL.revokeObjectURL(entry.objectUrl);
        this._l1Cache.delete(key);
      }
    }
  }

  private _isCancelled(job: PendingJob): boolean {
    return job.state === 'cancelled';
  }

  private _clearJobTimer(job: PendingJob): void {
    if (job.timeoutId !== undefined) {
      clearTimeout(job.timeoutId);
      job.timeoutId = undefined;
    }
  }

  private _removeFromQueue(job: PendingJob): void {
    const queueIdx = this._pendingQueue.indexOf(job);
    if (queueIdx !== -1) {
      const last = this._pendingQueue.pop()!;
      if (queueIdx < this._pendingQueue.length) {
        this._pendingQueue[queueIdx] = last;
      }
    }
  }

  private _cancelJob(job: PendingJob): void {
    const wasReady = job.state === 'ready';
    job.state = 'cancelled';
    if (wasReady && this._readyJobCount > 0) {
      this._readyJobCount--;
    }
    this._clearJobTimer(job);
    job.abortController?.abort();
    job.readyWebpBuffer = undefined;
    job.readyWebpBase64 = undefined;
    this._activeJobs.delete(job.jobId);
    this._removeFromQueue(job);

    if (job.dispatchId) {
      this._dispatchMap.delete(job.dispatchId);
    }

    const slot = job.assignedSlot;
    if (slot && !slot.dead && job.dispatchId && slot.busyDispatchId === job.dispatchId) {
      if (job.sentToWorker) {
        slot.worker.postMessage({ type: 'abort', jobId: job.dispatchId });
      }
      slot.busyDispatchId = null;
      this._schedulePump();
    }

    // Only check ordered commits if at least one decoded thumbnail is waiting behind blockers
    if (this._readyJobCount > 0) {
      this._flushOrderedCommits();
    }
  }

  private _popNextJob(): PendingJob | undefined {
    let bestIdx = -1;
    let bestJob: PendingJob | undefined;

    for (let i = 0; i < this._pendingQueue.length; i++) {
      const candidate = this._pendingQueue[i];
      if (candidate.state !== 'queued' || candidate.listeners.size === 0) {
        continue;
      }
      if (!bestJob || compareThumbnailJobs(candidate, bestJob) < 0) {
        bestJob = candidate;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const last = this._pendingQueue.pop()!;
      if (bestIdx < this._pendingQueue.length) {
        this._pendingQueue[bestIdx] = last;
      }
    }
    return bestJob;
  }

  private async _fetchImageBuffer(
    job: PendingJob
  ): Promise<{ buffer: ArrayBuffer; mimeType: string } | null> {
    if (job.state === 'cancelled') return null;

    if (!this._mainThreadFetchFailed) {
      let fetchTimer: number | undefined;
      let timedOut = false;
      try {
        const controller = new AbortController();
        job.abortController = controller;
        fetchTimer = window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, 2000);
        const res = await fetch(job.item.webviewUri, { signal: controller.signal });
        if (res.ok) {
          const buffer = await res.arrayBuffer();
          this._mainThreadFetchSucceeded = true;
          this._consecutiveFetchErrors = 0;
          return { buffer, mimeType: job.item.mimeType };
        }
      } catch (err: any) {
        if (this._isCancelled(job)) {
          return null;
        }
        if (err?.name === 'AbortError' && !timedOut) {
          return null;
        }
        // Only disable main-thread fetch on genuine non-timeout capability errors,
        // never because a single huge file timed out.
        if (!timedOut) {
          this._consecutiveFetchErrors++;
          if (
            !this._mainThreadFetchSucceeded ||
            this._consecutiveFetchErrors >= MAX_CONSECUTIVE_FETCH_ERRORS
          ) {
            this._mainThreadFetchFailed = true;
          }
        }
      } finally {
        if (fetchTimer !== undefined) {
          clearTimeout(fetchTimer);
        }
      }
    }

    if (this._isCancelled(job)) return null;

    const requestId = `fb-${++this._fallbackReqSeq}`;
    const reply = await new Promise<{
      mimeType: string;
      base64?: string;
      error?: string;
    }>((resolve) => {
      const t = window.setTimeout(() => {
        this._fallbackResolvers.delete(requestId);
        resolve({ mimeType: job.item.mimeType, error: 'Timed out' });
      }, 6000);
      this._fallbackResolvers.set(requestId, (msg) => {
        clearTimeout(t);
        resolve(msg);
      });
      vscode.postMessage({
        type: 'readImageFallback',
        requestId,
        path: job.item.path,
      });
    });

    if (this._isCancelled(job) || !reply.base64) return null;
    return {
      buffer: base64ToArrayBuffer(reply.base64),
      mimeType: reply.mimeType || job.item.mimeType,
    };
  }

  private _schedulePump(): void {
    if (this._pumpScheduled) return;
    this._pumpScheduled = true;
    queueMicrotask(() => {
      this._pumpScheduled = false;
      this._pumpQueue();
    });
  }

  private _pumpQueue(): void {
    if (this._pendingQueue.length === 0) return;

    if (!this._workersDisabled && this._workers.length === 0) {
      if (!this._waitingForWorkers) {
        this._waitingForWorkers = true;
        void this._ensureWorkers().then(() => {
          this._waitingForWorkers = false;
          this._pumpQueue();
        });
      }
      return;
    }

    if (this._workersDisabled || this._workers.length === 0) {
      while (this._activeMainThreadJobs < 2) {
        const job = this._popNextJob();
        if (!job) break;
        job.state = 'in_flight';
        this._activeMainThreadJobs++;
        void this._processOnMainThread(job).finally(() => {
          this._activeMainThreadJobs--;
          this._schedulePump();
        });
      }
      return;
    }

    for (let i = 0; i < this._workers.length; i++) {
      const slot = this._workers[i];
      if (slot.dead || slot.busyDispatchId !== null) continue;

      const nextJob = this._popNextJob();
      if (!nextJob) break;

      const dispatchId = `d-${++this._dispatchSeq}`;
      nextJob.state = 'in_flight';
      nextJob.assignedSlot = slot;
      nextJob.dispatchId = dispatchId;
      nextJob.sentToWorker = false;
      slot.busyDispatchId = dispatchId;
      this._dispatchMap.set(dispatchId, nextJob);

      nextJob.timeoutId = window.setTimeout(() => {
        if (nextJob.state === 'in_flight' && nextJob.dispatchId === dispatchId) {
          this._dispatchMap.delete(dispatchId);
          if (!slot.dead && slot.busyDispatchId === dispatchId) {
            if (nextJob.sentToWorker) {
              slot.worker.postMessage({ type: 'abort', jobId: dispatchId });
            }
            slot.busyDispatchId = null;
          }
          this._markJobReadyFallback(nextJob);
          this._schedulePump();
        }
      }, JOB_TIMEOUT_MS);

      void this._dispatchToWorker(slot, nextJob, dispatchId);
    }
  }

  private async _dispatchToWorker(
    slot: WorkerSlot,
    job: PendingJob,
    dispatchId: string
  ): Promise<void> {
    const fetched = await this._fetchImageBuffer(job);
    if (job.state === 'cancelled' || job.listeners.size === 0 || job.dispatchId !== dispatchId) {
      this._clearJobTimer(job);
      this._dispatchMap.delete(dispatchId);
      if (!slot.dead && slot.busyDispatchId === dispatchId) {
        slot.busyDispatchId = null;
      }
      if (this._activeJobs.get(job.jobId) === job) {
        this._activeJobs.delete(job.jobId);
      }
      if (this._readyJobCount > 0) {
        this._flushOrderedCommits();
      }
      this._schedulePump();
      return;
    }

    if (slot.dead) {
      this._clearJobTimer(job);
      this._dispatchMap.delete(dispatchId);
      this._markJobReadyFallback(job);
      this._schedulePump();
      return;
    }

    if (!fetched) {
      this._clearJobTimer(job);
      this._dispatchMap.delete(dispatchId);
      if (slot.busyDispatchId === dispatchId) {
        slot.busyDispatchId = null;
      }
      this._markJobReadyFallback(job);
      this._schedulePump();
      return;
    }

    try {
      job.sentToWorker = true;
      slot.worker.postMessage(
        {
          type: 'process',
          jobId: dispatchId,
          buffer: fetched.buffer,
          mimeType: fetched.mimeType,
          maxDim: THUMB_MAX_DIM,
        },
        [fetched.buffer]
      );
    } catch {
      this._onWorkerError(slot);
    }
  }

  private async _processOnMainThread(job: PendingJob): Promise<void> {
    if (this._isCancelled(job)) return;

    try {
      const fetched = await this._fetchImageBuffer(job);
      if (this._isCancelled(job) || !fetched) {
        if (!this._isCancelled(job)) this._markJobReadyFallback(job);
        return;
      }

      const sourceBlob = new Blob([fetched.buffer], { type: fetched.mimeType });
      const bitmap = await createImageBitmap(sourceBlob);
      const width = bitmap.width;
      const height = bitmap.height;

      try {
        if (this._isCancelled(job)) return;
        const longest = Math.max(width, height, 1);
        const scale = Math.min(1, THUMB_MAX_DIM / longest);
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          this._markJobReadyFallback(job);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);

        const outBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.82)
        );
        if (!outBlob || this._isCancelled(job)) {
          if (!this._isCancelled(job)) this._markJobReadyFallback(job);
          return;
        }

        const outBuffer = await outBlob.arrayBuffer();
        this._markJobReadyThumbnail(job, width, height, outBuffer);
      } finally {
        bitmap.close();
      }
    } catch {
      if (!this._isCancelled(job)) {
        this._markJobReadyFallback(job);
      }
    }
  }

  private _markJobReadyThumbnail(
    job: PendingJob,
    width: number,
    height: number,
    webpBuffer: ArrayBuffer,
    webpBase64?: string
  ): void {
    this._clearJobTimer(job);
    if (job.state === 'cancelled' || job.state === 'done') return;
    if (job.state !== 'ready') {
      this._readyJobCount++;
    }
    job.state = 'ready';
    job.readyAt = performance.now();
    job.readyWidth = width;
    job.readyHeight = height;
    job.readyWebpBuffer = webpBuffer;
    job.readyWebpBase64 = webpBase64;
    job.readyFallback = false;
    this._flushOrderedCommits();
  }

  private _markJobReadyFallback(job: PendingJob): void {
    this._clearJobTimer(job);
    if (job.state === 'cancelled' || job.state === 'done') return;
    if (job.state !== 'ready') {
      this._readyJobCount++;
    }
    job.state = 'ready';
    job.readyAt = performance.now();
    job.readyFallback = true;
    this._flushOrderedCommits();
  }

  /**
   * Flushes decoded thumbnails strictly in visual order (priority tier, then orderIndex ascending)
   * so cards reveal top-left to bottom-right sequentially without starving ready cards behind a
   * single slow/huge image.
   */
  private _flushOrderedCommits(forceAllReady = false): void {
    if (this._readyJobCount <= 0) {
      if (this._holTimer !== undefined) {
        clearTimeout(this._holTimer);
        this._holTimer = undefined;
        this._holDeadlineMs = 0;
      }
      return;
    }

    const active = Array.from(this._activeJobs.values())
      .filter((j) => j.state !== 'done' && j.state !== 'cancelled')
      .sort(compareThumbnailJobs);

    const now = performance.now();
    let blockedByEarlier = false;
    let earliestBlockedReadyAt = Infinity;

    for (const job of active) {
      if (job.state === 'ready') {
        const waitedMs = now - (job.readyAt ?? now);
        if (!blockedByEarlier || forceAllReady || waitedMs >= HEAD_OF_LINE_MAX_HOLD_MS) {
          this._commitJob(job);
        } else {
          const readyAt = job.readyAt ?? now;
          if (readyAt < earliestBlockedReadyAt) {
            earliestBlockedReadyAt = readyAt;
          }
        }
      } else {
        blockedByEarlier = true;
      }
    }

    if (earliestBlockedReadyAt < Infinity) {
      const targetDeadline = earliestBlockedReadyAt + HEAD_OF_LINE_MAX_HOLD_MS;
      // Preserve existing earlier deadline instead of starving ready cards on new completions/cancels
      if (this._holTimer === undefined || targetDeadline < this._holDeadlineMs) {
        if (this._holTimer !== undefined) {
          clearTimeout(this._holTimer);
        }
        this._holDeadlineMs = targetDeadline;
        const delay = Math.max(0, Math.round(targetDeadline - performance.now()));
        this._holTimer = window.setTimeout(() => {
          this._holTimer = undefined;
          this._holDeadlineMs = 0;
          this._flushOrderedCommits(false);
        }, delay);
      }
    } else if (this._holTimer !== undefined) {
      clearTimeout(this._holTimer);
      this._holTimer = undefined;
      this._holDeadlineMs = 0;
    }
  }

  private _commitJob(job: PendingJob): void {
    const wasReady = job.state === 'ready';
    job.state = 'done';
    if (wasReady && this._readyJobCount > 0) {
      this._readyJobCount--;
    }
    this._activeJobs.delete(job.jobId);
    if (job.dispatchId) {
      this._dispatchMap.delete(job.dispatchId);
    }

    if (job.readyFallback || !job.readyWebpBuffer || !job.readyWidth || !job.readyHeight) {
      const resolved: ResolvedThumbnail = {
        src: job.item.webviewUri,
        width: job.item.width,
        height: job.item.height,
        isCachedThumb: false,
      };
      for (const listener of job.listeners) {
        listener(resolved);
      }
      return;
    }

    const webpBuffer = job.readyWebpBuffer;
    const preEncodedBase64 = job.readyWebpBase64;
    const width = job.readyWidth;
    const height = job.readyHeight;
    job.readyWebpBuffer = undefined;
    job.readyWebpBase64 = undefined;

    const blob = new Blob([webpBuffer], { type: 'image/webp' });
    const objectUrl = URL.createObjectURL(blob);

    const existing = this._l1Cache.get(job.item.id);
    if (existing) {
      URL.revokeObjectURL(existing.objectUrl);
      this._l1Cache.delete(job.item.id);
    }

    const entry: L1Entry = {
      objectUrl,
      width,
      height,
      refCount: job.listeners.size,
    };
    this._l1Cache.set(job.item.id, entry);
    this._evictLruIfNeeded();

    const resolved: ResolvedThumbnail = {
      src: objectUrl,
      width,
      height,
      isCachedThumb: true,
    };

    for (const listener of job.listeners) {
      listener(resolved);
    }

    vscode.postMessage({
      type: 'storeThumbnail',
      path: job.item.path,
      size: job.item.size,
      mtime: job.item.mtime,
      width,
      height,
      webpBase64: preEncodedBase64 ?? uint8ToBase64(new Uint8Array(webpBuffer)),
    });
  }

  private _onWorkerMessage(slot: WorkerSlot, data: any): void {
    if (!data || !data.jobId) return;
    const dispatchId = String(data.jobId);

    if (slot.busyDispatchId === dispatchId) {
      slot.busyDispatchId = null;
    }

    const job = this._dispatchMap.get(dispatchId);
    this._dispatchMap.delete(dispatchId);

    if (!job || job.state === 'cancelled' || job.listeners.size === 0) {
      if (job) {
        this._clearJobTimer(job);
        if (this._activeJobs.get(job.jobId) === job) {
          this._activeJobs.delete(job.jobId);
        }
      }
      if (this._readyJobCount > 0) {
        this._flushOrderedCommits();
      }
      this._schedulePump();
      return;
    }

    if (data.type === 'done' && data.webpBuffer) {
      this._markJobReadyThumbnail(
        job,
        data.width,
        data.height,
        data.webpBuffer as ArrayBuffer,
        typeof data.webpBase64 === 'string' ? data.webpBase64 : undefined
      );
    } else {
      this._markJobReadyFallback(job);
    }

    this._schedulePump();
  }

  private _onWorkerError(slot: WorkerSlot): void {
    if (slot.dead) return;
    slot.dead = true;
    const failedDispatchId = slot.busyDispatchId;
    slot.busyDispatchId = null;

    try {
      slot.worker.terminate();
    } catch {
      // ignore
    }

    const idx = this._workers.indexOf(slot);
    if (idx !== -1) {
      this._workers.splice(idx, 1);
    }

    if (failedDispatchId) {
      const job = this._dispatchMap.get(failedDispatchId);
      this._dispatchMap.delete(failedDispatchId);
      if (job) {
        this._markJobReadyFallback(job);
      }
    }

    if (this._workers.length === 0) {
      this._disableWorkers();
    }
    this._schedulePump();
  }
}

export const thumbnailManager = new ThumbnailManager();
