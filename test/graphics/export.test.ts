import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { initSync } from 'pathops';
import { describe, expect, it } from 'vitest';

import { type DrawnPage, type ExportRequest, type ExportResult, createExport } from '../../src/graphics/export.ts';
import { Astrolabe } from '../../src/astrolabe.ts';
import { GraphicsContext, type LaserPage } from '../../src/graphics/graphics-context.ts';
import { drawMaterPage, drawPlatePage } from '../../src/pages/front-print-engine.ts';
import { drawBackPage } from '../../src/pages/back-print-engine.ts';
import { loadFonts } from '../helpers.ts';
import { laserDxf, laserPage, laserSheet } from '../../src/graphics/laser.ts';

initSync({ module: readFileSync(new URL('../../vendor/pathops/pathops_bg.wasm', import.meta.url)) });

const expectedPage = (name: string) =>
  readFileSync(new URL(`../expectations/preset-default/${name}.svg`, import.meta.url), 'utf8');
const fonts = loadFonts();
const astrolabe = new Astrolabe();
astrolabe.epochYear = 2026;
const front = drawMaterPage(fonts, astrolabe).toLaserPage();
const back = drawBackPage(fonts, astrolabe).toLaserPage();
const plate = drawPlatePage(fonts, astrolabe).toLaserPage();
const noParts = new GraphicsContext(fonts).toLaserPage();
const pages: DrawnPage<LaserPage>[] = [
  { file: 'Mater.svg', drawing: front },
  { file: 'Back.svg', drawing: back, backOf: 'Mater.svg' },
  { file: 'Plate.svg', drawing: plate },
  { file: 'NoParts.svg', drawing: noParts },
];

type LaserRequest = Extract<ExportRequest, { isForLaser: true }>;
function request(overrides: Partial<LaserRequest> = {}): LaserRequest {
  return { pages, isForLaser: true, isDxf: false, isOneFile: false, sheetWidth: 225, ...overrides };
}

async function entries(result: ExportResult): Promise<Record<string, string>> {
  const files = unzipSync(new Uint8Array(await result.data.arrayBuffer()));
  return Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strFromU8(data)]));
}

describe('export conversion', () => {
  it('keeps every ordinary SVG unchanged, including back pages and pages without laser parts', async () => {
    const paper = [
      { file: 'Mater.svg', drawing: expectedPage('AstrolabeMater') },
      { file: 'Back.svg', drawing: expectedPage('AstrolabeBack'), backOf: 'Mater.svg' },
      { file: 'Empty.svg', drawing: '<svg/>' },
    ];
    const result = createExport({ ...request(), isForLaser: false, pages: paper })!;
    expect(result.file).to.equal('astrolabe.zip');
    expect(result.data.type).to.equal('application/zip');
    expect(await entries(result)).to.deep.equal(Object.fromEntries(paper.map(({ file, drawing }) => [file, drawing])));
  });

  for (const isDxf of [false, true]) {
    it(`preserves separate laser ${isDxf ? 'DXF' : 'SVG'} files and pairs their back engraving`, async () => {
      const result = createExport(request({ isDxf }))!;
      const convert = (front: LaserPage, back?: LaserPage) =>
        isDxf ? laserDxf([{ front, back }]) : laserPage(front, back);
      const extension = isDxf ? 'dxf' : 'svg';
      expect(result.file).to.equal('astrolabe-laser.zip');
      expect(result.data.type).to.equal('application/zip');
      expect(await entries(result)).to.deep.equal({
        [`Mater.${extension}`]: convert(front, back),
        [`Plate.${extension}`]: convert(plate),
      });
    });

    it(`preserves the combined laser ${isDxf ? 'DXF' : 'SVG'} output at the requested sheet width`, async () => {
      const settings = request({ isDxf, isOneFile: true });
      const result = createExport(settings)!;
      const paired = [{ front, back }, { front: plate }, { front: noParts }];
      const expected = isDxf ? laserDxf(paired, settings.sheetWidth) : laserSheet(paired, settings.sheetWidth);
      expect(result.file).to.equal(isDxf ? 'astrolabe-laser.dxf' : 'astrolabe-laser.svg');
      expect(result.data.type).to.equal(isDxf ? 'image/vnd.dxf' : 'image/svg+xml');
      expect(await result.data.text()).to.equal(expected);
    });

    it(`keeps an empty laser ZIP when no page has parts in ${isDxf ? 'DXF' : 'SVG'} mode`, async () => {
      const result = createExport(request({ pages: [{ file: 'Empty.svg', drawing: noParts }], isDxf }))!;
      expect(result.file).to.equal('astrolabe-laser.zip');
      expect(await entries(result)).to.deep.equal({});
    });

    it(`returns no combined ${isDxf ? 'DXF' : 'SVG'} file when no page has parts`, () => {
      expect(
        createExport(request({ pages: [{ file: 'Empty.svg', drawing: noParts }], isDxf, isOneFile: true })),
      ).to.equal(null);
    });
  }

  it('exports a back page separately when its front is absent', async () => {
    const result = createExport(request({ pages: [{ file: 'Back.svg', drawing: back, backOf: 'Missing.svg' }] }))!;
    expect(await entries(result)).to.deep.equal({ 'Back.svg': laserPage(back) });
  });
});
