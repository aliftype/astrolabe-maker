import { readFileSync } from 'node:fs';
import { flatten } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import { Astrolabe, type PartDrawing, type ReteDrawing } from '../../src/astrolabe.ts';
import { FontFaceSet } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { drawEngravings } from '../../src/graphics/svg-tool-kit.ts';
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

/** Reads a part with a reference radius of ten points, so its coordinates need no conversion. */
function readStrokeExample(elements: string, rootAttributes = ''): PartDrawing {
  return readPartDrawing(
    parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg" ${rootAttributes}>
      <circle id="frame-mater" cx="0" cy="0" r="10"/>
      <g id="throne">${elements}</g>
    </svg>`),
    THRONE_LAYER,
    10,
  );
}

describe('drawing structural strokes', () => {
  it('preserves material stroke widths written in absolute units', () => {
    for (const width of ['4px', '3pt']) {
      const part = readStrokeExample(`<g style="stroke-width:${width}" transform="scale(1 2)">
        <path d="M0 3H10" fill="none" stroke="gray"/></g>`);
      expectPathNear(part.outline, 'M0 2H10V10H0Z', width);
    }
  });

  it('resolves inherited percentage widths in the viewport of the stroked path', () => {
    const path = '<path d="M2 3H12" stroke="gray" fill="none"/>';
    const drawing = (width: string) =>
      readStrokeExample(
        `<g stroke-width="${width}">
      <svg width="60" height="80" viewBox="0 0 30 40">${path}</svg></g>`,
        'viewBox="0 0 200 100"',
      );
    expect(drawing('10%')).to.deep.equal(drawing(String(5 / Math.SQRT2)));
  });

  it('skips zero-width engravings and material strokes while keeping the fill', () => {
    const fill = '<rect width="20" height="10" fill="gray"/>';
    const invisible = '<path d="M0 5H20" fill="none" stroke="black" stroke-width="0px"/>';
    const filled = '<rect width="20" height="10" fill="gray" stroke="red" stroke-width="0%" stroke-linecap="round"/>';
    expect(readStrokeExample(filled + invisible)).to.deep.equal(readStrokeExample(fill));
  });

  it('reports an unsupported width on a visible material stroke', () => {
    expect(() => readStrokeExample('<path d="M2 3H12" stroke="gray" fill="none" stroke-width="1em"/>')).to.throw(
      /stroke.width/i,
    );
  });

  it('scales horizontal and vertical stroke widths by their respective dimensions', () => {
    const part = readStrokeExample(`<g transform="scale(2 1)">
      <path d="M0 0H10" fill="none" stroke="#b3b3b3" stroke-width="2"/>
      <path d="M15 0V10" fill="none" stroke="#b3b3b3" stroke-width="2"/>
    </g>`);
    // Horizontal strokes remain two points high. Vertical strokes widen to four points.
    expectPathNear(part.outline, 'M0 -1H20V1H0ZM28 0H32V10H28Z', 'scaled strokes');
  });

  it('shears the butt ends along with the sides of a structural stroke', () => {
    const part = readStrokeExample(
      '<path d="M0 0H10" transform="matrix(1 0 0.75 1 0 0)" fill="none" stroke="#b3b3b3" stroke-width="2"/>',
    );
    expectPathNear(part.outline, 'M-0.75 -1L9.25 -1L10.75 1L0.75 1Z', 'sheared stroke');
  });

  it('preserves stroke geometry through nested rotation, scaling and reflection', () => {
    for (const [transform, expected] of [
      ['rotate(90) scale(-2 1)', 'M6 -23H8V-3H6Z'],
      ['rotate(90) scale(-2 -2)', 'M5 -23H9V-3H5Z'],
      ['scale(-1 1)', 'M-3 -4H7V-2H-3Z'],
    ]) {
      const part = readStrokeExample(`<g transform="translate(7 -3)">
        <g transform="${transform}"><path d="M0 0H10" fill="none" stroke="#b3b3b3" stroke-width="2"/></g>
      </g>`);
      expectPathNear(part.outline, expected, transform);
    }
  });

  it('stretches a stroked rectangle and its inner opening without changing its miter corners', () => {
    const part = readStrokeExample(
      '<rect x="0" y="0" width="10" height="6" transform="scale(2 1)" fill="none" stroke="#b3b3b3" stroke-width="2"/>',
    );
    expectPathNear(part.outline, 'M-2 -1H22V7H-2ZM2 1V5H18V1Z', 'rectangle frame');
  });

  it('covers earlier engraved lines and areas with the transformed structural stroke', () => {
    const part = readStrokeExample(`
      <path d="M-5 -5H25V15H-5Z" fill="#b3b3b3"/>
      <path d="M-4 0H24" fill="none" stroke="#000000" stroke-width="2"/>
      <path d="M-4 -0.5H24V0.5H-4Z" fill="#000000"/>
      <path d="M5 -4V4" transform="scale(2 1)" fill="none" stroke="#b3b3b3" stroke-width="2"/>
    `);
    expectPathNear(part.engravedLines.join(' '), 'M-4 0H8M12 0H24', 'visible engraved line');
    expectPathNear(part.engravedAreas, 'M-4 -0.5H8V0.5H-4ZM12 -0.5H24V0.5H12Z', 'visible engraved areas');
  });

  it('keeps black engravings as transformed centre lines drawn at the page line width', () => {
    for (const width of [0.1, 4]) {
      const part = readStrokeExample(`
        <path d="M-5 -5H25V15H-5Z" fill="#b3b3b3"/>
        <path d="M0 0H10" transform="translate(3 4) scale(2 1)" fill="none" stroke="#000000" stroke-width="${width}"/>
      `);
      expect(part.engravedLines).to.have.length(1);
      expect(part.engravedAreas).to.equal('');
      expectPathNear(part.engravedLines[0], 'M3 4H23', 'engraved centre line');
      const ctx = new GraphicsContext(new FontFaceSet([]));
      ctx.lineWidth = 0.1;
      drawEngravings(ctx, part);
      expect([...ctx.toSVG().matchAll(/stroke-width="([^"]*)"/g)].map((match) => match[1])).to.deep.equal(['0.1']);
    }
  });
});

describe('drawing paint styles', () => {
  const leaf = '<path d="M0 0Q3 0 6 4Q2 4 0 0Z"';
  const engravedLeaf = leaf + ' fill="black" stroke="gray" stroke-width="4"/>';
  const fill = leaf + ' fill="black"/>';
  const stroke = leaf + ' fill="none" stroke="gray" stroke-width="4"/>';

  it('paints an engraved fill over its material stroke when the group requests stroke first', () => {
    const strokeFirst = readStrokeExample(stroke + fill);
    const fillFirst = readStrokeExample(fill + stroke);
    expect(strokeFirst.engravedAreas).not.to.equal(fillFirst.engravedAreas);
    expect(readStrokeExample(engravedLeaf)).to.deep.equal(fillFirst);
    for (const order of ['stroke', 'stroke fill', 'markers stroke fill']) {
      expect(readStrokeExample(`<g paint-order="${order}">${engravedLeaf}</g>`)).to.deep.equal(strokeFirst);
    }
    expect(
      readStrokeExample(`<g paint-order="stroke"><g style="paint-order:normal">${engravedLeaf}</g></g>`),
    ).to.deep.equal(fillFirst);
  });

  it('ignores invalid paint orders when resolving inline and inherited styles', () => {
    const invalid = '<g paint-order="unknown" style="paint-order:fill fill !important">';
    expect(readStrokeExample(`<g paint-order="stroke">${invalid}${engravedLeaf}</g></g>`)).to.deep.equal(
      readStrokeExample(stroke + fill),
    );
    expect(readStrokeExample(`<g style="paint-order:stroke;paint-order:unknown">${engravedLeaf}</g>`)).to.deep.equal(
      readStrokeExample(stroke + fill),
    );
  });

  it('reads the same foliate rete when its paint styles are moved to enclosing groups', () => {
    const expected = readReteDrawing(parseDrawing(reteSource), astrolabe.plateRadius);
    const drawing = parseDrawing(reteSource);
    const layer = drawing.getElementById('rete')!;
    const properties = new Set([
      'fill',
      'fill-rule',
      'stroke',
      'stroke-width',
      'stroke-linecap',
      'stroke-linejoin',
      'stroke-miterlimit',
    ]);
    for (const element of [...layer.getElementsByTagName('*')]) {
      if (element.localName !== 'path' && element.localName !== 'rect') continue;
      const declarations = (element.getAttribute('style') ?? '').split(';');
      const isPaint = (declaration: string) => properties.has(declaration.split(':')[0].trim());
      const group = drawing.createElementNS(element.namespaceURI, 'g');
      group.setAttribute('style', declarations.filter(isPaint).join(';'));
      element.setAttribute('style', declarations.filter((declaration) => !isPaint(declaration)).join(';'));
      element.parentNode!.insertBefore(group, element);
      group.appendChild(element);
    }
    expectReteNear(readReteDrawing(drawing, astrolabe.plateRadius), expected);
  });

  it('inherits nested paint styles while allowing local attributes and styles to override them', () => {
    const part = readStrokeExample(
      `<g stroke-width="2">
      <g stroke-width="4">
        <path d="M0 0H10"/>
        <path d="M0 8H10" stroke-width="1" style="stroke-width:2"/>
        <path d="M20 -2H30V2H20Z" fill="#b3b3b3" stroke="none"/>
        <path d="M21 0H29" stroke="#b3b3b3" style="stroke:black"/>
      </g>
    </g>`,
      'fill="none" stroke="#b3b3b3"',
    );
    expectPathNear(part.outline, 'M0 -2H10V2H0ZM0 7H10V9H0ZM20 -2H30V2H20Z', 'inherited strokes');
    expect(part.engravedLines).to.have.length(1);
    expectPathNear(part.engravedLines[0], 'M21 0H29', 'local black stroke');
    expect(part.engravedAreas).to.equal('');
  });

  it('resolves inherit and unset from the parent and initial from SVG defaults', () => {
    const elements = `<g fill="none" stroke="#b3b3b3" stroke-width="4">
      <path d="M0 0H10" fill="inherit" stroke="unset" stroke-width="initial"/>
      <path d="M0 4H10" style="fill:unset;stroke:inherit;stroke-width:inherit"/>
      <path d="M20 -2H30V2H20Z" fill="#b3b3b3" stroke="initial"/>
      <path d="M22 -1H24V1H22Z" fill="initial" stroke="initial"/>
    </g>`;
    for (const source of [elements, elements.replace(/\b(inherit|unset|initial)\b/g, (value) => value.toUpperCase())]) {
      const part = readStrokeExample(source);
      expectPathNear(part.outline, 'M0 -0.5H10V0.5H0ZM0 2H10V6H0ZM20 -2H30V2H20Z', 'reset strokes');
      expectPathNear(part.engravedAreas, 'M22 -1H24V1H22Z', 'initial black fill');
      expect(part.engravedLines).to.have.length(0);
    }
  });

  it('uses the default black fill and no stroke, and inherits the even-odd fill rule', () => {
    const part = readStrokeExample(`
      <g fill="#b3b3b3" fill-rule="evenodd"><path d="M0 0H20V20H0ZM5 5H15V15H5Z"/></g>
      <path d="M1 1H3V3H1Z"/>
    `);
    expectPathNear(part.outline, 'M0 0H20V20H0ZM5 5V15H15V5Z', 'inherited fill rule');
    expectPathNear(part.engravedAreas, 'M1 1H3V3H1Z', 'default black fill');
    expect(part.engravedLines).to.have.length(0);
  });

  it('checks inherited stroke ends and joins, and accepts local resets to their defaults', () => {
    for (const property of ['stroke-linecap', 'stroke-linejoin']) {
      const elements = `<g fill="none" stroke="#b3b3b3" ${property}="round">
        <path id="stem" d="M0 0H10"/>
      </g>`;
      expect(() => readStrokeExample(elements), property).to.throw(/stroke of stem/);
      const reset = readStrokeExample(elements.replace('id="stem"', `id="stem" ${property}="initial"`));
      expectPathNear(reset.outline, 'M0 -0.5H10V0.5H0Z', property);
    }
  });
});

describe('drawing visibility', () => {
  it('omits hidden artwork without letting it cover earlier engravings', () => {
    for (const style of [
      'display:none',
      'visibility:hidden',
      'visibility:collapse',
      'opacity:0',
      'opacity:0%',
      'opacity:-0.5',
      'fill-opacity:0;stroke-opacity:0',
    ]) {
      const part = readStrokeExample(`
        <rect x="-5" y="-5" width="30" height="20" fill="#b3b3b3"/>
        <path d="M0 0H20" fill="none" stroke="black"/>
        <path d="M0 2H20V3H0Z" fill="black"/>
        <g style="${style}">
          <rect x="8" y="-2" width="4" height="6" fill="#b3b3b3"/>
          <rect x="30" y="0" width="5" height="5" fill="#b3b3b3"/>
          <path d="M0 8H20" fill="none" stroke="black"/>
          <path d="M0 10H20V11H0Z" fill="black"/>
        </g>
      `);
      expectPathNear(part.outline, 'M-5 -5H25V15H-5Z', `${style}: outline`);
      expectPathNear(part.engravedAreas, 'M0 2H20V3H0Z', `${style}: engraved areas`);
      expect(part.engravedLines, style).to.have.length(1);
      expectPathNear(part.engravedLines[0], 'M0 0H20', `${style}: engraved line`);
    }
  });

  it('allows visibility overrides unless an ancestor has display:none or zero opacity', () => {
    for (const visibility of ['visible', 'initial']) {
      const part = readStrokeExample(`
        <rect x="0" y="0" width="10" height="10" fill="#b3b3b3"/>
        <g display="none"><rect x="20" y="0" width="10" height="10" fill="#b3b3b3" display="inline"/></g>
        <g opacity="0"><rect x="30" y="0" width="10" height="10" fill="#b3b3b3" opacity="1"/></g>
        <g visibility="hidden">
          <rect x="40" y="0" width="10" height="10" fill="#b3b3b3" visibility="${visibility}"/>
          <rect x="60" y="0" width="10" height="10" fill="#b3b3b3" visibility="unset"/>
        </g>
      `);
      expectPathNear(part.outline, 'M0 0H10V10H0ZM40 0H50V10H40Z', visibility);
    }
  });

  it('controls fill and stroke opacity independently and permits inherited opacity overrides', () => {
    const part = readStrokeExample(`
      <rect x="-5" y="-5" width="30" height="20" fill="#b3b3b3"/>
      <path d="M0 0H2V2H0Z" fill="black" stroke="black" fill-opacity="0"/>
      <path d="M4 0H6V2H4Z" fill="black" stroke="black" stroke-opacity="0%"/>
      <g fill-opacity="0" stroke-opacity="0">
        <path d="M8 0H10V2H8Z" fill="black"/>
        <path d="M12 0H14" fill="none" stroke="black"/>
        <path d="M16 0H18V2H16Z" fill="black" fill-opacity="initial"/>
        <path d="M20 0H22" fill="none" stroke="black" stroke-opacity="1"/>
      </g>
    `);
    expectPathNear(part.outline, 'M-5 -5H25V15H-5Z', 'material');
    expectPathNear(part.engravedAreas, 'M4 0H6V2H4ZM16 0H18V2H16Z', 'visible black fills');
    expect(part.engravedLines).to.have.length(2);
    expectPathNear(part.engravedLines[0], 'M0 0H2V2H0Z', 'stroke with an invisible fill');
    expectPathNear(part.engravedLines[1], 'M20 0H22', 'stroke overriding inherited zero opacity');
  });

  it('honours inline declaration order and priority for visibility', () => {
    for (const [style, visible] of [
      ['display:none;display:inline', true],
      ['display:inline;display:none', false],
      ['display:none !important;display:inline', false],
      ['display:none;DISPLAY:inline !important', true],
      ['display:none !important;display:inline !important', true],
      ['display:inline;OPACITY:0 !important;opacity:1', false],
      ['display:inline;opacity:1 !important;opacity:0', true],
    ] as const) {
      const part = readStrokeExample(`
        <rect x="0" y="0" width="10" height="10" fill="#b3b3b3"/>
        <rect x="20" y="0" width="10" height="10" fill="#b3b3b3" display="none" style="${style}"/>
      `);
      const expected = 'M0 0H10V10H0Z' + (visible ? 'M20 0H30V10H20Z' : '');
      expectPathNear(part.outline, expected, style);
    }
  });

  it('omits hidden rounded rectangles and strokes with unsupported ends or joins', () => {
    for (const style of ['display:none', 'visibility:hidden', 'opacity:0']) {
      const part = readStrokeExample(`
        <rect x="0" y="0" width="10" height="10" fill="#b3b3b3"/>
        <g style="${style}">
          <rect x="20" y="0" width="10" height="10" rx="2" fill="#b3b3b3"/>
          <path d="M0 20H10" fill="none" stroke="#b3b3b3" stroke-linecap="round"/>
          <path d="M0 30H10V40" fill="none" stroke="black" stroke-linejoin="round"/>
        </g>
        <rect x="30" y="0" width="10" height="10" rx="2" fill="#b3b3b3" fill-opacity="0"/>
        <path d="M0 50H10" fill="none" stroke="black" stroke-opacity="0" stroke-linecap="round"/>
      `);
      expectPathNear(part.outline, 'M0 0H10V10H0Z', style);
      expect(part.engravedAreas).to.equal('');
      expect(part.engravedLines).to.have.length(0);
    }
  });

  it('retains hidden reference circles and star name guides inside hidden enclosing groups', () => {
    const expected = readReteDrawing(parseDrawing(reteSource), astrolabe.plateRadius);
    expect(expected.nameLines.size).to.be.above(0);
    for (const style of ['display:none', 'visibility:hidden', 'opacity:0%']) {
      const drawing = parseDrawing(reteSource);
      for (const layer of [...drawing.getElementsByTagName('g')]) {
        const id = layer.getAttribute('id');
        if (id !== 'frame' && id !== 'names') continue;
        const group = drawing.createElementNS(layer.namespaceURI, 'g');
        group.setAttribute('style', style);
        layer.setAttribute('style', style);
        for (const element of [...layer.getElementsByTagName('*')]) element.setAttribute('style', style);
        layer.parentNode!.insertBefore(group, layer);
        group.appendChild(layer);
      }
      // These are geometric guides, so hiding their paint must not alter any imported coordinates or names.
      expect(readReteDrawing(drawing, astrolabe.plateRadius), style).to.deep.equal(expected);
    }
  });
});

/** Check both position and length to catch lines crossing a dash gap. */
function expectDashPathNear(actual: string, expected: string, label: string): void {
  expectPathNear(actual, expected, label);
  const length = (data: string) =>
    geometry(data).segments.reduce((sum, [[x0, y0], [x1, y1]]) => sum + Math.hypot(x1 - x0, y1 - y0), 0);
  expect(length(actual), `${label}: total length`).to.be.closeTo(length(expected), 0.01);
}

/** Supplies material beneath engravings without covering them. */
function readDashExample(elements: string, rootAttributes = ''): PartDrawing {
  return readStrokeExample(`<rect x="-10" y="-10" width="80" height="40" fill="gray"/>${elements}`, rootAttributes);
}

describe('dashed strokes in imported drawings', () => {
  it('places engraving dashes before stretching the drawing', () => {
    const part = readDashExample(`<g transform="scale(2 1)" stroke-dasharray="3, 2" stroke-dashoffset="1">
      <path d="M0 0H16" fill="none" stroke="black"/>
    </g>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M0 0H4M8 0H14M18 0H24M28 0H32', 'stretched dashes');
  });

  it('outlines each material dash before stretching its width and ends', () => {
    const part = readStrokeExample(`<path d="M0 0H12" transform="scale(2 1)" fill="none"
      stroke="gray" stroke-width="2" stroke-dasharray="3 2"/>`);
    expectDashPathNear(part.outline, 'M0 -1H6V1H0ZM10 -1H16V1H10ZM20 -1H24V1H20Z', 'material dashes');
  });

  it('inherits inline patterns through use elements and allows a clone to disable them', () => {
    const part = readDashExample(`
      <defs><path id="dash-line" d="M0 0H10" fill="none"/></defs>
      <g stroke="black" style="stroke-dasharray:2,3;stroke-dashoffset:1">
        <use href="#dash-line" x="10"/>
        <use href="#dash-line" y="10" stroke-dasharray="none"/>
      </g>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M10 0H11M14 0H16M19 0H20M0 10H10', 'cloned dashes');
  });

  it('resolves inherited percentage dashes and offsets in the stroked path’s own viewport', () => {
    // The inner viewBox has a normalized diagonal of 10, so 20% is 2 and -10% is -1.
    const part = readDashExample(
      `<g fill="none" stroke="black" stroke-dasharray="20% 1px" stroke-dashoffset="-10%">
      <svg width="28" height="4" viewBox="0 0 14 2"><path d="M0 1H14"/></svg>
    </g>`,
      'viewBox="0 0 200 100"',
    );
    expectDashPathNear(part.engravedLines.join(' '), 'M2 2H6M8 2H12M14 2H18M20 2H24M26 2H28', 'viewport dashes');
  });

  it('resolves a percentage offset on a material stroke with absolute dash lengths', () => {
    const part = readStrokeExample(
      `<path d="M0 0H12" fill="none" stroke="gray" stroke-width="2"
      stroke-dasharray="2 3" stroke-dashoffset="10%"/>`,
      'viewBox="0 0 14 2"',
    );
    expectPathNear(part.outline, 'M0 -1H1V1H0Z M4 -1H6V1H4Z M9 -1H11V1H9Z', 'material dash offset');
  });

  it.each([
    ['1', 'M0 0H1M4 0H6M9 0H11'],
    ['-1', 'M1 0H3M6 0H8M11 0H12'],
  ])('applies offset %s from the start of each subpath', (offset, expected) => {
    const part = readDashExample(`<path d="M0 0H12M0 5H12" fill="none" stroke="black"
      stroke-dasharray="2 3" stroke-dashoffset="${offset}"/>`);
    const second = svgpath(expected).translate(0, 5).toString();
    expectDashPathNear(part.engravedLines.join(' '), `${expected} ${second}`, 'dash offset');
  });

  it('repeats odd patterns with alternating dashes and gaps', () => {
    const part = readDashExample('<path d="M0 0H20" fill="none" stroke="black" stroke-dasharray="2 3 4"/>');
    expectDashPathNear(part.engravedLines.join(' '), 'M0 0H2M5 0H9M11 0H14M18 0H20', 'odd pattern');
  });

  it('rejects patterns that would produce excessive geometry', () => {
    expect(() =>
      readDashExample('<path d="M0 0H20" fill="none" stroke="black" stroke-dasharray="0.0001 0.0001"/>'),
    ).to.throw(/dash pattern produces too many/);
  });

  it.each(['none', '0', '0 0 0', 'initial'])('uses a solid stroke for %s and ignores its unused offset', (pattern) => {
    const part = readDashExample(`<g stroke-dasharray="2 3"><path d="M0 0H20" fill="none" stroke="black"
        stroke-dasharray="${pattern}" stroke-dashoffset="10%" pathLength="100"/></g>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M0 0H20', 'solid stroke');
  });

  it.each([
    ['0 4', ''],
    ['4 0', 'M0 0H20'],
    ['2 0 0 3', 'M0 0H2M5 0H7M10 0H12M15 0H17'],
  ])('supports zero entries in %s without adding butt-cap dots', (pattern, expected) => {
    const part = readDashExample(`<path d="M0 0H20" fill="none" stroke="black" stroke-dasharray="${pattern}"/>`);
    expectDashPathNear(part.engravedLines.join(' '), expected, 'zero entries');
  });

  it('preserves a filled shape when its outline is dashed', () => {
    const part = readStrokeExample('<path d="M0 0H8V4H0Z" fill="gray" stroke="black" stroke-dasharray="3 3"/>');
    expectDashPathNear(part.outline, 'M0 0H8V4H0Z', 'filled shape');
    expectDashPathNear(part.engravedLines.join(' '), 'M0 0H3M6 0H8V1M8 4H5M2 4H0V3', 'dashed border');
  });

  it('clips positioned dashes and lets later shapes cover only their painted parts', () => {
    const part = readDashExample(`
      <defs><clipPath id="dash-clip"><rect x="3" y="-1" width="11" height="2"/></clipPath></defs>
      <path d="M0 0H20" fill="none" stroke="black" stroke-dasharray="2 3" clip-path="url(#dash-clip)"/>
      <rect x="6" y="-1" width="5" height="2" fill="gray"/>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M5 0H6M11 0H12', 'clipped and covered dashes');
  });

  it('leaves earlier engraving visible through gaps in later material strokes', () => {
    const part = readDashExample(`
      <path d="M0 0H20" fill="none" stroke="black"/>
      <path d="M0 0H20" fill="none" stroke="gray" stroke-width="2" stroke-dasharray="2 3"/>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M2 0H5M7 0H10M12 0H15M17 0H20', 'engraving through gaps');
  });

  it('ignores dash declarations on hidden shapes and shapes with no visible stroke', () => {
    const part = readDashExample(`
      <g stroke-dasharray="not-a-pattern" stroke-dashoffset="not-an-offset">
        <path d="M0 0H20" fill="none" stroke="black" display="none"/>
        <path d="M0 0H20" fill="none" stroke="black" visibility="hidden"/>
        <path d="M0 0H20" fill="none" stroke="black" stroke-opacity="0"/>
        <path d="M0 0H20" fill="none" stroke="none"/>
        <path d="M0 0H2V2H0Z" fill="black" stroke="none"/>
      </g>`);
    expect(part.engravedLines).to.have.length(0);
    expectDashPathNear(part.engravedAreas, 'M0 0H2V2H0Z', 'fill without stroke');
  });

  it.each(['2 -3', 'NaN 3', 'Infinity 3', '2oops 3', '1e308 1e308', '1e308', '1e308in 1'])(
    'rejects invalid pattern %s before passing it to the geometry library',
    (pattern) => {
      expect(() =>
        readDashExample(`<path d="M0 0H20" fill="none" stroke="black" stroke-dasharray="${pattern}"/>`),
      ).to.throw(/dash/i);
    },
  );

  it.each([
    ['96px 48px', '48px'],
    ['72pt 36pt', '36pt'],
    ['6pc 3pc', '3pc'],
    ['1in 0.5in', '0.5in'],
    ['2.54cm 1.27cm', '1.27cm'],
    ['25.4mm 12.7mm', '12.7mm'],
    ['101.6q 50.8q', '50.8q'],
  ])('converts absolute lengths in %s into SVG user units', (pattern, offset) => {
    const part = readDashExample(`<path d="M0 0H300" fill="none" stroke="black"
      stroke-dasharray="${pattern}" stroke-dashoffset="${offset}"/>`);
    expectDashPathNear(part.engravedLines.join(' '), 'M0 0H48M96 0H192M240 0H300', 'absolute lengths');
  });

  it.each(['stroke-dasharray="10% 5%"', 'stroke-dasharray="2 3" stroke-dashoffset="10%"'])(
    'requires a known viewport for %s',
    (attributes) => {
      expect(() => readDashExample(`<path d="M0 0H20" fill="none" stroke="black" ${attributes}/>`)).to.throw(
        /viewport/i,
      );
    },
  );

  it.each([
    'stroke-dasharray="2em 1em"',
    'stroke-dasharray="2 3" stroke-dashoffset="Infinity"',
    'stroke-dasharray="2 3" pathLength="100"',
  ])('rejects unsupported or invalid dash measurements in %s', (attributes) => {
    expect(() => readDashExample(`<path d="M0 0H20" fill="none" stroke="black" ${attributes}/>`)).to.throw(
      /dash|pathLength/i,
    );
  });
});

describe('nested SVG viewports in imported drawings', () => {
  it('positions a nested SVG without scaling shapes when it has no viewBox', () => {
    const part = readStrokeExample(`<svg x="10" y="20" width="30" height="40">
      <rect width="8" height="6" fill="gray"/><path d="M0 3H8" fill="none" stroke="black"/>
    </svg>`);
    expectDashPathNear(part.outline, 'M10 20H18V26H10Z', 'translated material');
    expectDashPathNear(part.engravedLines.join(' '), 'M10 23H18', 'translated engraving');
  });

  it.each([
    ['', 110],
    ['xMinYMin meet', 100],
    ['xMidYMid meet', 110],
    ['xMaxYMax meet', 120],
  ])('fits a nonzero-origin viewBox with alignment %s', (alignment, x) => {
    const attribute = alignment ? `preserveAspectRatio="${alignment}"` : '';
    const part = readStrokeExample(`<svg x="100" y="200" width="40" height="20" viewBox="10 20 10 10" ${attribute}>
      <rect x="10" y="20" width="10" height="10" fill="gray"/>
    </svg>`);
    expectDashPathNear(part.outline, `M${x} 200h20v20h-20Z`, 'aligned material');
  });

  it.each([
    ['xMinYMin', 200],
    ['xMidYMid', 210],
    ['xMaxYMax', 220],
  ])('aligns spare vertical space with %s', (alignment, y) => {
    const part = readStrokeExample(`<svg x="100" y="200" width="20" height="40" viewBox="0 0 10 10"
      preserveAspectRatio="${alignment}"><rect width="10" height="10" fill="gray"/></svg>`);
    expectDashPathNear(part.outline, `M100 ${y}h20v20h-20Z`, 'vertical alignment');
  });

  it('clips a slice-fitted viewBox to the viewport, including engraved lines', () => {
    const part = readStrokeExample(`<svg x="100" y="200" width="40" height="20" viewBox="0 0 10 10"
      preserveAspectRatio="xMidYMid slice"><rect width="10" height="10" fill="gray"/>
      <path d="M0 0L10 10" fill="none" stroke="black"/></svg>`);
    expectDashPathNear(part.outline, 'M100 200H140V220H100Z', 'slice viewport');
    expectDashPathNear(part.engravedLines.join(' '), 'M110 200L130 220', 'slice engraving');
  });

  it('stretches each axis independently for preserveAspectRatio none', () => {
    const part = readStrokeExample(`<svg x="100" y="200" width="40" height="20" viewBox="10 20 10 10"
      preserveAspectRatio="none"><rect x="10" y="20" width="10" height="10" fill="gray"/>
      <path d="M10 20L20 30" fill="none" stroke="black"/></svg>`);
    expectDashPathNear(part.outline, 'M100 200H140V220H100Z', 'stretched viewport');
    expectDashPathNear(part.engravedLines.join(' '), 'M100 200L140 220', 'stretched engraving');
  });

  it.each([
    ['', 'M5 7H15V17H5Z', 'M5 12H15'],
    ['overflow="hidden"', 'M5 7H15V17H5Z', 'M5 12H15'],
    ['overflow="visible"', 'M0 2H20V22H0Z', 'M0 12H20'],
    ['style="overflow:visible"', 'M0 2H20V22H0Z', 'M0 12H20'],
    ['overflow="auto"', 'M0 2H20V22H0Z', 'M0 12H20'],
  ])('applies viewport overflow for %s', (attributes, outline, line) => {
    const part = readStrokeExample(`<svg x="5" y="7" width="10" height="10" ${attributes}>
      <rect x="-5" y="-5" width="20" height="20" fill="gray"/>
      <path d="M-5 5H15" fill="none" stroke="black"/></svg>`);
    expectDashPathNear(part.outline, outline, 'overflow material');
    expectDashPathNear(part.engravedLines.join(' '), line, 'overflow engraving');
  });

  it('transforms the viewport clip along with the nested SVG', () => {
    const part = readStrokeExample(`<svg x="5" y="7" width="10" height="10" transform="translate(30 40) rotate(90)">
      <rect x="-5" y="-5" width="20" height="20" fill="gray"/>
      <path d="M-5 5H15" fill="none" stroke="black"/></svg>`);
    expectDashPathNear(part.outline, 'M13 45H23V55H13Z', 'transformed viewport');
    expectDashPathNear(part.engravedLines.join(' '), 'M18 45V55', 'transformed clipping');
  });

  it('resolves percentage positions and dimensions against the nearest ancestor viewBox', () => {
    const part = readStrokeExample(
      `<svg x="10%" y="20%" width="50%" height="50%" viewBox="0 0 10 5">
      <svg x="10%" y="20%" width="50%" height="40%" viewBox="0 0 10 4" preserveAspectRatio="none">
        <rect width="10" height="4" fill="gray"/><path d="M0 2H10" fill="none" stroke="black"/>
      </svg></svg>`,
      'width="1000" height="500" viewBox="0 0 200 100"',
    );
    expectDashPathNear(part.outline, 'M30 30H80V50H30Z', 'percentage dimensions');
    expectDashPathNear(part.engravedLines.join(' '), 'M30 40H80', 'percentage engraving');
  });

  it.each(['', 'width="auto" height="auto"'])(
    'defaults omitted or auto dimensions to the parent viewport: %s',
    (size) => {
      const part = readStrokeExample(
        `<svg x="10" y="20" ${size} viewBox="0 0 20 10">
      <rect x="1" y="1" width="2" height="2" fill="gray"/></svg>`,
        'viewBox="0 0 200 100"',
      );
      expectDashPathNear(part.outline, 'M20 30H40V50H20Z', 'default viewport size');
    },
  );

  it('uses the root physical dimensions for percentages when the root has no viewBox', () => {
    const part = readStrokeExample(
      `<svg x="50%" y="25%" width="50%" height="50%" viewBox="0 0 2 1">
      <rect width="2" height="1" fill="gray"/></svg>`,
      'width="2in" height="1in"',
    );
    expectDashPathNear(part.outline, 'M96 24H192V72H96Z', 'physical root dimensions');
  });

  it('resolves viewports inside cloned groups in each instance’s current viewport', () => {
    const part = readStrokeExample(
      `<defs><g id="tile"><svg x="10%" y="20%" width="50%" height="50%"
      viewBox="0 0 10 5" preserveAspectRatio="none"><rect width="10" height="5" fill="gray"/></svg></g></defs>
      <use href="#tile" x="1" y="1"/>
      <svg x="100" width="200" height="100" viewBox="0 0 20 10"><use href="#tile"/></svg>`,
      'viewBox="0 0 100 80"',
    );
    expectDashPathNear(part.outline, 'M11 17H61V57H11Z M120 20H220V70H120Z', 'cloned viewports');
  });

  it('transforms reference and hidden name guides without cropping them to the viewport', () => {
    const input = parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg">
      <svg x="50" y="30" width="40" height="40" viewBox="0 0 20 20">
        <g display="none"><circle id="frame-rim-outer" cx="5" cy="5" r="5"/></g>
        <g id="rete"><rect width="20" height="20" fill="gray"/></g>
        <g id="names" display="none"><path id="name-line-Sirius" d="M0 30H20"/></g>
      </svg></svg>`);
    const part = readReteDrawing(input, 10);
    expectDashPathNear(part.outline, 'M-10 -10H30V30H-10Z', 'normalised viewport');
    expectDashPathNear(part.nameLines.get('Sirius')!, 'M-10 50H30', 'uncropped name guide');
  });

  it.each(['width="0" height="10"', 'width="10" height="0"', 'width="10" height="10" viewBox="0 0 0 10"'])(
    'does not render a viewport with zero dimensions: %s',
    (size) => {
      const part = readStrokeExample(`<rect width="10" height="10" fill="gray"/>
        <svg ${size}><rect x="20" width="10" height="10" fill="gray"/></svg>`);
      expectDashPathNear(part.outline, 'M0 0H10V10H0Z', 'zero viewport');
    },
  );
});

describe('nested viewport resolution', () => {
  it.each([
    ['width="100"', 'x="10%" y="7" width="5" height="6"', 'M10 7H15V13H10Z'],
    ['height="100"', 'x="7" y="10%" width="6" height="5"', 'M7 10H13V15H7Z'],
  ])('resolves a percentage using only the root dimension it needs: %s', (root, size, expected) => {
    const part = readStrokeExample(
      `<svg ${size} viewBox="0 0 1 1" preserveAspectRatio="none">
      <rect width="1" height="1" fill="gray"/></svg>`,
      root,
    );
    expectDashPathNear(part.outline, expected, 'one known root dimension');
  });

  it('intersects an explicit clip in viewBox coordinates with viewport and ancestor clips', () => {
    const part = readStrokeExample(`<defs>
      <clipPath id="inside"><rect width="5" height="10"/></clipPath>
      <clipPath id="outside"><rect x="25" width="20" height="50"/></clipPath>
      </defs><g clip-path="url(#outside)">
      <svg x="10" y="20" width="40" height="20" viewBox="0 0 10 10" clip-path="url(#inside)">
        <rect width="10" height="10" fill="gray"/><path d="M-10 5H20" fill="none" stroke="black"/>
      </svg></g>`);
    expectDashPathNear(part.outline, 'M25 20H30V40H25Z', 'combined viewport clips');
    expectDashPathNear(part.engravedLines.join(' '), 'M25 30H30', 'combined engraving clips');
  });

  it('does not resolve unusable viewport dimensions in hidden artwork or unused guide groups', () => {
    const hidden = ['display="none"', 'opacity="0"', 'visibility="hidden"']
      .map(
        (attribute) =>
          `<g ${attribute}><svg width="2em" height="3em"><rect width="10" height="10" fill="gray"/></svg></g>`,
      )
      .join('');
    const input = parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg">
      <circle id="frame-mater" r="10"/><g id="throne"><rect width="10" height="10" fill="gray"/>${hidden}</g>
      <g id="guide"><svg width="2em" height="3em"><rect width="10" height="10" fill="gray"/></svg></g>
      <svg width="2em" height="3em"><g id="rule"><rect width="10" height="10" fill="gray"/></g></svg>
      </svg>`);
    const part = readPartDrawing(input, THRONE_LAYER, 10);
    expectDashPathNear(part.outline, 'M0 0H10V10H0Z', 'ignored viewports');
  });

  it('validates descendants that restore visibility inside a hidden viewport', () => {
    expect(() =>
      readStrokeExample(`<rect width="10" height="10" fill="gray"/>
      <svg width="2em" height="3em" visibility="hidden"><rect width="10" height="10" fill="gray" visibility="visible"/></svg>`),
    ).to.throw(/SVG.*width|viewport/i);
  });

  it('skips descendant dimensions when an ancestor viewport disables rendering', () => {
    const part = readStrokeExample(`<rect width="10" height="10" fill="gray"/>
      <svg width="0" height="10"><svg width="2em" height="3em"><rect width="10" height="10" fill="gray"/></svg></svg>`);
    expectDashPathNear(part.outline, 'M0 0H10V10H0Z', 'zero ancestor viewport');
  });
});
