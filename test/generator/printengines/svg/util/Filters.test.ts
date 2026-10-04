import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ascii85Decode, lzwDecode } from '../../../../../src/generator/printengines/svg/util/Filters.ts';

test('ascii85Decode', () => {
  assert.equal(new TextDecoder().decode(ascii85Decode('87cURD_*#4DfTZ)+T~>')), 'Hello, World!');
  assert.deepEqual([...ascii85Decode('z@:E^~>')], [0, 0, 0, 0, 97, 98, 99]);
  assert.equal(new TextDecoder().decode(ascii85Decode('87cUR\nD_*#4 DfTZ)+T~>')), 'Hello, World!');
});

test('lzwDecode decodes the example from the PDF reference', () => {
  const encoded = Uint8Array.from([0x80, 0x0b, 0x60, 0x50, 0x22, 0x0c, 0x0c, 0x85, 0x01]);
  assert.deepEqual([...lzwDecode(encoded)], [45, 45, 45, 45, 45, 65, 45, 45, 45, 66]);
});
