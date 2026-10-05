import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as SVGToolKit from '../../../../../src/generator/printengines/svg/util/SVGToolKit.ts';

test('formatNumber writes negative numbers with a minus sign', () => {
  assert.equal(SVGToolKit.formatNumber(-20), '−20');
  assert.equal(SVGToolKit.formatNumber(15), '15');
  assert.equal(SVGToolKit.formatNumber(-0), '0');
});
