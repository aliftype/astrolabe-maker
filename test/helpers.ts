import assert from 'node:assert/strict';
import mathFixtures from './fixtures/math.json' with { type: 'json' };

export const fixtures: any = mathFixtures;

export function close(actual: number, expected: number | string, message: string, tolerance = 1e-9): void {
  if (expected === 'NaN') {
    assert.ok(Number.isNaN(actual), `${message}: expected NaN, got ${actual}`);
    return;
  }
  const value = Number(expected);
  const scale = Math.max(1, Math.abs(value));
  assert.ok(Math.abs(actual - value) <= tolerance * scale, `${message}: expected ${value}, got ${actual}`);
}
