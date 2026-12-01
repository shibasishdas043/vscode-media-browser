import { MediaItem } from '../../types';
import { vscode } from '../vscode';

const THUMB_MAX_DIM = 360;
const WORKER_POOL_SIZE = 3;
const MAX_L1_ENTRIES = 220;
const SMALL_RASTER_BYPASS_BYTES = 64 * 1024; // 64 KB
const ANIMATED_BYPASS_BYTES = 512 * 1024; // 512 KB for GIF/APNG
const WORKER_HANDSHAKE_TIMEOUT_MS = 600;
const JOB_TIMEOUT_MS = 10000;
const HEAD_OF_LINE_MAX_HOLD_MS = 2500;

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
  assignedSlot?: number;
  timeoutId?: number;
  readyWidth?: number;
  readyHeight?: number;
  readyWebpBuffer?: ArrayBuffer;
  readyFallback?: boolean;
}

interface WorkerSlot {
  worker: Worker;
  busyJobId: string | null;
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
  private _mainThreadFetchFailed = false;
  private _holTimer: number | undefined;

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
          this._workersDisabled = true;
          return;
        }

        const resp = await fetch(workerUri);
        if (!resp.ok) {
          this._workersDisabled = true;
          return;
        }
        const scriptText = await resp.text();
        const blob = new Blob([scriptText], { type: 'application/javascript' });
        this._workerBlobUrl = URL.createObjectURL(blob);

        const verifiedFirst = await this._spawnAndVerifyWorker(0);
        if (!verifiedFirst) {
          this._workersDisabled = true;
          return;
        }
        this._workers.push(verifiedFirst);

        for (let i = 1; i < WORKER_POOL_SIZE; i++) {
          const slot = await this._spawnAndVerifyWorker(i);
          if (slot) {
            this._workers.push(slot);
          }
        }
      } catch {
        this._workersDisabled = true;
      }
    })();

    return this._workerInitPromise;
  }

  private _spawnAndVerifyWorker(slotIdx: number): Promise<WorkerSlot | null> {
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
        } else {
          this._onWorkerError(slotIdx);
        }
      };

      worker.onmessage = (ev) => {
        if (!settled && ev.data?.type === 'ready') {
          settled = true;
          clearTimeout(timer);
          const slot: WorkerSlot = { worker, busyJobId: null };
          worker.onmessage = (msgEv) => this._onWorkerMessage(slotIdx, msgEv.data);
          resolve(slot);
          return;
        }
        if (settled) {
          this._onWorkerMessage(slotIdx, ev.data);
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
    void this._pumpQueue();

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
    job.orderIndex = orderIndex;
    job.isPriority = isPriority;
    if (job.state === 'ready') {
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
    for (const job of Array.from(this._activeJobs.values())) {
      this._cancelJob(job);
    }
    this._pendingQueue.length = 0;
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

  private _cancelJob(job: PendingJob): void {
    job.state = 'cancelled';
    this._clearJobTimer(job);
    job.abortController?.abort();
    job.readyWebpBuffer = undefined;
    this._activeJobs.delete(job.jobId);

    const queueIdx = this._pendingQueue.indexOf(job);
    if (queueIdx !== -1) {
      this._pendingQueue.splice(queueIdx, 1);
    }

    if (typeof job.assignedSlot === 'number') {
      const slot = this._workers[job.assignedSlot];
      if (slot && slot.busyJobId === job.jobId) {
        slot.worker.postMessage({ type: 'abort', jobId: job.jobId });
        slot.busyJobId = null;
        void this._pumpQueue();
      }
    }

    // Releasing an off-screen job may unblock subsequent ready jobs waiting in order
    this._flushOrderedCommits();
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
      this._pendingQueue.splice(bestIdx, 1);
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
          return { buffer, mimeType: job.item.mimeType };
        }
      } catch (err: any) {
        if (this._isCancelled(job)) {
          return null;
        }
        if (err?.name === 'AbortError' && !timedOut) {
          return null;
        }
        this._mainThreadFetchFailed = true;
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

  private async _pumpQueue(): Promise<void> {
    await this._ensureWorkers();

    if (this._workersDisabled || this._workers.length === 0) {
      while (this._activeMainThreadJobs < 2) {
        const job = this._popNextJob();
        if (!job) break;
        job.state = 'in_flight';
        this._activeMainThreadJobs++;
        void this._processOnMainThread(job).finally(() => {
          this._activeMainThreadJobs--;
          void this._pumpQueue();
        });
      }
      return;
    }

    for (let i = 0; i < this._workers.length; i++) {
      const slot = this._workers[i];
      if (slot.busyJobId !== null) continue;

      const nextJob = this._popNextJob();
      if (!nextJob) break;

      nextJob.state = 'in_flight';
      slot.busyJobId = nextJob.jobId;
      nextJob.assignedSlot = i;
      nextJob.timeoutId = window.setTimeout(() => {
        if (nextJob.state === 'in_flight') {
          if (slot.busyJobId === nextJob.jobId) {
            slot.worker.postMessage({ type: 'abort', jobId: nextJob.jobId });
            slot.busyJobId = null;
          }
          this._markJobReadyFallback(nextJob);
          void this._pumpQueue();
        }
      }, JOB_TIMEOUT_MS);

      void this._dispatchToWorker(i, slot, nextJob);
    }
  }

  private async _dispatchToWorker(
    slotIdx: number,
    slot: WorkerSlot,
    job: PendingJob
  ): Promise<void> {
    const fetched = await this._fetchImageBuffer(job);
    if (job.state === 'cancelled' || job.listeners.size === 0) {
      this._clearJobTimer(job);
      if (slot.busyJobId === job.jobId) {
        slot.busyJobId = null;
      }
      this._activeJobs.delete(job.jobId);
      this._flushOrderedCommits();
      void this._pumpQueue();
      return;
    }

    if (!fetched) {
      this._clearJobTimer(job);
      if (slot.busyJobId === job.jobId) {
        slot.busyJobId = null;
      }
      this._markJobReadyFallback(job);
      void this._pumpQueue();
      return;
    }

    try {
      slot.worker.postMessage(
        {
          type: 'process',
          jobId: job.jobId,
          buffer: fetched.buffer,
          mimeType: fetched.mimeType,
          maxDim: THUMB_MAX_DIM,
        },
        [fetched.buffer]
      );
    } catch {
      this._onWorkerError(slotIdx);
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
    webpBuffer: ArrayBuffer
  ): void {
    this._clearJobTimer(job);
    if (job.state === 'cancelled') return;
    job.state = 'ready';
    job.readyWidth = width;
    job.readyHeight = height;
    job.readyWebpBuffer = webpBuffer;
    job.readyFallback = false;
    this._flushOrderedCommits();
  }

  private _markJobReadyFallback(job: PendingJob): void {
    this._clearJobTimer(job);
    if (job.state === 'cancelled') return;
    job.state = 'ready';
    job.readyFallback = true;
    this._flushOrderedCommits();
  }

  /**
   * Flushes decoded thumbnails strictly in visual order (priority tier, then orderIndex ascending)
   * so cards reveal top-left to bottom-right sequentially rather than popping in randomly.
   */
  private _flushOrderedCommits(forceAllReady = false): void {
    if (this._holTimer !== undefined) {
      clearTimeout(this._holTimer);
      this._holTimer = undefined;
    }

    const active = Array.from(this._activeJobs.values())
      .filter((j) => j.state !== 'done' && j.state !== 'cancelled')
      .sort(compareThumbnailJobs);

    let blockedByEarlier = false;
    let hasReadyBehindBlocker = false;

    for (const job of active) {
      if (job.state === 'ready') {
        if (!blockedByEarlier || forceAllReady) {
          this._commitJob(job);
        } else {
          hasReadyBehindBlocker = true;
        }
      } else {
        blockedByEarlier = true;
      }
    }

    if (hasReadyBehindBlocker && !forceAllReady) {
      this._holTimer = window.setTimeout(() => {
        this._holTimer = undefined;
        this._flushOrderedCommits(true);
      }, HEAD_OF_LINE_MAX_HOLD_MS);
    }
  }

  private _commitJob(job: PendingJob): void {
    job.state = 'done';
    this._activeJobs.delete(job.jobId);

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
    const width = job.readyWidth;
    const height = job.readyHeight;
    job.readyWebpBuffer = undefined;

    const blob = new Blob([webpBuffer], { type: 'image/webp' });
    const objectUrl = URL.createObjectURL(blob);
    const bytes = new Uint8Array(webpBuffer);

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
      webpBase64: uint8ToBase64(bytes),
    });
  }

  private _onWorkerMessage(workerIdx: number, data: any): void {
    const slot = this._workers[workerIdx];
    if (!data || !data.jobId) return;

    if (slot && slot.busyJobId === data.jobId) {
      slot.busyJobId = null;
    }

    const job = this._activeJobs.get(data.jobId);
    if (!job || job.state === 'cancelled' || job.listeners.size === 0) {
      if (job) this._clearJobTimer(job);
      this._activeJobs.delete(data.jobId);
      this._flushOrderedCommits();
      void this._pumpQueue();
      return;
    }

    if (data.type === 'done' && data.webpBuffer) {
      this._markJobReadyThumbnail(
        job,
        data.width,
        data.height,
        data.webpBuffer as ArrayBuffer
      );
    } else {
      this._markJobReadyFallback(job);
    }

    void this._pumpQueue();
  }

  private _onWorkerError(workerIdx: number): void {
    const slot = this._workers[workerIdx];
    if (!slot) return;
    const failedJobId = slot.busyJobId;
    slot.busyJobId = null;
    if (failedJobId) {
      const job = this._activeJobs.get(failedJobId);
      if (job) {
        this._markJobReadyFallback(job);
      }
    }
    void this._pumpQueue();
  }
}

export const thumbnailManager = new ThumbnailManager();
