import type { ExportRequest, ExportResult } from '../graphics/export.ts';

export type ExportResponse = { type: 'result'; result: ExportResult | null } | { type: 'error'; message: string };

/** A worker lets the user cancel conversion or compression immediately. */
export function exportFiles(request: ExportRequest, signal?: AbortSignal): Promise<ExportResult | null> {
  const cancelled = () => new DOMException('Export cancelled', 'AbortError');
  if (signal?.aborted) return Promise.reject(cancelled());
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./export-worker.ts', import.meta.url), { type: 'module' });
    let settled = false;
    const cleanup = () => {
      if (settled) return false;
      settled = true;
      signal?.removeEventListener('abort', abort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
      return true;
    };
    const fail = (error: unknown) => {
      if (cleanup()) reject(error);
    };
    const abort = () => fail(cancelled());
    worker.onmessage = ({ data }: MessageEvent<ExportResponse>) => {
      if (data.type === 'error') {
        fail(new Error(data.message));
      } else if (cleanup()) {
        resolve(data.result);
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      fail(new Error(event.message || 'Export failed'));
    };
    worker.onmessageerror = () => fail(new Error('The exported file could not be read'));
    signal?.addEventListener('abort', abort);
    try {
      worker.postMessage(request);
    } catch (error) {
      fail(error);
    }
  });
}
