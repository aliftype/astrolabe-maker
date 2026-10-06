import assert from 'node:assert/strict';
import { test } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { EqualHours } from '../../src/pages/equal-hours.ts';
import { loadFont } from '../helpers.ts';

const font = loadFont();

test('draws the back in leap years', () => {
  const a = new Astrolabe();
  a.epochYear = 2028;
  assert.doesNotThrow(() => new EqualHours(font, a, false, false).createQuadrantBack());
});
