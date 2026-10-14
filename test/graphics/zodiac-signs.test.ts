import { describe, expect, it } from 'vitest';

import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { placeSignAt, placeSignNumAt } from '../../src/graphics/zodiac-signs.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

function texts(ctx: GraphicsContext): { matrix: number[]; family: string; size: number; text: string }[] {
  return [
    ...ctx
      .toSVG()
      .matchAll(
        /<text transform="matrix\(([^)]*)\)" font-family="([^"]*)" font-size="([^"]*)" text-anchor="middle" fill="#000000">([^<]*)<\/text>/g,
      ),
  ].map((m) => ({ matrix: m[1].split(' ').map(Number), family: m[2], size: Number(m[3]), text: m[4] }));
}

describe('zodiac-signs', () => {
  it('centres each zodiac glyph at the requested position', () => {
    for (let sign = 1; sign <= 12; sign++) {
      const ctx = new GraphicsContext(fonts);
      placeSignNumAt(ctx, sign, 100, 200, 0.4, 0.4);
      const [item] = texts(ctx);
      const text = String.fromCodePoint(0x2647 + sign) + '︎';
      expect(item.text, `sign ${sign}`).to.equal(text);
      expect(item.family).to.match(/^'Noto Sans Symbols'/);
      expect(item.matrix.slice(0, 5)).to.deep.equal([0.4, 0, 0, 0.4, 100]);
      const { bottom, top } = fonts.get('Noto Sans Symbols')!.inkBox(text, item.size * 0.4);
      expect(Math.abs(item.matrix[5] - (bottom + top) / 2 - 200), `sign ${sign} is centred`).to.be.lessThan(0.001);
    }
  });

  it('signs can be named', () => {
    const ctx = new GraphicsContext(fonts);
    placeSignAt(ctx, 'Leo', { x: 0, y: 0 }, 1, 1);
    placeSignAt(ctx, 'Pisces', { x: 0, y: 0 }, 1, 1);
    expect(texts(ctx).map((item) => item.text)).to.deep.equal(['♌︎', '♓︎']);
  });

  it('an unknown sign draws nothing', () => {
    const ctx = new GraphicsContext(fonts);
    placeSignAt(ctx, 'Ophiuchus', { x: 0, y: 0 }, 1, 1);
    placeSignNumAt(ctx, 13, { x: 0, y: 0 }, 1, 1);
    expect(ctx.toSVG()).to.not.match(/<text/);
  });
});
