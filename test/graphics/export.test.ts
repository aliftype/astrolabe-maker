import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { initSync } from 'pathops';
import { describe, expect, it } from 'vitest';

import { type DrawnPage, type ExportRequest, type ExportResult, createExport } from '../../src/graphics/export.ts';
import { laserDxf, laserPage, laserSheet } from '../../src/graphics/laser.ts';

initSync({ module: readFileSync(new URL('../../vendor/pathops/pathops_bg.wasm', import.meta.url)) });

const expectedPage = (name: string) =>
  readFileSync(new URL(`../expectations/preset-default/${name}.svg`, import.meta.url), 'utf8');
const front = expectedPage('AstrolabeMater');
const back = expectedPage('AstrolabeBack');
const plate = expectedPage('AstrolabePlate');
const noParts =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n' +
  '<g transform="translate(0 0)">\n' +
  '<path d="M10 10L20 20" stroke="#000000" stroke-width="0.4"/>\n' +
  '</g>\n</svg>\n';
const pages: DrawnPage[] = [
  { file: 'Mater.svg', svg: front },
  { file: 'Back.svg', svg: back, backOf: 'Mater.svg' },
  { file: 'Plate.svg', svg: plate },
  { file: 'NoParts.svg', svg: noParts },
];

function request(overrides: Partial<ExportRequest> = {}): ExportRequest {
  return { pages, isForLaser: false, isDxf: false, isOneFile: false, sheetWidth: 225, ...overrides };
}

async function entries(result: ExportResult): Promise<Record<string, string>> {
  const files = unzipSync(new Uint8Array(await result.data.arrayBuffer()));
  return Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strFromU8(data)]));
}

describe('export conversion', () => {
  it('keeps every ordinary SVG unchanged, including back pages and pages without laser parts', async () => {
    const result = createExport(request({ isDxf: true, isOneFile: true }))!;
    expect(result.file).to.equal('astrolabe.zip');
    expect(result.data.type).to.equal('application/zip');
    expect(await entries(result)).to.deep.equal(Object.fromEntries(pages.map(({ file, svg }) => [file, svg])));
  });

  for (const isDxf of [false, true]) {
    it(`preserves separate laser ${isDxf ? 'DXF' : 'SVG'} files and pairs their back engraving`, async () => {
      const result = createExport(request({ isForLaser: true, isDxf }))!;
      const convert = (svg: string, reverse?: string) =>
        isDxf ? laserDxf([{ svg, back: reverse }]) : laserPage(svg, reverse);
      const extension = isDxf ? 'dxf' : 'svg';
      expect(result.file).to.equal('astrolabe-laser.zip');
      expect(result.data.type).to.equal('application/zip');
      expect(await entries(result)).to.deep.equal({
        [`Mater.${extension}`]: convert(front, back),
        [`Plate.${extension}`]: convert(plate),
      });
    });

    it(`preserves the combined laser ${isDxf ? 'DXF' : 'SVG'} output at the requested sheet width`, async () => {
      const settings = request({ isForLaser: true, isDxf, isOneFile: true });
      const result = createExport(settings)!;
      const paired = [{ svg: front, back }, { svg: plate }, { svg: noParts }];
      const expected = isDxf ? laserDxf(paired, settings.sheetWidth) : laserSheet(paired, settings.sheetWidth);
      expect(result.file).to.equal(isDxf ? 'astrolabe-laser.dxf' : 'astrolabe-laser.svg');
      expect(result.data.type).to.equal(isDxf ? 'image/vnd.dxf' : 'image/svg+xml');
      expect(await result.data.text()).to.equal(expected);
    });

    it(`keeps an empty laser ZIP when no page has parts in ${isDxf ? 'DXF' : 'SVG'} mode`, async () => {
      const result = createExport(request({ pages: [{ file: 'Empty.svg', svg: noParts }], isForLaser: true, isDxf }))!;
      expect(result.file).to.equal('astrolabe-laser.zip');
      expect(await entries(result)).to.deep.equal({});
    });

    it(`returns no combined ${isDxf ? 'DXF' : 'SVG'} file when no page has parts`, () => {
      expect(
        createExport(
          request({ pages: [{ file: 'Empty.svg', svg: noParts }], isForLaser: true, isDxf, isOneFile: true }),
        ),
      ).to.equal(null);
    });
  }

  it('exports a back page separately when its front is absent', async () => {
    const result = createExport(
      request({ pages: [{ file: 'Back.svg', svg: back, backOf: 'Missing.svg' }], isForLaser: true }),
    )!;
    expect(await entries(result)).to.deep.equal({ 'Back.svg': laserPage(back) });
  });
});
