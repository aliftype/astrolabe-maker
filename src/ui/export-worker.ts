import initPathops from 'pathops';

import { type ExportRequest, createExport } from '../graphics/export.ts';
import type { ExportResponse } from './export.ts';
import pathopsUrl from 'pathops/pathops_bg.wasm?url';

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  try {
    if (data.isForLaser) await initPathops({ module_or_path: pathopsUrl });
    const response: ExportResponse = { type: 'result', result: createExport(data) };
    self.postMessage(response);
  } catch (error) {
    const response: ExportResponse = {
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(response);
  }
};
