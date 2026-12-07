import { strToU8, zipSync } from 'fflate';

import { laserDxf, laserPage, laserSheet } from './laser.ts';

/** Rendered page with the matching front filename for a back page. */
export interface DrawnPage {
  file: string;
  svg: string;
  backOf?: string;
}

export interface ExportRequest {
  pages: DrawnPage[];
  isForLaser: boolean;
  isDxf: boolean;
  isOneFile: boolean;
  sheetWidth: number;
}

export interface ExportResult {
  file: string;
  data: Blob;
}

/** Initialise pathops before exporting pages for laser cutting. */
export function createExport(request: ExportRequest): ExportResult | null {
  const { pages: drawn, isForLaser, isDxf, isOneFile, sheetWidth } = request;
  // Pair the back engraving with the front page, which supplies the cut outline.
  const pages = drawn
    .filter(({ backOf }) => !isForLaser || !drawn.some(({ file }) => file === backOf))
    .map(({ file, svg }) => ({ file, svg, back: drawn.find(({ backOf }) => backOf === file)?.svg }));
  let convert: (svg: string, back?: string) => string | null = (svg) => svg;
  if (isForLaser) {
    if (isOneFile) {
      const file = isDxf ? laserDxf(pages, sheetWidth) : laserSheet(pages, sheetWidth);
      const [name, type] = isDxf ? ['astrolabe-laser.dxf', 'image/vnd.dxf'] : ['astrolabe-laser.svg', 'image/svg+xml'];
      return file === null ? null : { file: name, data: new Blob([file], { type }) };
    }
    convert = isDxf ? (svg, back) => laserDxf([{ svg, back }]) : laserPage;
  }
  const files = pages.flatMap(({ file, svg, back }) => {
    const page = convert(svg, back);
    const name = isForLaser && isDxf ? file.replace(/\.svg$/, '.dxf') : file;
    return page === null ? [] : [[name, strToU8(page)] as const];
  });
  const zip = zipSync(Object.fromEntries(files));
  const file = isForLaser ? 'astrolabe-laser.zip' : 'astrolabe.zip';
  return { file, data: new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }) };
}
