import assert from 'node:assert/strict';
import { test } from 'vitest';

import { Astrolabe } from '../src/astrolabe.ts';

test('a new astrolabe has the default radii', () => {
  const a = new Astrolabe();
  assert.equal(a.capricornRadius, 202);
  assert.equal(a.materRadius, 252);
  assert.equal(a.innerLimbRadius, 216);
  assert.equal(a.universalLimbRadius, 234);
  const t = Math.tan(((90 - 23.44) / 2) * 0.017453292519943295);
  assert.equal(a.equatorRadius, 202 * t);
  assert.equal(a.cancerRadius, 202 * t * t);
});

test('derives the almucantar and azimuth intervals from the degree interval', () => {
  const expected = [
    [1, [1, 5]],
    [2, [2, 5]],
    [5, [5, 5]],
    [10, [10, 10]],
  ] as const;
  const a = new Astrolabe();
  for (const [degreeInterval, intervals] of expected) {
    a.degreeInterval = degreeInterval;
    assert.equal(a.degreeInterval, degreeInterval);
    assert.deepEqual([a.almucanterInterval, a.azimuthInterval], intervals);
  }
});
