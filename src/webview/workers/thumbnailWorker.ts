interface PingMessage {
  type: 'ping';
}

interface ProcessMessage {
  type: 'process';
  jobId: string;
  buffer: ArrayBuffer;
  mimeType: string;
  maxDim: number;
}

interface AbortMessage {
  type: 'abort';
  jobId: string;
}

type WorkerInMessage = PingMessage | ProcessMessage | AbortMessage;

interface WorkerScope {
  postMessage: (message: any, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<WorkerInMessage>) => void) | null;
}

const workerScope = self as unknown as WorkerScope;
const MAX_ABORTED_TRACKED = 512;
const abortedJobs = new Set<string>();

let sharedCanvas: OffscreenCanvas | null = null;
let sharedCtx: OffscreenCanvasRenderingContext2D | null = null;

function trackAborted(jobId: string): void {
  abortedJobs.add(jobId);
  if (abortedJobs.size > MAX_ABORTED_TRACKED) {
    const oldest = abortedJobs.values().next().value;
    if (oldest !== undefined) {
      abortedJobs.delete(oldest);
    }
  }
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

function getSharedCanvas(
  width: number,
  height: number
): { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } {
  if (!sharedCanvas || !sharedCtx) {
    sharedCanvas = new OffscreenCanvas(width, height);
    const ctx = sharedCanvas.getContext('2d');
    if (!ctx) {
      sharedCanvas = null;
      throw new Error('OffscreenCanvas 2D context unavailable');
    }
    sharedCtx = ctx;
  } else {
    if (sharedCanvas.width !== width) sharedCanvas.width = width;
    if (sharedCanvas.height !== height) sharedCanvas.height = height;
    sharedCtx.clearRect(0, 0, width, height);
  }
  sharedCtx.imageSmoothingEnabled = true;
  sharedCtx.imageSmoothingQuality = 'medium';
  return { canvas: sharedCanvas, ctx: sharedCtx };
}

async function decodeAndResize(
  blob: Blob,
  maxDim: number
): Promise<{ width: number; height: number; webpBuffer: ArrayBuffer; webpBase64: string }> {
  const bitmap = await createImageBitmap(blob);
  const width = bitmap.width;
  const height = bitmap.height;

  try {
    const longest = Math.max(width, height, 1);
    const scale = Math.min(1, maxDim / longest);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const { canvas, ctx } = getSharedCanvas(targetW, targetH);
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outBlob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: 0.82,
    });
    const webpBuffer = await outBlob.arrayBuffer();
    const webpBase64 = uint8ToBase64(new Uint8Array(webpBuffer));
    return { width, height, webpBuffer, webpBase64 };
  } finally {
    bitmap.close();
  }
}

workerScope.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'ping') {
    workerScope.postMessage({ type: 'ready' });
    return;
  }

  if (msg.type === 'abort') {
    trackAborted(msg.jobId);
    return;
  }

  if (msg.type === 'process') {
    if (abortedJobs.has(msg.jobId)) {
      abortedJobs.delete(msg.jobId);
      return;
    }

    try {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
        workerScope.postMessage({
          type: 'fallback',
          jobId: msg.jobId,
          reason: 'OffscreenCanvas unsupported',
        });
        return;
      }

      const sourceBlob = new Blob([msg.buffer], {
        type: msg.mimeType || 'application/octet-stream',
      });

      const result = await decodeAndResize(sourceBlob, msg.maxDim);

      if (abortedJobs.has(msg.jobId)) {
        abortedJobs.delete(msg.jobId);
        return;
      }

      workerScope.postMessage(
        {
          type: 'done',
          jobId: msg.jobId,
          width: result.width,
          height: result.height,
          webpBuffer: result.webpBuffer,
          webpBase64: result.webpBase64,
        },
        [result.webpBuffer]
      );
    } catch (err: any) {
      abortedJobs.delete(msg.jobId);
      workerScope.postMessage({
        type: 'fallback',
        jobId: msg.jobId,
        reason: err?.message || 'Decode failed',
      });
    }
  }
};
