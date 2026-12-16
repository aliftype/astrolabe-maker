import { readFileSync } from 'node:fs';
import { initSync as initPathops, intersect, linesIn, linesOnce } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { BRASS_FILL, GraphicsContext, MM } from '../../src/graphics/graphics-context.ts';
import { laserDxf, laserPage, laserSheet } from '../../src/graphics/laser.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { drawMaterPage } from '../../src/pages/front-print-engine.ts';
import { drawCombinedSheetPage } from '../../src/pages/rule-print-engine.ts';
import { drawPlatePage, drawRegulaPage, drawRetePage } from '../../src/pages/universal-print-engine.ts';
import { allPages, createTabs } from '../../src/ui/pages.ts';
import { applySettings } from '../../src/ui/settings.ts';
import { ROOT, loadFonts, parseDrawing } from '../helpers.ts';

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

/** Collect the matching subpaths in sheet coordinates. */
function sheetSubpaths(sheet: string, attribute: string): number[][][] {
  return sheet
    .split('<g transform="translate(')
    .slice(1)
    .flatMap((group) => {
      const [x, y] = group.split(')')[0].split(' ').map(Number);
      return subpaths(group, attribute).map((points) => points.map(([px, py]) => [px + x, py + y]));
    });
}

/** Convert the 5 mm gap between parts and around the sheet to points. */
const SPACING = (5 * 72) / 25.4;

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
  ctx.fillPart();
}

/** A filled disc represents material. */
function disc(ctx: GraphicsContext, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart();
}

/** Bounds in left, top, right, bottom order. */
function boxOf(points: number[][]): number[] {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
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
  it('measures the octagonal mater across the flats in both laser formats', () => {
    const a = new Astrolabe().withSettings({ shapeOption: 'octagonal', showThrone: false, materDiameter: 335 });
    const front = drawMaterPage(fonts, a).toLaserPage();
    const svg = laserPage(front)!;
    expect(svg).to.contain(`width="${a.paper.size[0]}"`);
    expect(a.paper.width / MM).to.be.greaterThan(335);
    const dxf = laserDxf([{ front }])!;
    const vertices = [...dxf.matchAll(/VERTEX\n8\n03_CUT\n62\n1\n10\n(.*)\n20\n(.*)/g)];
    const svgBox = boxOf(subpaths(svg, 'stroke="#ff0000"').flat());
    const dxfBox = boxOf(vertices.map(([, x, y]) => [Number(x), Number(y)]));
    for (const [left, top, right, bottom] of [svgBox.map((v) => v / MM), dxfBox]) {
      expect(right - left).to.be.closeTo(a.materDiameter, 0.002);
      expect(bottom - top).to.be.closeTo(a.materDiameter, 0.002);
    }
  });

  it('keeps a piece inside a cutout separate from the surrounding part and its back engraving', () => {
    const front = new GraphicsContext(fonts);
    front.beginPart('Frame', 5, 5);
    front.beginPath();
    rectangle(front, 0, 0, 100, 100);
    rectangle(front, 20, 20, 80, 80);
    front.fillPart('evenodd');
    front.beginPart('Insert', 50, 50);
    part(front, 40, 40, 60, 60);
    line(front, 44, 45, 56, 45);
    const back = new GraphicsContext(fonts);
    part(back, 0, 0, 100, 100);
    line(back, 4, 5, 16, 5);
    line(back, 44, 55, 56, 55);
    const faces = { front: front.toLaserPage(), back: back.toLaserPage() };
    for (const svg of [laserPage(faces.front, faces.back), laserSheet([faces], 100)]) {
      const doc = parseDrawing(svg!);
      const groups = [...doc.getElementsByTagName('g')].filter((g) => g.hasAttribute('id'));
      expect(groups.map((g) => g.getAttribute('id'))).to.deep.equal(['Part1-Insert', 'Part2-Frame']);
      const paths = (group: Element, color: string) =>
        [...group.getElementsByTagName('path')]
          .find((path) => path.getAttribute('stroke') === color)
          ?.getAttribute('d');
      expect(paths(groups[0], '#ff0000')?.match(/M/g)).to.have.length(1);
      expect(paths(groups[1], '#ff0000')?.match(/M/g)).to.have.length(2);
      expect(paths(groups[0], '#0000ff')).to.include('44,45');
      expect(paths(groups[0], '#00ff00')).to.include('44,55');
      expect(paths(groups[1], '#00ff00')).to.include('4,5');
      expect(paths(groups[1], '#00ff00')).to.not.include('44,55');
    }
  });

  it('names all seven parts on the rule and alidade page in paper, laser and DXF exports', () => {
    const a = new Astrolabe();
    a.hasRule = a.showRegistrationMarks = true;
    const ctx = drawCombinedSheetPage(fonts, a);
    const page = ctx.toLaserPage({ name: 'AstrolabeRules' });
    const names = ['Alidade', 'LeftSight', 'Pin', 'RightSight', 'Rule', 'Washer', 'Wedge'];
    const paper = parseDrawing(ctx.toSVG('AstrolabeRules'));
    const groups = [...paper.getElementsByTagName('g')];
    expect(
      groups
        .map((group) => group.getAttribute('id'))
        .filter(Boolean)
        .sort(),
    ).to.deep.equal(names);
    for (const group of groups.filter((g) => g.hasAttribute('id')))
      expect(group.parentNode).to.equal(paper.documentElement);
    const marks = groups.find((group) => group.getAttribute('class') === 'registration-marks')!;
    expect((marks.parentNode as Element).hasAttribute('id')).to.equal(false);
    for (const [svg, dxf] of [
      [laserPage(page)!, laserDxf([{ front: page }])!],
      [laserSheet([{ front: page }], 600)!, laserDxf([{ front: page }], 600)!],
    ]) {
      const ids = [...parseDrawing(svg).getElementsByTagName('g')].map((g) => g.getAttribute('id')).filter(Boolean);
      expect(ids.map((id) => id!.replace(/^Part\d+-/, '')).sort()).to.deep.equal(names);
      const blocks = [...dxf.matchAll(/0\nBLOCK\n8\n0\n2\n([^\n]+)/g)].map((m) => m[1]);
      const inserts = [...dxf.matchAll(/0\nINSERT\n8\n0\n2\n([^\n]+)/g)].map((m) => m[1]);
      expect(blocks).to.deep.equal(ids);
      expect(inserts).to.deep.equal(ids);
    }
  });

  it('fills each universal astrolabe part once and leaves its pivot holes open', () => {
    const a = new Astrolabe().withSettings({ fillsShapes: true, showThrone: false });
    function holesPerPart(ctx: GraphicsContext): number[] {
      return [...parseDrawing(ctx.toSVG()).getElementsByTagName('path')]
        .filter((path) => path.getAttribute('fill') === BRASS_FILL)
        .map((path) => path.getAttribute('d')!.match(/M/g)!.length - 1);
    }
    expect(holesPerPart(drawPlatePage(fonts, a))).to.deep.equal([1]);
    expect(holesPerPart(drawRegulaPage(fonts, a))).to.deep.equal([1, 2, 1]);
    const rete = holesPerPart(drawRetePage(fonts, a));
    expect(rete).to.have.length(1);
    expect(rete[0]).to.be.greaterThan(1);
  });

  it('cuts the grid, both lower openings and the pin hole in the universal rete', () => {
    const a = new Astrolabe();
    const rete = laserPage(drawRetePage(fonts, a).toLaserPage())!;
    const cuts = subpaths(rete, 'stroke="#ff0000"');
    const [left, top, right, bottom] = boxOf(cuts.flat());
    const x = (left + right) / 2;
    const y = (top + bottom) / 2;
    expect(right - left).to.be.closeTo(2 * a.universalLimbRadius * a.drawingScale, 0.002);
    const boxes = cuts.map(boxOf);
    expect(boxes.filter(([, minY]) => minY > y)).to.have.length(2);
    expect(boxes.filter(([, , , maxY]) => maxY < y).length).to.be.greaterThan(1000);
    const pivot = boxes.filter(([l, t, r, b]) => l < x && x < r && t < y && y < b);
    expect(pivot).to.have.length(2);
    expect(Math.min(...pivot.map(([l, , r]) => r - l))).to.be.closeTo(2 * a.pinHoleRadius, 0.002);
  });

  it('cuts the regula and both pieces of the brachiolus with all four pivot holes', () => {
    const regula = laserPage(drawRegulaPage(fonts, new Astrolabe()).toLaserPage())!;
    expect(subpaths(regula, 'stroke="#ff0000"')).to.have.length(7);
  });

  it('cuts overlapping shapes as one outline', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 60, 20);
    part(ctx, 40, 0, 100, 20);
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#ff0000"')).to.have.length(1);
  });

  it('cuts overlapping subpaths as one outline', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 60, 20);
    rectangle(ctx, 40, 0, 100, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fillPart();
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#ff0000"')).to.have.length(1);
  });

  it('cuts holes before outer outlines', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 100, 20);
    rectangle(ctx, 80, 5, 90, 15);
    ctx.fillStyle = '#ffffff';
    ctx.fillPart('evenodd');
    // Left edges in cutting order.
    const leftEdges = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#ff0000"').map((points) =>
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
    const [, data] = laserPage(ctx.toLaserPage())!.match(/<path d="([^"]*)" stroke="#0000ff"/)!;
    expect(data).to.include('C').and.not.include('L');
  });

  it('engraves a short line, such as a dot', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 40);
    line(ctx, 50, 20, 50.01, 20);
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"')).to.have.length(1);
  });

  it('keeps short visible line fragments after clipping or covering', () => {
    for (const operation of ['clip', 'cover']) {
      const ctx = new GraphicsContext(fonts);
      part(ctx, 0, 0, 100, 40);
      if (operation === 'clip') {
        ctx.beginPath();
        rectangle(ctx, 50, 0, 50.05, 40);
        ctx.clip();
      }
      line(ctx, 10, 20, 90, 20);
      if (operation === 'cover') part(ctx, 10.05, 5, 90, 35);
      const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"');
      const start = operation === 'clip' ? 50 : 10;
      expect(lines, operation).to.deep.equal([
        [
          [start, 20],
          [start + 0.05, 20],
        ],
      ]);
    }
  });

  it('keeps a short unique extension beyond an overlapping wider line', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 40);
    ctx.lineWidth = 0.1;
    line(ctx, 10, 20, 20.05, 20);
    ctx.lineWidth = 0.2;
    line(ctx, 10, 20, 20, 20);
    const page = laserPage(ctx.toLaserPage())!;
    expect(subpaths(page, 'stroke="#0000ff" stroke-width="0.1"')).to.deep.equal([
      [
        [20, 20],
        [20.05, 20],
      ],
    ]);
    expect(subpaths(page, 'stroke="#0000ff" stroke-width="0.2"')).to.deep.equal([
      [
        [10, 20],
        [20, 20],
      ],
    ]);
  });

  it('keeps a short curved connection from a single-line zodiac name', () => {
    // These strokes come from the Scorpio label on the wood preset's rete.
    const stem = 'M430.049 323.468Q429.988 322.964 429.923 322.461';
    const crossingStrokes =
      'M430.661 322.643Q430.343 322.807 429.97 322.832Q430.339 322.775 430.687 322.85 ' +
      'M429.958 322.736Q429.894 322.233 429.826 321.729';
    const kept = linesOnce(stem, crossingStrokes).match(/M[^M]*/g) ?? [];
    expect(kept).to.have.length(2);
    const ends: number[][] = [];
    svgpath(kept[1]).iterate((segment) => {
      if (segment[0] === 'M') ends.push([segment[1], segment[2]]);
      else if (segment[0] === 'Q') ends.push([segment[3], segment[4]]);
    });
    expect(ends[0][0]).to.be.closeTo(429.970372, 0.000001);
    expect(ends[0][1]).to.be.closeTo(322.831929, 0.000001);
    expect(ends[1][0]).to.be.closeTo(429.958221, 0.000001);
    expect(ends[1][1]).to.be.closeTo(322.735941, 0.000001);
  });

  it('applies an explicit minimum only to fragments created by clipping', () => {
    const region = 'M0 0H100V40H0Z';
    const clipped = 'M-1 20H0.05';
    expect(linesIn(clipped, region, true, false, false, 0.001)).not.to.equal('');
    expect(linesIn(clipped, region, true, false, false, 0.001, 0.1)).to.equal('');
    expect(linesIn('M50 20H50.05', region, true, false, false, 0.001, 0.1)).not.to.equal('');
  });

  it('engraves text from a single-line font as lines', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 40);
    ctx.font = '20px Astrolabe Single Line';
    ctx.fillText('بسم', 50, 30);
    const page = laserPage(ctx.toLaserPage())!;
    expect(subpaths(page, 'stroke="#0000ff"'), 'lines').not.to.have.length(0);
    expect(page, 'no area').not.to.include('fill="#000000"');
  });

  it('engraves a dashed line as its dashes', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.setLineDash([10, 10]);
    line(ctx, 10, 10, 90, 10);
    const dashes = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"').map((dash) =>
      dash.map(([x]) => x).join('-'),
    );
    expect(dashes.toSorted()).to.deep.equal(['10-20', '30-40', '50-60', '70-80']);
  });

  it('skips engraving where a later part covers the line', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 90, 10);
    part(ctx, 40, 5, 60, 15);
    const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"');
    expect(lines).to.have.length(2);
    expect(lines.flat().every(([x]) => x <= 40 || x >= 60)).to.equal(true);
  });

  it('keeps engraving on the boundary of a later part', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 90, 10);
    part(ctx, 40, 10, 60, 20);
    const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"');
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
    const points = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"').flat();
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
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"')).to.have.length(0);
  });

  it('omits engraved lines within one line width of a part edge', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    ctx.lineWidth = 0.6;
    line(ctx, 10, 0.3, 90, 0.3);
    line(ctx, 10, 1, 90, 1);
    const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"');
    expect(lines.map(([[, y]]) => y)).to.deep.equal([1]);
  });

  it('keeps the length of a shallow engraving that clears the cut edge', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 100);
    ctx.lineWidth = 0.1;
    line(ctx, 10, 0.01, 90, 0.15);
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"')).to.deep.equal([
      [
        [61.429, 0.1],
        [90, 0.15],
      ],
    ]);
  });

  it('clips a curved engraving at both crossings of the clearance boundary', () => {
    const kept = linesIn('M10 0.01Q50 0.31 90 0.01', 'M0 0H100V100H0Z', true, false, false, 0.1);
    const segments: (string | number)[][] = [];
    svgpath(kept)
      .abs()
      .iterate((segment) => {
        segments.push(segment);
      });
    expect(segments.map(([command]) => command)).to.deep.equal(['M', 'Q']);
    // Along this curve y = 0.01 + 0.6 t(1 - t), so y = 0.1 at x = 50 ± 40√0.4.
    expect(segments[0][1]).to.be.closeTo(50 - 40 * Math.sqrt(0.4), 1e-6);
    expect(segments[1][3]).to.be.closeTo(50 + 40 * Math.sqrt(0.4), 1e-6);
    expect(segments[0][2]).to.be.closeTo(0.1, 1e-6);
    expect(segments[1][4]).to.be.closeTo(0.1, 1e-6);
  });

  it('keeps one line width of clearance around the corners of a cutout', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.beginPath();
    rectangle(ctx, 0, 0, 100, 40);
    rectangle(ctx, 50, 20, 60, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillPart('evenodd');
    ctx.lineWidth = 1;
    line(ctx, 10, 19.4, 90, 19.4);
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"')).to.deep.equal([
      [
        [10, 19.4],
        [49.2, 19.4],
      ],
      [
        [60.8, 19.4],
        [90, 19.4],
      ],
    ]);
  });

  it('engraves overlapping line segments only once', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 60, 10);
    line(ctx, 40, 10, 90, 10);
    const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"');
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
    const page = laserPage(ctx.toLaserPage())!;
    expect(subpaths(page, 'stroke="#0000ff" stroke-width="0.4"')).to.deep.equal([
      [
        [40, 10],
        [90, 10],
      ],
    ]);
    expect(subpaths(page, 'stroke="#0000ff" stroke-width="0.1"')).to.deep.equal([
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
    const lines = subpaths(laserPage(ctx.toLaserPage())!, 'stroke="#0000ff"').map((points) => points.join(' '));
    expect(lines).to.deep.equal(['10,5 10,15', '30,15 30,5', '50,5 50,15', '70,15 70,5']);
  });

  it('engraves only the visible area on the material', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    area(ctx, -50, 5, 150, 15);
    part(ctx, 40, 0, 60, 20);
    const shapes = subpaths(laserPage(ctx.toLaserPage())!, 'fill="#000000"');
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
    expect(subpaths(laserPage(ctx.toLaserPage())!, 'fill="#000000"')).to.have.length(1);
  });

  it('uses blue for lines, black for areas and red for cuts, regardless of their colours on paper', () => {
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
    const page = laserPage(ctx.toLaserPage())!;
    expect(subpaths(page, 'stroke="#0000ff"')).to.have.length(1);
    expect(subpaths(page, 'fill="#000000"')).to.have.length(1);
    expect(page.match(/#ff0000/g)).to.have.length(1);
  });

  it('uses drawing roles even when a part and its engraving have the same paper colour', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.fillStyle = '#b3b3b3';
    ctx.beginPath();
    rectangle(ctx, 0, 0, 100, 40);
    ctx.fillPart();
    ctx.beginPath();
    rectangle(ctx, 20, 10, 80, 30);
    ctx.fill();
    ctx.onPaper(() => line(ctx, 10, 5, 90, 5));
    ctx.className = 'registration-marks';
    line(ctx, 10, 35, 90, 35);

    const page = laserPage(structuredClone(ctx.toLaserPage()))!;
    expect(subpaths(page, 'stroke="#ff0000"').map(boxOf)).to.deep.equal([[0, 0, 100, 40]]);
    expect(subpaths(page, 'fill="#000000"').map(boxOf)).to.deep.equal([[20, 10, 80, 30]]);
    expect(subpaths(page, 'stroke="#0000ff"').map(boxOf)).to.deep.equal([[10, 35, 90, 35]]);
  });

  it('returns null when a page has no parts', () => {
    const ctx = new GraphicsContext(fonts);
    line(ctx, 0, 0, 100, 100);
    expect(laserPage(ctx.toLaserPage())).to.equal(null);
  });

  it('aligns green lines and magenta areas on the back without repeating the cut', () => {
    const [front, back] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    part(front, 0, 0, 100, 20);
    part(back, 0, 0, 100, 20);
    line(back, 10, 5, 90, 5);
    area(back, 10, 10, 90, 15);
    const page = laserPage(front.toLaserPage(), back.toLaserPage())!;
    expect(subpaths(page, 'stroke="#ff0000"')).to.have.length(1);
    expect(subpaths(page, 'stroke="#00ff00"').map((points) => points.join(' '))).to.deep.equal(['10,5 90,5']);
    expect(subpaths(page, 'fill="#ff00ff"')).to.have.length(1);
  });
});

describe('laserDxf', () => {
  it('exports pages without a root translation', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    expect(laserDxf([{ front: ctx.toLaserPage() }])).to.contain('POLYLINE');
  });

  it('engraves the back of a part on the back layers, after a single cut', () => {
    const [front, back] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    part(front, 0, 0, 100, 20);
    line(front, 10, 15, 90, 15);
    part(back, 0, 0, 100, 20);
    line(back, 10, 5, 90, 5);
    const layers = laserDxf([{ front: front.toLaserPage(), back: back.toLaserPage() }])!
      .split('0\nPOLYLINE\n')
      .slice(1)
      .map((entity) => /^8\n(\w+)/.exec(entity)![1]);
    expect(layers).to.deep.equal(['02_FRONT_LINES', '03_CUT', '05_BACK_LINES']);
  });

  it('packs the parts of all pages within the sheet width', () => {
    const pages = [0, 1].map(() => {
      const ctx = new GraphicsContext(fonts);
      part(ctx, 0, 0, 100, 20);
      return { front: ctx.toLaserPage() };
    });
    // Cut polyline bounds in millimetres from the bottom of the sheet, with y up.
    const boxes = laserDxf(pages, 100)!
      .split('0\nPOLYLINE\n')
      .filter((entity) => entity.startsWith('8\n03_CUT\n'))
      .map((entity) => {
        const points = [...entity.split('0\nSEQEND\n')[0].matchAll(/\n10\n(.*)\n20\n(.*)/g)]
          .slice(1)
          .map(([, x, y]) => [Number(x), Number(y)]);
        const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((value) => value.toFixed(2));
      });
    // The parts are 100 by 20 points, side by side, 5 mm apart and 5 mm from the edges.
    const [width, height] = [(100 * 25.4) / 72, (20 * 25.4) / 72];
    const expected = [
      [5, 5, 5 + width, 5 + height],
      [10 + width, 5, 10 + 2 * width, 5 + height],
    ].map((box) => box.map((value) => value.toFixed(2)));
    expect(boxes).to.deep.equal(expected);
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
    const starts = laserDxf([{ front: ctx.toLaserPage() }])!
      .split('0\nPOLYLINE\n')
      .filter((entity) => entity.startsWith('8\n02_FRONT_LINES\n'))
      .map((entity) => Math.round((Number(/VERTEX\n[^]*?\n10\n(.*)/.exec(entity)![1]) * 72) / 25.4));
    expect(starts).to.deep.equal([10, 30, 50, 70]);
  });
});

describe('laserSheet', () => {
  it('keeps the parts of the Advanced class (English) preset from overlapping', () => {
    const astrolabe = new Astrolabe();
    astrolabe.epochYear = 2026;
    for (const preset of ['default', 'advanced-class-english']) {
      applySettings(astrolabe, JSON.parse(readFileSync(`${ROOT}/assets/presets/${preset}.json`, 'utf8')).settings);
    }
    const presetFonts = loadFonts();
    setInscriptionFonts(presetFonts, astrolabe);
    const drawn = allPages(createTabs(presetFonts, astrolabe)).flatMap((page) =>
      'drawPage' in page && page.drawPage
        ? [{ file: page.file, front: page.drawPage().toLaserPage(), backOf: page.backOf }]
        : [],
    );
    const pages = drawn
      .filter(({ backOf }) => !drawn.some(({ file }) => file === backOf))
      .map(({ file, front }) => ({ front, back: drawn.find(({ backOf }) => backOf === file)?.front }));
    const sheet = parseDrawing(laserSheet(pages, 600)!);
    const paths: string[] = [];
    // Compare filled material in sheet coordinates, preserving holes and all enclosing transforms.
    const read = (element: Element, outer = '') => {
      const transform = `${outer} ${element.getAttribute('transform') ?? ''}`;
      if (element.localName === 'path' && element.getAttribute('stroke') === '#ff0000') {
        paths.push(svgpath(element.getAttribute('d')!).transform(transform).toString());
      }
      for (let child = element.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === child.ELEMENT_NODE) read(child as Element, transform);
      }
    };
    read(sheet.documentElement);
    expect(paths).to.have.length(12);
    for (let i = 0; i < paths.length; i++) {
      for (let j = i + 1; j < paths.length; j++) {
        expect(intersect(paths[i], false, paths[j], false), `parts ${i} and ${j}`).to.equal('');
      }
    }
  });

  it('packs the parts of all pages within the sheet width and skips pages without parts', () => {
    const pages = [0, 1, 2, 3].map((i) => {
      const ctx = new GraphicsContext(fonts);
      if (i === 1) line(ctx, 0, 0, 100, 100);
      else part(ctx, 0, 0, 100, 20);
      return { front: ctx.toLaserPage() };
    });
    // Two 100-point parts fit across a 100 mm sheet.
    const sheet = laserSheet(pages, 100)!;
    const corners = sheetSubpaths(sheet, 'stroke="#ff0000"').map((points) => [
      Math.min(...points.map(([x]) => x)),
      Math.min(...points.map(([, y]) => y)),
    ]);
    const expected = [
      [SPACING, SPACING],
      [100 + 2 * SPACING, SPACING],
      [SPACING, 20 + 2 * SPACING],
    ];
    expect(corners.map((corner) => corner.map(Math.round))).to.deep.equal(
      expected.map((corner) => corner.map(Math.round)),
    );
    const [width, height] = /viewBox="0 0 ([^ ]+) ([^"]+)"/.exec(sheet)!.slice(1).map(Number);
    expect(width).to.be.closeTo(200 + 3 * SPACING, 0.01);
    expect(height).to.be.closeTo(40 + 3 * SPACING, 0.01);
  });

  it('cuts a nested part before the opening that contains it', () => {
    const [ring, fits, overlaps] = [new GraphicsContext(fonts), new GraphicsContext(fonts), new GraphicsContext(fonts)];
    ring.beginPath();
    rectangle(ring, 0, 0, 100, 100);
    rectangle(ring, 20, 20, 80, 80);
    ring.fillStyle = '#ffffff';
    ring.fillPart('evenodd');
    part(fits, 30, 30, 70, 70);
    part(overlaps, 10, 30, 50, 70);
    const pages = [ring, fits, overlaps].map((ctx) => ({ front: ctx.toLaserPage() }));
    const sheet = laserSheet(pages, 300)!;
    // Outline bounds in cutting order.
    const [inside, opening, outline, outside] = sheetSubpaths(sheet, 'stroke="#ff0000"').map((points) => {
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    });
    expect(inside.map((value, i) => Math.round(value - outline[i % 2]))).to.deep.equal([30, 30, 70, 70]);
    expect(opening.map((value, i) => Math.round(value - outline[i % 2]))).to.deep.equal([20, 20, 80, 80]);
    expect(outside[0] > outline[2] || outside[1] > outline[3]).to.equal(true);
  });

  it('nests a part only if it fits entirely inside the opening', () => {
    const [round, square] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    disc(round, 50, 50, 50);
    // The square overlaps the disc's bounding box but clears the disc.
    part(square, 0, 0, 10, 10);
    const sheet = laserSheet([{ front: round.toLaserPage() }, { front: square.toLaserPage() }], 46)!;
    const boxes = sheetSubpaths(sheet, 'stroke="#ff0000"').map(boxOf);
    const [[left, top, right, bottom], [x0, y0, x1, y1]] = [100, 10].map((size) =>
      boxes.find((box) => Math.round(box[2] - box[0]) === size)!,
    );
    // The square is 5 mm from the disc, to within 0.1 mm.
    const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
    const gap = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1)) - 50;
    expect(gap).to.be.above(SPACING - (0.1 * 72) / 25.4);
  });

  it('distributes rows across gaps in the top row as low as they fit', () => {
    const pages = [0, 1, 2, 3, 4].map((i) => {
      const ctx = new GraphicsContext(fonts);
      if (i < 3) disc(ctx, 150, 150, 150);
      else part(ctx, 0, 0, 10, 10);
      // A row of two squares on one page.
      if (i === 3) part(ctx, 20, 0, 30, 10);
      return { front: ctx.toLaserPage() };
    });
    // Three discs fit across 338 mm with no room beside them for a square.
    const sheet = laserSheet(pages, 338)!;
    const [, height] = /viewBox="0 0 ([^ ]+) ([^"]+)"/.exec(sheet)!.slice(1).map(Number);
    expect(height).to.be.closeTo(300 + 2 * SPACING, 0.01);
    // Centre the pair in the first gap and the single square in the second.
    const squares = sheetSubpaths(sheet, 'stroke="#ff0000"')
      .map(boxOf)
      .filter(([left, , right]) => right - left < 20)
      .toSorted((a, b) => a[0] - b[0]);
    const middles = [300 + 1.5 * SPACING, 600 + 2.5 * SPACING];
    [middles[0] - 15, middles[0] + 5, middles[1] - 5].forEach((left, i) =>
      expect(squares[i][0]).to.be.closeTo(left, 2),
    );
    // The squares fit well below the tops of the discs.
    for (const [, top] of squares) expect(top).to.be.above(SPACING + 50);
  });

  it('moves a part up until the outlines reach the required clearance', () => {
    const [arch, block] = [new GraphicsContext(fonts), new GraphicsContext(fonts)];
    // Cut a notch in the middle of the bottom edge.
    arch.beginPath();
    for (const [x, y] of [
      [0, 0],
      [200, 0],
      [200, 100],
      [140, 100],
      [140, 50],
      [60, 50],
      [60, 100],
      [0, 100],
    ]) {
      if (x === 0 && y === 0) arch.moveTo(x, y);
      else arch.lineTo(x, y);
    }
    arch.closePath();
    arch.fillStyle = '#ffffff';
    arch.fillPart();
    part(block, 0, 0, 40, 20);
    // At 90 mm the sheet is too narrow to put the block beside the arch.
    const sheet = laserSheet([{ front: arch.toLaserPage() }, { front: block.toLaserPage() }], 90)!;
    // The block fits in the notch without increasing the sheet height.
    const [, height] = /viewBox="0 0 ([^ ]+) ([^"]+)"/.exec(sheet)!.slice(1).map(Number);
    expect(height).to.be.closeTo(100 + 2 * SPACING, 0.01);
  });

  it('packs each part with its own engraving', () => {
    const ctx = new GraphicsContext(fonts);
    part(ctx, 0, 0, 100, 20);
    line(ctx, 10, 10, 90, 10);
    part(ctx, 300, 300, 400, 320);
    line(ctx, 310, 310, 390, 310);
    const sheet = laserSheet([{ front: ctx.toLaserPage() }], 300)!;
    // Each part keeps its centreline when placed beside the other.
    const lines = sheetSubpaths(sheet, 'stroke="#0000ff"').map((points) => points.flat().map(Math.round).join(' '));
    const expected = [
      [10 + SPACING, 10 + SPACING, 90 + SPACING, 10 + SPACING],
      [110 + 2 * SPACING, 10 + SPACING, 190 + 2 * SPACING, 10 + SPACING],
    ].map((points) => points.map(Math.round).join(' '));
    expect(lines.toSorted()).to.deep.equal(expected.toSorted());
  });
});
