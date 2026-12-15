import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { initSync as initBidi } from 'bidi';
import { initSync as initPathops } from 'pathops';
import { initSync } from 'raqim-kashida';
import { expect, vi } from 'vitest';
import mathFixtures from './fixtures/math.json' with { type: 'json' };
import { Astrolabe } from '../src/astrolabe.ts';
import { Location } from '../src/location.ts';
import { FontFace, FontFaceSet, type FontFamily } from '../src/graphics/font.ts';
import { GraphicsContext } from '../src/graphics/graphics-context.ts';
import * as textLayout from '../src/graphics/text-layout.ts';
import type { Direction } from '../src/graphics/text-layout.ts';
import { setInscriptionFonts } from '../src/inscriptions.ts';

/** Use tuples for fixture rows containing different types. */
interface Fixtures extends Omit<typeof mathFixtures, 'isValidLocation' | 'isLegalDate' | 'dominicalLetter'> {
  isValidLocation: [string, boolean][];
  isLegalDate: [number, number, number, boolean][];
  dominicalLetter: [number, string, boolean][];
}

export const fixtures = mathFixtures as unknown as Fixtures;

export function close(actual: number, expected: number | string, message: string, tolerance = 1e-9): void {
  if (expected === 'NaN') {
    expect(Number.isNaN(actual), `${message}: expected NaN, got ${actual}`).to.equal(true);
    return;
  }
  const value = Number(expected);
  const scale = Math.max(1, Math.abs(value));
  expect(actual, message).to.be.closeTo(value, tolerance * scale);
}

export const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Use the original artwork size for tests that compare drawing coordinates directly. */
export function unscaledAstrolabe(): Astrolabe {
  const a = new Astrolabe();
  a.materDiameter = 178.3;
  return a;
}

/** Load the bundled fonts and initialise bidirectional layout with the default inscription settings. */
export function loadFonts(): FontFaceSet {
  initBidi({ module: readFileSync(`${ROOT}/vendor/bidi/bidi_bg.wasm`) });
  const fonts = new FontFaceSet([
    new FontFace('Nimbus Roman', readFileSync(`${ROOT}/assets/fonts/urw-base35/NimbusRoman-Regular.otf`)),
    new FontFace('Noto Sans Symbols', readFileSync(`${ROOT}/assets/fonts/noto/NotoSansSymbols-Regular.ttf`)),
    new FontFace('Astrolabe', readFileSync(`${ROOT}/assets/fonts/astrolabe/Astrolabe.ttf`)),
    new FontFace('Astrolabe Single Line', readFileSync(`${ROOT}/assets/fonts/astrolabe/AstrolabeSingleLine.ttf`), {
      isSingleLine: true,
    }),
  ]);
  setInscriptionFonts(fonts, new Astrolabe());
  return fonts;
}

/** Initialise pathops for imports, templates and laser exports. */
export function loadPathops(): void {
  initPathops({ module: readFileSync(`${ROOT}/vendor/pathops/pathops_bg.wasm`) });
}

/** Parse the SVG and initialise pathops for custom retes. */
export function parseDrawing(svg: string): Document {
  loadPathops();
  return new DOMParser().parseFromString(svg, 'image/svg+xml') as unknown as Document;
}

/** Set features on the primary Arabic inscription font in this family. */
export function setArabicFeatures(astrolabe: Astrolabe, family: string, featureSettings: string): void {
  astrolabe.inscriptionFonts.ar.find((face) => face.family === family)!.featureSettings = featureSettings;
}

/** Collect each text string and its SVG transform. */
export function writtenTexts(svg: string): { text: string; matrix: number[] }[] {
  return [...svg.matchAll(/<path aria-label="([^"]*)" transform="matrix\(([^)]*)\)"/g)].map(([, text, matrix]) => ({
    text,
    matrix: matrix.split(' ').map(Number),
  }));
}

/** Collect unrotated strings and their positions. */
export function uprightTexts(svg: string): { text: string; x: number; y: number }[] {
  return writtenTexts(svg)
    .filter(({ matrix }) => matrix.slice(0, 4).join() === '1,0,0,1')
    .map(({ text, matrix }) => ({ text, x: matrix[4], y: matrix[5] }));
}

/**
 * Capture each string and its drawing state. Round straight text transforms to SVG precision. Curved text has no
 * matrix.
 */
export interface DrawnText {
  text: string;
  matrix: number[];
  size: number;
  face: FontFamily;
  textAlign: string;
  direction: Direction;
  lang: string;
}

/** Record strings in drawing order, including those without visible ink. */
export function drawnTexts(draw: () => unknown): DrawnText[] {
  const texts: DrawnText[] = [];
  const { fillText } = GraphicsContext.prototype;
  const { shapeText } = textLayout;
  const fillTextSpy = vi.spyOn(GraphicsContext.prototype, 'fillText').mockImplementation(function (
    this: GraphicsContext,
    text,
    x,
    y,
  ) {
    const { ctm, fontSize: size, textAlign, direction, lang } = this['state'];
    const point = this['transform'](x, y);
    const face = this.currentFont();
    const matrix = [...ctm.slice(0, 4), point.x, point.y].map((value) => Number(value.toFixed(3)));
    texts.push({ text, matrix, size, face, textAlign, direction, lang });
    fillText.call(this, text, x, y);
  });
  // Curved text uses the current graphics context for layout.
  const shapeSpy = vi.spyOn(textLayout, 'shapeText').mockImplementation((face, text, size, context, align) => {
    if (context instanceof GraphicsContext) {
      const { textAlign, direction, lang } = context;
      texts.push({ text, matrix: [], size, face, textAlign, direction, lang });
    }
    return shapeText(face, text, size, context, align);
  });
  draw();
  fillTextSpy.mockRestore();
  shapeSpy.mockRestore();
  return texts;
}

/** Arc centre, radius and endpoints. */
export interface DrawnArc {
  x: number;
  y: number;
  radius: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** Collect arcs in drawing order. */
export function drawnArcs(draw: () => unknown): DrawnArc[] {
  const arcs: DrawnArc[] = [];
  const { arc } = GraphicsContext.prototype;
  const arcSpy = vi.spyOn(GraphicsContext.prototype, 'arc').mockImplementation(function (
    this: GraphicsContext,
    x,
    y,
    r,
    startAngle,
    endAngle,
    counterclockwise,
  ) {
    const point = (angle: number) => this['transform'](x + r * Math.cos(angle), y + r * Math.sin(angle));
    const radius = Math.abs(r) * this['scaleFactor'];
    arcs.push({ ...this['transform'](x, y), radius, from: point(startAngle), to: point(endAngle) });
    arc.call(this, x, y, r, startAngle, endAngle, counterclockwise);
  });
  draw();
  arcSpy.mockRestore();
  return arcs;
}

/** Collect centres and radii of full circles that start an SVG path. */
export function circlesIn(svg: string): { x: number; y: number; r: number }[] {
  return [...svg.matchAll(/ d="M(-?[\d.]+) (-?[\d.]+)((?:C[^A-Z"]*)+)"/g)].flatMap(([, startX, startY, curves]) => {
    const [x0, y0] = [Number(startX), Number(startY)];
    const ends = curves
      .split('C')
      .slice(1)
      .map((curve) => curve.split(' ').slice(-2).map(Number));
    if (ends.at(-1)!.join() !== [x0, y0].join()) return [];
    const [x1, y1] = ends.toSorted((a, b) => Math.hypot(b[0] - x0, b[1] - y0) - Math.hypot(a[0] - x0, a[1] - y0))[0];
    return [{ x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2 }];
  });
}

/** Initializes raqim-kashida for Arabic text elongation. */
export function loadKashida(): void {
  initSync({ module: readFileSync(`${ROOT}/vendor/raqim-kashida/kashida_bg.wasm`) });
}

/** Measure curved outlines relative to the page centre, with angles clockwise from the top. */
export function bentOutlines(svg: string): { x: number; y: number; radius: number; angle: number }[][] {
  return [...svg.matchAll(/<path aria-label="[^"]*" d="(M[^"]*Q[^"]*)" fill="#000000"\/>/g)].map(([, d]) =>
    [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, svgX, svgY]) => {
      const [x, y] = [Number(svgX) - 306, Number(svgY) - 396];
      return { x, y, radius: Math.hypot(x, y), angle: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360 };
    }),
  );
}

export function parseLocation(text: string): Location {
  const location = new Location(null, 0, 0, 0, 'N', 0, 0, 0, 'E');
  location.setLocation(text);
  return location;
}
