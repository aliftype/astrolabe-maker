import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { inscriptionText } from '../../src/inscriptions.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = fonts.get('Astrolabe')!;

/** Returns the points of the first filled path, including control points. */
function outlinePoints(ctx: GraphicsContext): [number, number][] {
  const d = ctx.toSVG().match(/<path (?:aria-label="[^"]*" )?d="([^"]*)" fill=/)![1];
  return [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
}

describe('SVGToolKit', () => {
  it('bends circular text whole', () => {
    const text = 'Made by خالد';
    const draw = (paint: (ctx: GraphicsContext) => void) => {
      const ctx = new GraphicsContext(fonts);
      ctx.font = '10px serif';
      paint(ctx);
      return ctx.toSVG();
    };
    const face = fonts.get('serif')!;
    expect(draw((ctx) => SVGToolKit.drawInsideCircularText(ctx, text, 90, 100))).to.equal(
      draw((ctx) => SVGToolKit.fillBentText(ctx, face, 10, text, Math.PI / 2, 100, -1)),
    );
    expect(draw((ctx) => SVGToolKit.drawOutsideCircularText(ctx, text, -90, 100))).to.equal(
      draw((ctx) => SVGToolKit.fillBentText(ctx, face, 10, text, -Math.PI / 2, 100, 1)),
    );
  });

  it('labelSizeAtMost returns the largest size that fits, or the smallest if none fits', () => {
    expect([30, 12, 11.9, 8, 7.14, 5.2, 3].map(SVGToolKit.labelSizeAtMost)).to.deep.equal([20, 12, 8, 8, 6, 5, 5]);
  });

  it('fitLabelsInBand gives labels the same baseline with or without dots', () => {
    /** Measure the size and baseline radius of sign names in a 14-unit band. */
    const fit = (featureSettings: string) =>
      SVGToolKit.fitLabelsInBand(
        new FontFace(arabic.family, arabic.data, { featureSettings }),
        Astrolabe.SIGNS.map((sign) => inscriptionText('ar', 'signs', sign)),
        100,
        114,
        Math.PI / 6,
        1,
        SVGToolKit.FONT_SIZES.medium,
        1,
      );
    expect(fit('normal')).to.deep.equal(fit("'ss01'"));
  });

  it('fillBentText preserves text length on a circle', () => {
    const ctx = new GraphicsContext(fonts);
    const text = 'ــــــــــ';
    const { bottom, top } = arabic.inkBox(text, 10);
    SVGToolKit.fillBentText(ctx, arabic, 10, text, Math.PI / 2, 30, 1);
    const points = outlinePoints(ctx);
    for (const [x, y] of points) expect(Math.hypot(x, y)).to.be.within(30 + bottom - 0.05, 30 + top + 0.05);
    const angles = points.map(([x, y]) => Math.atan2(y, x));
    expect(30 * (Math.max(...angles) - Math.min(...angles))).to.be.closeTo(arabic.stringWidth(text, 10), 0.5);
  });

  it('fillBentText keeps stem widths', () => {
    const ctx = new GraphicsContext(fonts);
    const { left, right } = arabic.inkBox('ا', 10);
    // At the top of the circle, the stem stands upright.
    SVGToolKit.fillBentText(ctx, arabic, 10, 'ا', -Math.PI / 2, 15, 1);
    const xs = outlinePoints(ctx).map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).to.be.closeTo(right - left, 0.01);
  });

  it('fillBentText bends marks with their base in left-to-right text', () => {
    // In left-to-right text, a mark follows its base, like the grave accent on Ọ̀ in the Yoruba word Ọ̀yọ́.
    const mada = new FontFace('Mada', readFileSync(`${ROOT}/assets/fonts/mada/Mada.ttf`));
    const grave = String.fromCodePoint(0x300);
    const letter = `Ọ${grave}`;
    const bend = (text: string) => {
      const ctx = new GraphicsContext(fonts);
      // Align the first letter with its position in isolation.
      const turn = (mada.stringWidth(text, 20) - mada.stringWidth(letter, 20)) / 2 / 30;
      SVGToolKit.fillBentText(ctx, mada, 20, text, -Math.PI / 2 + turn, 30, 1);
      return outlinePoints(ctx);
    };
    const alone = bend(letter);
    const inWord = bend(`${letter}yọ${String.fromCodePoint(0x301)}`).slice(0, alone.length);
    inWord.forEach(([x, y], k) => {
      expect(x).to.be.closeTo(alone[k][0], 0.002);
      expect(y).to.be.closeTo(alone[k][1], 0.002);
    });
  });
});
