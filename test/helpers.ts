import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mathFixtures from './fixtures/math.json' with { type: 'json' };
import { Location } from '../src/Location.ts';
import { Font } from '../src/generator/printengines/svg/util/Font.ts';

// Use tuples for fixture rows containing different types.
interface Fixtures extends Omit<typeof mathFixtures, 'isValidLocation' | 'isLegalDate' | 'dominicalLetter'> {
  isValidLocation: [string, boolean][];
  isLegalDate: [number, number, number, boolean][];
  dominicalLetter: [number, string, boolean][];
}

export const fixtures = mathFixtures as unknown as Fixtures;

export function close(actual: number, expected: number | string, message: string, tolerance = 1e-9): void {
  if (expected === 'NaN') {
    assert.ok(Number.isNaN(actual), `${message}: expected NaN, got ${actual}`);
    return;
  }
  const value = Number(expected);
  const scale = Math.max(1, Math.abs(value));
  assert.ok(Math.abs(actual - value) <= tolerance * scale, `${message}: expected ${value}, got ${actual}`);
}

export const ROOT = fileURLToPath(new URL('../', import.meta.url));

export function loadFont(): Font {
  const symbols = new Font(readFileSync(`${ROOT}/assets/fonts/noto/NotoSansSymbols-Regular.ttf`));
  return new Font(readFileSync(`${ROOT}/assets/fonts/urw-base35/NimbusRoman-Regular.otf`), symbols);
}

export function parseLocation(text: string): Location {
  const location = new Location(null, 0, 0, 0, 'N', 0, 0, 0, 'E');
  location.setLocation(text);
  return location;
}
