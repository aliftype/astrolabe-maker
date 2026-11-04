import { describe, expect, it } from 'vitest';

import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { fontFor } from '../../src/graphics/font.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { placeSignAt, placeSignNumAt } from '../../src/graphics/zodiac-signs.ts';
import { drawnTexts, loadFonts } from '../helpers.ts';

const fonts = loadFonts();

describe('zodiac-signs', () => {
  it('centres each zodiac glyph at the requested position', () => {
    for (let sign = 1; sign <= 12; sign++) {
      const ctx = new GraphicsContext(fonts);
      const [item] = drawnTexts(() => placeSignNumAt(ctx, sign, 100, 200, 0.4, 0.4));
      const text = String.fromCodePoint(0x2647 + sign) + '︎';
      expect(item.text, `sign ${sign}`).to.equal(text);
      expect(item.face.primary.family).to.equal('Noto Sans Symbols');
      expect(item.textAlign).to.equal('center');
      expect(item.matrix.slice(0, 5)).to.deep.equal([0.4, 0, 0, 0.4, 100]);
      const { bottom, top } = shapeText(fontFor(fonts, 'Noto Sans Symbols')!, text, item.size * 0.4).inkBox();
      expect(Math.abs(item.matrix[5] - (bottom + top) / 2 - 200), `sign ${sign} is centred`).to.be.lessThan(0.001);
    }
  });

  it('signs can be named', () => {
    const ctx = new GraphicsContext(fonts);
    const texts = drawnTexts(() => {
      placeSignAt(ctx, 'Leo', { x: 0, y: 0 }, 1, 1);
      placeSignAt(ctx, 'Pisces', { x: 0, y: 0 }, 1, 1);
    });
    expect(texts.map((item) => item.text)).to.deep.equal(['♌︎', '♓︎']);
  });

  it('an unknown sign draws nothing', () => {
    const ctx = new GraphicsContext(fonts);
    placeSignAt(ctx, 'Ophiuchus', { x: 0, y: 0 }, 1, 1);
    placeSignNumAt(ctx, 13, { x: 0, y: 0 }, 1, 1);
    expect(ctx.toSVG()).to.not.include('aria-label');
  });
});
