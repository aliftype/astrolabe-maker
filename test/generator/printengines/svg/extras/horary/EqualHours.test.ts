import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Astrolabe } from '../../../../../../src/Astrolabe.ts';
import { EqualHours } from '../../../../../../src/generator/printengines/svg/extras/horary/EqualHours.ts';
import { loadFont } from '../../../../../helpers.ts';

const font = loadFont();

test('draws the back in leap years', () => {
  const a = new Astrolabe();
  a.epochYear = 2028;
  assert.doesNotThrow(() => new EqualHours(font, a, false, false).createQuadrantBack());
});
