import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Astrolabe } from '../../../../../../src/Astrolabe.ts';
import { EqualHours } from '../../../../../../src/generator/printengines/svg/extras/horary/EqualHours.ts';
import { loadFont } from '../../../../../helpers.ts';

const font = loadFont();

test('the back throws in leap years, as the Java code does', () => {
  const a = new Astrolabe();
  a.epochYear = 2026;
  assert.doesNotThrow(() => new EqualHours(font, a, false, false).createQuadrantBack());
  a.epochYear = 2028;
  assert.throws(() => new EqualHours(font, a, false, false).createQuadrantBack(), new RangeError('Index 365 out of bounds for length 365'));
});
