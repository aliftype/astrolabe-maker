import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace, type FontFamily, fontFor } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { inscriptionText } from '../../src/inscriptions.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = fontFor(fonts, 'Astrolabe')!;
const dotless = {
  primary: new FontFace('Astrolabe', arabic.primary.data, { featureSettings: "'ss01'" }),
  fallbacks: [],
};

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
    const face = fontFor(fonts, 'serif', 'en')!;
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
        { primary: new FontFace(arabic.primary.family, arabic.primary.data, { featureSettings }), fallbacks: [] },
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
    const { bottom, top } = shapeText(arabic, text, 10).inkBox();
    SVGToolKit.fillBentText(ctx, arabic, 10, text, Math.PI / 2, 30, 1);
    const points = outlinePoints(ctx);
    for (const [x, y] of points) expect(Math.hypot(x, y)).to.be.within(30 + bottom - 0.05, 30 + top + 0.05);
    const angles = points.map(([x, y]) => Math.atan2(y, x));
    expect(30 * (Math.max(...angles) - Math.min(...angles))).to.be.closeTo(shapeText(arabic, text, 10).width, 0.5);
  });

  it('fillBentText keeps stem widths', () => {
    const ctx = new GraphicsContext(fonts);
    const { left, right } = shapeText(arabic, 'ا', 10).inkBox();
    // At the top of the circle, the stem stands upright.
    SVGToolKit.fillBentText(ctx, arabic, 10, 'ا', -Math.PI / 2, 15, 1);
    const xs = outlinePoints(ctx).map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).to.be.closeTo(right - left, 0.01);
  });

  it('fillBentText keeps the joins of single-line glyphs closed', () => {
    const ctx = new GraphicsContext(fonts);
    // On a small circle, joined glyphs point in noticeably different directions.
    SVGToolKit.fillBentText(ctx, fontFor(fonts, 'Astrolabe Single Line')!, 20, 'لو', Math.PI / 2, 20, 1);
    const [, data] = ctx.toSVG().match(/<path aria-label="لو" d="([^"]*)"/)!;
    const ends = data
      .split('M')
      .slice(1)
      .flatMap((subpath, i) => {
        const numbers = subpath.match(/-?[\d.]+/g)!.map(Number);
        return [
          [i, ...numbers.slice(0, 2)],
          [i, ...numbers.slice(-2)],
        ];
      });
    // The joining endpoints of the lām and wāw should coincide.
    const gaps = ends.flatMap(([i, x, y]) => ends.filter(([j]) => j !== i).map(([, u, v]) => Math.hypot(x - u, y - v)));
    expect(Math.min(...gaps)).to.be.below(0.001);
  });

  for (const side of [1, -1] as const) {
    it(`preserves single-line fallback joins on the ${side === 1 ? 'outside' : 'inside'} of a circle`, () => {
      const singleLine = fontFor(fonts, 'Astrolabe Single Line')!;
      const fallback = { primary: fontFor(fonts, 'Nimbus Roman')!.primary, fallbacks: [singleLine.primary] };
      const text = 'خالد بن حسني';
      const draw = (face: FontFamily) => {
        const ctx = new GraphicsContext(fonts);
        SVGToolKit.fillBentText(ctx, face, 12, text, Math.PI / 2, 80, side);
        return ctx.toSVG();
      };
      // All letters come from the same font, whether it is selected directly or used as a fallback.
      expect(shapeText(fallback, text, 12).glyphs()).to.deep.equal(shapeText(singleLine, text, 12).glyphs());
      expect(draw(fallback)).to.equal(draw(singleLine));
    });
  }

  it('preserves single-line fallback joins on a custom curve', () => {
    const singleLine = fontFor(fonts, 'Astrolabe Single Line')!;
    const fallback = { primary: fontFor(fonts, 'Nimbus Roman')!.primary, fallbacks: [singleLine.primary] };
    const curveAt = (place: number): { at: [number, number]; along: [number, number] } => {
      const slope = place / 100;
      const length = Math.hypot(1, slope);
      return { at: [place, (place * place) / 200], along: [1 / length, slope / length] };
    };
    const draw = (face: FontFamily) => {
      const ctx = new GraphicsContext(fonts);
      SVGToolKit.fillTextAlong(ctx, face, 12, 'خالد بن حسني', 5, curveAt);
      return ctx.toSVG();
    };
    expect(draw(fallback)).to.equal(draw(singleLine));
  });

  it('fillBentText keeps the stems of a single-line glyph parallel', () => {
    const ctx = new GraphicsContext(fonts);
    // At the top of a small circle, the three stems in the single glyph for «لله» should stay upright.
    SVGToolKit.fillBentText(ctx, fontFor(fonts, 'Astrolabe Single Line')!, 20, 'لله', -Math.PI / 2, 20, 1);
    const [, data] = ctx.toSVG().match(/<path aria-label="لله" d="([^"]*)"/)!;
    const stems = new Set<number>();
    let start: number[] = [];
    for (const [, command, values] of data.matchAll(/([MQ])([^MQ]*)/g)) {
      const numbers = values.match(/-?[\d.]+/g)!.map(Number);
      const end = numbers.slice(-2);
      // A vertical segment has its control point on the same vertical line.
      const isVertical = [numbers[0], end[0]].every((x) => Math.abs(x - start[0]) < 0.001);
      if (command === 'Q' && isVertical && Math.abs(end[1] - start[1]) > 0.1) stems.add(Math.round(start[0] * 100));
      start = end;
    }
    expect(stems.size).to.equal(3);
  });

  it('fillBentText bends marks with their base in left-to-right text', () => {
    // In left-to-right text, a mark follows its base, like the grave accent on Ọ̀ in the Yoruba word Ọ̀yọ́.
    const mada = { primary: new FontFace('Mada', readFileSync(`${ROOT}/assets/fonts/mada/Mada.ttf`)), fallbacks: [] };
    const grave = String.fromCodePoint(0x300);
    const letter = `Ọ${grave}`;
    const bend = (text: string) => {
      const ctx = new GraphicsContext(fonts);
      // Align the first letter with its position in isolation.
      const turn = (shapeText(mada, text, 20).width - shapeText(mada, letter, 20).width) / 2 / 30;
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
