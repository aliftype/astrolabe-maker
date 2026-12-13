import type { PaperSize } from '../astrolabe.ts';

/** Drawings use US Letter dimensions in points. */
export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
/** Points per millimetre. */
export const MM = 72 / 25.4;

/** The default miter limit in the Canvas 2D API. */
export const MITER_LIMIT = 10;

/** Paper dimensions in points, SVG/CSS size strings and CSS @page names. */
export const PAPER_SIZES: Record<PaperSize, { width: number; height: number; size: [string, string]; page: string }> = {
  a4: { width: (210 / 25.4) * 72, height: (297 / 25.4) * 72, size: ['210mm', '297mm'], page: 'A4' },
  letter: { width: PAGE_WIDTH, height: PAGE_HEIGHT, size: ['8.5in', '11in'], page: 'letter' },
};

/** Escape text for an SVG attribute. */
export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Round SVG numbers to three decimal places. */
export function fmt(value: number): string {
  const s = Number(value.toFixed(3)).toString();
  return s === '-0' ? '0' : s;
}

/** Enlarge the page when the drawing would extend beyond the selected paper. */
export function paperDimensions(paperSize: PaperSize, scale = 1) {
  const paper = PAPER_SIZES[paperSize];
  if (scale === 1) return paper;
  const width = paper.width * scale;
  const height = paper.height * scale;
  const size: [string, string] = [`${fmt(width / MM)}mm`, `${fmt(height / MM)}mm`];
  return { width, height, size, page: size.join(' ') };
}

/** Centre the drawing on the page. */
export function pageFrame(paperSize: PaperSize, scale = 1) {
  const { width, height, size } = paperDimensions(paperSize, scale);
  const dx = Number(fmt((width - PAGE_WIDTH) / 2));
  const dy = Number(fmt((height - PAGE_HEIGHT) / 2));
  const transform = dx || dy ? ` transform="translate(${dx} ${dy})"` : '';
  return {
    width: Number(fmt(width)),
    height: Number(fmt(height)),
    dx,
    dy,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}" viewBox="0 0 ${fmt(width)} ${fmt(height)}">`,
    group: (id?: string) =>
      `<g fill="none" stroke-miterlimit="${MITER_LIMIT}"${transform}${id ? ` id="${escapeXml(id)}"` : ''}>`,
  };
}
