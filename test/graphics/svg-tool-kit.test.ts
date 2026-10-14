import { describe, expect, it } from 'vitest';

import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = fonts.get('Astrolabe')!;

/** Returns the points of the first filled path, including control points. */
function outlinePoints(ctx: GraphicsContext): [number, number][] {
  const d = ctx.toSVG().match(/<path d="([^"]*)" fill=/)![1];
  return [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
}

describe('SVGToolKit', () => {
  it('formatNumber writes negative numbers with a minus sign', () => {
    expect(SVGToolKit.formatNumber(-20)).to.equal('−20');
    expect(SVGToolKit.formatNumber(15)).to.equal('15');
    expect(SVGToolKit.formatNumber(-0)).to.equal('0');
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
});
