import { describe, expect, it } from 'vitest';

import { Astrolabe, type DegreeScaleType, type TextNumerals } from '../../src/astrolabe.ts';
import { Font, FontSet } from '../../src/graphics/font.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import * as FrontPrintEngine from '../../src/pages/front-print-engine.ts';
import { bentOutlines, loadFonts, loadKashida } from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

function front(location: string, showAllTwilightLines: boolean): { a: Astrolabe; svg: string } {
  const a = new Astrolabe();
  a.location.setLocation(location);
  a.showAllTwilightLines = showAllTwilightLines;
  return { a, svg: FrontPrintEngine.createFront(fonts, a) };
}

function fmt(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

/** The paths drawn under the even-odd clip of the twilight lines */
function twilightLines(svg: string): string {
  const id = svg.match(/<clipPath id="(clip\d+)"[^>]*><path d="[^"]*" clip-rule="evenodd"\/>/)?.[1];
  expect(id, 'the twilight clip').to.be.a('string');
  const start = svg.indexOf(`<g clip-path="url(#${id})">`);
  return svg.slice(svg.indexOf('\n', start) + 1, svg.indexOf('</g>', start));
}

function circle(r: number): string {
  return `M${fmt(306 + r)} 396L${fmt(306 + r)} 396A${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(306 - r)} 396A${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(306 + r)} 396`;
}

/** Use Arabic inscriptions with single-letter abjad scale labels. */
function arabicAstrolabe(): Astrolabe {
  const a = new Astrolabe();
  a.inscriptionLanguage = 'arabic';
  a.scaleNumerals = 'abjad-single-letters';
  a.plateLabels = 'detailed';
  a.almucantarNumbers = 'both-sides';
  a.limbNumbering = 5;
  a.textNumerals = 'abjad';
  return a;
}

describe('FrontPrintEngine', () => {
  // Twilight lines stay between the tropics, the limits of the Sun's path.
  it('twilight lines are clipped to the ring between the tropics', () => {
    for (const [all, lines] of [
      [false, 1],
      [true, 3],
    ] as const) {
      const { a, svg } = front('400000N 0800809W', all);
      const ring = circle(a.capricornRadius).replace(/^M\S+ 396L/, 'M') + circle(a.cancerRadius);
      const id = svg.match(
        new RegExp(`<clipPath id="(clip\\d+)" clip-path="url\\(#clip0\\)"><path d="${ring}" clip-rule="evenodd"/>`),
      )?.[1];
      expect(id, 'the ring clip').to.be.a('string');
      const group = svg.slice(svg.indexOf(`<g clip-path="url(#${id})">`)).split('</g>')[0];
      expect(group.match(/stroke-dasharray="4 4"/g)?.length).to.equal(lines);
    }
  });

  // At altitude −latitude the almucantar passes through the projection pole and projects to a straight line.
  it('a twilight line through the south celestial pole is straight', () => {
    const cases = [
      ['180000N 0800809W', false, 18],
      ['180000S 0800809W', false, 18],
      ['120000N 0800809W', true, 12],
      ['060000N 0800809W', true, 6],
    ] as const;
    for (const [location, all, latitude] of cases) {
      const { a, svg } = front(location, all);
      expect(svg, location).to.not.match(/NaN|Infinity/);
      const y = fmt(396 + a.equatorRadius * Math.tan((latitude * Math.PI) / 180));
      expect(svg, location).to.include(
        `d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`,
      );
    }
  });

  it('approximates twilight arcs near the south celestial pole with straight lines', () => {
    for (const location of ['175959N 0800809W', '180001N 0800809W']) {
      const { a, svg } = front(location, false);
      expect(svg, location).to.not.match(/NaN|Infinity/);
      const y = fmt(396 + a.equatorRadius * Math.tan((((a.location.latitude + 18) / 2) * Math.PI) / 180));
      expect(svg, location).to.include(
        `d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`,
      );
    }
  });

  it('uses the same twilight curves at equal northern and southern latitudes', () => {
    for (const all of [false, true]) {
      const south = twilightLines(front('333900S 1511200E', all).svg);
      expect(south, `all lines: ${all}`).to.equal(twilightLines(front('333900N 1511200E', all).svg));
      expect(south.match(/stroke-dasharray/g)?.length).to.equal(all ? 3 : 1);
    }
  });

  /**
   * The Sun's apparent declination and local hour angle in degrees at 33°39'S 151°12'E, from JPL Horizons,
   * at the moments its centre is 6, 12 and 18 degrees below the horizon (Horizons has the elevation within
   * 0.0005 degrees of that) on the evenings of 20 March, 21 June and 21 December 2026
   */
  const SOUTHERN_TWILIGHT = [
    [-0.10131, 97.28205, 6],
    [-0.09335, 104.52812, 12],
    [-0.08531, 111.8525, 18],
    [23.43929, 81.27211, 6],
    [23.43919, 89.0616, 12],
    [23.43909, 96.66142, 18],
    [-23.43498, 115.17553, 6],
    [-23.43495, 124.10782, 12],
    [-23.43493, 133.87833, 18],
  ];

  it('the Sun is on the southern twilight lines when twilight ends', () => {
    const { a, svg } = front('333900S 1511200E', true);
    const lines = [...twilightLines(svg).matchAll(/d="M(\S+) (\S+)A(\S+) \S+ 0 0 1 (\S+) \S+A/g)].map(
      ([, x0, y0, r, x1]) => ({ x: (Number(x0) + Number(x1)) / 2, y: Number(y0), r: Number(r) }),
    );
    for (const [declination, hourAngle, depression] of SOUTHERN_TWILIGHT) {
      // where the southern rete puts the Sun
      const radius = a.equatorRadius * Math.tan((((90 + declination) / 2) * Math.PI) / 180);
      const x = 306 + radius * Math.sin((hourAngle * Math.PI) / 180);
      const y = 396 - radius * Math.cos((hourAngle * Math.PI) / 180);
      const line = lines[depression / 6 - 1];
      const off = Math.hypot(x - line.x, y - line.y) - line.r;
      expect(
        Math.abs(off),
        `-${depression}° at declination ${declination}: the Sun is ${off} pt off the line`,
      ).to.be.lessThan(0.01);
    }
  });

  // Starting at -90° with a 10° interval gave the meridian an infinite arc radius.
  it('azimuth lines skip the meridian', () => {
    for (const latitude of ['000000N', '500000N', '590000N', '590000S', '820000N', '860000S']) {
      const a = new Astrolabe();
      a.location.setLocation(`${latitude} 0800809W`);
      a.degreeInterval = 10;
      const svg = FrontPrintEngine.createFront(fonts, a);
      expect(svg, latitude).to.not.match(/NaN/);
      const radii = [...svg.matchAll(/A([\d.e+]+) /g)].map((m) => Number(m[1]));
      expect(Math.max(...radii), `${latitude}: largest arc radius ${Math.max(...radii)}`).to.be.lessThan(1e6);
    }
  });

  it('uses abjad for the plate inscription with city, latitude, longest day, longitude and time correction', () => {
    const a = arabicAstrolabe();
    a.location.setLocation('300345N 0311459E');
    a.location.locationName = 'القاهرة، مصر';
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['مدينة القاهرة']],
      [['عرض', 'ل ج', 'ساعاته', 'يج نو']],
      [['طول', 'لا يد', 'شرقي']],
      [['تصحيح الوقت']],
      [['', 'د', 'دقائق', 'نط', 'ثانية']],
    ]);
    // Without longitude, put each label above its value, starting with latitude.
    a.location.setLocation('335500S 0182500E');
    a.location.locationName = '';
    a.showLongitude = false;
    a.showTimeCorrection = false;
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['عرض'], ['ساعاته']],
      [
        ['', 'لج نه', 'جنوبي'],
        ['', 'يد يو'],
      ],
    ]);
  });

  it('names the minutes of an abjad angle under one degree', () => {
    const a = arabicAstrolabe();
    a.location.locationName = '';
    // London and Quito, as rounded by the city chooser.
    a.location.setLocation('513031N 0000733W');
    expect(FrontPrintEngine.detailedPlateInscription(a)[1]).to.deep.equal([['طول', 'ز', 'دقائق غربي']]);
    a.location.setLocation('001347S 0783130W');
    expect(FrontPrintEngine.detailedPlateInscription(a)[0]).to.deep.equal([
      ['عرض', 'يج', 'دقيقة جنوبي ساعاته', 'يب ا'],
    ]);
    a.showLongitude = false;
    expect(FrontPrintEngine.detailedPlateInscription(a)[1][0]).to.deep.equal(['', 'يج', 'دقيقة', 'جنوبي']);
  });

  it('omits zero units in abjad and keeps the sign on the first remaining number', () => {
    const a = arabicAstrolabe();
    const correction = (location: string) => {
      a.location.setLocation(location);
      return FrontPrintEngine.detailedPlateInscription(a).at(-1)![0];
    };
    // Alexandria at 29°54′57″E is 20 seconds behind 30°E. At 32°E the correction is +8 minutes and at 30°30′E it is
    // +2 minutes.
    expect(correction('311200N 0295457E')).to.deep.equal(['', '−ك', 'ثانية']);
    expect(correction('300000N 0320000E')).to.deep.equal(['', 'ح', 'دقائق']);
    expect(correction('300000N 0303000E')).to.deep.equal(['', 'ب', 'دقيقتان']);
  });

  it('omits zero longitude and time correction on abjad plates', () => {
    const a = arabicAstrolabe();
    a.location.locationName = '';
    a.location.setLocation('000000N 0000000E');
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([[['ساعاته', 'يب']]]);
    a.location.setLocation('300000N 0300000E');
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['عرض', 'ل', 'ساعاته', 'يج نو']],
      [['طول', 'ل', 'شرقي']],
    ]);
  });

  it('keeps zero degrees and zero time units in decimal inscriptions', () => {
    const a = arabicAstrolabe();
    a.location.locationName = '';
    a.location.setLocation('000000N 0000000E');
    a.textNumerals = 'european';
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['عرض', '0°', 'ساعاته', '12']],
      [['طول', '0°', 'شرقي']],
      [['تصحيح الوقت', '0د 0ث']],
    ]);
    a.textNumerals = 'arabic';
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['عرض', '٠°', 'ساعاته', '١٢']],
      [['طول', '٠°', 'شرقي']],
      [['تصحيح الوقت', '٠د ٠ث']],
    ]);
  });

  it('writes the location, longitude and time correction on the plate when shown', () => {
    const a = new Astrolabe();
    const texts = () =>
      [...FrontPrintEngine.createFront(fonts, a).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);
    expect(texts()).to.include.members([
      'Cairo, Egypt',
      'Longitude: 31° 14′E',
      'Time correction: 4 Minutes 59 Seconds',
    ]);
    a.showLongitude = false;
    a.showTimeCorrection = false;
    expect(texts().join()).to.not.include('Longitude').and.to.not.include('Time correction');
    a.inscriptionLanguage = 'arabic';
    a.plateLabels = 'detailed';
    a.location.locationName = 'القاهرة، مصر';
    // Justifying the inscription may elongate the name with kashidas.
    const svg = FrontPrintEngine.createFront(fonts, a).replaceAll('ـ', '');
    expect(svg, 'the city without its country').to.match(/direction="rtl" xml:lang="ar"[^>]*>القاهرة</);
    expect(svg).to.not.include('مصر');
  });

  it('labels an Arabic plate', () => {
    const a = arabicAstrolabe();
    a.showUnequalHoursLines = true;
    a.degreeInterval = 10;
    a.location.setLocation('300345N 0311459E');
    const svg = FrontPrintEngine.createFront(fonts, a);
    /** Find all occurrences with their positions and rotations, ignoring kashidas. The plate centre is (306, 396). */
    const textPlacements = (text: string) =>
      [
        ...svg
          .replaceAll('ـ', '')
          .matchAll(new RegExp(`<text transform="matrix\\(([^)]*)\\)"[^>]*>${text}</text>`, 'g')),
      ].map((match) => {
        const [cos, sin, , , x, y] = match[1].split(' ').map(Number);
        return { x, y, angle: Math.atan2(sin, cos) };
      });
    const latitude = (30.0625 * Math.PI) / 180;
    const northPoint = 396 + a.equatorRadius * Math.tan(latitude / 2);
    const zenith = 396 - (a.equatorRadius * Math.cos(latitude)) / (Math.sin(latitude) + 1);

    /** East of the meridian is −1 and west is 1. */
    const sides = (copies: { x: number }[]) => copies.map(({ x }) => Math.sign(x - 306));

    // The latitude and the longest day share a line, read right to left, under the north point and inside the tropic
    // of Cancer. The meridian runs through the inscription from rim to rim.
    const inscription = ['عرض', 'ل ج', 'ساعاته', 'يج نو'].map((text) => textPlacements(text)[0]);
    expect(new Set(inscription.map(({ y }) => y)).size, 'on one line').to.equal(1);
    const starts = inscription.map(({ x }) => x);
    expect(starts, 'right to left').to.deep.equal(starts.toSorted((p, q) => q - p));
    expect(inscription[0].y, 'under the north point').to.be.greaterThan(northPoint);
    for (const { x, y } of inscription) expect(Math.hypot(x - 306, y - 396)).to.be.lessThan(a.cancerRadius);
    expect(inscription[2].x - 306, 'the longest day ends 3 units left of the meridian').to.be.closeTo(-3, 0.01);
    const [, meridianBottom, meridianTop] = svg.match(/396M306 ([\d.]+)L306 ([\d.]+)"/)!.map(Number);
    expect(meridianBottom - 396, 'the meridian runs from the rim').to.be.closeTo(a.capricornRadius, 0.01);
    expect(396 - meridianTop, 'to the rim').to.be.closeTo(a.capricornRadius, 0.01);

    // The horizon names are filled outlines below the horizon and inside the plate.
    expect(svg).to.not.include('المشـرق');
    const horizonCenter = 396 - a.equatorRadius / Math.tan(latitude);
    const horizonRadius = a.equatorRadius / Math.sin(latitude);
    const nameOutlines = [...svg.matchAll(/<path d="(M[^"]*Q[^"]*)" fill="#000000"\/>/g)].map(([, d]) =>
      [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
    );
    const outlineStarts = nameOutlines.map(([start]) => start);
    expect(sides(outlineStarts), 'east and west').to.deep.equal([-1, 1]);
    for (const { x, y } of nameOutlines.flat()) {
      expect(Math.hypot(x - 306, y - horizonCenter), 'below the horizon').to.be.greaterThan(horizonRadius);
      expect(Math.hypot(x - 306, y - 396), 'inside the plate').to.be.lessThan(a.capricornRadius);
    }

    const [, ...azimuth90Labels] = textPlacements('ص');
    expect(textPlacements('ص')[0]).to.deep.include({ x: 306, angle: 0 });
    expect(textPlacements('ص')[0].y).to.be.closeTo(zenith, 3);
    expect(sides(azimuth90Labels), 'azimuth 90 on both sides of the north point').to.have.members([-1, 1]);
    for (const { y } of azimuth90Labels) expect(y).to.be.within(396, northPoint);

    // At 30° latitude, the 20° almucantar meets the meridian outside the plate.
    expect(textPlacements('ك').filter(({ y }) => y < zenith)).to.deep.equal([]);
    const altitude40 = textPlacements('م').filter(({ y }) => y < zenith);
    expect(sides(altitude40), 'on both sides of the meridian').to.have.members([-1, 1]);
    for (const { angle } of altitude40) expect(angle).to.equal(0);

    // The inscription inside the tropic of Cancer has abjad numbers too.
    const hours = ['ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'يا', 'يب'].map((hour) =>
      textPlacements(hour).find(({ x, y }) => Math.hypot(x - 306, y - 396) > a.cancerRadius)!,
    );
    for (const { x, y, angle } of hours) {
      // A value of 1 means the tops of the letters point directly at the centre.
      // Allow for SVG matrix values rounded to three decimal places.
      const centreAlignment =
        ((306 - x) * Math.sin(angle) - (396 - y) * Math.cos(angle)) / Math.hypot(306 - x, 396 - y);
      expect(centreAlignment).to.be.closeTo(1, 1e-6);
      expect(Math.hypot(x - 306, y - 396), 'between the tropic of Cancer and the equator').to.be.within(
        a.cancerRadius,
        a.equatorRadius,
      );
    }
    expect(hours[0].x, 'the first hour, by the western horizon').to.be.greaterThan(306);
    expect(hours[10].x, 'the twelfth hour, by the eastern horizon').to.be.lessThan(306);
    expect(hours[5].x, 'the sixth hour ends at the bottom').to.be.greaterThan(306);
    expect(hours[6].x, 'the seventh hour starts at the bottom').to.be.lessThan(306);

    const [meridian] = textPlacements('خط الزوال');
    expect(meridian.angle, 'read from the rim').to.be.closeTo(Math.PI / 2, 1e-9);
    expect(meridian.x).to.be.within(306, 316);
    expect(meridian.y - 396, 'between the equator and the tropic of Capricorn').to.be.closeTo(
      (a.equatorRadius + a.capricornRadius) / 2,
      0.01,
    );

    expect(svg).to.not.include('>2 0</text>');
  });

  it('places labels above values and latitude on the right when longitude is omitted', () => {
    const a = arabicAstrolabe();
    a.showLongitude = false;
    a.location.setLocation('300345N 0311459E');
    const svg = FrontPrintEngine.createFront(fonts, a);
    const [latitudeLabel, latitude, hoursLabel, hours] = ['عرض', 'ل ج', 'ساعاته', 'يج نو'].map((text) => {
      const [, , , , x, y] = svg
        .replaceAll('ـ', '')
        .match(new RegExp(`<text transform="matrix\\(([^)]*)\\)"[^>]*>${text}</text>`))![1]
        .split(' ')
        .map(Number);
      return { x, y };
    });
    for (const { x } of [latitudeLabel, latitude]) expect(x, 'the latitude right of the meridian').to.be.above(306);
    for (const { x } of [hoursLabel, hours]) expect(x, 'the longest day left of it').to.be.below(306);
    expect(hoursLabel.y, 'the labels on one line').to.equal(latitudeLabel.y);
    expect(hours.y, 'the values on the next').to.equal(latitude.y);
    expect(latitude.y).to.be.above(latitudeLabel.y);
  });

  it('labels Arabic plates from the equator to the pole', () => {
    for (const latitude of ['000000N', '000001N', '300000N', '600000N', '663000N', '700000N', '890000N', '900000N']) {
      const a = arabicAstrolabe();
      a.showUnequalHoursLines = true;
      a.location.setLocation(`${latitude} 0311459E`);
      const svg = FrontPrintEngine.createFront(fonts, a);
      expect(svg, latitude).to.not.match(/NaN|Infinity/);
      // The names are horizontal text at the equator and bent outlines elsewhere.
      const outlines = svg.match(/<path d="M[^"]*Q[^"]*" fill="#000000"\/>/g) ?? [];
      if (latitude === '000000N') expect(svg).to.include('>المشـرق</text>');
      else expect(outlines, latitude).to.have.length(2);
    }
  });

  it('numbers the limb every 5° in abjad, clockwise from the throne', () => {
    const innermost = (points: { radius: number }[]) => Math.min(...points.map(({ radius }) => radius));
    const outermost = (points: { radius: number }[]) => Math.max(...points.map(({ radius }) => radius));
    for (const scaleNumerals of ['abjad', 'abjad-single-letters'] as const) {
      const a = arabicAstrolabe();
      a.scaleNumerals = scaleNumerals;
      a.degreeScaleType = '0-360';
      a.hourMarkings = 'none';
      a.frontPrintOption = 'mater-only';
      // Each number is a bent outline.
      const numberOutlines = bentOutlines(FrontPrintEngine.createFront(fonts, a));
      expect(numberOutlines, scaleNumerals).to.have.length(72);
      numberOutlines.forEach((points, i) => {
        const labelDescription = `${scaleNumerals} ${5 * (i + 1)}`;
        for (const { radius, angle } of points) {
          expect(radius, `${labelDescription} outside the degree ticks`).to.be.within(
            a.innerLimbRadius + 10,
            a.materRadius - 4,
          );
          expect(angle, `${labelDescription} in the cell ending at its value`).to.be.within(5 * i, 5 * i + 5);
        }
      });
      // With letters facing inwards, ك (20) reaches further towards the centre than ه (5) on the same baseline.
      expect(innermost(numberOutlines[3]), scaleNumerals).to.be.lessThan(innermost(numberOutlines[0]) - 1);
      expect(outermost(numberOutlines[3]), scaleNumerals).to.be.closeTo(outermost(numberOutlines[0]), 1);
    }
  });

  it('numbers each quadrant of the 0–90 limb from 5 to 90 in abjad', () => {
    const numberOutlines = (degreeScaleType: DegreeScaleType) => {
      const a = arabicAstrolabe();
      a.scaleNumerals = 'abjad';
      a.degreeScaleType = degreeScaleType;
      a.hourMarkings = 'none';
      a.frontPrintOption = 'mater-only';
      return bentOutlines(FrontPrintEngine.createFront(fonts, a));
    };
    /** Compare outlines after a quarter turn clockwise about the centre. */
    const isQuarterTurnOf = (turned: { x: number; y: number }[], outline: { x: number; y: number }[]) =>
      turned.length === outline.length &&
      outline.every(({ x, y }, i) => Math.abs(turned[i].x + y) < 0.05 && Math.abs(turned[i].y - x) < 0.05);
    const quadrants = numberOutlines('0-90');
    expect(quadrants).to.have.length(72);
    for (let i = 0; i < 54; i++) {
      expect(isQuarterTurnOf(quadrants[i + 18], quadrants[i]), `${5 * (i + 1)}°`).to.equal(true);
    }
    // On the 0–360 limb, the number at 95° is صه, not ه.
    const fullCircle = numberOutlines('0-360');
    expect(isQuarterTurnOf(fullCircle[18], fullCircle[0])).to.equal(false);
  });

  it('uses abjad on every scale and in the inscription', () => {
    // The plate's almucantars and houses with the limb's degrees and hours, then the horizons plate and the nauticum.
    const settingsList: Partial<Astrolabe>[] = [
      { degreeScaleType: '0-360', hourMarkings: 'digits' },
      { showHorizonPlate: true },
      { frontPrintOption: 'mater-and-nauticum' },
    ];
    for (const settings of settingsList) {
      const a = Object.assign(new Astrolabe(), settings);
      a.scaleNumerals = 'abjad';
      a.textNumerals = 'abjad';
      const textsWithDigits = FrontPrintEngine.createFront(fonts, a).match(/<text[^>]*>[^<]*[0-9][^<]*<\/text>/g);
      expect(textsWithDigits, JSON.stringify(settings)).to.equal(null);
    }
  });

  it('fits abjad labels inside the nauticum cells without touching ticks or borders', () => {
    const a = new Astrolabe();
    a.scaleNumerals = 'abjad';
    a.frontPrintOption = 'mater-and-nauticum';
    const svg = FrontPrintEngine.createFront(fonts, a);
    // Measure inwards from the box edge. The ticks start at 20 units, 5° ticks end at 12 and the outer line sits at
    // 4.
    const boxHalfSide = a.capricornRadius / Math.SQRT2;
    const degreeInterval = (boxHalfSide - 20) / 9;
    const face = fonts.get('arabic')!.forNumbers();
    const tens = [...svg.matchAll(/<text transform="matrix\(1 0 0 1 ([^ ]+) ([^)]+)\)"([^>]*)>([^<]*)<\/text>/g)]
      .map(([, x, y, attributes, label]) => ({
        x: Number(x) - 306,
        y: Number(y) - 396,
        ink: face.inkBox(label, Number(attributes.match(/font-size="([^"]*)"/)![1])),
        label,
      }))
      .filter(({ y }) => y < -(boxHalfSide - 20) && y > -boxHalfSide);
    expect(tens).to.have.length(18);
    for (const { x, y, ink, label } of tens) {
      expect((Math.abs(x) / degreeInterval) % 1, label).to.be.closeTo(0.5, 0.001);
      expect(label).to.equal(a.scaleNumber(10 * Math.round(Math.abs(x) / degreeInterval + 0.5)));
      expect(y - ink.bottom, `${label} above the 5 degree marks`).to.be.below(-(boxHalfSide - 12) - 0.5);
      expect(y - ink.top, `${label} below the outer line`).to.be.above(-(boxHalfSide - 4) + 0.5);
    }
  });

  it('uses abjad on the hour scale', () => {
    const a = arabicAstrolabe();
    a.hourMarkings = 'digits';
    a.frontPrintOption = 'mater-only';
    const hourOutlines = bentOutlines(FrontPrintEngine.createFront(fonts, a));
    expect(hourOutlines).to.have.length(24);
    hourOutlines.forEach((points, i) => {
      // Each half counts hours anticlockwise, one from the bottom and one from the top.
      const hourAngle = (i < 12 ? 180 : 360) - 15 * (i % 12);
      for (const { radius, angle } of points) {
        expect(radius, `hour ${i} between the hour ticks and the rim`).to.be.within(
          a.innerLimbRadius + 15,
          a.materRadius,
        );
        const offset = ((angle - hourAngle + 540) % 360) - 180;
        expect(Math.abs(offset), `hour ${i} centred on its hour`).to.be.lessThan(7.5);
      }
    });
    a.scaleNumerals = 'european';
    expect(bentOutlines(FrontPrintEngine.createFront(fonts, a)), 'digits').to.have.length(0);
  });

  it('uses abjad for horizon labels on Arabic horizon plates', () => {
    const a = arabicAstrolabe();
    a.showHorizonPlate = true;
    const svg = FrontPrintEngine.createFront(fonts, a);
    expect(svg).to.include('>ك</text>').and.to.not.include('>2 0</text>');
  });

  it('justifies two equal columns and centres text that cannot stretch to fit', () => {
    // With the longitude, every part can stretch: at its words, or in digits, at the letters of the time correction;
    // without it, the latitude and the longest day are numbers alone, under their labels.
    for (const [location, name, showLongitude, textNumerals] of [
      ['333000N 0361800E', 'دمشق، سوريا', true, 'abjad'],
      ['300345N 0311459E', 'القاهرة، مصر', false, 'abjad'],
      ['300345N 0311459E', 'القاهرة، مصر', true, 'european'],
    ] as const) {
      const a = arabicAstrolabe();
      a.textNumerals = textNumerals;
      a.location.setLocation(location);
      a.location.locationName = name;
      a.showLongitude = showLongitude;
      const faces = new FontSet(fonts);
      setInscriptionFonts(faces, a);
      const svg = FrontPrintEngine.createFront(faces, a);
      const cells = FrontPrintEngine.detailedPlateInscription(a).flat();
      const numbers = new Set(cells.flatMap((runs) => runs.filter((_, i) => i % 2)));
      const words = new Set(cells.flatMap((runs) => runs.flatMap((run, i) => (i % 2 ? [run] : run.split(' ')))));
      // Stretch words and unit letters such as د and ث in decimal labels.
      const canStretch = (text: string) => !numbers.has(text) || (textNumerals !== 'abjad' && /\p{L}/u.test(text));
      // Measure each word's right edge and width after applying features and elongation.
      const placed = [...svg.matchAll(/<text transform="matrix\(([^)]*)\)"([^>]*)>([^<]*)<\/text>/g)]
        .map(([, matrix, attributes, text]) => {
          const [, , , , x, y] = matrix.split(' ').map(Number);
          const setting = (name: string) => attributes.match(new RegExp(`${name}: ([^;"]*)`))?.[1] ?? 'normal';
          const face = new Font('Astrolabe', fonts.get('Astrolabe')!.data, {
            featureSettings: setting('font-feature-settings'),
            variationSettings: setting('font-variation-settings'),
          });
          const width = face.stringWidth(text, Number(attributes.match(/font-size="([^"]*)"/)![1]));
          return { x, y, text: text.replaceAll('ـ', ''), width, isElongated: attributes.includes('MSHQ') };
        })
        .filter(({ text, y }) => words.has(text) && y > 396);
      for (const { text, isElongated } of placed) {
        if (!canStretch(text)) expect(isElongated, `${text} is a number`).to.equal(false);
      }
      // Group horizontal bounds by row and side.
      const parts = new Map<string, typeof placed>();
      for (const word of placed) {
        const key = `${word.y} ${Math.sign(word.x - 306)}`;
        parts.set(key, [...(parts.get(key) ?? []), word]);
      }
      const extents = [...parts.values()].map((partWords) => ({
        texts: partWords.map(({ text }) => text),
        left: Math.min(...partWords.map(({ x, width }) => x - width)),
        right: Math.max(...partWords.map(({ x }) => x)),
      }));
      const columnWidth = Math.max(...extents.map(({ left, right }) => right - left));
      expect(extents.some(({ texts }) => !texts.some(canStretch))).to.equal(!showLongitude);
      for (const { texts, left, right } of extents) {
        const side = Math.sign(right - 306);
        expect((left + right) / 2, `${texts} centred`).to.be.closeTo(306 + side * (3 + columnWidth / 2), 0.2);
        if (!texts.some(canStretch)) {
          expect(right - left, `${texts} at its own width`).to.be.below(columnWidth - 1);
        } else {
          expect(right - left, `${texts} justified`).to.be.closeTo(columnWidth, 0.3);
        }
      }
    }
  });

  it('sets Arabic inscriptions in the Astrolabe font, right to left', () => {
    const a = arabicAstrolabe();
    const svg = FrontPrintEngine.createFront(fonts, a);
    expect(svg.replaceAll('ـ', '')).to.match(
      /<text [^>]*font-family="Astrolabe" direction="rtl" xml:lang="ar"[^>]*>عرض</,
    );
    expect(svg).to.not.include('°');
  });

  it('keeps Arabic plate baselines fixed when dots change', () => {
    const a = arabicAstrolabe();
    a.showUnequalHoursLines = true;
    a.degreeInterval = 2;
    // The city has no alef or lam, the letters that stand above the dots.
    a.location.setLocation('333000N 0361800E');
    a.location.locationName = 'دمشق، سوريا';
    /** Group straight baselines by text and size. Record each direction and distance from the page origin. */
    const baselines = (features: string[]) => {
      a.inscriptionFeatures.arabic = features;
      a.inscriptionNumberFeatures.arabic = features;
      const faces = new FontSet(fonts);
      setInscriptionFonts(faces, a);
      const svg = FrontPrintEngine.createFront(faces, a);
      const lines = new Map<string, string[]>();
      for (const [, matrix, size, text] of svg.matchAll(
        /transform="matrix\(([^)]*)\)"[^>]*font-size="([^"]*)"[^>]*>([^<]*)<\/text>/g,
      )) {
        const [cos, sin, , , x, y] = matrix.split(' ').map(Number);
        const key = `${text.replaceAll('ـ', '')} ${size}`;
        lines.set(key, [...(lines.get(key) ?? []), `${cos} ${sin} ${fmt(cos * y - sin * x)}`]);
      }
      return lines;
    };
    const dotless = baselines(['ss01']);
    const dotted = baselines([]);
    // Near the zenith, dots need more room, so some numbers get a smaller size or are left out. The others keep their
    // baselines, among them the hours, مب, which has a dot below its letters, and the inscription. Rows of the
    // inscription can grow wider, where the font makes room for dots with kashidas.
    const kept = [...dotless.keys()].filter((key) => dotted.has(key));
    expect(kept).to.include.members(['ب 12', 'ج 12', 'ز 12', 'ي 12', 'يا 12', 'يب 12', 'مب 6', 'مدينة 6', 'دمشق 6']);
    for (const key of kept) expect(dotted.get(key), key).to.deep.equal(dotless.get(key));
  });

  it('uses the selected text and number features for Arabic inscriptions', () => {
    const a = arabicAstrolabe();
    const faces = new FontSet(fonts);
    const [, latitudeText] = FrontPrintEngine.detailedPlateInscription(a)
      .flat()
      .find(([word]) => word === 'عرض')!;
    /** Returns the feature settings for the element containing the given text. */
    const featureSettings = (text: string) => {
      setInscriptionFonts(faces, a);
      const svg = FrontPrintEngine.createFront(faces, a).replaceAll('ـ', '');
      return svg.match(new RegExp(`font-feature-settings: ([^;"]*)[^>]*>${text}<`))![1];
    };
    expect(featureSettings('عرض'), 'dotless by default').to.equal("'ss01'");
    expect(featureSettings(latitudeText), 'abjad numbers').to.equal("'ss01', 'ss02', 'ss05', 'ss06', 'ss07'");
    a.inscriptionFeatures.arabic = ['ss02', 'ss06', 'ss07'];
    a.inscriptionNumberFeatures.arabic = ['ss07'];
    expect(featureSettings('عرض')).to.equal("'ss02', 'ss06', 'ss07'");
    expect(featureSettings(latitudeText)).to.equal("'ss07'");
  });

  it('uses the selected inscription font for all text', () => {
    const a = new Astrolabe();
    a.degreeScaleType = '0-360';
    const faces = new FontSet(fonts);
    const renderFront = () => {
      setInscriptionFonts(faces, a);
      return FrontPrintEngine.createFront(faces, a);
    };
    // Apply the Arabic font to the limb's Roman numerals and degree labels too.
    a.inscriptionLanguage = 'arabic';
    a.plateLabels = 'detailed';
    expect(renderFront()).to.match(/<text [^>]*font-family="Astrolabe"[^>]*>X<\/text>/);
    expect(renderFront()).to.match(/<text [^>]*font-family="Astrolabe"[^>]*>3<\/text>/);
    a.inscriptionLanguage = 'english';
    expect(renderFront()).to.not.include('font-family="Astrolabe"');
  });

  it('labels the scales with Arabic-Indic digits', () => {
    const a = arabicAstrolabe();
    a.scaleNumerals = 'arabic';
    a.degreeScaleType = '0-360';
    const faces = new FontSet(fonts);
    setInscriptionFonts(faces, a);
    const svg = FrontPrintEngine.createFront(faces, a);
    expect(svg).to.match(/<text [^>]*>٣<\/text>/);
    expect(svg, 'no European digits left').to.not.match(/<text [^>]*>[^<]*[0-9][^<]*<\/text>/);
  });

  it('keeps plate numerals independent of scale numerals', () => {
    const a = arabicAstrolabe();
    a.scaleNumerals = 'arabic';
    const faces = new FontSet(fonts);
    const texts = (textNumerals: TextNumerals) => {
      a.textNumerals = textNumerals;
      setInscriptionFonts(faces, a);
      const svg = FrontPrintEngine.createFront(faces, a);
      return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);
    };
    // Cairo, at 30°3′ and 31°14′ with a longest day of 13 hours 56 minutes and a time correction of 4 minutes 59
    // seconds.
    expect(texts('abjad')).to.include.members(['ل ج', 'يج نو', 'لا يد', 'د', 'نط']);
    expect(texts('european')).to.include.members(['30°3′', '13\u200756', '31°14′', '4د 59ث']);
    expect(texts('arabic')).to.include.members(['٣٠°٣′', '١٣\u2007٥٦', '٣١°١٤′', '٤د ٥٩ث']);
  });

  it('appends the decimal correction and unit letters to the time correction label', () => {
    const a = arabicAstrolabe();
    a.textNumerals = 'european';
    // Alexandria at 29°54′57″E is 20 seconds behind 30°E.
    a.location.setLocation('311200N 0295457E');
    expect(FrontPrintEngine.detailedPlateInscription(a).at(-1)).to.deep.equal([['تصحيح الوقت', '−0د 20ث']]);
  });
});
