import { strToU8, zipSync } from 'fflate';

import type { LaserPage } from './graphics-context.ts';
import { laserDxf, laserPage, laserSheet } from './laser.ts';

/** Rendered page with the matching front filename for a back page. */
export interface DrawnPage<T> {
  file: string;
  drawing: T;
  backOf?: string;
}

export type ExportRequest = (
  { isForLaser: true; pages: DrawnPage<LaserPage>[] } | { isForLaser: false; pages: DrawnPage<string>[] }
) & {
  isDxf: boolean;
  isOneFile: boolean;
  sheetWidth: number;
};

export interface ExportResult {
  file: string;
  data: Blob;
}

/** Initialise pathops before exporting pages for laser cutting. */
export function createExport(request: ExportRequest): ExportResult | null {
  const zip = (name: string, files: [string, string][]): ExportResult => {
    const bytes = zipSync(Object.fromEntries(files.map(([file, content]) => [file, strToU8(content)])));
    return { file: name, data: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }) };
  };
  if (!request.isForLaser)
    return zip(
      'astrolabe.zip',
      request.pages.map(({ file, drawing }) => [file, drawing]),
    );

  const { pages: drawn, isDxf, isOneFile, sheetWidth } = request;
  // The front page cuts the part. Its back contributes only the engraving.
  const pages = drawn
    .filter(({ backOf }) => !drawn.some(({ file }) => file === backOf))
    .map(({ file, drawing }) => ({ file, front: drawing, back: drawn.find(({ backOf }) => backOf === file)?.drawing }));
  if (isOneFile) {
    const content = isDxf ? laserDxf(pages, sheetWidth) : laserSheet(pages, sheetWidth);
    if (content === null) return null;
    const [file, type] = isDxf ? ['astrolabe-laser.dxf', 'image/vnd.dxf'] : ['astrolabe-laser.svg', 'image/svg+xml'];
    return { file, data: new Blob([content], { type }) };
  }
  return zip(
    'astrolabe-laser.zip',
    pages.flatMap(({ file, front, back }): [string, string][] => {
      const content = isDxf ? laserDxf([{ front, back }]) : laserPage(front, back);
      return content === null ? [] : [[isDxf ? file.replace(/\.svg$/, '.dxf') : file, content]];
    }),
  );
}
