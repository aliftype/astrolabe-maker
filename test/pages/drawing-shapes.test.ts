import { flatten } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import type { PartDrawing } from '../../src/astrolabe.ts';
import { readPartDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const material = '<path d="M-20 -20H80V60H-20Z" fill="#b3b3b3"/>';
const path = (data: string, paint = 'fill="#b3b3b3"') => `<path d="${data}" ${paint}/>`;
const document = (content: string, definitions = '') =>
  parseDrawing(`<svg xmlns="${SVG}">
  <defs>${definitions}</defs><circle id="frame-mater" r="10"/><g id="throne">${content}</g></svg>`);
const read = (content: string, definitions = '') => readPartDrawing(document(content, definitions), THRONE_LAYER, 10);

type Point = [number, number];

/** Compare curved boundaries within the hundredth-point tolerance used by other drawing tests. */
function near(actual: string, expected: string): void {
  const segments = (data: string) => {
    const edges: [Point, Point][] = [];
    let previous: Point = [0, 0],
      start = previous;
    svgpath(flatten(data, 0.002))
      .abs()
      .iterate((segment) => {
        if (segment[0] === 'M' || segment[0] === 'L') {
          const point: Point = [segment[1], segment[2]];
          if (segment[0] === 'M') start = point;
          else edges.push([previous, point]);
          previous = point;
        } else if (segment[0] === 'Z') edges.push([previous, start]);
      });
    return edges;
  };
  const [a, b] = [segments(actual), segments(expected)];
  expect(a.length === 0).to.equal(b.length === 0);
  const length = (edges: [Point, Point][]) =>
    edges.reduce((sum, [[ax, ay], [bx, by]]) => sum + Math.hypot(bx - ax, by - ay), 0);
  expect(length(a)).to.be.closeTo(length(b), 0.01);
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    for (const [x, y] of from.flat()) {
      const distances = to.map(([[ax, ay], [bx, by]]) => {
        const [dx, dy] = [bx - ax, by - ay];
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - ax - t * dx, y - ay - t * dy);
      });
      expect(Math.min(...distances)).to.be.below(0.01);
    }
  }
}

function same(actual: PartDrawing, expected: PartDrawing): void {
  near(actual.outline, expected.outline);
  near(actual.engravedAreas, expected.engravedAreas);
  expect(actual.engravedLines).to.have.length(expected.engravedLines.length);
  actual.engravedLines.forEach((line, i) => near(line, expected.engravedLines[i]));
}

describe('basic SVG shapes in imported drawings', () => {
  it('reads circle and ellipse material as their equivalent paths', () => {
    same(read('<circle cx="10" cy="12" r="5" fill="#b3b3b3"/>'), read(path('M5 12A5 5 0 1 0 15 12A5 5 0 1 0 5 12Z')));
    same(
      read('<ellipse cx="30" cy="12" rx="8" ry="3" fill="#b3b3b3"/>'),
      read(path('M22 12A8 3 0 1 0 38 12A8 3 0 1 0 22 12Z')),
    );
  });

  it('reads circle and ellipse engraved fills and outlines', () => {
    const paint = 'fill="black" stroke="black"';
    same(
      read(`${material}<circle cx="10" cy="12" r="5" ${paint}/><ellipse cx="30" cy="12" rx="8" ry="3" ${paint}/>`),
      read(
        material +
          path('M5 12A5 5 0 1 0 15 12A5 5 0 1 0 5 12Z', paint) +
          path('M22 12A8 3 0 1 0 38 12A8 3 0 1 0 22 12Z', paint),
      ),
    );
  });

  it('keeps lines and polyline strokes open while closing polygon strokes', () => {
    const paint = 'fill="none" stroke="black"';
    const actual = read(`${material}<line x1="0" y1="0" x2="10" y2="0" stroke="black"/>
      <polyline points="0,10 10,10 10,20" ${paint}/><polygon points="20,10 30,10 30,20" ${paint}/>`);
    same(
      actual,
      read(material + path('M0 0L10 0', paint) + path('M0 10L10 10L10 20', paint) + path('M20 10L30 10L30 20Z', paint)),
    );
    expect(actual.engravedAreas).to.equal('');
  });

  it('closes an open polyline for its fill without adding a closing stroke', () => {
    const paint = 'fill="black" stroke="black"';
    same(
      read(`${material}<polyline points="0,0 10,0 10,10" ${paint}/>`),
      read(material + path('M0 0L10 0L10 10', paint)),
    );
  });

  it('uses one corner radius for both axes when the other is omitted', () => {
    const expected = 'M3 0H17A3 3 0 0 1 20 3V7A3 3 0 0 1 17 10H3A3 3 0 0 1 0 7V3A3 3 0 0 1 3 0Z';
    same(read('<rect width="20" height="10" rx="3" fill="#b3b3b3"/>'), read(path(expected)));
    same(read('<rect width="20" height="10" rx="auto" ry="3" fill="#b3b3b3"/>'), read(path(expected)));
  });

  it('infers missing or automatic ellipse radii from the other axis', () => {
    const expected = read(path('M-5 0A5 5 0 1 0 5 0A5 5 0 1 0 -5 0Z'));
    for (const radii of ['rx="5"', 'ry="5"', 'rx="auto" ry="5"', 'rx="5" ry="auto"']) {
      same(read(`<ellipse ${radii} fill="#b3b3b3"/>`), expected);
    }
  });

  it('transforms coloured primitive strokes before clipping and inherits group paint', () => {
    const definitions = '<clipPath id="crop"><rect x="5" y="2" width="20" height="20"/></clipPath>';
    const attributes =
      'transform="translate(3 4) scale(2 1)" clip-path="url(#crop)" fill="none" stroke="red" stroke-width="2"';
    same(
      read(`<g ${attributes}><ellipse cx="10" cy="10" rx="5" ry="3"/></g>`, definitions),
      read(`<g ${attributes}><path d="M5 10A5 3 0 1 0 15 10A5 3 0 1 0 5 10Z"/></g>`, definitions),
    );
  });

  it('uses a later primitive fill to cover earlier engraving', () => {
    const paint = 'fill="none" stroke="black"';
    same(
      read(`${material}${path('M0 0H20', paint)}<circle cx="10" r="5" fill="#b3b3b3"/>`),
      read(`${material}${path('M0 0H5M15 0H20', paint)}`),
    );
  });

  it('reads primitive clone targets with instance positions and paint', () => {
    const definitions = '<circle id="disk" r="5"/><line id="mark" x2="10"/>';
    same(
      read(
        '<use href="#disk" x="10" y="12" fill="#b3b3b3"/><use href="#mark" x="5" y="12" stroke="black"/>',
        definitions,
      ),
      read(path('M5 12A5 5 0 1 0 15 12A5 5 0 1 0 5 12Z') + path('M5 12L15 12', 'fill="none" stroke="black"')),
    );
  });

  it('ignores hidden, unpainted and zero-sized primitives', () => {
    same(
      read(`${material}<circle r="10" display="none"/><ellipse rx="10" ry="10" opacity="0"/>
      <polygon points="0,0 10,0 10,10" fill="none" stroke="none"/><circle r="0" fill="red"/>
      <ellipse rx="0" ry="5" fill="red"/><rect width="0" height="10" fill="red"/>`),
      read(material),
    );
  });

  it('keeps frame guides and unnamed Names clone sources out of imported artwork', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}"><g id="frame"><circle id="frame-mater" r="10"/>
      <circle r="100" fill="red"/></g><g id="names"><rect id="source" width="10" height="6" fill="#b3b3b3"/></g>
      <g id="throne"><use href="#source"/></g></svg>`);
    same(readPartDrawing(input, THRONE_LAYER, 10), read(path('M0 0H10V6H0Z')));
  });

  it('still reports unsupported clone targets in the Names group', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}"><defs><circle id="disk" r="5"/></defs>
      <circle id="frame-mater" r="10"/><g id="throne">${material}</g>
      <g id="names"><use href="#disk"><title>Sirius</title></use></g></svg>`);
    expect(() => readPartDrawing(input, THRONE_LAYER, 10)).to.throw(/unsupported element circle/);
  });
});
