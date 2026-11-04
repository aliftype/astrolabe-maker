import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initSync as initBidi } from 'bidi';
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

/** Load the bundled fonts and initialise bidirectional layout with the default inscription settings. */
export function loadFonts(): FontFaceSet {
  initBidi({ module: readFileSync(`${ROOT}/vendor/bidi/bidi_bg.wasm`) });
  const fonts = new FontFaceSet([
    new FontFace('Nimbus Roman', readFileSync(`${ROOT}/assets/fonts/urw-base35/NimbusRoman-Regular.otf`)),
    new FontFace('Noto Sans Symbols', readFileSync(`${ROOT}/assets/fonts/noto/NotoSansSymbols-Regular.ttf`)),
    new FontFace('Astrolabe', readFileSync(`${ROOT}/assets/fonts/astrolabe/Astrolabe.ttf`)),
  ]);
  setInscriptionFonts(fonts, new Astrolabe());
  return fonts;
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
