import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initSync as initBidi } from 'bidi';
import { initSync } from 'raqim-kashida';
import { expect } from 'vitest';
import mathFixtures from './fixtures/math.json' with { type: 'json' };
import { Location } from '../src/location.ts';
import { Font, FontSet } from '../src/graphics/font.ts';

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

/** Returns the bundled fonts, with BiDi initialized for their layout. */
export function loadFonts(): FontSet {
  initBidi({ module: readFileSync(`${ROOT}/vendor/bidi/bidi_bg.wasm`) });
  return new FontSet([
    new Font('Nimbus Roman', readFileSync(`${ROOT}/assets/fonts/urw-base35/NimbusRoman-Regular.otf`)),
    new Font('Noto Sans Symbols', readFileSync(`${ROOT}/assets/fonts/noto/NotoSansSymbols-Regular.ttf`)),
    new Font('Astrolabe', readFileSync(`${ROOT}/assets/fonts/astrolabe/Astrolabe.ttf`)),
  ])
    .setGeneric('serif', 'Nimbus Roman')
    .setGeneric('arabic', 'Astrolabe');
}

/** Initializes raqim-kashida for Arabic text elongation. */
export function loadKashida(): void {
  initSync({ module: readFileSync(`${ROOT}/vendor/raqim-kashida/kashida_bg.wasm`) });
}

/** Measure curved outlines relative to the page centre, with angles clockwise from the top. */
export function bentOutlines(svg: string): { x: number; y: number; radius: number; angle: number }[][] {
  return [...svg.matchAll(/<path d="(M[^"]*Q[^"]*)" fill="#000000"\/>/g)].map(([, d]) =>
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
