import assert from 'node:assert/strict';
import { test } from 'vitest';

import { loadFont } from '../../../../helpers.ts';

const font = loadFont();

test('stringWidth uses the Times-compatible advances', () => {
  assert.equal(font.stringWidth('XII', 10), 13.88);
  assert.equal(font.stringWidth('40° 58’', 12), (500 + 500 + 400 + 250 + 500 + 500 + 333) * 0.012);
});

test('shape splits text into clusters', () => {
  const clusters = font.shape('Sept', 10);
  assert.deepEqual(
    clusters.map((c) => c.text),
    ['S', 'e', 'p', 't'],
  );
  // Se and pt are kerning pairs.
  assert.deepEqual(
    clusters.map((c) => c.advance),
    [5.46, 4.44, 4.95, 2.78],
  );
});

test('inkBox encloses the glyph outlines', () => {
  assert.deepEqual(font.symbols!.inkBox('\u2648', 1000), { left: 51, right: 879, bottom: 0, top: 725 });
});
