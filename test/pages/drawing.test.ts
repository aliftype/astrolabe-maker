import { readFileSync } from 'node:fs';
import { flatten } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import { Astrolabe, type PartDrawing, type ReteDrawing } from '../../src/astrolabe.ts';
import { MATER_EDGE, PLATE_EDGE, THRONE_LAYER, readPartDrawing, readReteDrawing } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const throneSource = readFileSync(new URL('../fixtures/throne-drawing.svg', import.meta.url), 'utf8');
const reteSource = readFileSync(new URL('../fixtures/foliate-rete-drawing.svg', import.meta.url), 'utf8');
const astrolabe = new Astrolabe();

/** Transform the whole drawing without merging layers. */
function wrap(drawing: Document, transform: string): void {
  const root = drawing.documentElement;
  const group = drawing.createElementNS(root.namespaceURI, 'g');
  group.setAttribute('transform', transform);
  while (root.firstChild) group.appendChild(root.firstChild);
  root.appendChild(group);
}

function circle(drawing: Document, id = MATER_EDGE): Element {
  return [...drawing.getElementsByTagName('circle')].find((element) => element.getAttribute('id') === id)!;
}

/** Apply the translation and scale directly to the reference circle without changing its appearance. */
function transformCircle(element: Element): void {
  const [x, y, radius] = ['cx', 'cy', 'r'].map((name) => Number(element.getAttribute(name)));
  element.setAttribute('cx', String((x - 22) / 2));
  element.setAttribute('cy', String((y + 10) / 2));
  element.setAttribute('r', String(radius / 2));
  element.setAttribute('transform', 'translate(22 -10) scale(2)');
}

type Point = [number, number];

/** Flatten paths so the comparison tolerates rounding and different contour starting points. */
function geometry(data: string): { points: Point[]; segments: [Point, Point][] } {
  const points: Point[] = [];
  const segments: [Point, Point][] = [];
  let start: Point = [0, 0];
  let previous = start;
  svgpath(flatten(data, 0.002))
    .abs()
    .iterate((segment) => {
      if (segment[0] === 'M' || segment[0] === 'L') {
        const point: Point = [segment[1], segment[2]];
        if (segment[0] === 'M') start = point;
        else segments.push([previous, point]);
        points.push(point);
        previous = point;
      } else if (segment[0] === 'Z') {
        segments.push([previous, start]);
        previous = start;
      }
    });
  return { points, segments };
}

/** Compares both paths' boundaries and open lines to within a hundredth of a point. */
function expectPathNear(actual: string, expected: string, label: string): void {
  const [a, b] = [geometry(actual), geometry(expected)];
  expect(a.points.length === 0, `${label}: empty path`).to.equal(b.points.length === 0);
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const edges = to.segments.map(([[x0, y0], [x1, y1]]) => ({
      x0,
      y0,
      dx: x1 - x0,
      dy: y1 - y0,
      left: Math.min(x0, x1) - 0.01,
      right: Math.max(x0, x1) + 0.01,
      top: Math.min(y0, y1) - 0.01,
      bottom: Math.max(y0, y1) + 0.01,
    }));
    for (const [x, y] of from.points) {
      const isNear = edges.some(({ x0, y0, dx, dy, left, right, top, bottom }) => {
        if (x < left || x > right || y < top || y > bottom) return false;
        const lengthSquared = dx * dx + dy * dy;
        const share = lengthSquared ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / lengthSquared)) : 0;
        return (x - x0 - share * dx) ** 2 + (y - y0 - share * dy) ** 2 <= 0.01 ** 2;
      });
      if (!isNear) expect.fail(`${label}: no edge within 0.01 points of (${x}, ${y})`);
    }
  }
}

function expectDrawingNear(actual: PartDrawing, expected: PartDrawing): void {
  expectPathNear(actual.outline, expected.outline, 'outline');
  expectPathNear(actual.engravedAreas, expected.engravedAreas, 'engraved areas');
  expect(actual.engravedLines).to.have.length(expected.engravedLines.length);
  actual.engravedLines.forEach((line, i) => expectPathNear(line, expected.engravedLines[i], `engraved line ${i}`));
}

function expectReteNear(actual: ReteDrawing, expected: ReteDrawing): void {
  expectDrawingNear(actual, expected);
  expect(actual.shapes).to.have.length(expected.shapes.length);
  actual.shapes.forEach((shape, i) => expectPathNear(shape, expected.shapes[i], `shape ${i}`));
  expect([...actual.nameLines.keys()]).to.deep.equal([...expected.nameLines.keys()]);
  for (const [name, line] of actual.nameLines) expectPathNear(line, expected.nameLines.get(name)!, name);
}

describe('drawing reference circles', () => {
  it('keeps a throne and its engravings in place when the drawing is moved and scaled', () => {
    const expected = readPartDrawing(parseDrawing(throneSource), THRONE_LAYER, astrolabe.materRadius);
    expect(expected.engravedAreas).not.to.equal('');
    expect(expected.engravedLines).not.to.have.length(0);
    const drawing = parseDrawing(throneSource);
    drawing.documentElement.setAttribute('transform', 'translate(40 -30) scale(1.5)');
    wrap(drawing, 'translate(-12 8) scale(2)');
    transformCircle(circle(drawing));
    expectDrawingNear(readPartDrawing(drawing, THRONE_LAYER, astrolabe.materRadius), expected);
  });

  it('keeps the foliate rete shapes and star name paths aligned after nested moves and scales', () => {
    const expected = readReteDrawing(parseDrawing(reteSource), astrolabe.plateRadius);
    expect(expected.nameLines.size).to.be.above(0);
    const drawing = parseDrawing(reteSource);
    drawing.documentElement.setAttribute('transform', 'translate(30 -15)');
    wrap(drawing, 'translate(-20 10) scale(2)');
    transformCircle(circle(drawing, PLATE_EDGE));
    expectReteNear(readReteDrawing(drawing, astrolabe.plateRadius), expected);
  });

  it('preserves rotations and reflections of the drawing', () => {
    const baseline = readPartDrawing(parseDrawing(throneSource), THRONE_LAYER, astrolabe.materRadius);
    for (const transform of ['rotate(37)', 'rotate(90)', 'scale(-1 1)']) {
      const drawing = parseDrawing(throneSource);
      wrap(drawing, `translate(40 -30) scale(2) ${transform}`);
      const transformed = (data: string) => svgpath(data).transform(transform).toString();
      const expected: PartDrawing = {
        outline: transformed(baseline.outline),
        engravedAreas: transformed(baseline.engravedAreas),
        engravedLines: baseline.engravedLines.map(transformed),
      };
      expectDrawingNear(readPartDrawing(drawing, THRONE_LAYER, astrolabe.materRadius), expected);
    }
  });

  it('accepts a circular reference when its nonuniform transforms cancel', () => {
    const expected = readPartDrawing(parseDrawing(throneSource), THRONE_LAYER, astrolabe.materRadius);
    const drawing = parseDrawing(throneSource);
    const reference = circle(drawing);
    (reference.parentNode as Element).setAttribute('transform', 'scale(2 1)');
    reference.setAttribute('transform', 'scale(0.5 1)');
    expectDrawingNear(readPartDrawing(drawing, THRONE_LAYER, astrolabe.materRadius), expected);
  });

  it('rejects reference circles made elliptical, sheared or collapsed by a transform', () => {
    for (const transform of ['scale(2 1)', 'skewX(20)', 'scale(0)']) {
      const drawing = parseDrawing(throneSource);
      circle(drawing).setAttribute('transform', transform);
      expect(() => readPartDrawing(drawing, THRONE_LAYER, astrolabe.materRadius), transform).to.throw(/circle/);
    }
  });
});
