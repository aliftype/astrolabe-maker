import { readFileSync } from 'node:fs';
import { initSync as initPathops } from 'pathops';
import { describe, expect, it } from 'vitest';

import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { laserDxf, laserPage, laserSheet } from '../../src/graphics/laser.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
initPathops({ module: readFileSync(`${ROOT}/vendor/pathops/pathops_bg.wasm`) });

/** Group matching paths by subpath and return their [x, y] points. */
function subpaths(page: string, attribute: string): number[][][] {
  return [...page.matchAll(new RegExp(`<path d="([^"]*)" ${attribute}`, 'g'))].flatMap(([, data]) =>
    (data.match(/M[^M]*/g) ?? []).map((subpath) =>
      [...subpath.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]),
    ),
  );
}

function rectangle(ctx: GraphicsContext, left: number, top: number, right: number, bottom: number): void {
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
}

/** A filled rectangle represents material. */
function part(ctx: GraphicsContext, left: number, top: number, right: number, bottom: number): void {
  ctx.beginPath();
  rectangle(ctx, left, top, right, bottom);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/** Black fill marks an area to engrave. */
function area(ctx: GraphicsContext, left: number, top: number, right: number, bottom: number): void {
  ctx.beginPath();
  rectangle(ctx, left, top, right, bottom);
  ctx.fillStyle = '#000000';
  ctx.fill();
}

function line(ctx: GraphicsContext, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = '#000000';
  ctx.stroke();
}

describe('laserPage', () => {
  it('cuts overlapping shapes as one outline', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 60, 20);
    part(ctx, 40, 0, 100, 20);
    expect(subpaths(laserPage(ctx.toSVG())!, 'stroke="#ff0000"')).to.have.length(1);
  });

  it('cuts overlapping subpaths as one outline', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 60, 20);
    rectangle(ctx, 40, 0, 100, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    expect(subpaths(laserPage(ctx.toSVG())!, 'stroke="#ff0000"')).to.have.length(1);
  });

  it('cuts holes before outer outlines', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 100, 20);
    rectangle(ctx, 80, 5, 90, 15);
    ctx.fillStyle = '#ffffff';
    ctx.fill('evenodd');
    // Left edges in cutting order.
    const leftEdges = subpaths(laserPage(ctx.toSVG())!, 'stroke="#ff0000"').map((points) =>
      Math.min(...points.map(([x]) => x)),
    );
    expect(leftEdges).to.deep.equal([80, 0]);
  });

  it('preserves curves when engraving', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 100);
    ctx.beginPath();
    ctx.arc(50, 50, 30, 0, Math.PI);
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    const [, data] = laserPage(ctx.toSVG())!.match(/<path d="([^"]*)" stroke="#000000"/)!;
    expect(data).to.include('C').and.not.include('L');
  });

  it('engraves a dashed line as its dashes', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.setLineDash([10, 10]);
    line(ctx, 10, 10, 90, 10);
    const dashes = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"').map((dash) => dash.map(([x]) => x).join('-'));
    expect(dashes.toSorted()).to.deep.equal(['10-20', '30-40', '50-60', '70-80']);
  });

  it('skips engraving where a later part covers the line', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 90, 10);
    part(ctx, 40, 5, 60, 15);
    const lines = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"');
    expect(lines).to.have.length(2);
    expect(lines.flat().every(([x]) => x <= 40 || x >= 60)).to.equal(true);
  });

  it('keeps engraving on the boundary of a later part', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 90, 10);
    part(ctx, 40, 10, 60, 20);
    const lines = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"');
    expect(lines.some((points) => points.some(([x]) => x <= 50) && points.some(([x]) => x >= 50))).to.equal(true);
  });

  it('engraves only visible lines on the material', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, -50, 5, 150, 5);
    ctx.save();
    ctx.beginPath();
    rectangle(ctx, 20, 0, 30, 20);
    ctx.clip();
    line(ctx, -50, 15, 150, 15);
    ctx.restore();
    const points = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"').flat();
    expect(points.filter(([, y]) => y === 5).every(([x]) => x >= 0 && x <= 100)).to.equal(true);
    expect(points.filter(([, y]) => y === 15).every(([x]) => x >= 20 && x <= 30)).to.equal(true);
  });

  it('skips engraving on cut edges', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 100, 20);
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    expect(subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"')).to.have.length(0);
  });

  it('engraves overlapping line segments only once', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 60, 10);
    line(ctx, 40, 10, 90, 10);
    const lines = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"');
    const length = lines.reduce((sum, points) => sum + Math.abs(points.at(-1)![0] - points[0][0]), 0);
    expect(length).to.be.closeTo(80, 0.01);
  });

  it('preserves the wider stroke through an overlap', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.lineWidth = 0.1;
    line(ctx, 10, 10, 60, 10);
    ctx.lineWidth = 0.4;
    line(ctx, 40, 10, 90, 10);
    const page = laserPage(ctx.toSVG())!;
    expect(subpaths(page, 'stroke="#000000" stroke-width="0.4"')).to.deep.equal([
      [
        [40, 10],
        [90, 10],
      ],
    ]);
    expect(subpaths(page, 'stroke="#000000" stroke-width="0.1"')).to.deep.equal([
      [
        [10, 10],
        [40, 10],
      ],
    ]);
  });

  it('engraves neighbouring lines consecutively, starting each at its nearer endpoint', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    for (const x of [10, 70, 30, 50]) line(ctx, x, 5, x, 15);
    const lines = subpaths(laserPage(ctx.toSVG())!, 'stroke="#000000"').map((points) => points.join(' '));
    expect(lines).to.deep.equal(['10,5 10,15', '30,15 30,5', '50,5 50,15', '70,15 70,5']);
  });

  it('engraves only the visible area on the material', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    area(ctx, -50, 5, 150, 15);
    part(ctx, 40, 0, 60, 20);
    const shapes = subpaths(laserPage(ctx.toSVG())!, 'fill="#000000"');
    expect(shapes).to.have.length(2);
    expect(shapes.flat().every(([x]) => (x >= 0 && x <= 40) || (x >= 60 && x <= 100))).to.equal(true);
  });

  it('engraves overlapping fills regardless of winding', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    area(ctx, 10, 5, 50, 15);
    // Wind this rectangle anticlockwise.
    ctx.beginPath();
    ctx.moveTo(30, 5);
    ctx.lineTo(30, 15);
    ctx.lineTo(70, 15);
    ctx.lineTo(70, 5);
    ctx.closePath();
    ctx.fill();
    expect(subpaths(laserPage(ctx.toSVG())!, 'fill="#000000"')).to.have.length(1);
  });

  it('engraves in black whatever the colour on paper, so that only the cut is red', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.beginPath();
    ctx.moveTo(10, 5);
    ctx.lineTo(90, 5);
    ctx.strokeStyle = '#ff0000';
    ctx.stroke();
    ctx.beginPath();
    rectangle(ctx, 10, 10, 90, 15);
    ctx.fillStyle = '#ff0000';
    ctx.fill();
    const page = laserPage(ctx.toSVG())!;
    expect(subpaths(page, 'stroke="#000000"')).to.have.length(1);
    expect(subpaths(page, 'fill="#000000"')).to.have.length(1);
    expect(page.match(/#ff0000/g)).to.have.length(1);
  });

  it('returns null when a page has no parts', () => {
    const ctx = new GraphicsContext(fonts);
    line(ctx, 0, 0, 100, 100);
    expect(laserPage(ctx.toSVG())).to.equal(null);
  });

  it('aligns magenta back engraving with the front and cuts once', () => {
    const [front, back] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    part(front, 0, 0, 100, 20);
    part(back, 0, 0, 100, 20);
    line(back, 10, 5, 90, 5);
    const page = laserPage(front.toSVG(), back.toSVG())!;
    expect(subpaths(page, 'stroke="#ff0000"')).to.have.length(1);
    expect(subpaths(page, 'stroke="#ff00ff"').map((points) => points.join(' '))).to.deep.equal(['10,5 90,5']);
  });
});

describe('laserDxf', () => {
  it('exports pages without a root translation', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    expect(laserDxf([{ svg: ctx.toSVG() }])).to.contain('POLYLINE');
  });

  it('engraves the back of a part on the back layers, after a single cut', () => {
    const [front, back] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    part(front, 0, 0, 100, 20);
    line(front, 10, 15, 90, 15);
    part(back, 0, 0, 100, 20);
    line(back, 10, 5, 90, 5);
    const layers = laserDxf([{ svg: front.toSVG(), back: back.toSVG() }])!
      .split('0\nPOLYLINE\n')
      .slice(1)
      .map((entity) => /^8\n(\w+)/.exec(entity)![1]);
    expect(layers).to.deep.equal(['02_FRONT_LINES', '03_CUT', '05_BACK_LINES']);
  });

  it('engraves neighbouring lines consecutively regardless of line width', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    for (const [x, width] of [
      [10, 0.1],
      [30, 0.4],
      [50, 0.1],
      [70, 0.4],
    ]) {
      ctx.lineWidth = width;
      line(ctx, x, 5, x, 15);
    }
    // The starting x coordinate of each engraved polyline, in points.
    const starts = laserDxf([{ svg: ctx.toSVG() }])!
      .split('0\nPOLYLINE\n')
      .filter((entity) => entity.startsWith('8\n02_FRONT_LINES\n'))
      .map((entity) => Math.round((Number(/VERTEX\n[^]*?\n10\n(.*)/.exec(entity)![1]) * 72) / 25.4));
    expect(starts).to.deep.equal([10, 30, 50, 70]);
  });
});

describe('laserSheet', () => {
  it('arranges pages side by side and skips pages without parts', () => {
    const [first, empty, last] = [new GraphicsContext(fonts), new GraphicsContext(fonts), new GraphicsContext(fonts)];
    part(first, 0, 0, 100, 20);
    line(empty, 0, 0, 100, 100);
    part(last, 0, 0, 50, 20);
    const pages = [first, empty, last].map((ctx) => ctx.toSVG());
    // Width of the SVG viewBox.
    const widthOf = (page: string) => Number(/viewBox="0 0 ([^ ]+)/.exec(page)![1]);
    const sheet = laserSheet(pages.map((svg) => ({ svg })))!;
    const offsets = [...sheet.matchAll(/<g transform="translate\(([^ ]+) 0\)">/g)].map(([, x]) => Number(x));
    expect(offsets).to.deep.equal([0, widthOf(pages[0])]);
    expect(widthOf(sheet)).to.be.closeTo(2 * widthOf(pages[0]), 0.01);
  });
});
