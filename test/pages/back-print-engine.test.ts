import { describe, expect, it, vi } from 'vitest';

import { type ArabicMonths, Astrolabe } from '../../src/astrolabe.ts';
import { FontFaceSet, fontFor } from '../../src/graphics/font.ts';
import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { geolong, getT, normal, toDegrees, toRadians } from '../../src/math/astro-math.ts';
import * as BackPrintEngine from '../../src/pages/back-print-engine.ts';
import { applySettings, loadPreset } from '../../src/ui/settings.ts';
import {
  bentOutlines,
  circlesIn,
  drawnTexts,
  loadFonts,
  loadKashida,
  setArabicFeatures,
  unscaledAstrolabe,
  uprightTexts,
  writtenTexts,
} from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

/** Omit the unequal hours and cotangent scale so their curved abjad labels do not affect the count. */
function withoutInnerScales(a: Astrolabe): void {
  a.topLeft = 'blank';
  a.topRight = 'blank';
  a.showCotangentScale = false;
}

/** Left and right ink edges along the baseline, measured from the bottom of the circle. */
function signatureEdges(calls: Parameters<typeof SVGToolKit.fillBentText>[]) {
  const edges = calls.map(([, face, size, text, angle, radius]) => {
    const run = shapeText(face, text, size);
    const start = (Math.PI / 2 - angle) * radius - run.width / 2;
    const { left, right } = run.inkBox();
    return [start + left, start + right];
  });
  return [Math.min(...edges.map(([left]) => left)), Math.max(...edges.map(([, right]) => right))];
}

/** Points in a signature's consecutive text runs, in drawing units from the pivot. */
function signaturePoints(a: Astrolabe, svg: string, firstWord: string, runs: number) {
  const scale = a.drawingScale;
  const paths = [...svg.matchAll(/<path aria-label="([^"]*)" d="([^"]+)"/g)];
  const start = paths.findIndex(([, text]) => text.replaceAll('ـ', '').startsWith(firstWord));
  expect(start).to.be.at.least(0);
  return paths
    .slice(start, start + runs)
    .flatMap(([, , d]) =>
      [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [
        (Number(x) - 306) / scale,
        (Number(y) - 396) / scale,
      ]),
    );
}

/** Measure each end of the bent line against the lower edge of the shadow squares. */
function signatureGaps(a: Astrolabe, points: number[][]) {
  const side = a.shadowSquareRadius / Math.SQRT2;
  return [-1, 1].map((sign) => Math.min(...points.filter(([x]) => sign * x > 0).map(([, y]) => y)) - side);
}

describe('BackPrintEngine', () => {
  for (const concentricCalendar of [true, false]) {
    it(`aligns leap-year labels with their dates on the ${concentricCalendar ? 'concentric' : 'offset'} calendar`, () => {
      const a = new Astrolabe();
      a.epochYear = 2028;
      a.concentricCalendar = concentricCalendar;
      withoutInnerScales(a);
      const angleOfDay = (day: number) =>
        concentricCalendar ? -geolong(getT(2028) + day / 36525) : (-day * 360) / 366;
      const monthStarts = Array.from(
        { length: 13 },
        (_, month) => (Date.UTC(2028, month, 1) - Date.UTC(2028, 0, 1)) / 86400000,
      );
      const outsideText = vi.spyOn(SVGToolKit, 'drawOutsideCircularText');
      BackPrintEngine.createBack(fonts, a);
      const englishCalls = [...outsideText.mock.calls];
      outsideText.mockRestore();
      const englishMonths = englishCalls.filter(([, text]) => a.monthNames.includes(text));
      expect(englishMonths).to.have.length(12);
      englishMonths.forEach(([, , angle], month) => {
        const middle = monthStarts[month] + Math.trunc((monthStarts[month + 1] - monthStarts[month]) / 2);
        expect(angle, a.monthNames[month]).to.be.closeTo(angleOfDay(middle), 1e-9);
      });
      const numberRadius = englishMonths[0][3] + a.calendarDepth - 2 - 9;
      const englishDays = englishCalls.filter(([, , , radius]) => Math.abs(radius - numberRadius) < 1e-9);
      expect(englishDays[5][1], 'March 10').to.equal('10');
      expect(englishDays[5][2], 'March 10 angle').to.be.closeTo(angleOfDay(70) + (concentricCalendar ? 0 : 1), 1e-9);

      a.inscriptionLanguage = 'ar';
      a.scaleNumerals = 'abjad';
      a.backScaleLayout = 'cells';
      a.altitudeNumbering = 5;
      const fitLabels = vi.spyOn(SVGToolKit, 'fitLabelsInBand');
      const bentText = vi.spyOn(SVGToolKit, 'fillBentText');
      BackPrintEngine.createBack(fonts, a);
      const fits = fitLabels.mock.calls.map((args, i) => ({ args, result: fitLabels.mock.results[i].value }));
      const arabicCalls = [...bentText.mock.calls];
      fitLabels.mockRestore();
      bentText.mockRestore();
      const monthFit = fits.find(({ args }) => args[1].length === 12 && args[3] < a.backRimInnerRadius)!;
      expect(monthFit, 'Arabic calendar month band').to.not.equal(undefined);
      expect(monthFit.args[4], 'February spans 29 days').to.be.closeTo(
        toRadians(normal(angleOfDay(31) - angleOfDay(60))),
        1e-9,
      );
      const arabicMonths = arabicCalls.filter((call) => call[5] === monthFit.result.baselineRadius);
      expect(arabicMonths).to.have.length(12);
      arabicMonths.forEach((call, month) => {
        const middle = (monthStarts[month] + monthStarts[month + 1]) / 2;
        expect(toDegrees(call[4]), a.monthNames[month]).to.be.closeTo(angleOfDay(middle), 1e-9);
      });
      const dayFit = fits.find(({ args }) => args[2] === monthFit.args[3])!;
      const arabicDays = arabicCalls.filter((call) => call[5] === dayFit.result.baselineRadius);
      expect(arabicDays).to.have.length(67);
      // January has six five-day labels and February has five. The next label is March 5.
      expect(arabicDays[11][3]).to.equal(a.scaleNumber(5));
      expect(toDegrees(arabicDays[11][4]), 'March 5 label centred in its five-day cell').to.be.closeTo(
        angleOfDay(62.5),
        1e-9,
      );
    });
  }

  it('leaves the location name, longitude and time correction to the plate', () => {
    const a = new Astrolabe();
    const svg = BackPrintEngine.createBack(fonts, a);
    expect(svg).to.not.include(a.location.locationName);
    expect(svg).to.not.include('Longitude');
    expect(svg).to.not.include('Time correction');
  });

  it('uses abjad on every scale', () => {
    // The unequal hours, the cotangent scale and the shadow squares, then the arcs of the signs and the horizontal
    // shadow scales.
    const settingsList: Partial<Astrolabe>[] = [
      {},
      {
        topRight: 'arcs-of-the-signs-equal',
        bottomLeft: 'horizontal-shadow-scale',
        bottomRight: 'horizontal-shadow-scale',
      },
      { topRight: 'arcs-of-the-signs-projected' },
    ];
    for (const settings of settingsList) {
      const a = Object.assign(new Astrolabe(), settings);
      a.scaleNumerals = 'abjad';
      const textsWithDigits = BackPrintEngine.createBack(fonts, a).match(/aria-label="[^"]*[0-9][^"]*"/g);
      expect(textsWithDigits, JSON.stringify(settings)).to.equal(null);
    }
  });

  it.each(['cells', 'ticks'] as const)(
    'keeps the back rings in place when changing numerals with %s',
    (backScaleLayout) => {
      const a = new Astrolabe().withSettings({ backScaleLayout, showZodiacAndCalendar: true });
      const rings = circlesIn(BackPrintEngine.createBack(fonts, a));
      expect(a.hasDeepBackRings).to.equal(backScaleLayout === 'cells');
      a.scaleNumerals = 'abjad';
      expect(circlesIn(BackPrintEngine.createBack(fonts, a))).to.deep.equal(rings);
    },
  );

  it('numbers the altitude scale in abjad, each number in the cell ending at its value', () => {
    for (const [altitudeQuadrants, altitudeNumbering] of [
      ['upper', 5],
      ['all', 10],
    ] as const) {
      const a = unscaledAstrolabe();
      a.scaleNumerals = 'abjad';
      a.backScaleLayout = 'cells';
      a.altitudeQuadrants = altitudeQuadrants;
      a.altitudeNumbering = altitudeNumbering;
      // Exclude the zodiac ring's curved degree labels.
      a.showZodiacAndCalendar = false;
      withoutInnerScales(a);
      const numberOutlines = bentOutlines(BackPrintEngine.createBack(fonts, a));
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

  it.each(['ar', 'en'] as const)('keeps the chosen back scales with %s inscriptions', (inscriptionLanguage) => {
    const a = new Astrolabe().withSettings({
      inscriptionLanguage,
      showZodiacAndCalendar: false,
      altitudeNumbering: 10,
      topLeft: 'blank',
      topRight: 'blank',
      bottomLeft: 'blank',
      bottomRight: 'blank',
    });
    const numbers = (settings: Partial<Astrolabe>) =>
      drawnTexts(() => BackPrintEngine.createBack(fonts, a.withSettings(settings))).map(({ text }) => text);

    expect(numbers({ cotangentScaleLayout: 'cells' }))
      .to.include('45')
      .and.not.include('32');
    expect(numbers({ cotangentScaleLayout: 'ticks' }))
      .to.include('32')
      .and.not.include('45');

    a.showCotangentScale = false;
    a.topLeft = a.topRight = 'unequal-hours';
    expect(numbers({ unequalHourNumbers: 'quadrants' }).filter((n) => n === '6')).to.have.length(2);
    expect(numbers({ unequalHourNumbers: 'lines' })).to.include('11');

    a.topLeft = a.topRight = 'blank';
    a.bottomLeft = '12-shadow-square';
    expect(numbers({ shadowSquareNumbers: 'detailed' })).to.include.members(['3', '6', '9', '12']);
    expect(numbers({ shadowSquareNumbers: 'simple' }))
      .to.include('6')
      .and.not.include('3');
  });

  it('numbers the cotangent scale every 5 units, each number in the cell ending at its value', () => {
    const a = unscaledAstrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.cotangentScaleLayout = 'cells';
    a.showZodiacAndCalendar = false;
    a.topLeft = 'blank';
    a.topRight = 'blank';
    const cotangentRadius = a.backInnerRadius - 13;
    // Exclude the curved altitude labels on the rim.
    const numberOutlines = bentOutlines(BackPrintEngine.createBack(fonts, a)).filter((points) =>
      points.every(({ radius }) => radius < a.backInnerRadius + 1),
    );
    // Count clockwise from the top to 30 feet on the left and 45 fingers on the right.
    const shadowAngle = (shadow: number, gnomon: number) => (Math.atan(shadow / gnomon) * 180) / Math.PI;
    const feet = [5, 10, 15, 20, 25, 30].map((n) => [n, 180 + shadowAngle(n - 5, 7), 180 + shadowAngle(n, 7)]);
    const fingers = [5, 10, 15, 20, 25, 30, 35, 40, 45].map((n) => [
      n,
      180 - shadowAngle(n, 12),
      180 - shadowAngle(n - 5, 12),
    ]);
    const expected = [...feet, ...fingers];
    expect(numberOutlines).to.have.length(expected.length);
    numberOutlines.forEach((points, i) => {
      const [n, start, end] = expected[i];
      for (const { radius, angle } of points) {
        expect(radius, `${n} in the number band`).to.be.within(cotangentRadius + 5, cotangentRadius + 13);
        expect(angle, `${n} in the cell ending at its value`).to.be.within(start, end);
      }
    });
    // On a shared baseline, ل (30) extends further in than ه (5) when the letters face inwards.
    const [heh, lam] = [numberOutlines[0], numberOutlines[5]];
    const radii = (points: { radius: number }[]) => points.map(({ radius }) => radius);
    expect(Math.min(...radii(lam))).to.be.lessThan(Math.min(...radii(heh)) - 1);
    expect(Math.max(...radii(lam))).to.be.closeTo(Math.max(...radii(heh)), 1);
  });

  it('centres hours 1–6 in each quadrant near the outer curve', () => {
    const a = unscaledAstrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.unequalHourNumbers = 'quadrants';
    a.showZodiacAndCalendar = false;
    a.showCotangentScale = false;
    a.topLeft = 'unequal-hours';
    a.topRight = 'unequal-hours';
    const radius = a.backInnerRadius;
    // Exclude the curved altitude labels on the rim.
    const numberOutlines = bentOutlines(BackPrintEngine.createBack(fonts, a)).filter((points) =>
      points.every((point) => point.radius < radius + 1),
    );
    expect(numberOutlines).to.have.length(12);
    // Angle above the east–west line where the hour boundary crosses the circle, in degrees.
    const lineAngle = (hour: number, r: number) =>
      90 - (Math.acos((r / radius) * Math.sin((15 * hour * Math.PI) / 180)) * 180) / Math.PI;
    numberOutlines.forEach((points, i) => {
      const [isLeft, hour] = [i < 6, (i % 6) + 1];
      for (const { radius: r, angle } of points) {
        const above = isLeft ? angle - 270 : 90 - angle;
        const description = `${isLeft ? 'left' : 'right'} ${hour}`;
        expect(r, `${description} by the outer curve`).to.be.within(radius - 8, radius);
        expect(above, `${description} in its space`).to.be.within(lineAngle(hour - 1, r), lineAngle(hour, r));
      }
    });
    // On a shared baseline, ا (1) extends farther than ه (5) toward the centre on the left and toward the rim on the
    // right.
    const radii = (points: { radius: number }[]) => points.map((point) => point.radius);
    const [leftAlif, leftHeh, rightAlif, rightHeh] = [0, 4, 6, 10].map((i) => radii(numberOutlines[i]));
    expect(Math.min(...leftAlif)).to.be.lessThan(Math.min(...leftHeh) - 1);
    expect(Math.max(...leftAlif)).to.be.closeTo(Math.max(...leftHeh), 1);
    expect(Math.max(...rightAlif)).to.be.greaterThan(Math.max(...rightHeh) + 1);
    expect(Math.min(...rightAlif)).to.be.closeTo(Math.min(...rightHeh), 1);
  });

  it('labels horizontal shadows in gnomon lengths or sixths and puts Arabic numbers in cells', () => {
    for (const [inscriptionLanguage, horizontalShadowUnit] of [
      ['en', 'gnomon'],
      ['en', 'sixth'],
      ['ar', 'gnomon'],
      ['ar', 'sixth'],
    ] as const) {
      const a = unscaledAstrolabe();
      a.inscriptionLanguage = inscriptionLanguage;
      a.horizontalShadowUnit = horizontalShadowUnit;
      a.scaleNumerals = 'abjad';
      a.showCotangentScale = false;
      a.bottomLeft = 'horizontal-shadow-scale';
      a.bottomRight = 'horizontal-shadow-scale';
      const svg = BackPrintEngine.createBack(fonts, a);
      // The numbers in the scales' boxes, which run 182 units out from the centre and 23 units down to the fine marks.
      const numbers = uprightTexts(svg)
        .map(({ text, x, y }) => ({ x: x - 306, y: y - 396, text }))
        .filter(({ x, y }) => Math.abs(x) < 182 && y > 0 && y < 23);
      // Centre Arabic numbers in the preceding cells. Put English numbers 4 units past the ticks.
      const isArabic = inscriptionLanguage === 'ar';
      const expected = [-1, 1].flatMap((sign) =>
        [1, 2, 3, 4, 5, 6].map((division) => ({
          x: sign * (isArabic ? 28 * (division - 0.5) : 28 * division + 4),
          text: a.scaleNumber(horizontalShadowUnit === 'sixth' ? 6 * division : division),
        })),
      );
      const description = `${inscriptionLanguage} in ${horizontalShadowUnit}s`;
      const placed = numbers.map(({ x, text }) => ({ x, text }));
      expect(placed, description).to.deep.equal(expected);
      expect(new Set(numbers.map(({ y }) => y)).size, `${description} on one baseline`).to.equal(1);
    }
  });

  it('centres Arabic zodiac names in their signs and numbers the degrees in abjad', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.backScaleLayout = 'cells';
    a.altitudeNumbering = 5;
    // The wider rim accommodates labels at the altitude number size.
    expect(a.backRimInnerRadius).to.equal(a.materRadius - 43);
    withoutInnerScales(a);
    const outlines = bentOutlines(BackPrintEngine.createBack(fonts, a));
    // The names come first, then the degrees of each sign, the altitude numbers, and the calendar's month names and
    // day numbers.
    expect(outlines).to.have.length(12 + 12 * 6 + 18 * 2 + 12 + 67);
    const within = (
      points: { radius: number; angle: number }[],
      [inner, outer]: [number, number],
      [start, width]: [number, number],
      description: string,
    ) => {
      for (const { radius, angle } of points) {
        expect(radius, `${description} in its band`).to.be.within(inner, outer);
        expect((angle - start + 360) % 360, `${description} in its cell`).to.be.within(0, width);
      }
    };
    // Measured clockwise from the top, sign s spans 60 − 30s to 90 − 30s. Degrees increase anticlockwise.
    const R = a.materRadius;
    a.signNames.forEach((name, sign) => {
      within(outlines[sign], [R - 43, R - 29], [60 - 30 * sign, 30], name);
      for (let i = 0; i < 6; i++) {
        const degree = 5 * (i + 1);
        within(outlines[12 + 6 * sign + i], [R - 29, R - 17], [90 - 30 * sign - degree, 5], `${name} ${degree}`);
      }
    });
  });

  it('labels the calendar ring with Arabic months and abjad days', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.backScaleLayout = 'cells';
    a.altitudeNumbering = 5;
    a.concentricCalendar = true;
    // The calendar's bands are deep enough for its labels at the size of the altitude numbers, so the scales inside it
    // move in.
    expect(a.calendarDepth).to.equal(31);
    expect(a.backInnerRadius).to.equal(a.materRadius - 91);
    // After the rim's 120 outlines come the month names and the day numbers, every 5 days except at the end of a month.
    withoutInnerScales(a);
    const outlines = bentOutlines(BackPrintEngine.createBack(fonts, a)).slice(120);
    const [months, days] = [outlines.slice(0, 12), outlines.slice(12)];
    expect(days).to.have.length(Astrolabe.MONTHSDAYS.reduce((sum, length) => sum + Math.ceil(length / 5) - 1, 0));
    const calendarRadius = a.backRimInnerRadius - 7;
    const radii = (labels: { radius: number }[][]) => labels.flat().map(({ radius }) => radius);
    expect(Math.min(...radii(months)), 'month names').to.be.at.least(calendarRadius - 31);
    expect(Math.max(...radii(months)), 'month names').to.be.at.most(calendarRadius - 17);
    expect(Math.min(...radii(days)), 'day numbers').to.be.at.least(calendarRadius - 17);
    expect(Math.max(...radii(days)), 'day numbers').to.be.at.most(calendarRadius - 5);
  });

  it('keeps the dotted sign and month names of the simplified Arabic astrolabe inside their rings', async () => {
    const a = new Astrolabe();
    applySettings(a, (await loadPreset('preset-simplified-arabic')).settings);
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    const svg = BackPrintEngine.createBack(faces, a);
    // The calendar is off centre. Its outer edge is the largest circle inside the zodiac.
    const circles = circlesIn(svg).sort((a, b) => b.r - a.r);
    const rim = circles[0];
    const calendar = circles.find(({ r }) => r < a.backRimInnerRadius - 1)!;
    const labels = new Map(
      [...svg.matchAll(/<path aria-label="([^"]+)" d="([^"]+)"/g)].map(([, name, d]) => [name.replaceAll('ـ', ''), d]),
    );
    const check = (name: string, { x, y }: typeof rim, inner: number, outer: number) => {
      const points = [...labels.get(name)!.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)];
      expect(points.length, name).to.be.above(0);
      for (const [, px, py] of points) expect(Math.hypot(+px - x, +py - y), name).to.be.within(inner, outer);
    };
    for (const name of a.signNames) check(name, rim, a.backRimInnerRadius, rim.r - 15);
    for (const name of a.monthNames) check(name, calendar, calendar.r - a.calendarDepth, calendar.r - 10);
  });

  it('uses one size for Arabic ring labels with or without dots', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    for (const hasDots of [false, true]) {
      const a = new Astrolabe();
      a.inscriptionLanguage = 'ar';
      a.scaleNumerals = 'abjad';
      a.backScaleLayout = 'cells';
      a.altitudeNumbering = 5;
      if (hasDots) {
        setArabicFeatures(a, 'serif', 'normal');
        setArabicFeatures(a, 'numbers', "'ss02', 'ss05', 'ss06', 'ss07'");
      }
      const faces = new FontFaceSet(fonts);
      setInscriptionFonts(faces, a);
      BackPrintEngine.createBack(faces, a);
    }
    const sizes = new Set(fillBentText.mock.calls.map(([, , size]) => size));
    fillBentText.mockRestore();
    expect([...sizes]).to.deep.equal([8]);
  });

  it('writes the selected Arabic month names on the calendar ring', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.backScaleLayout = 'cells';
    a.altitudeNumbering = 5;
    // Skip the rim's 120 outlines to reach the month names and day numbers.
    const calendar = (arabicMonths: ArabicMonths) => {
      a.arabicMonths = arabicMonths;
      return bentOutlines(BackPrintEngine.createBack(fonts, a)).slice(120);
    };
    const [syriac, european] = [calendar('syriac'), calendar('european')];
    expect(european.slice(12), 'day numbers').to.deep.equal(syriac.slice(12));
    a.monthNames.forEach((name, month) => {
      expect(european[month], name).to.not.deep.equal(syriac[month]);
    });
  });

  it('names and numbers both shadows in Arabic', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.shadowSquareNumbers = 'detailed';
    a.bottomLeft = '7-shadow-square';
    a.bottomRight = '12-shadow-square';
    const svg = BackPrintEngine.createBack(fonts, a);
    const texts = writtenTexts(svg).map(({ text }) => text.replaceAll('ـ', ''));
    const count = (label: string) => texts.filter((text) => text === label).length;
    expect([count('الظل المبسوط'), count('الظل المنكوس')]).to.deep.equal([2, 2]);
    expect(svg).to.not.include('Umbra');
    // Each shadow of the 7-unit square is numbered every unit, and of the 12-unit square every 3; the last number of
    // each square is written once.
    const labels = ['ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ط', 'يب'];
    const counts = Object.fromEntries(labels.map((label) => [label, count(label)]));
    expect(counts).to.deep.equal({ ا: 2, ب: 2, ج: 4, د: 2, ه: 2, و: 4, ز: 1, ط: 2, يب: 1 });
  });

  it('labels the lunar mansions in Arabic around the semicircle', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.showLunarMansions = true;
    const svg = BackPrintEngine.createBack(fonts, a);
    // The mansion names run along the radii and include kashidas.
    const texts = writtenTexts(svg).map(({ text }) => text.replaceAll('ـ', ''));
    const mansionNames = a.lunarMansionNames;
    for (const name of mansionNames) expect(texts, name).to.include(name);
    expect(svg).to.not.include(new Astrolabe().lunarMansionNames[0]);
    // Count 6.43° cells anticlockwise from the left. Read each name inwards along the centre of its cell.
    const turns = new Map(
      writtenTexts(svg).map(({ text, matrix: [cos, sin] }) => [
        text.replaceAll('ـ', ''),
        (Math.atan2(sin, cos) * 180) / Math.PI,
      ]),
    );
    mansionNames.forEach((name, mansion) => {
      expect(turns.get(name), name).to.be.closeTo(180 - (mansion + 0.5) * 6.43, 0.1);
    });
    // All names are elongated to the same length.
    const lengths = drawnTexts(() => BackPrintEngine.createBack(fonts, a))
      .filter(({ text }) => mansionNames.includes(text.replaceAll('ـ', '')))
      .map(({ text, size, face }) => {
        expect(face.primary.variationSettings, text).to.include('MSHQ');
        const { left, right } = shapeText(face, text, size).inkBox();
        return right - left;
      });
    expect(lengths).to.have.length(28);
    for (const length of lengths) expect(length).to.be.closeTo(lengths[0], 0.1);
    // The signs are bent in the band 16 units deep at the half circle's edge, Aries in the 15° next to the left end.
    const radius = Math.sqrt((a.backInnerRadius - 13) ** 2 / 2) - 15;
    const signs = bentOutlines(svg).filter((points) =>
      points.every(({ radius: r, angle }) => r > radius - 17 && r < radius + 1 && angle > 90 && angle < 270),
    );
    expect(signs).to.have.length(12);
    const signNames = a.signNames;
    signs.forEach((points, sign) => {
      const start = 255 - 15 * sign;
      for (const { angle } of points) expect(angle, signNames[sign]).to.be.within(start, start + 15);
    });
  });

  it('labels both ends of the arcs with Arabic sign names', async () => {
    const a = new Astrolabe();
    applySettings(a, (await loadPreset('preset-advanced-class-arabic')).settings);
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    const names = a.signNames;
    for (const topRight of ['arcs-of-the-signs-equal', 'arcs-of-the-signs-projected'] as const) {
      a.topRight = topRight;
      const svg = BackPrintEngine.createBack(faces, a);
      expect(svg).to.not.match(/[♈-♓]/);
      const labels = writtenTexts(svg)
        .map(({ text }) => text)
        .filter((text) => names.includes(text));
      expect(labels.slice(0, 12)).to.have.members(names);
      expect(labels.slice(12)).to.have.members(names);
    }
  });

  it('places Arabic qibla city names along their radii, 3 units inside the rim, without overlaps', () => {
    const face = fontFor(fonts, 'serif', 'ar')!;
    const size = SVGToolKit.FONT_SIZES.xSmall;
    /** Returns whether an edge of either of two convex polygons separates them. */
    const isSeparated = (p: number[][], q: number[][]) =>
      [p, q].some((polygon) =>
        polygon.some(([x0, y0], i) => {
          const [x1, y1] = polygon[(i + 1) % polygon.length];
          const project = (points: number[][]) => points.map(([x, y]) => x * (y1 - y0) + y * (x0 - x1));
          return Math.max(...project(p)) < Math.min(...project(q)) || Math.max(...project(q)) < Math.min(...project(p));
        }),
      );
    for (const topRight of ['arcs-of-the-signs-equal', 'arcs-of-the-signs-projected'] as const) {
      const a = unscaledAstrolabe();
      a.inscriptionLanguage = 'ar';
      a.topRight = topRight;
      const svg = BackPrintEngine.createBack(fonts, a);
      const inks = writtenTexts(svg)
        .filter(({ text }) => ['القسطنطينية', 'أصفهان', 'القاهرة', 'بغداد'].includes(text))
        .map(({ text, matrix: [cos, sin, , , x, y] }) => {
          // SVG rounds both rotation coefficients to three decimals.
          const along = ((x - 306) * cos + (y - 396) * sin) / Math.hypot(cos, sin);
          expect(along, `${topRight} ${text}`).to.be.closeTo(a.backInnerRadius - 3, 0.01);
          // The corners of the name's ink, which runs right to left to the start of the text.
          const width = shapeText(face, text, size).width;
          const { left, right, bottom, top } = shapeText(face, text, size).inkBox();
          return [
            [left, bottom],
            [right, bottom],
            [right, top],
            [left, top],
          ].map(([u, v]) => [x + cos * (u - width) + sin * v, y + sin * (u - width) - cos * v]);
        });
      expect(inks, topRight).to.have.length(4);
      inks.forEach((p, i) => inks.slice(i + 1).forEach((q) => expect(isSeparated(p, q), topRight).to.equal(true)));
      expect(svg, topRight).to.not.match(/aria-label="(Const|Isfah|Cairo|Bagh)"/);
    }
  });

  it('joins noon altitude and qibla curves smoothly on the arcs of the signs', () => {
    for (const topRight of ['arcs-of-the-signs-equal', 'arcs-of-the-signs-projected'] as const) {
      const a = new Astrolabe();
      a.topRight = topRight;
      // Each path has 36 cubic Béziers with endpoints every 5° of solar longitude.
      const lines = [...BackPrintEngine.createBack(fonts, a).matchAll(/<path d="M([^"]*)"/g)]
        .map(([, d]) => d.split('C').map((piece) => piece.split(' ').map(Number)))
        .filter((pieces) => pieces.length === 37);
      expect(lines, topRight).to.have.length(8);
      /** Sine of the angle subtended by the two points at the centre. */
      const sine = ([ax, ay]: number[], [bx, by]: number[]) =>
        ((ax - 306) * (by - 396) - (ay - 396) * (bx - 306)) /
        (Math.hypot(ax - 306, ay - 396) * Math.hypot(bx - 306, by - 396));
      for (const [start, ...curves] of lines) {
        // At a smooth join the two adjacent controls share a tangent and their midpoint is the join.
        curves.slice(1).forEach(([x1, y1], i) => {
          const [, , x2, y2, x, y] = curves[i];
          expect(Math.hypot(x1 + x2 - 2 * x, y1 + y2 - 2 * y), topRight).to.be.below(0.003);
        });
        // On equally spaced arcs, the line leaves the inner arc and meets the outer one along the radius, as the sun's
        // altitude stops changing at the solstices.
        if (topRight === 'arcs-of-the-signs-equal') {
          const last = curves.at(-1)!;
          expect(sine(start, curves[0]), 'start').to.be.closeTo(0, 1e-4);
          expect(sine(last.slice(4), last.slice(2)), 'end').to.be.closeTo(0, 1e-4);
        }
      }
    }
  });

  it('keeps the shadow numbers and the lunar mansions in place with or without dots', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.scaleNumerals = 'abjad';
    a.shadowSquareNumbers = 'detailed';
    a.cotangentScaleLayout = 'cells';
    a.unequalHourNumbers = 'quadrants';
    a.backScaleLayout = 'cells';
    a.bottomLeft = '7-shadow-square';
    a.bottomRight = '12-shadow-square';
    a.showLunarMansions = true;
    /** Collect straight text and transforms with the same features for words and numbers. */
    const placements = (featureSettings: string) => {
      setArabicFeatures(a, 'serif', featureSettings);
      setArabicFeatures(a, 'numbers', featureSettings);
      const faces = new FontFaceSet(fonts);
      setInscriptionFonts(faces, a);
      return writtenTexts(BackPrintEngine.createBack(faces, a));
    };
    const dotless = placements("'ss01'");
    expect(dotless).to.have.length.above(28);
    expect(placements('normal')).to.deep.equal(dotless);
  });

  it('curves «صنعه», the name, «سنة» and the Hijri year below the shadow squares', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.signatureNumerals = 'abjad';
    a.userName = 'عبد الكريم المصري';
    a.calendar = 'islamic-umalqura';
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    // A day of 625 AH.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('1228-06-01T12:00:00Z') });
    BackPrintEngine.createBack(faces, a);
    vi.useRealTimers();
    const calls = fillBentText.mock.calls.filter(([, , , text]) => text.startsWith('صنعه') || text === 'خكه');
    fillBentText.mockRestore();
    // Oxford 37148: «صنعه عبد الكريم المصري الأصطرلابي في سنة خكه الهجرية».
    expect(calls.map(([, , size, text, , radius, side]) => [text, size, radius, side])).to.deep.equal([
      ['صنعه عبد الكريم المصري سنة ', 8, a.backInnerRadius - 24, -1],
      ['خكه', 8, a.backInnerRadius - 24, -1],
    ]);
    // The words lie to the right of the lowest point and the year to the left.
    const [[, words, , , wordsAngle], [, year, , , yearAngle]] = calls;
    expect(wordsAngle).to.be.below(Math.PI / 2);
    expect(yearAngle).to.be.above(Math.PI / 2);
    expect(words.primary).to.equal(fontFor(faces, 'signature', 'ar')!.primary);
    expect(year.primary).to.equal(fontFor(faces, 'signature-numbers', 'ar')!.primary);
  });

  it('keeps an abjad year in place in a left-to-right signature', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.signatureNumerals = 'abjad';
    a.userName = 'Maker';
    BackPrintEngine.createBack(fonts, a);
    const radius = a.backInnerRadius - 24;
    const calls = fillBentText.mock.calls.filter(([, , , , , baselineRadius]) => baselineRadius === radius);
    fillBentText.mockRestore();
    const year = a.textNumber(a.signatureDate.year, 'abjad');
    const yearIndex = calls.findIndex(([, , , text]) => text === year);
    expect(yearIndex).to.be.above(0);
    expect(calls[yearIndex][1].primary).to.equal(fontFor(fonts, 'signature-numbers', 'en')!.primary);
    const angles = calls.map(([, , , , angle]) => angle);
    // Angles decrease from left to right along the bottom.
    expect(angles).to.deep.equal([...angles].sort((p, q) => q - p));
  });

  it('uses the signature number font for the abjad day and year even when the words stretch', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.signatureNumerals = 'abjad';
    a.userName = 'عبد الكريم المصري';
    a.signatureTemplates.ar = 'صنعه {الاسم} في {اليوم} {الشهر} سنة {السنة}';
    a.hasStretchedSignature = true;
    a.inscriptionFonts.ar.push({ family: 'signature', source: 'Astrolabe', featureSettings: "'ss03'" });
    setArabicFeatures(a, 'signature-numbers', "'ss02'");
    vi.spyOn(a, 'signatureDate', 'get').mockReturnValue({ day: 12, month: 'شوال', year: 460 });
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    BackPrintEngine.drawSignature(faces, a);
    const calls = fillBentText.mock.calls;
    fillBentText.mockRestore();
    expect(calls.map(([, face]) => face.primary.featureSettings)).to.deep.equal([
      "'ss03'",
      "'ss02'",
      "'ss03'",
      "'ss02'",
    ]);
    expect(calls[1][3]).to.equal(a.textNumber(12, 'abjad'));
    expect(calls[3][3]).to.equal(a.textNumber(460, 'abjad'));
    expect(calls[1][1].primary.variationSettings).to.equal('normal');
    expect(calls[3][1].primary.variationSettings).to.equal('normal');
  });

  it('draws each line of the signature on its own circle', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.signatureNumerals = 'abjad';
    a.abjadVariant = 'maghribi';
    a.userName = 'إبراهيم بن سعيد السهلي';
    a.calendar = 'islamic-umalqura';
    a.signatureTemplates.ar = 'صنعه {الاسم} بمدينة طليطلة\nفي {الشهر} سنة {السنة} الهجري';
    // 12 Shawwāl 460.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('1068-08-20T12:00:00Z') });
    BackPrintEngine.createBack(fonts, a);
    vi.useRealTimers();
    const calls = fillBentText.mock.calls.filter(([, , , text]) => /صنعه|سنة|^تص$|الهجري/.test(text));
    fillBentText.mockRestore();
    // The two lines of Oxford 55331: «صنعه ٳبراهيم بن سعيد السهلي بمدينة طليطلة» and «في شوال سنة تص الهجري», in
    // the Maghribi order, where ص is 60.
    const radius = a.backInnerRadius - 24;
    expect(calls.map(([, , , text, , baselineRadius]) => [text, baselineRadius])).to.deep.equal([
      ['صنعه إبراهيم بن سعيد السهلي بمدينة طليطلة', radius - 10],
      ['في شوال سنة ', radius],
      ['تص', radius],
      [' الهجري', radius],
    ]);
  });

  it('scales the signature font size, offset and line spacing with the mater', () => {
    const a = new Astrolabe();
    a.userName = 'Humfrey Cole';
    a.signatureTemplates.en = 'Made by {name}\n1574';
    a.signatureFontSize = 125;
    a.signatureOffset = 5;
    a.materDiameter *= 2;
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    BackPrintEngine.createBack(fonts, a);
    const lines = fillBentText.mock.calls.filter(([, , , text]) => text === 'Made by Humfrey Cole' || text === '1574');
    fillBentText.mockRestore();
    const [[, , size, , , first], [, , , , , last]] = lines;
    expect(size).to.equal(10);
    expect(last - first).to.equal(12.5);
    expect(a.shadowSquareRadius - last).to.be.closeTo(0.05 * 2 * last, 1e-9);
  });

  it.each([false, true])(
    'leaves more margin when stretching a signature than when fitting it at the size limit (single line %s)',
    (single) => {
      const a = new Astrolabe();
      a.inscriptionLanguage = 'ar';
      a.userName = 'خالد بن حسني';
      a.signatureTemplates.ar = 'صنعه {الاسم} بمصر القاهرة سنة {السنة} للهجرة';
      a.signatureNumerals = 'abjad';
      vi.spyOn(a, 'signatureDate', 'get').mockReturnValue({ day: 1, month: 'محرم', year: 1448 });
      a.hasSingleLineFonts = single;
      a.hasStretchedSignature = true;
      a.signatureFontSize = 250;
      const faces = new FontFaceSet(fonts);
      setInscriptionFonts(faces, a);
      // The ends approach the squares at 4%. At smaller offsets the descenders also approach the scale.
      for (const offset of [4, 1, 0]) {
        a.signatureOffset = offset;
        const limit = BackPrintEngine.maxSignatureFontSize(faces, a);
        expect(limit).to.be.above(100).and.below(a.signatureFontSize);
        for (const size of [100, 250]) {
          a.signatureFontSize = size;
          const points = signaturePoints(a, BackPrintEngine.drawSignature(faces, a).toSVG(), 'صنعه', 3);
          const [left, right] = signatureGaps(a, points);
          if (size < limit) expect(left).to.be.within(6, 7);
          else expect(left).to.be.within(0.1, 2.5);
          expect(right).to.be.closeTo(left, 0.1);
          expect(Math.max(...points.map(([x, y]) => Math.hypot(x, y)))).to.be.below(a.shadowSquareRadius);
          expect(a.signatureFontSize).to.equal(size);
        }
      }
    },
  );

  it('keeps the requested size and line spacing at zero offset with descending letters', () => {
    const a = new Astrolabe();
    a.userName = 'Humfrey Cole';
    a.signatureTemplates.en = 'Made by {name}\nLondon, England';
    a.signatureOffset = 0;
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const svg = BackPrintEngine.drawSignature(fonts, a).toSVG();
    const calls = fillBentText.mock.calls;
    fillBentText.mockRestore();
    expect(calls.map(([, , size]) => size)).to.deep.equal([8, 8]);
    expect(calls[1][5] - calls[0][5]).to.be.closeTo(10, 1e-9);
    const points = signaturePoints(a, svg, 'London', 1);
    const gap = a.shadowSquareRadius - Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
    expect(gap).to.be.within(0.1, 1);
  });

  it('keeps a stretched Arabic name close to the outer scale at zero offset', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'خالد';
    a.signatureTemplates.ar = '{الاسم}';
    a.hasStretchedSignature = true;
    a.signatureOffset = 0;
    const svg = BackPrintEngine.drawSignature(fonts, a).toSVG();
    expect(svg).to.include('ـ');
    const points = signaturePoints(a, svg, a.userName, 1);
    const gap = a.shadowSquareRadius - Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
    expect(gap).to.be.within(0.1, 1);
  });

  it('keeps the corners of rotated letters inside the scale at zero offset', () => {
    const a = new Astrolabe();
    a.signatureTemplates.en = '{name}';
    a.userName = 'Cole';
    a.signatureOffset = 0;
    a.signatureFontSize = 450;
    const points = signaturePoints(a, BackPrintEngine.createBack(fonts, a), 'Cole', 1);
    expect(points.length).to.be.above(0);
    expect(Math.max(...points.map(([x, y]) => Math.hypot(x, y)))).to.be.below(a.shadowSquareRadius);
  });

  it.each(['Kent', 'Edmund', 'Made by James Kynvyn'])('checks the bent outlines of “%s” at the size limit', (name) => {
    const a = new Astrolabe();
    a.userName = name;
    a.signatureTemplates.en = '{name}';
    a.signatureOffset = 0;
    a.signatureFontSize = BackPrintEngine.maxSignatureFontSize(fonts, a);
    const points = signaturePoints(a, BackPrintEngine.drawSignature(fonts, a).toSVG(), name, 1);
    expect(Math.min(...signatureGaps(a, points))).to.be.above(0.1);
    expect(Math.max(...points.map(([x, y]) => Math.hypot(x, y)))).to.be.below(a.shadowSquareRadius);
  });

  it('fits all lines at one size and restores the requested size when space permits', () => {
    const a = new Astrolabe();
    a.userName = 'Humfrey Cole';
    a.signatureFontSize = 175;
    a.signatureTemplates.en = 'Made by {name}\nLondon, 1574';
    const limit = BackPrintEngine.maxSignatureFontSize(fonts, a);
    expect(limit).to.be.below(175);
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    BackPrintEngine.createBack(fonts, a);
    a.signatureTemplates.en = 'Made by {name}';
    BackPrintEngine.createBack(fonts, a);
    const sizes = fillBentText.mock.calls
      .filter(([, , , text]) => text === 'Made by Humfrey Cole' || text === 'London, ' || text === '1574')
      .map(([, , size]) => size);
    fillBentText.mockRestore();
    const limited = (8 * limit) / 100;
    expect(sizes).to.deep.equal([limited, limited, limited, 14]);
  });

  it('leaves the signature unstretched when there is no room below the shadow squares', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'إبراهيم بن سعيد السهلي';
    a.backScaleLayout = 'cells';
    a.signatureOffset = 20;
    const unstretched = BackPrintEngine.createBack(fonts, a);
    expect(unstretched).to.include(a.userName);
    a.hasStretchedSignature = true;
    expect(BackPrintEngine.createBack(fonts, a)).to.equal(unstretched);
  });

  it('writes the signature date independently of the plate and scale numerals', () => {
    const a = new Astrolabe();
    a.userName = 'Humfrey Cole';
    a.signatureTemplates.en = 'Made by {name} on {day} {month} {year}';
    vi.spyOn(a, 'signatureDate', 'get').mockReturnValue({ day: 14, month: 'May', year: 1574 });
    a.scaleNumerals = 'european';
    a.textNumerals = 'abjad';
    a.signatureNumerals = 'arabic';
    const svg = BackPrintEngine.createBack(fonts, a);
    expect(svg).to.include('aria-label="١٤"');
    expect(svg).to.include('aria-label="١٥٧٤"');

    a.textNumerals = 'european';
    expect(BackPrintEngine.createBack(fonts, a)).to.equal(svg);
  });

  it('uses the signature number font for a date typed into the template', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.signatureNumerals = 'arabic';
    a.userName = 'عبد الكريم المصري';
    a.signatureTemplates.ar = '{الاسم} 12/9/1448';
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    BackPrintEngine.drawSignature(fonts, a);
    const runs = fillBentText.mock.calls.map(([, face, , text]) => [text, face.primary.family]);
    fillBentText.mockRestore();
    expect(runs).to.deep.equal([
      [a.userName + ' ', 'ar signature'],
      ['١٢/٩/١٤٤٨', 'ar signature-numbers'],
    ]);
  });

  it('keeps the signature date unchanged when the scale font changes', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'عبد الكريم المصري';
    a.signatureNumerals = a.scaleNumerals = 'arabic';
    vi.spyOn(a, 'signatureDate', 'get').mockReturnValue({ day: 12, month: 'شوال', year: 1448 });
    const faces = new FontFaceSet(fonts);
    const render = () => {
      setInscriptionFonts(faces, a);
      return BackPrintEngine.createBack(faces, a);
    };
    const before = render();
    setArabicFeatures(a, 'numbers', "'tnum'");
    const after = render();
    const year = /<path aria-label="١٤٤٨" [^>]+>/;
    expect(before).to.match(year);
    expect(after.match(year)![0]).to.equal(before.match(year)![0]);
    expect(after).not.to.equal(before);
  });

  it('accepts English placeholders in Arabic templates', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'عبد الكريم المصري';
    a.signatureTemplates.ar = 'صنعه {name} سنة {year}';
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-26T12:00:00Z') });
    BackPrintEngine.createBack(fonts, a);
    vi.useRealTimers();
    const texts = fillBentText.mock.calls.map(([, , , text]) => text).filter((text) => /^صنعه|^2026$/.test(text));
    fillBentText.mockRestore();
    expect(texts).to.deep.equal(['صنعه عبد الكريم المصري سنة ', '2026']);
  });

  it('stretches each Arabic signature line with kashidas to fill the arc', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'عبد الكريم المصري';
    a.hasStretchedSignature = true;
    const svg = BackPrintEngine.createBack(fonts, a);
    const radius = a.backInnerRadius - 24;
    const calls = fillBentText.mock.calls.filter(([, , , , , baselineRadius]) => baselineRadius === radius);
    fillBentText.mockRestore();
    const [[, words, size, text], [, year]] = calls;
    expect(text).to.include('ـ');
    expect(words.primary.variationSettings).to.not.equal('normal');
    expect(year.primary.variationSettings).to.equal('normal');
    const [start, end] = signatureEdges(calls);
    const arc = 2 * radius * Math.acos(a.shadowSquareRadius / Math.SQRT2 / (radius - size));
    expect((arc - (end - start)) / 2).to.be.within(3, 3.25);
    const points = signaturePoints(a, svg, 'صنعه', calls.length);
    const [left, right] = signatureGaps(a, points);
    expect(right).to.be.closeTo(left, 0.1);
  });

  it('curves “Made by”, the name, “in” and the year below the shadow squares', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    BackPrintEngine.createBack(fonts, a);
    a.userName = 'Humfrey Cole';
    a.showCotangentScale = false;
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('1574-06-01T12:00:00Z') });
    BackPrintEngine.createBack(fonts, a);
    vi.useRealTimers();
    const radius = a.backInnerRadius - 11;
    const calls = fillBentText.mock.calls.filter(([, , , text]) => /^Made by|^1574$/.test(text));
    fillBentText.mockRestore();
    // Cole’s astrolabe of 1574 is signed “Made by Humfrey Cole” and dated “1574” (Epact 88308). The default name
    // signs nothing.
    expect(calls.map(([, , , text, , baselineRadius]) => [text, baselineRadius])).to.deep.equal([
      ['Made by Humfrey Cole in ', radius],
      ['1574', radius],
    ]);
    const [left, right] = signatureEdges(calls);
    expect(left).to.be.closeTo(-right, 1e-9);
  });

  it('ignores empty space at the ends of a line when fitting the signature', () => {
    const a = new Astrolabe();
    a.userName = 'Humfrey Cole';
    a.signatureTemplates.en = 'Made by {name}\nLondon, 1574';
    const limit = BackPrintEngine.maxSignatureFontSize(fonts, a);
    a.signatureTemplates.en = 'Made by {name}    \n   London, 1574';
    expect(BackPrintEngine.maxSignatureFontSize(fonts, a)).to.equal(limit);
  });

  it('draws the same signature on its own and on the back page', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'ar';
    a.userName = 'عبد الكريم المصري';
    a.hasSingleLineFonts = true;
    a.hasStretchedSignature = true;
    a.materDiameter = 220;
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    const paths = (svg: string) => svg.match(/<g class="signature"[^>]*>([\s\S]+?)<\/g>/)?.[1];
    for (const size of [95, 125]) {
      a.signatureFontSize = size;
      const preview = paths(BackPrintEngine.drawSignature(faces, a).toSVG());
      expect(preview).to.include('صنعه');
      expect(preview).to.equal(paths(BackPrintEngine.createBack(faces, a)));
    }
  });

  it('fills the name and date in the signature template', () => {
    const fillBentText = vi.spyOn(SVGToolKit, 'fillBentText');
    const a = new Astrolabe();
    a.userName = 'Test Owner';
    a.signatureTemplates.en = 'Made by {name} on {day} {month} {year}';
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-26T12:00:00Z') });
    BackPrintEngine.createBack(fonts, a);
    vi.useRealTimers();
    const radius = a.backInnerRadius - 24;
    const texts = fillBentText.mock.calls.filter(([, , , , , baselineRadius]) => baselineRadius === radius);
    fillBentText.mockRestore();
    expect(texts.map(([, , , text]) => text).join('')).to.equal('Made by Test Owner on 26 October 2026');
  });
});
