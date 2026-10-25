import { describe, expect, it, vi } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import * as RetePrintEngine from '../../src/pages/rete-print-engine.ts';
import { bentOutlines, loadFonts, loadKashida } from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

/** Obliquity in radians used to draw the rete's tropics. */
const OBLIQUITY = (23.44 * Math.PI) / 180;

/**
 * Returns an astrolabe with Arabic inscriptions and abjad numerals, its rete, and the text, without kashidas, and the
 * side of each bent label in the order they are drawn.
 */
function arabicRete(location?: string): { a: Astrolabe; svg: string; labels: { text: string; side: number }[] } {
  const a = new Astrolabe();
  a.eclipticDivision = 3;
  a.inscriptionLanguage = 'arabic';
  a.scaleNumerals = 'abjad';
  if (location) a.location.setLocation(location);
  const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
  const svg = RetePrintEngine.createRete(fonts, a);
  const labels = fillBentText.mock.calls.map(([, , , text, , , side]) => ({ text: text.replaceAll('ـ', ''), side }));
  fillBentText.mockRestore();
  return { a, svg, labels };
}

/** Distance inside the ecliptic circle in page coordinates, with y down. */
function depth(a: Astrolabe, { x, y }: { x: number; y: number }): number {
  const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
  return zodiacRadius - Math.hypot(x, y + a.capricornRadius - zodiacRadius);
}

/**
 * Returns the angle, clockwise from the top and seen from the rete's centre, of the ecliptic at a longitude in degrees:
 * that of its right ascension α, with tan α = cos ε tan λ, counted from Aries at the left.
 */
function eclipticAngle(longitude: number): number {
  const lambda = (longitude * Math.PI) / 180;
  const alpha = (Math.atan2(Math.cos(OBLIQUITY) * Math.sin(lambda), Math.cos(lambda)) * 180) / Math.PI;
  return (630 - alpha) % 360;
}

/** Convert the bearing from eclipticAngle back to longitude in degrees. */
function eclipticLongitude(angle: number): number {
  const alpha = ((270 - angle) * Math.PI) / 180;
  return ((Math.atan2(Math.sin(alpha), Math.cos(OBLIQUITY) * Math.cos(alpha)) * 180) / Math.PI + 360) % 360;
}

describe('RetePrintEngine', () => {
  it('draws 3° divisions, 6° cells and a double circle on the ecliptic ring', () => {
    const { a, svg } = arabicRete();
    // The lines from the ecliptic circle, from Aries 0: every 3° across the outer strip, every 6° across the strip of
    // the numbers too, and between the signs across the whole ring.
    const divisions = [...svg.matchAll(/<path d="M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)" stroke/g)]
      .map((match) => match.slice(1).map(Number))
      .map(([x1, y1, x2, y2]) => [
        { x: x1 - 306, y: y1 - 396 },
        { x: x2 - 306, y: y2 - 396 },
      ])
      .filter(([start]) => Math.abs(depth(a, start)) < 0.01);
    expect(divisions).to.have.length(120);
    divisions.forEach(([start, end], i) => {
      const longitude = 3 * i;
      const angle = (Math.atan2(start.x, -start.y) * 180) / Math.PI;
      expect(((eclipticLongitude(angle) - longitude + 540) % 360) - 180, `${longitude}°`).to.be.closeTo(0, 0.01);
      const expected = longitude % 30 === 0 ? 25 : longitude % 6 === 0 ? 11 : 4.5;
      expect(depth(a, end), `the depth of ${longitude}°`).to.be.closeTo(expected, 0.01);
      const sine = (start.x * end.y - start.y * end.x) / (Math.hypot(start.x, start.y) * Math.hypot(end.x, end.y));
      expect(sine, `${longitude}° toward the rete's centre`).to.be.closeTo(0, 1e-4);
    });
    // The circles between the strips.
    const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
    for (const circle of [4.5, 11, 12.5]) expect(svg).to.include(`A${Number((zodiacRadius - circle).toFixed(3))} `);
    // Omit the 1° ticks and the labels 10 and 20.
    expect(svg).to.not.match(/>\d<\/text>/);
  });

  it('numbers each sign’s 6° cells from 6 to 30 in the north and from 30 to 6 in the south', () => {
    const { a, svg, labels } = arabicRete();
    const numbers = ['و', 'يب', 'يح', 'كد', 'ل'];
    const southernLabels = arabicRete('333900S 1511200E').labels;
    const inEachSign = (sign: string[]) => Array.from({ length: 12 }, () => sign).flat();
    expect(labels.slice(0, 60).map(({ text }) => text)).to.deep.equal(inEachSign(numbers));
    expect(southernLabels.slice(0, 60).map(({ text }) => text)).to.deep.equal(inEachSign([...numbers].reverse()));
    bentOutlines(svg)
      .slice(0, 60)
      .forEach((points, cell) => {
        const [start, end] = [eclipticAngle(6 * cell + 6), eclipticAngle(6 * cell)];
        for (const point of points) {
          expect(depth(a, point), `cell ${cell} in its strip`).to.be.within(4.5, 11);
          expect((point.angle - start + 360) % 360, `cell ${cell} between its divisions`).to.be.within(
            0,
            (end - start + 360) % 360,
          );
        }
      });
  });

  it('stretches Arabic sign names inside the double circle and reverses their order in the south', () => {
    const { a, svg, labels } = arabicRete();
    const southernLabels = arabicRete('333900S 1511200E').labels;
    expect(labels.slice(60).map(({ text }) => text)).to.deep.equal(Astrolabe.ARABIC_ZODIAC);
    expect(southernLabels.slice(60).map(({ text }) => text)).to.deep.equal([...Astrolabe.ARABIC_ZODIAC].reverse());
    bentOutlines(svg)
      .slice(60)
      .forEach((points, sign) => {
        const name = Astrolabe.ARABIC_ZODIAC[sign];
        const [start, end] = [eclipticAngle(30 * sign + 30), eclipticAngle(30 * sign)];
        const width = (end - start + 360) % 360;
        const offsets = points.map(({ angle }) => (angle - start + 360) % 360);
        for (const point of points) expect(depth(a, point), `${name} inside the double circle`).to.be.within(12.5, 25);
        expect(Math.max(...offsets), `${name} in its sign`).to.be.at.most(width);
        // Without elongation, each name covers less than two thirds of its sign.
        expect(Math.max(...offsets) - Math.min(...offsets), `${name} stretched`).to.be.at.least(0.75 * width);
      });
  });

  it('faces the ecliptic numbers and names outwards', () => {
    const { a, svg, labels } = arabicRete();
    expect(labels.every(({ side }) => side === 1)).to.equal(true);
    // On their shared baseline, ل (30) reaches farther out than يب (12).
    const outlines = bentOutlines(svg);
    const [yaBa, lam] = [outlines[1], outlines[4]].map((points) => Math.min(...points.map((point) => depth(a, point))));
    expect(lam).to.be.lessThan(yaBa - 1);
  });
});
