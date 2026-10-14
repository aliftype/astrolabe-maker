import { describe, expect, it } from 'vitest';

import { loadFont } from '../helpers.ts';

const font = loadFont();

describe('Font', () => {
  it('stringWidth uses the Times-compatible advances', () => {
    expect(font.stringWidth('XII', 10)).to.equal(13.88);
    expect(font.stringWidth('40° 58’', 12)).to.equal((500 + 500 + 400 + 250 + 500 + 500 + 333) * 0.012);
  });

  it('shape splits text into clusters', () => {
    const clusters = font.shape('Sept', 10);
    expect(clusters.map((c) => c.text)).to.deep.equal(['S', 'e', 'p', 't']);
    // Se and pt are kerning pairs.
    expect(clusters.map((c) => c.advance)).to.deep.equal([5.46, 4.44, 4.95, 2.78]);
  });

  it('inkBox encloses the glyph outlines', () => {
    expect(font.symbols!.inkBox('\u2648', 1000)).to.deep.equal({ left: 51, right: 879, bottom: 0, top: 725 });
  });

  it('inkBox includes marks at their offsets', () => {
    // The dot of ب is a mark below the letter.
    expect(font.arabic!.inkBox('ب', 750)).to.deep.equal({ left: 0, right: 507, bottom: -125, top: 205 });
  });
});
