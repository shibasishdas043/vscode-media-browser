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
const abortedJobs = new Set<string>();

async function decodeAndResize(
  blob: Blob,
  maxDim: number
): Promise<{ width: number; height: number; webpBuffer: ArrayBuffer }> {
  const bitmap = await createImageBitmap(blob);
  const width = bitmap.width;
  const height = bitmap.height;

  try {
    const longest = Math.max(width, height, 1);
    const scale = Math.min(1, maxDim / longest);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = new OffscreenCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('OffscreenCanvas 2D context unavailable');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outBlob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: 0.82,
    });
    const webpBuffer = await outBlob.arrayBuffer();
    return { width, height, webpBuffer };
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
    abortedJobs.add(msg.jobId);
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
