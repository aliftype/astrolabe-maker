import svgpath from 'svgpath';
import { describe, expect, it, vi } from 'vitest';

import { Astrolabe, type InscriptionLanguage, type ReteType } from '../../src/astrolabe.ts';
import { type GraphicsContext, MM } from '../../src/graphics/graphics-context.ts';
import { cutOutline } from '../../src/graphics/laser.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { fontFor } from '../../src/graphics/font.ts';
import { type Box, shapeText } from '../../src/graphics/text-layout.ts';
import { inscriptionText } from '../../src/inscriptions.ts';
import { insertKashida } from '../../src/kashida.ts';
import * as AstroMath from '../../src/math/astro-math.ts';
import { readReteDrawing } from '../../src/pages/drawing.ts';
import * as RetePrintEngine from '../../src/pages/rete-print-engine.ts';
import { Star } from '../../src/star.ts';
import {
  bentOutlines,
  drawnArcs,
  loadFonts,
  loadKashida,
  loadPathops,
  parseDrawing,
  unscaledAstrolabe,
  uprightTexts,
  writtenTexts,
} from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

/** Obliquity in radians used to draw the rete's tropics. */
const OBLIQUITY = (23.44 * Math.PI) / 180;

/** The 3° scale has 60 numbered cells and 12 sign names, drawn after the star names. */
const RING_LABELS = 72;

function starName(language: InscriptionLanguage, star: Star): string {
  return inscriptionText(language, 'stars', star.key);
}

/** Render the selected rete with Arabic inscriptions and abjad numerals. Keep the astrolabe, SVG and labels. */
function arabicRete(
  location?: string,
  reteType: ReteType = 'traditional-simple',
): { a: Astrolabe; svg: string; labels: { text: string; side: number }[] } {
  const a = unscaledAstrolabe();
  a.reteType = reteType;
  a.eclipticDivision = 3;
  a.inscriptionLanguage = 'ar';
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

/** Page coordinates relative to the centre, with y down. */
type Point = { x: number; y: number };

/** Use brass fills to identify the traditional frame. */
function traditionalReteAstrolabe(location?: string): Astrolabe {
  const a = unscaledAstrolabe();
  a.fillsShapes = true;
  if (location) a.location.setLocation(location);
  return a;
}

/**
 * Returns an astrolabe with the modern rete, its star names curved, and inscriptions in a language, at the given
 * location or the default one.
 */
function curvedNamesAstrolabe(language: InscriptionLanguage, location?: string): Astrolabe {
  const a = traditionalReteAstrolabe(location);
  a.reteType = 'modern';
  a.hasCurvedStarNames = true;
  a.inscriptionLanguage = language;
  return a;
}

/**
 * Find the baseline centre relative to the rete centre, with y up. Inside the ring use the ecliptic centre. Outside
 * it, the centre approaches the pole as the radius grows.
 */
function curvedNameCentre(a: Astrolabe, radius: number): Point {
  const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
  const step = radius > zodiacRadius ? (radius - zodiacRadius) / (a.innerLimbRadius - zodiacRadius) : 0;
  return { x: 0, y: (a.capricornRadius - zodiacRadius) * (1 - step) };
}

/**
 * Capture each curved star name without kashidas, its ink, baseline radius and centre bearing clockwise from the top
 * in degrees. Side 1 faces outwards and −1 inwards.
 */
function curvedStarNames(a: Astrolabe): { name: string; bearing: number; radius: number; side: number; ink: Box }[] {
  const names = Star.getStarsList(a.location.latHemisphere).map((star) => starName(a.inscriptionLanguage, star));
  const bent = vi.spyOn(SVGToolKit, 'fillBentText');
  const serif = fontFor(fonts, 'serif', a.inscriptionLanguage)!;
  const circular: { name: string; bearing: number; radius: number; side: number; ink: Box }[] = [];
  /** Record circular labels and the current font size on the selected side. */
  const recordOn = (side: 1 | -1) => (ctx: GraphicsContext, name: string, angle: number, radius: number) => {
    circular.push({ name, bearing: angle + 90, radius, side, ink: shapeText(serif, name, ctx.fontSize).inkBox() });
  };
  const outside = vi.spyOn(SVGToolKit, 'drawOutsideCircularText').mockImplementation(recordOn(1));
  const inside = vi.spyOn(SVGToolKit, 'drawInsideCircularText').mockImplementation(recordOn(-1));
  RetePrintEngine.createRete(fonts, a);
  const drawn = [
    ...bent.mock.calls.map(([, face, size, text, angle, radius, side]) => ({
      name: text.replaceAll('ـ', ''),
      bearing: (angle * 180) / Math.PI + 90,
      radius,
      side,
      ink: shapeText(face, text, size).inkBox(),
    })),
    ...circular,
  ];
  for (const spy of [bent, outside, inside]) spy.mockRestore();
  return drawn.filter(({ name }) => names.includes(name));
}

/** Returns the polygons of each brass-filled path in the rete. */
function brass(svg: string): Point[][][] {
  return [...svg.matchAll(/<path d="([^"]+)" fill="#dfc88d"/g)].map(([, d]) =>
    d
      .split('M')
      .filter(Boolean)
      .map((polygon) =>
        [...polygon.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x) - 306, y: Number(y) - 396 })),
      ),
  );
}

function hasCornerAt(shape: Point[][], { x, y }: Point): boolean {
  return shape.some((polygon) => polygon.some((corner) => Math.hypot(corner.x - x, corner.y - y) < 0.01));
}

/** Test the shape's polygons with the even–odd rule. */
function isInside(shape: Point[][], { x, y }: Point): boolean {
  let crossings = 0;
  for (const polygon of shape) {
    polygon.forEach((from, i) => {
      const to = polygon[(i + 1) % polygon.length];
      if (from.y > y !== to.y > y && from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x) > x) crossings++;
    });
  }
  return crossings % 2 === 1;
}

/** Project the star at the selected epoch. */
function starPlace(a: Astrolabe, star: Star): Point {
  const { precessedRA, precessedDec } = AstroMath.precess(star.ra, star.dec, AstroMath.getT(a.epochYear));
  const sign = a.location.latHemisphere === 'S' ? -1 : 1;
  const angle = ((sign * 15 * precessedRA + 180) * Math.PI) / 180;
  const radius = a.equatorRadius * Math.tan(((90 - sign * precessedDec) * Math.PI) / 360);
  return { x: radius * Math.cos(angle), y: -radius * Math.sin(angle) };
}

/** The ring extends 25 units inwards from the ecliptic. */
function isOnRing(a: Astrolabe, point: Point): boolean {
  return depth(a, point) > 0 && depth(a, point) < 25;
}

/** Ecliptic latitude in degrees. */
function eclipticLatitude({ ra, dec }: Star): number {
  const [alpha, delta] = [(15 * ra * Math.PI) / 180, (dec * Math.PI) / 180];
  const sine = Math.sin(delta) * Math.cos(OBLIQUITY) - Math.cos(delta) * Math.sin(OBLIQUITY) * Math.sin(alpha);
  return (Math.asin(sine) * 180) / Math.PI;
}

describe('RetePrintEngine', () => {
  it.each([1, 3] as const)(
    'keeps the %d° scale, frame and star names in place when changing numerals',
    (eclipticDivision) => {
      loadPathops();
      const a = traditionalReteAstrolabe();
      a.eclipticDivision = eclipticDivision;
      const draw = () => {
        const names = new Map<string, string>();
        const page = RetePrintEngine.drawRetePage(fonts, a, names);
        const svg = page.toSVG();
        const first = a.scaleNumber(eclipticDivision === 3 ? 6 : 10);
        expect(svg.match(new RegExp(`aria-label="${first}"`, 'g'))).to.have.length(12);
        expect(names.size).to.be.above(0);
        return { outline: cutOutline(page.toLaserPage()), names };
      };
      const original = draw();
      a.scaleNumerals = 'abjad';
      expect(draw()).to.deep.equal(original);
    },
  );

  it('draws 3° divisions, 6° cells and a double circle on the ecliptic ring', () => {
    let rete!: ReturnType<typeof arabicRete>;
    const radii = drawnArcs(() => (rete = arabicRete())).map(({ radius }) => Number(radius.toFixed(3)));
    const { a, svg } = rete;
    // The lines from the ecliptic circle, from Aries 0: every 3° across the outer strip, every 6° across the strip of
    // the numbers too, and between the signs to the circle under their names, half a millimetre from the inner edge.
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
      const expected = longitude % 30 === 0 ? 25 - 0.5 * MM : longitude % 6 === 0 ? 11 : 4.5;
      expect(depth(a, end), `the depth of ${longitude}°`).to.be.closeTo(expected, 0.01);
      const sine = (start.x * end.y - start.y * end.x) / (Math.hypot(start.x, start.y) * Math.hypot(end.x, end.y));
      expect(sine, `${longitude}° toward the rete's centre`).to.be.closeTo(0, 1e-4);
    });
    // The circles between the strips.
    const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
    for (const circle of [4.5, 11, 12.5]) expect(radii).to.include(Number((zodiacRadius - circle).toFixed(3)));
    // Omit the 1° ticks and the labels 10 and 20.
    expect(svg).to.not.match(/aria-label="\d"/);
  });

  it('numbers each sign’s 6° cells from 6 to 30 in the north and from 30 to 6 in the south', () => {
    const { a, svg, labels } = arabicRete();
    const numbers = ['و', 'يب', 'يح', 'كد', 'ل'];
    const southernLabels = arabicRete('333900S 1511200E').labels;
    const inEachSign = (sign: string[]) => Array.from({ length: 12 }, () => sign).flat();
    expect(labels.slice(-RING_LABELS, -12).map(({ text }) => text)).to.deep.equal(inEachSign(numbers));
    expect(southernLabels.slice(-RING_LABELS, -12).map(({ text }) => text)).to.deep.equal(
      inEachSign([...numbers].reverse()),
    );
    bentOutlines(svg)
      .slice(-RING_LABELS, -12)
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
    const signNames = a.signNames;
    expect(labels.slice(-12).map(({ text }) => text)).to.deep.equal(signNames);
    expect(southernLabels.slice(-12).map(({ text }) => text)).to.deep.equal([...signNames].reverse());
    bentOutlines(svg)
      .slice(-12)
      .forEach((points, sign) => {
        const name = signNames[sign];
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
    expect(labels.slice(-RING_LABELS).every(({ side }) => side === 1)).to.equal(true);
    // On their shared baseline, ل (30) reaches farther out than يب (12).
    const outlines = bentOutlines(svg).slice(-RING_LABELS);
    const [yaBa, lam] = [outlines[1], outlines[4]].map((points) => Math.min(...points.map((point) => depth(a, point))));
    expect(lam).to.be.lessThan(yaBa - 1);
  });

  it('labels traditional rete stars in Arabic', () => {
    for (const location of [undefined, '333900S 1511200E']) {
      const { a, svg, labels } = arabicRete(location);
      // Collect curved names before the ecliptic labels and include the straight names.
      const written = [
        ...labels.slice(0, -RING_LABELS).map(({ text }) => text),
        ...writtenTexts(svg).map(({ text }) => text),
      ];
      const shown = Star.getStarsList(a.location.latHemisphere).filter((star) => !isOnRing(a, starPlace(a, star)));
      // Use short names where space is tight.
      const starOf = (text: string) =>
        shown.find((star) => [starName('ar', star), inscriptionText('ar', 'short-stars', star.key)].includes(text));
      expect(written.map((text) => starOf(text)?.key).sort()).to.deep.equal(shown.map(({ key }) => key).sort());
    }
  });

  it('marks every ten minutes of right ascension and lengthens the hour marks', () => {
    const a = unscaledAstrolabe();
    a.reteType = 'modern';
    const svg = RetePrintEngine.createRete(fonts, a);
    const ticks = [...svg.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)]
      .map((match) => match.slice(1).map(Number))
      .filter(
        ([x, y, x1, y1]) =>
          Math.abs(Math.hypot(x - 306, y - 396) - a.plateRadius) < 0.01 && Math.hypot(x1 - x, y1 - y) < 7,
      );
    expect(ticks).to.have.length(24 * 6);
    ticks.forEach(([x, y, x1, y1], i) => {
      const angle = (i * Math.PI) / 72;
      expect(x - 306).to.be.closeTo(a.plateRadius * Math.cos(angle), 0.001);
      expect(y - 396).to.be.closeTo(a.plateRadius * Math.sin(angle), 0.001);
      expect(Math.hypot(x1 - x, y1 - y)).to.be.closeTo(i % 6 ? 2.7 : 5.4, 0.002);
    });
  });

  it('draws each named star once at its constellation vertex and sizes it by brightness', () => {
    for (const location of [undefined, '333900S 1511200E']) {
      const a = traditionalReteAstrolabe(location);
      a.reteType = 'modern';
      a.epochYear = 2050;
      let svg = '';
      const dots = drawnArcs(() => (svg = RetePrintEngine.createRete(fonts, a))).filter(({ radius }) => radius < 3);
      expect(dots.length).to.be.above(200);
      const lines = /<path d="([^"]+)" [^>]*stroke-dasharray=/.exec(svg)![1];
      const ends = [...lines.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((match) => match.slice(1).map(Number));
      const radiusOf = (key: Star['key']) => {
        const star = Star.getStarsList(a.location.latHemisphere).find((star) => star.key === key)!;
        const at = starPlace(a, star);
        const near = (x: number, y: number) => Math.hypot(x - 306 - at.x, y - 396 - at.y) < 0.01;
        const matches = dots.filter(({ x, y }) => near(x, y));
        expect(matches, key).to.have.length(1);
        expect(
          ends.some(([x, y]) => near(x, y)),
          key,
        ).to.equal(true);
        return matches[0].radius;
      };
      expect(radiusOf('sirius')).to.be.above(radiusOf('rigel'));
      expect(radiusOf('rigel')).to.be.above(radiusOf('bellatrix'));
    }
  });

  it('labels modern rete stars in Arabic', () => {
    for (const location of [undefined, '333900S 1511200E']) {
      const { a, svg } = arabicRete(location, 'modern');
      const written = writtenTexts(svg).map(({ text }) => text);
      const names = Star.getStarsList(a.location.latHemisphere).map((star) => starName('ar', star));
      expect(written.sort()).to.deep.equal(names.sort());
    }
  });

  it('moves a modern rete label left to avoid a star on the right', () => {
    for (const language of ['en', 'ar'] as const) {
      for (const location of [undefined, '333900S 1511200E']) {
        const a = traditionalReteAstrolabe(location);
        a.reteType = 'modern';
        a.inscriptionLanguage = language;
        const svg = RetePrintEngine.createRete(fonts, a);
        // The name starts on the left (−1) or right (1) of its star.
        const sideOf = (star: Star) => {
          const name = starName(language, star);
          const { matrix } = writtenTexts(svg).find(({ text }) => text === name)!;
          return Math.sign(matrix[4] - 306 - starPlace(a, star).x);
        };
        // Bellatrix lies 15.5 units left of Betelgeuse, leaving too little room on the right for its name.
        const [betelgeuse, bellatrix] = Star.getStarsList(a.location.latHemisphere).filter(({ key }) =>
          ['betelg', 'betelgeuse', 'bellatrix'].includes(key),
        );
        expect(sideOf(bellatrix), `${language} ${location}`).to.equal(-1);
        expect(sideOf(betelgeuse), `${language} ${location}`).to.equal(1);
      }
    }
  });

  it('keeps modern rete labels clear of the ecliptic ring', () => {
    for (const language of ['en', 'ar'] as const) {
      for (const location of [undefined, '333900S 1511200E']) {
        const a = traditionalReteAstrolabe(location);
        a.reteType = 'modern';
        a.inscriptionLanguage = language;
        const face = fontFor(fonts, 'serif', language)!;
        const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
        // The ring's centre, from the centre of the page with y down.
        const centre = { x: 0, y: zodiacRadius - a.capricornRadius };
        const svg = RetePrintEngine.createRete(fonts, a);
        for (const { text: name, x, y } of uprightTexts(svg)) {
          // The name's ink, from the ring's centre.
          const ink = shapeText(face, name, SVGToolKit.FONT_SIZES.small).inkBox();
          const [left, right] = [ink.left, ink.right].map((inkX) => x - 306 + inkX - centre.x);
          const [top, bottom] = [ink.top, ink.bottom].map((inkY) => y - 396 - inkY - centre.y);
          const nearest = Math.hypot(Math.max(left, 0, -right), Math.max(top, 0, -bottom));
          const farthest = Math.hypot(Math.max(-left, right), Math.max(-top, bottom));
          expect(nearest >= zodiacRadius || farthest <= zodiacRadius - 25, `${language} ${name}`).to.equal(true);
        }
      }
    }
  });

  describe('with curved star names', () => {
    it('labels modern rete stars in Arabic', () => {
      for (const location of [undefined, '333900S 1511200E']) {
        const a = curvedNamesAstrolabe('ar', location);
        const written = curvedStarNames(a).map(({ name }) => name);
        const names = Star.getStarsList(a.location.latHemisphere).map((star) => starName('ar', star));
        expect(written.sort()).to.deep.equal(names.sort());
      }
    });

    it('stretches Arabic star names on the modern rete to 1.5 times the widest name', () => {
      const face = fontFor(fonts, 'serif', 'ar')!;
      for (const location of [undefined, '333900S 1511200E']) {
        const a = curvedNamesAstrolabe('ar', location);
        const widest = Math.max(
          ...Star.getStarsList(a.location.latHemisphere).map((star) => {
            const { left, right } = shapeText(
              face,
              insertKashida(starName('ar', star)),
              SVGToolKit.FONT_SIZES.small,
            ).inkBox();
            return right - left;
          }),
        );
        for (const { name, ink } of curvedStarNames(a)) {
          expect(ink.right - ink.left, `${location} ${name}`).to.be.closeTo(1.5 * widest, 0.5);
        }
      }
    });

    it('moves a modern rete label left to avoid a star on the right', () => {
      for (const language of ['en', 'ar'] as const) {
        for (const location of [undefined, '333900S 1511200E']) {
          const a = curvedNamesAstrolabe(language, location);
          const names = curvedStarNames(a);
          // For upright text, the name lies to the right (1) or left (−1) of its star.
          const sideOf = (star: Star) => {
            const text = starName(language, star);
            const { bearing, radius, side } = names.find(({ name }) => name === text)!;
            const centre = curvedNameCentre(a, radius);
            const { x, y } = starPlace(a, star);
            const starBearing = (Math.atan2(x - centre.x, -y - centre.y) * 180) / Math.PI;
            return Math.sign(side * (((bearing - starBearing + 540) % 360) - 180));
          };
          // Bellatrix lies 15.5 units left of Betelgeuse, leaving too little room on the right for its name.
          const [betelgeuse, bellatrix] = Star.getStarsList(a.location.latHemisphere).filter(({ key }) =>
            ['betelg', 'betelgeuse', 'bellatrix'].includes(key),
          );
          expect(sideOf(bellatrix), `${language} ${location}`).to.equal(-1);
          expect(sideOf(betelgeuse), `${language} ${location}`).to.equal(1);
        }
      }
    });

    it('keeps modern rete labels clear of the ecliptic ring', () => {
      for (const language of ['en', 'ar'] as const) {
        for (const location of [undefined, '333900S 1511200E']) {
          const a = curvedNamesAstrolabe(language, location);
          const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
          const eclipticCentre = curvedNameCentre(a, 0);
          const names = curvedStarNames(a);
          expect(names).to.have.length(Star.getStarsList(a.location.latHemisphere).length);
          for (const { name, bearing, radius, side, ink } of names) {
            // Sample the ink boundary relative to the label circle and measure distances from the ecliptic centre.
            const centre = curvedNameCentre(a, radius);
            const half = (ink.right - ink.left) / 2 / radius;
            const [inner, outer] =
              side > 0 ? [radius + ink.bottom, radius + ink.top] : [radius - ink.top, radius - ink.bottom];
            const distances = [-1, -0.5, 0, 0.5, 1].flatMap((part) =>
              [inner, outer].map((r) => {
                const angle = (bearing * Math.PI) / 180 + part * half;
                return Math.hypot(centre.x + r * Math.sin(angle), centre.y + r * Math.cos(angle) - eclipticCentre.y);
              }),
            );
            const isOffRing = Math.min(...distances) >= zodiacRadius || Math.max(...distances) <= zodiacRadius - 25;
            expect(isOffRing, `${language} ${name}`).to.equal(true);
          }
        }
      }
    });
  });

  it('points to stars in open spaces without piercing the brass', () => {
    for (const location of [undefined, '333900S 1511200E']) {
      const a = traditionalReteAstrolabe(location);
      const svg = RetePrintEngine.createRete(fonts, a);
      const shapes = brass(svg);
      for (const star of Star.getStarsList(a.location.latHemisphere)) {
        const place = starPlace(a, star);
        if (isOnRing(a, place)) continue;
        const pointers = shapes.filter((shape) => hasCornerAt(shape, place));
        expect(pointers, `the pointer at ${star.key}`).to.have.length(1);
        const covering = shapes.filter((shape) => !pointers.includes(shape) && isInside(shape, place));
        expect(covering, `the brass over ${star.key}`).to.have.length(0);
      }
      // The only white left is the page.
      expect(svg.match(/fill="#ffffff"/g)).to.have.length(1);
    }
  });

  it('leaves out the stars on the ecliptic ring more than 1° from the ecliptic', () => {
    const a = traditionalReteAstrolabe('333900S 1511200E');
    const shapes = brass(RetePrintEngine.createRete(fonts, a));
    const onRing = Star.getStarsList('S').filter((star) => isOnRing(a, starPlace(a, star)));
    expect(onRing.map(({ key }) => key)).to.deep.equal(['aldebaran', 'spica']);
    for (const star of onRing) {
      expect(Math.abs(eclipticLatitude(star)), star.key).to.be.above(1);
      const pointers = shapes.filter((shape) => hasCornerAt(shape, starPlace(a, star)));
      expect(pointers, `a pointer at ${star.key}`).to.have.length(0);
    }
  });

  it('points from the outer edge to a star on the ring within 1° of the ecliptic', () => {
    const regulus = new Star('regulus', 10.1395, 11.96722222);
    const getStarsList = Star.getStarsList;
    const starsList = vi
      .spyOn(Star, 'getStarsList')
      .mockImplementation((hemisphere) => [...getStarsList(hemisphere), regulus]);
    const a = traditionalReteAstrolabe();
    const shapes = brass(RetePrintEngine.createRete(fonts, a));
    starsList.mockRestore();
    const place = starPlace(a, regulus);
    expect(Math.abs(eclipticLatitude(regulus))).to.be.below(1);
    expect(isOnRing(a, place)).to.equal(true);
    // Nearest point on the ecliptic to Regulus. The ecliptic centre lies above the rete centre.
    const zodiacRadius = (a.capricornRadius + a.cancerRadius) / 2;
    const centre = { x: 0, y: zodiacRadius - a.capricornRadius };
    const scale = zodiacRadius / Math.hypot(place.x - centre.x, place.y - centre.y);
    const edge = { x: centre.x + (place.x - centre.x) * scale, y: centre.y + (place.y - centre.y) * scale };
    expect(shapes.filter((shape) => hasCornerAt(shape, edge))).to.have.length(1);
    expect(shapes.filter((shape) => hasCornerAt(shape, place))).to.have.length(0);
  });

  it('records each star label’s path for the template', () => {
    const styles: Partial<Astrolabe>[] = [
      { reteType: 'traditional-simple' },
      { reteType: 'traditional-ornate' },
      { reteType: 'modern' },
      { reteType: 'modern', hasCurvedStarNames: true },
      { reteType: 'traditional-ornate', inscriptionLanguage: 'ar' },
      { reteType: 'modern', hasCurvedStarNames: true, inscriptionLanguage: 'ar' },
    ];
    for (const style of styles) {
      const written = new Map<string, string>();
      const page = RetePrintEngine.createRete(fonts, Object.assign(new Astrolabe(), style), written);
      expect(written.size, JSON.stringify(style)).to.be.above(10);
      for (const [text, line] of written) {
        // Bounds of the rendered text outline.
        const outline = [...page.matchAll(/<path [^>]*aria-label="([^"]*)"[^>]*>/g)].find(
          ([, label]) => label === text,
        )![0];
        const [, transform] = /transform="([^"]*)"/.exec(outline) ?? [];
        const [xs, ys]: number[][] = [[], []];
        svgpath(/ d="([^"]*)"/.exec(outline)![1])
          .transform(transform ?? '')
          .iterate((_, index, x, y) => {
            if (!index) return;
            xs.push(x);
            ys.push(y);
          });
        // Allow a margin around the bounds.
        const isNear = ([x, y]: number[], margin: number) =>
          x >= Math.min(...xs) - margin &&
          x <= Math.max(...xs) + margin &&
          y >= Math.min(...ys) - margin &&
          y <= Math.max(...ys) + margin;
        // Use the start and final endpoint of the path in page coordinates.
        const ends: number[][] = [];
        svgpath(line)
          .translate(306, 396)
          .abs()
          .iterate((segment, index, x, y) => {
            if (index === 0) ends.push([Number(segment[1]), Number(segment[2])]);
            else ends[1] = segment[0] === 'H' ? [Number(segment[1]), y] : segment.slice(-2).map(Number);
          });
        // Check the midpoint closely but allow more room at the ends because bending changes how far each letter
        // reaches.
        const message = `${text} in ${JSON.stringify(style)}: ${JSON.stringify(ends)}`;
        expect(isNear([(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2], 1), message).to.equal(true);
        expect(
          ends.every((end) => isNear(end, 3)),
          message,
        ).to.equal(true);
      }
    }
  });

  it('reimports a path for each star label, including stretched and abbreviated names', () => {
    loadPathops();
    const a = Object.assign(new Astrolabe(), {
      reteType: 'modern',
      hasCurvedStarNames: true,
      inscriptionLanguage: 'ar',
    } satisfies Partial<Astrolabe>);
    const written = new Map<string, string>();
    RetePrintEngine.createRete(fonts, a, written);
    const drawing = readReteDrawing(parseDrawing(RetePrintEngine.createReteTemplate(fonts, a)), a.plateRadius);
    for (const star of Star.getStarsList('N').filter((it) => !isOnRing(a, starPlace(a, it)))) {
      const texts = [starName('ar', star), inscriptionText('ar', 'short-stars', star.key)];
      const isWritten = [...written.keys()].some((text) => texts.includes(text.replaceAll('\u{640}', '')));
      expect(drawing.nameLines.has(star.key), star.key).to.equal(isWritten);
    }
    expect(drawing.nameLines.size).to.be.above(10);
  });

  it('cuts the configured pin hole when enlarging a rete made from a template', () => {
    loadPathops();
    const a = new Astrolabe().withSettings({ shapeOption: 'classic', materDiameter: 120, reteType: 'modern' });
    const drawing = parseDrawing(RetePrintEngine.createReteTemplate(fonts, a));
    a.reteDrawing = readReteDrawing(drawing, a.plateRadius);
    a.materDiameter = 300;
    const outline = cutOutline(RetePrintEngine.drawRetePage(fonts, a).toLaserPage({ partsOnly: true }));
    const radii: number[] = [];
    svgpath(outline)
      .abs()
      .iterate((segment) => {
        if (segment[0] === 'M') radii.push(Math.hypot(segment[1] - 306, segment[2] - 396));
      });
    expect((Math.min(...radii) * 2) / MM).to.be.closeTo(6.5, 0.01);
    expect(Math.max(...radii) / a.drawingScale).to.be.closeTo(a.plateRadius, 0.01);
  });

  it('reproduces the built-in rete when importing its template', () => {
    loadPathops();
    const a = new Astrolabe();
    // Bounds of the path segment endpoints.
    const bounds = (data: string) => {
      const [xs, ys]: number[][] = [[], []];
      svgpath(data).iterate((_, index, x, y) => {
        if (index) {
          xs.push(x);
          ys.push(y);
        }
      });
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const drawn = bounds(
      svgpath(cutOutline(RetePrintEngine.drawRetePage(fonts, a).toLaserPage()))
        .translate(-306, -396)
        .scale(1 / a.drawingScale)
        .toString(),
    );
    const drawing = readReteDrawing(parseDrawing(RetePrintEngine.createReteTemplate(fonts, a)), a.plateRadius);
    bounds(drawing.outline).forEach((value, i) => expect(value).to.be.closeTo(drawn[i], 0.01));
    expect(drawing.nameLines.size).to.be.above(10);
  });

  it('places star names from a template where the built-in rete places them', () => {
    loadPathops();
    // Use the modern rete's straight label paths. Reversing a label to read towards its star preserves its bounds
    // only on a straight path.
    const styles: Partial<Astrolabe>[] = [{ reteType: 'modern' }, { reteType: 'modern', inscriptionLanguage: 'ar' }];
    // Index the centres of text bounds by label, ignoring kashidas.
    const middles = (page: string) => {
      const found = new Map<string, number[]>();
      for (const [element, text] of page.matchAll(/<path [^>]*aria-label="([^"]*)"[^>]*>/g)) {
        const [, transform] = /transform="([^"]*)"/.exec(element) ?? [];
        const [xs, ys]: number[][] = [[], []];
        svgpath(/ d="([^"]*)"/.exec(element)![1])
          .transform(transform ?? '')
          .iterate((_, index, x, y) => {
            if (!index) return;
            xs.push(x);
            ys.push(y);
          });
        const middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
        found.set(text.replaceAll('\u{640}', ''), middle);
      }
      return found;
    };
    for (const style of styles) {
      const a = Object.assign(new Astrolabe(), style);
      const custom = Object.assign(new Astrolabe(), style);
      custom.reteDrawing = readReteDrawing(parseDrawing(RetePrintEngine.createReteTemplate(fonts, a)), a.plateRadius);
      const [before, after] = [a, custom].map((it) => middles(RetePrintEngine.createRete(fonts, it)));
      const stars = Star.getStarsList('N').filter((star) => before.has(starName(a.inscriptionLanguage, star)));
      expect(stars.length, JSON.stringify(style)).to.be.above(10);
      for (const star of stars) {
        const name = starName(a.inscriptionLanguage, star);
        // Use the short form if the full name cannot fit at the custom rete's usual size.
        const written = after.get(name) ?? after.get(inscriptionText(a.inscriptionLanguage, 'short-stars', star.key));
        const [[x0, y0], [x1, y1]] = [before.get(name)!, written!];
        expect(Math.hypot(x1 - x0, y1 - y0), `${name} in ${JSON.stringify(style)}`).to.be.below(1);
      }
    }
  });

  it('preserves full and abbreviated star names in the template', () => {
    loadPathops();
    // The traditional rete writes crowded names in their short forms.
    const styles: Partial<Astrolabe>[] = [
      { reteType: 'traditional-simple', inscriptionLanguage: 'ar', scaleNumerals: 'abjad', eclipticDivision: 3 },
      { reteType: 'traditional-ornate', inscriptionLanguage: 'ar', scaleNumerals: 'abjad', eclipticDivision: 3 },
    ];
    // Record whether each star has its full name, a short name or no label.
    const forms = (page: string) => {
      const texts = new Set(
        [...page.matchAll(/aria-label="([^"]*)"/g)].map(([, text]) => text.replaceAll('\u{640}', '')),
      );
      return Star.getStarsList('N').map((star) => {
        const [full, short] = [starName('ar', star), inscriptionText('ar', 'short-stars', star.key)];
        return texts.has(full) ? 'full' : texts.has(short) ? 'short' : 'none';
      });
    };
    for (const style of styles) {
      const a = Object.assign(new Astrolabe(), style);
      const custom = Object.assign(new Astrolabe(), style);
      custom.reteDrawing = readReteDrawing(parseDrawing(RetePrintEngine.createReteTemplate(fonts, a)), a.plateRadius);
      const [before, after] = [a, custom].map((it) => forms(RetePrintEngine.createRete(fonts, it)));
      expect(before, JSON.stringify(style)).to.include('short');
      expect(after, JSON.stringify(style)).to.deep.equal(before);
    }
  });
});
