import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as BackPrintEngine from '../../src/pages/back-print-engine.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

describe('BackPrintEngine', () => {
  it('writes the location name right to left for Arabic inscriptions', () => {
    const a = new Astrolabe();
    a.location.locationName = 'القاهرة، مصر';
    expect(BackPrintEngine.createBack(fonts, a)).to.not.include('direction="rtl"');
    a.inscriptionLanguage = 'arabic';
    expect(BackPrintEngine.createBack(fonts, a)).to.match(/direction="rtl" xml:lang="ar"[^>]*>القاهرة، مصر</);
  });

  it('numbers the altitude scale in abjad, each number in the cell ending at its value', () => {
    for (const [altitudeQuadrants, altitudeNumbering] of [
      ['upper', 5],
      ['all', 10],
    ] as const) {
      const a = new Astrolabe();
      a.altitudeNumerals = 'abjad';
      a.backScaleLayout = 'cells';
      a.altitudeQuadrants = altitudeQuadrants;
      a.altitudeNumbering = altitudeNumbering;
      const svg = BackPrintEngine.createBack(fonts, a);
      // Each number is a bent outline. Measure its points' radii and angles clockwise from the top.
      const numberOutlines = [...svg.matchAll(/<path d="(M[^"]*Q[^"]*)" fill="#000000"\/>/g)].map(([, d]) =>
        [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => {
          const [dx, dy] = [Number(x) - 306, Number(y) - 396];
          return { radius: Math.hypot(dx, dy), angle: ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360 };
        }),
      );
      // Each value and where its cell starts, clockwise from the top: upper right and upper left for every value,
      // then lower right and lower left.
      const altitudes = Array.from({ length: 90 / altitudeNumbering }, (_, i) => altitudeNumbering * (i + 1));
      const upper = altitudes.flatMap((n) => [
        [n, 90 - n],
        [n, 265 + n],
      ]);
      const lower = altitudes.flatMap((n) => [
        [n, 85 + n],
        [n, 270 - n],
      ]);
      const expected = altitudeQuadrants === 'all' ? [...upper, ...lower] : upper;
      expect(numberOutlines, altitudeQuadrants).to.have.length(expected.length);
      numberOutlines.forEach((points, i) => {
        const [n, start] = expected[i];
        const labelDescription = `${altitudeQuadrants} ${n} at ${start}°`;
        for (const { radius, angle } of points) {
          expect(radius, `${labelDescription} in the number band`).to.be.within(a.materRadius - 12, a.materRadius);
          expect(angle, `${labelDescription} in the cell ending at its value`).to.be.within(start, start + 5);
        }
      });
      // On a shared baseline, ك (20) extends further out than ه (5) when the letters face outwards.
      if (altitudeNumbering === 5) {
        const [heh, kaf] = [numberOutlines[0], numberOutlines[6]];
        const radii = (points: { radius: number }[]) => points.map(({ radius }) => radius);
        expect(Math.max(...radii(kaf))).to.be.greaterThan(Math.max(...radii(heh)) + 1);
        expect(Math.min(...radii(kaf))).to.be.closeTo(Math.min(...radii(heh)), 1);
      }
    }
  });
});
