import { describe, expect, it } from 'vitest';

import { Astrolabe, type DegreeScaleType, type TextNumerals } from '../../src/astrolabe.ts';
import { FontFaceSet, findFace, fontFor, withVariations } from '../../src/graphics/font.ts';
import { GraphicsContext, MM } from '../../src/graphics/graphics-context.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { insertKashida } from '../../src/kashida.ts';
import { Location } from '../../src/location.ts';
import { toRadians } from '../../src/math/astro-math.ts';
import { THRONE_LAYER, readPartDrawing } from '../../src/pages/drawing.ts';
import * as FrontPrintEngine from '../../src/pages/front-print-engine.ts';
import {
  bentOutlines,
  circlesIn,
  drawnArcs,
  drawnTexts,
  loadFonts,
  loadKashida,
  parseDrawing,
  setArabicFeatures,
  unscaledAstrolabe,
  writtenTexts,
} from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

function front(location: string, showAllTwilightLines: boolean): { a: Astrolabe; svg: string } {
  const a = unscaledAstrolabe();
  a.location.setLocation(location);
  a.showAllTwilightLines = showAllTwilightLines;
  return { a, svg: FrontPrintEngine.createPlate(fonts, a) };
}

function fmt(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

/** Twilight paths inside both the plate clip and the even–odd clip. */
function twilightLines(svg: string): string {
  const id = svg.match(/<clipPath id="(clip\d+)" clip-path="[^"]*"><path d="[^"]*" clip-rule="evenodd"\/>/)?.[1];
  expect(id, 'the twilight clip').to.be.a('string');
  const start = svg.indexOf(`<g clip-path="url(#${id})">`);
  return svg.slice(svg.indexOf('\n', start) + 1, svg.indexOf('</g>', start));
}

/** Start a new path with a full circle around the plate centre. */
function circle(r: number): string {
  const ctx = new GraphicsContext(fonts);
  ctx.arc(306, 396, r, 0, 2 * Math.PI);
  ctx.stroke();
  return ctx.toSVG().match(/<path d="([^"]*)"/)![1];
}

/** Use Arabic inscriptions with single-letter abjad scale labels. */
function arabicAstrolabe(): Astrolabe {
  const a = unscaledAstrolabe();
  a.inscriptionLanguage = 'ar';
  a.scaleNumerals = 'abjad-single-letters';
  a.plateLabels = 'detailed';
  a.horizonPlateStyle = 'half';
  a.almucantarNumbers = 'both-sides';
  a.limbNumbering = 5;
  a.textNumerals = 'abjad';
  return a;
}

/** Capture the Arabic horizons plate, fonts and labels for this astrolabe. */
function arabicHorizonPlate(): {
  a: Astrolabe;
  svg: string;
  faces: FontFaceSet;
  texts: ReturnType<typeof placedTexts>;
} {
  const a = arabicAstrolabe();
  const faces = new FontFaceSet(fonts);
  setInscriptionFonts(faces, a);
  let svg = '';
  const texts = placedTexts(() => (svg = FrontPrintEngine.createPlate(faces, a, true)));
  return { a, svg, faces, texts };
}

/** Rotate anticlockwise by whole quarter turns. */
function turnBack([x, y]: number[], turns: number): number[] {
  for (let i = 0; i < turns; i++) [x, y] = [y, -x];
  return [x, y];
}

/** Round both components to integers and normalise negative zero. */
function rounded(vector: number[]): number[] {
  return vector.map((value) => Math.round(value) + 0);
}

/** Count quarter turns clockwise from the upper right set to the set containing this latitude. */
function familyTurns(latitude: number): number {
  return (((35 - latitude) % 4) + 4) % 4;
}

/** Collect straight labels with their baseline direction, position relative to the centre, size and variation axes. */
function placedTexts(
  draw: () => unknown,
): { text: string; direction: number[]; point: number[]; size: number; variations: string }[] {
  return drawnTexts(draw)
    .filter(({ matrix }) => matrix.length)
    .map(({ text, matrix: [cos, sin, , , x, y], size, face }) => ({
      text,
      direction: [cos, sin],
      point: [x - 306, y - 396],
      size,
      variations: face.primary.variationSettings,
    }));
}

describe('FrontPrintEngine', () => {
  // Twilight lines stay between the tropics, the limits of the Sun's path.
  it('twilight lines are clipped to the ring between the tropics', () => {
    for (const [all, lines] of [
      [false, 1],
      [true, 3],
    ] as const) {
      const { a, svg } = front('400000N 0800809W', all);
      // The second circle comes after a move to its start.
      const ring = circle(a.capricornRadius) + circle(a.cancerRadius).replace(/^M([\d.]+ [\d.]+)/, 'M$1L$1');
      const id = svg.match(
        new RegExp(`<clipPath id="(clip\\d+)" clip-path="url\\(#clip\\d+\\)"><path d="${ring}" clip-rule="evenodd"/>`),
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
    const lines = circlesIn(twilightLines(svg));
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
      let svg = '';
      const radii = drawnArcs(() => (svg = FrontPrintEngine.createPlate(fonts, a))).map(({ radius }) => radius);
      expect(svg, latitude).to.not.match(/NaN/);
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
    a.showCity = false;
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
    a.showCity = false;
    a.location.setLocation('000000N 0000000E');
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([[['ساعاته', 'يب']]]);
    a.location.setLocation('300000N 0300000E');
    expect(FrontPrintEngine.detailedPlateInscription(a)).to.deep.equal([
      [['عرض', 'ل', 'ساعاته', 'يج نو']],
      [['طول', 'ل', 'شرقي']],
    ]);
  });

  it('keeps the degree and minute signs with their abjad numbers on English plates', () => {
    const a = new Astrolabe();
    a.textNumerals = 'abjad';
    a.showCity = false;
    const labels = () => writtenTexts(FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text);
    a.location.setLocation('513031N 0000733W');
    expect(labels()).to.include.members(['نا° ل′', 'Longitude: ز′W', 'Time correction: −ل Seconds']);
    a.location.setLocation('300000N 0300000E');
    const wholeDegrees = labels();
    expect(wholeDegrees).to.include.members(['ل°', 'Longitude: ل°E']);
    expect(wholeDegrees.join()).to.not.include('Time correction');
  });

  it('keeps zero degrees and zero time units in decimal inscriptions', () => {
    const a = arabicAstrolabe();
    a.showCity = false;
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
    const texts = () => writtenTexts(FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text);
    expect(texts()).to.include.members([
      'Cairo, Egypt',
      'Longitude: 31° 14′E',
      'Time correction: 4 Minutes 59 Seconds',
    ]);
    a.showLongitude = false;
    a.showTimeCorrection = false;
    expect(texts().join()).to.not.include('Longitude').and.to.not.include('Time correction');
    a.inscriptionLanguage = 'ar';
    a.plateLabels = 'detailed';
    a.location.locationName = 'القاهرة، مصر';
    // Justifying the inscription may elongate the name with kashidas.
    const city = drawnTexts(() => FrontPrintEngine.createPlate(fonts, a)).find(
      ({ text }) => text.replaceAll('ـ', '') === 'القاهرة',
    );
    expect(city, 'the city without its country').to.include({ direction: 'rtl', lang: 'ar' });
    expect(FrontPrintEngine.createPlate(fonts, a)).to.not.include('مصر');
  });

  it('omits the city from the plate when disabled, in either language', () => {
    const a = new Astrolabe();
    a.showCity = false;
    expect(writtenTexts(FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text)).to.not.include('Cairo, Egypt');
    a.inscriptionLanguage = 'ar';
    a.location.locationName = 'القاهرة، مصر';
    expect(FrontPrintEngine.detailedPlateInscription(a).flat(2).join()).to.not.include('القاهرة');
  });

  it.each(['ar', 'en'] as const)('uses the chosen plate labels with %s inscriptions', (inscriptionLanguage) => {
    const a = new Astrolabe().withSettings({ inscriptionLanguage, showUnequalHoursLines: true });
    const labels = () =>
      drawnTexts(() => FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text.replaceAll('ـ', ''));
    const meridian = inscriptionLanguage === 'ar' ? 'خط الزوال' : 'Meridian line';
    a.plateLabels = 'detailed';
    expect(labels()).to.include.members([meridian, '90', '11']);
    a.plateLabels = 'simple';
    expect(labels()).not.to.include(meridian);
  });

  it('labels an Arabic plate', () => {
    const a = arabicAstrolabe();
    a.showUnequalHoursLines = true;
    a.degreeInterval = 10;
    a.location.setLocation('300345N 0311459E');
    const svg = FrontPrintEngine.createPlate(fonts, a);
    /** Find all occurrences with their positions and rotations, ignoring kashidas. The plate centre is (306, 396). */
    const textPlacements = (placedText: string) =>
      writtenTexts(svg)
        .filter(({ text }) => text.replaceAll('ـ', '') === placedText)
        .map(({ matrix: [cos, sin, , , x, y] }) => ({ x, y, angle: Math.atan2(sin, cos) }));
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
    expect(writtenTexts(svg).map(({ text }) => text)).to.not.include('المشـرق');
    const horizonCenter = 396 - a.equatorRadius / Math.tan(latitude);
    const horizonRadius = a.equatorRadius / Math.sin(latitude);
    const nameOutlines = [...svg.matchAll(/<path aria-label="[^"]*" d="(M[^"]*Q[^"]*)" fill="#000000"\/>/g)].map(
      ([, d]) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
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

    expect(svg).to.not.include('aria-label="2 0"');
  });

  it('places labels above values and latitude on the right when longitude is omitted', () => {
    const a = arabicAstrolabe();
    a.showLongitude = false;
    a.location.setLocation('300345N 0311459E');
    const svg = FrontPrintEngine.createPlate(fonts, a);
    const [latitudeLabel, latitude, hoursLabel, hours] = ['عرض', 'ل ج', 'ساعاته', 'يج نو'].map((placedText) => {
      const { matrix } = writtenTexts(svg).find(({ text }) => text.replaceAll('ـ', '') === placedText)!;
      return { x: matrix[4], y: matrix[5] };
    });
    for (const { x } of [latitudeLabel, latitude]) expect(x, 'the latitude right of the meridian').to.be.above(306);
    for (const { x } of [hoursLabel, hours]) expect(x, 'the longest day left of it').to.be.below(306);
    expect(hoursLabel.y, 'the labels on one line').to.equal(latitudeLabel.y);
    expect(hours.y, 'the values on the next').to.equal(latitude.y);
    expect(latitude.y).to.be.above(latitudeLabel.y);
  });

  it.each([
    ['880000N', 2],
    ['890000N', 1],
    ['900000N', 1],
    ['890000S', 1],
    ['900000S', 1],
  ] as const)('clears only the portion of the zenith circle outside the pin hole at %s', (latitude, expectedFills) => {
    const a = new Astrolabe();
    a.degreeInterval = 6;
    a.location.setLocation(`${latitude} 0000000E`);
    const { paths } = FrontPrintEngine.drawPlatePage(fonts, a).toLaserPage();
    // The plate itself is always filled. The zenith needs a second fill only where it covers part of the plate.
    const fills = paths.filter((path) => path.kind === 'part');
    expect(fills).to.have.length(expectedFills);
    for (const fill of fills) expect(fill.data).to.not.match(/NaN|Infinity/);
  });

  it('labels Arabic plates from the equator to the pole', () => {
    for (const latitude of ['000000N', '000001N', '300000N', '600000N', '663000N', '700000N', '890000N', '900000N']) {
      const a = arabicAstrolabe();
      a.showUnequalHoursLines = true;
      a.location.setLocation(`${latitude} 0311459E`);
      const svg = FrontPrintEngine.createPlate(fonts, a);
      expect(svg, latitude).to.not.match(/NaN|Infinity/);
      // The names are horizontal text at the equator and bent outlines elsewhere.
      const outlines = svg.match(/<path aria-label="[^"]*" d="M[^"]*Q[^"]*" fill="#000000"\/>/g) ?? [];
      if (latitude === '000000N') expect(svg).to.include('aria-label="المشـرق"');
      else expect(outlines, latitude).to.have.length(2);
    }
  });

  it.each(['ar', 'en'] as const)(
    'places the almucantar numbers independently of the numeral style on %s plates',
    (inscriptionLanguage) => {
      const a = new Astrolabe().withSettings({ inscriptionLanguage, degreeInterval: 5 });
      for (const scaleNumerals of ['european', 'abjad'] as const) {
        a.scaleNumerals = scaleNumerals;
        const positions = () =>
          placedTexts(() => FrontPrintEngine.createPlate(fonts, a))
            .filter(({ text, point: [, y] }) => text.replace(' ', '') === a.scaleNumber(40) && y < -a.cancerRadius)
            .map(({ point: [x] }) => Math.sign(x));
        a.almucantarNumbers = 'both-sides';
        expect(positions()).to.deep.equal([-1, 1]);
        a.almucantarNumbers = 'meridian';
        expect(positions()).to.deep.equal([0]);
      }
    },
  );

  it('numbers the limb in digits every 5° and in abjad every 10° without zero', () => {
    const a = new Astrolabe().withSettings({ degreeScaleType: '0-360', hourMarkings: 'none', limbNumbering: 5 });
    const numbers = () => drawnTexts(() => FrontPrintEngine.createLimb(fonts, a)).map(({ text }) => text);
    expect(numbers()).to.deep.equal(Array.from({ length: 72 }, (_, i) => String((i + 1) * 5)));
    a.limbNumbering = 10;
    a.scaleNumerals = 'abjad';
    expect(numbers()).to.deep.equal(Array.from({ length: 35 }, (_, i) => a.scaleNumber((i + 1) * 10)));
  });

  it('numbers the limb every 5° in abjad, clockwise from the throne', () => {
    const innermost = (points: { radius: number }[]) => Math.min(...points.map(({ radius }) => radius));
    const outermost = (points: { radius: number }[]) => Math.max(...points.map(({ radius }) => radius));
    for (const scaleNumerals of ['abjad', 'abjad-single-letters'] as const) {
      const a = arabicAstrolabe();
      a.scaleNumerals = scaleNumerals;
      a.degreeScaleType = '0-360';
      a.hourMarkings = 'none';
      // Each number is a bent outline.
      const numberOutlines = bentOutlines(FrontPrintEngine.createLimb(fonts, a));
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
      return bentOutlines(FrontPrintEngine.createLimb(fonts, a));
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
    // The plate's almucantars and houses with the limb's degrees and hours and the horizons plate, then the nauticum.
    const settingsList: Partial<Astrolabe>[] = [
      { degreeScaleType: '0-360', hourMarkings: 'digits' },
      { womb: 'nauticum' },
    ];
    for (const settings of settingsList) {
      const a = Object.assign(new Astrolabe(), settings);
      a.scaleNumerals = 'abjad';
      a.textNumerals = 'abjad';
      const pages =
        FrontPrintEngine.createMater(fonts, a) +
        FrontPrintEngine.createLimb(fonts, a) +
        FrontPrintEngine.createPlate(fonts, a) +
        FrontPrintEngine.createPlate(fonts, a, true);
      const textsWithDigits = pages.match(/aria-label="[^"]*[0-9][^"]*"/g);
      expect(textsWithDigits, JSON.stringify(settings)).to.equal(null);
    }
  });

  it('fits abjad labels inside the nauticum cells without touching ticks or borders', () => {
    const a = unscaledAstrolabe();
    a.scaleNumerals = 'abjad';
    a.womb = 'nauticum';
    // Measure inwards from the box edge. The ticks start at 20 units, 5° ticks end at 12 and the outer line sits at
    // 4.
    const boxHalfSide = a.capricornRadius / Math.SQRT2;
    const degreeInterval = (boxHalfSide - 20) / 9;
    const tens = drawnTexts(() => FrontPrintEngine.createMater(fonts, a))
      .filter(({ matrix }) => matrix.slice(0, 4).join() === '1,0,0,1')
      .map(({ text: label, matrix: [, , , , x, y], size, face }) => ({
        x: x - 306,
        y: y - 396,
        ink: shapeText(face, label, size).inkBox(),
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

  it('localises the nauticum directions and stretches each Arabic name to a third of its side', () => {
    const a = unscaledAstrolabe();
    a.womb = 'nauticum';
    const latin = ['SEPTENTRIO', 'MERIDIES', 'OCCIDENS', 'ORIENS'];
    const latinTexts = placedTexts(() => FrontPrintEngine.createMater(fonts, a)).filter(({ text }) =>
      latin.includes(text),
    );
    expect(latinTexts.map(({ text }) => text)).to.deep.equal(latin);
    a.inscriptionLanguage = 'ar';
    const face = fontFor(fonts, 'serif', 'ar')!;
    const side = 2 * (a.capricornRadius / Math.SQRT2);
    const texts = placedTexts(() => FrontPrintEngine.createMater(fonts, a));
    for (const name of ['الشمال', 'الجنوب', 'المغرب', 'المشرق']) {
      const found = texts.filter(({ text }) => text.replaceAll('ـ', '') === name);
      expect(found, name).to.have.length(1);
      const { text, direction, point, size, variations } = found[0];
      const ink = shapeText(withVariations(face, variations), text, size).inkBox();
      // Allow stretch() to fall short by up to half a unit.
      expect(ink.right - ink.left, `${name} a third of the side`).to.be.within(side / 3 - 0.5, side / 3 + 0.01);
      // The axis across the square bisects the ink along the name.
      const middle = point[0] * direction[0] + point[1] * direction[1] + (ink.left + ink.right) / 2;
      expect(middle, `${name} centred on its side`).to.be.closeTo(0, 0.01);
    }
  });

  it('draws a 180 mm mater by default', () => {
    const a = new Astrolabe().withSettings({ shapeOption: 'classic' });
    expect(FrontPrintEngine.createMater(fonts, a)).to.contain(circle(90 * MM));
  });

  it('fits a tall custom throne on the sheet without counting it in the diameter', () => {
    const a = new Astrolabe().withSettings({ shapeOption: 'classic', materDiameter: 260 });
    const width = a.paper.width;
    const svg = parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg">
      <circle id="frame-mater" r="${a.materRadius}"/>
      <g id="throne"><path fill="#dfc88d" d="M-40 -245L0 -390L40 -245Z"/></g>
    </svg>`);
    a.throneDrawing = readPartDrawing(svg, THRONE_LAYER, a.materRadius);
    expect(a.paper.width).to.be.greaterThan(width);
    expect(a.paper.height / 2).to.be.greaterThan(390 * a.drawingScale);
    expect(FrontPrintEngine.createMater(fonts, a)).to.contain(circle(130 * MM));
  });

  it.each([120, 320.5])('keeps the pin hole and plate clearance in millimetres on a %s mm mater', (materDiameter) => {
    const a = new Astrolabe().withSettings({ shapeOption: 'classic', materDiameter, pinDiameter: 5, clearance: 0.4 });
    const mater = FrontPrintEngine.createMater(fonts, a);
    expect(mater).to.contain(circle((materDiameter * MM) / 2));
    expect(mater).to.contain(circle(2.7 * MM));
    const plate = drawnArcs(() => FrontPrintEngine.createPlate(fonts, a)).find(
      ({ x, y, radius }) => x === 306 && y === 396 && radius > a.pinHoleRadius,
    )!;
    const limb = drawnArcs(() => FrontPrintEngine.createLimbShape(fonts, a));
    const opening = limb.find(({ x, y }) => x === 306 && y === 396)!;
    expect((2 * (opening.radius - plate.radius)) / MM).to.be.closeTo(0.4, 1e-8);
  });

  it('fits the plain ring to the plate outline and the limb to the plate circle', () => {
    /** Collect white fills and their winding rules. */
    const fills = (svg: string) =>
      [...svg.matchAll(/<path d="([^"]*)" fill="#ffffff"( fill-rule="evenodd")?\/>/g)].map(([, d, evenOdd]) => ({
        // Ignore a zero-length line at the start of a subpath.
        d: d.replace(/M([^A-Z]+)L\1(?=[A-Z])/g, 'M$1'),
        isEvenOdd: Boolean(evenOdd),
      }));
    for (const shapeOption of ['octagonal', 'classic'] as const) {
      const a = unscaledAstrolabe();
      a.fillsShapes = false;
      a.showRegistrationMarks = false;
      // At zero clearance, the inner ring and limb edges coincide with the plate outline.
      a.clearance = 0;
      a.shapeOption = shapeOption;
      const [materThrone, materOutline] = fills(FrontPrintEngine.createMater(fonts, a));
      const [plateOutline] = fills(FrontPrintEngine.createPlate(fonts, a));
      // Only the plate and mater outlines include the pin hole.
      const pinHole = circle(3 * MM);
      const outline = materOutline.d.replace(pinHole, '');
      const ring = FrontPrintEngine.createRing(fonts, a);
      expect(fills(ring), shapeOption).to.deep.equal([
        materThrone,
        { d: plateOutline.d.replace(pinHole, '') + outline, isEvenOdd: true },
      ]);
      expect(ring, shapeOption).not.to.include('aria-label');
      expect(fills(FrontPrintEngine.createLimbShape(fonts, a)), shapeOption).to.deep.equal([
        materThrone,
        { d: `${circle(216)}${outline}`, isEvenOdd: true },
      ]);
    }
  });

  it('leaves the plate circle open inside the limb and marks the centre', () => {
    const a = unscaledAstrolabe();
    a.showRegistrationMarks = false;
    a.clearance = 0;
    const limb = FrontPrintEngine.createLimb(fonts, a);
    expect(limb).to.include(`<clipPath id="clip0"><path d="${circle(216)}M`);
    expect(limb).to.match(/<clipPath id="clip0"><path d="[^"]*" clip-rule="evenodd"\/>/);
    expect(limb).to.include('<g fill="none" stroke-miterlimit="10"');
    expect(limb.split('<g fill="none"')[1].split('\n')[1]).to.equal('<g clip-path="url(#clip0)">');
    expect(limb).to.include(
      '<path d="M306 399L306 393" stroke="#000000" stroke-width="0.1"/>\n' +
        '<path d="M303 396L309 396" stroke="#000000" stroke-width="0.1"/>',
    );
  });

  it('assembles the mater from the base, retaining ring, limb and womb engraving', () => {
    const a = new Astrolabe();
    a.fillsShapes = false;
    a.showRegistrationMarks = false;
    a.clearance = 0;
    a.womb = 'nauticum';
    /** Ignore grouping because clip IDs depend on the page. */
    const drawn = (svg: string) => svg.split('\n').filter((line) => /^<(path|text) /.test(line));
    const ring = drawn(FrontPrintEngine.createRing(fonts, a));
    // The limb's page ends with the cross at its centre.
    const limb = drawn(FrontPrintEngine.createLimb(fonts, a)).slice(0, -2);
    const mater = FrontPrintEngine.createAssembledMater(fonts, a);
    const lines = drawn(mater);
    // Each plate starts with its outline.
    const plateOutline = drawn(FrontPrintEngine.createPlate(fonts, a))[0];
    expect(lines[0]).to.equal(plateOutline);
    expect(lines.slice(1, ring.length + 1)).to.deep.equal(ring);
    expect(lines.slice(ring.length + 1, ring.length + limb.length + 1)).to.deep.equal(limb);
    // The womb follows the plate outline without the pin hole.
    const [, outline] = plateOutline.match(
      /^<path d="([^"]*?)M314\.504 396[^"]*" fill="#ffffff" fill-rule="evenodd"\/>$/,
    )!;
    const [, clip] = mater.match(new RegExp(`<clipPath id="(clip\\d+)"[^>]*><path d="${outline}"/></clipPath>`))!;
    const womb = mater.slice(mater.indexOf(`<g clip-path="url(#${clip})">`)).split('</g>')[0];
    expect(womb).to.include('aria-label="SEPTENTRIO"');
  });

  it('keeps almucantar labels clear of the pin hole when the lines clear it', () => {
    // At Cairo the 20° almucantar crosses the meridian 12.7 units below the pivot, outside the hole for a pin of 6 mm.
    const { a, svg } = front('300345N 0311459E', false);
    for (const [, text, x, y, outlines] of svg.matchAll(
      /<path aria-label="([^"]*)" transform="matrix\(1 0 0 1 ([\d.]+) ([\d.]+)\)" d="([^"]*)"/g,
    )) {
      const points = [...outlines.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)];
      const distances = points.map(([, px, py]) => Math.hypot(+x + +px - 306, +y + +py - 396));
      expect(Math.min(...distances), text).to.be.at.least(a.pinHoleRadius);
    }
  });

  it('uses abjad on the hour scale', () => {
    const a = arabicAstrolabe();
    a.hourMarkings = 'digits';
    const hourOutlines = bentOutlines(FrontPrintEngine.createLimb(fonts, a));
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
  });

  it.each(['ar', 'en'] as const)(
    'uses the same horizons in the mater and on the separate plate with %s inscriptions',
    (inscriptionLanguage) => {
      const a = new Astrolabe().withSettings({ inscriptionLanguage, womb: 'horizon-plate' });
      for (const draw of [
        () => FrontPrintEngine.createMater(fonts, a),
        () => FrontPrintEngine.createPlate(fonts, a, true),
      ]) {
        a.horizonPlateStyle = 'half';
        expect(draw()).to.include('aria-label="89"').and.include('aria-label="32"');
        a.horizonPlateStyle = 'full';
        expect(draw()).to.include('aria-label="2 0"').and.not.include('aria-label="89"');
      }
    },
  );

  it('distributes half-horizons from 32° to 89° across quadrants in 4° steps as on Oxford 37148', () => {
    let plate!: ReturnType<typeof arabicHorizonPlate>;
    const arcs = drawnArcs(() => (plate = arabicHorizonPlate())).map(({ radius, from, to }) => ({
      radius,
      ends: [from, to].map(({ x, y }) => [x - 306, y - 396]),
    }));
    const { cancerRadius: cancer, equatorRadius: equator, capricornRadius: rim } = plate.a;
    for (let latitude = 32; latitude < 90; latitude++) {
      const found = arcs.filter(({ radius }) => Math.abs(radius - equator / Math.sin(toRadians(latitude))) < 0.002);
      expect(found, `${latitude}°`).to.have.length(1);
      // Upper right arcs run from the left radius to Capricorn or between the two 13-unit declination scales.
      const [start, end] = found[0].ends.map((point) => turnBack(point, familyTurns(latitude)));
      const northPoint = equator * Math.tan(toRadians(latitude / 2));
      if (northPoint < cancer) {
        expect(start[0], `${latitude}° from its north point`).to.be.closeTo(-northPoint, 0.002);
        expect(start[1], `${latitude}° from its north point`).to.be.closeTo(0, 0.002);
        expect(Math.hypot(end[0], end[1]), `${latitude}° to the tropic`).to.be.closeTo(rim, 0.002);
        expect(end[0], `${latitude}° to the tropic on the right`).to.be.above(0);
      } else {
        expect(start[0], `${latitude}° from the left radius`).to.be.within(-equator, -cancer);
        expect(start[1], `${latitude}° from past the scale`).to.be.closeTo(-13, 0.002);
        expect(end[0], `${latitude}° to the right radius`).to.be.within(equator, rim);
        expect(end[1], `${latitude}° to past the scale`).to.be.closeTo(-13, 0.002);
      }
    }
  });

  it('sets each latitude on its arc at the end and, beyond the scale, at the start', () => {
    const { a, svg } = arabicHorizonPlate();
    const { cancerRadius: cancer, equatorRadius: equator, capricornRadius: rim } = a;
    const latitudes = Array.from({ length: 58 }, (_, i) => 32 + i);
    const isPastScale = (latitude: number) => equator * Math.tan(toRadians(latitude / 2)) >= cancer;
    const outlines = bentOutlines(svg).filter((points) => points.every(({ radius }) => radius < rim));
    for (const latitude of latitudes) {
      // In the upper right family: the points of the half-horizon 0.15 of the radius of the equator inside the tropic of
      // Capricorn or past the scale, 13 units wide, by its end, and just past the scale or the left radius at its start.
      const [centre, radius] = [equator / Math.tan(toRadians(latitude)), equator / Math.sin(toRadians(latitude))];
      /** Point on either side of the arc at the given height. */
      const pointAt = (y: number, side: number) => [centre + side * Math.sqrt(radius ** 2 - y ** 2), y];
      const inside = rim - 0.15 * equator;
      const x = (centre ** 2 + inside ** 2 - radius ** 2) / (2 * centre);
      const end = isPastScale(latitude) ? pointAt(-13 - 0.15 * equator, 1) : [x, -Math.sqrt(inside ** 2 - x ** 2)];
      /** Check for a latitude label within 3 units of the point in the upper right set. */
      const isWrittenAt = (point: number[]) => {
        const [pointX, pointY] = turnBack(point, (4 - familyTurns(latitude)) % 4);
        return outlines.some((points) => points.some(({ x, y }) => Math.hypot(x - pointX, y - pointY) < 3));
      };
      expect(isWrittenAt(end), `${latitude}° by its end`).to.equal(true);
      if (isPastScale(latitude)) expect(isWrittenAt(pointAt(-16, -1)), `${latitude}° by its start`).to.equal(true);
    }
  });

  it('aligns latitude labels across the radii as close as possible to their north points', () => {
    const { a, faces, texts } = arabicHorizonPlate();
    const { cancerRadius: cancer, equatorRadius: equator } = a;
    const numberFace = fontFor(faces, 'numbers', 'ar')!;
    const northPoint = (latitude: number) => equator * Math.tan(toRadians(latitude / 2));
    const latitudes = Array.from({ length: 58 }, (_, i) => 32 + i).filter((latitude) => northPoint(latitude) < cancer);
    // Start one unit from the radius. At minimum MSHQ, س is the widest label and sets the band width.
    const narrowest = withVariations(numberFace, `'MSHQ' ${numberFace.primary.axes.MSHQ.min}`);
    const band = Math.max(
      ...latitudes.map((latitude) => {
        const { left, right } = shapeText(narrowest, insertKashida(a.scaleNumberInFull(latitude)), 6).inkBox();
        return right - left;
      }),
    );
    const { left: letterLeft, right: letterRight } = shapeText(numberFace, 'س', 6).inkBox();
    expect(band, 'as wide as س').to.be.closeTo(letterRight - letterLeft, 0.001);
    for (let turns = 0; turns < 4; turns++) {
      // Read outwards below the left radius of the upper right set.
      const numbers = latitudes
        .filter((latitude) => familyTurns(latitude) === turns)
        .map((latitude) => {
          const found = texts.filter(({ text }) => text.replaceAll('ـ', '') === a.scaleNumberInFull(latitude));
          expect(found, `${latitude}°`).to.have.length(1);
          const { text, direction, point, size, variations } = found[0];
          const [x, y] = turnBack(point, turns);
          const ink = shapeText(withVariations(numberFace, variations), text, size).inkBox();
          return { latitude, text, size, direction: rounded(turnBack(direction, turns)), position: -x, y, ink };
        });
      numbers.forEach(({ latitude, text, size, direction, position, y, ink }, i) => {
        expect(size, `${latitude}° at size 6`).to.equal(6);
        expect(direction, `${latitude}° at right angles to the radius, reading up toward it`).to.deep.equal([0, 1]);
        expect(position, `${latitude}° near its north point`).to.be.closeTo(northPoint(latitude), 2);
        // Centre each label in the band and stretch it to fit, except for single letters.
        expect(y + (ink.left + ink.right) / 2, `${latitude}° centred in the band`).to.be.closeTo(1 + band / 2, 0.01);
        if (text.length > 1) expect(ink.right - ink.left, `${latitude}° as wide as the band`).to.be.closeTo(band, 0.1);
        // Face letters inwards and keep the ink inside the tropic of Cancer. Allow one unit before the next number
        // or scale name, accounting for rounding to 0.001.
        const next = numbers[i + 1];
        const limit = next ? next.position - next.ink.top - 1 : cancer;
        expect(position + Math.max(0, -ink.bottom), `${latitude}° clear of the next`).to.be.at.most(limit + 0.002);
      });
    }
  });

  it('justifies both columns of latitude labels beyond the scales with a one-unit gap', () => {
    const { a, svg, faces } = arabicHorizonPlate();
    const { cancerRadius: cancer, equatorRadius: equator, capricornRadius: rim } = a;
    const numberFace = fontFor(faces, 'numbers', 'ar')!;
    const latitudes = Array.from({ length: 58 }, (_, i) => 32 + i).filter(
      (latitude) => equator * Math.tan(toRadians(latitude / 2)) >= cancer,
    );
    // Use the widest label at size 8 with MSHQ at its minimum.
    const narrowest = withVariations(numberFace, `'MSHQ' ${numberFace.primary.axes.MSHQ.min}`);
    const width = Math.max(
      ...latitudes.map((latitude) => {
        const { left, right } = shapeText(narrowest, insertKashida(a.scaleNumberInFull(latitude)), 8).inkBox();
        return right - left;
      }),
    );
    const outlines = bentOutlines(svg).filter((points) => points.every(({ radius }) => radius < rim));
    // Collect both columns of outlines in each set, beginning at the lowest latitude.
    const columns = new Map<string, { x: number; y: number }[][]>();
    for (const latitude of latitudes) {
      // Measure angles from the centre of the upper right arc. It starts beyond the 13-unit scale on the left.
      const turns = familyTurns(latitude);
      const [centre, radius] = [equator / Math.tan(toRadians(latitude)), equator / Math.sin(toRadians(latitude))];
      const start = Math.asin(13 / radius) - Math.PI;
      /** Measure the nearest label's ink limits along the arc and add its outline to the column. */
      const inkAlong = (angle: number, column: string) => {
        const [x, y] = turnBack([centre + radius * Math.cos(angle), radius * Math.sin(angle)], (4 - turns) % 4);
        const distance = (points: { x: number; y: number }[]) =>
          Math.hypot(
            points.reduce((sum, point) => sum + point.x, 0) / points.length - x,
            points.reduce((sum, point) => sum + point.y, 0) / points.length - y,
          );
        const outline = outlines.reduce((nearest, points) => (distance(points) < distance(nearest) ? points : nearest));
        columns.set(`${column} ${turns}`, [...(columns.get(`${column} ${turns}`) ?? []), outline]);
        const lengths = outline.map((point) => {
          const [pointX, pointY] = turnBack([point.x, point.y], turns);
          return Math.atan2(pointY, pointX - centre) * radius;
        });
        return [Math.min(...lengths), Math.max(...lengths)];
      };
      const isSingleLetter = a.scaleNumberInFull(latitude).length === 1;
      // At the end, centre the label 0.15 equatorial radii beyond the right scale. At the start, leave one unit
      // beyond the scale.
      const end = -Math.asin((13 + 0.15 * equator) / radius);
      const [endNear, endFar] = inkAlong(end, 'end');
      expect((endNear + endFar) / 2, `${latitude}° centred by its end`).to.be.closeTo(end * radius, 0.2);
      const [startNear, startFar] = inkAlong(start + (1 + width / 2) / radius, 'start');
      const startMiddle = start * radius + 1 + width / 2;
      expect((startNear + startFar) / 2, `${latitude}° from 1 unit past the scale`).to.be.closeTo(startMiddle, 0.2);
      // Bending changes the ink length slightly away from the baseline.
      for (const [near, far] of [
        [endNear, endFar],
        [startNear, startFar],
      ]) {
        if (isSingleLetter) expect(far - near, `${latitude}°`).to.be.below(width);
        else expect(far - near, `${latitude}° as long as the others`).to.be.closeTo(width, 0.3);
      }
    }
    // Check for a one-unit gap between outlines, especially at the starts of the 81° and 77° arcs and the 71° and
    // 67° arcs.
    for (const [column, numbers] of columns) {
      numbers.slice(1).forEach((outline, i) => {
        const distances = outline.map((point) =>
          Math.min(...numbers[i].map((other) => Math.hypot(point.x - other.x, point.y - other.y))),
        );
        expect(Math.min(...distances), `${column}, numbers ${i + 1} and ${i + 2}`).to.be.at.least(0.95);
      });
    }
  });

  it('stretches the equatorial horizon label to two thirds of each available space', () => {
    const { a, faces, texts } = arabicHorizonPlate();
    const face = fontFor(faces, 'serif', 'ar')!;
    // Measure from the pin hole to the 33° label on the right or the 35° half-horizon on the left.
    const first = texts.find(({ text }) => text.replaceAll('ـ', '') === a.scaleNumberInFull(33))!;
    const numberFace = fontFor(faces, 'numbers', 'ar')!;
    const firstTop = shapeText(withVariations(numberFace, first.variations), first.text, first.size).inkBox().top;
    for (const [word, near, far] of [
      ['افق', a.pinHoleRadius, first.point[0] - firstTop],
      ['الاستوا', -a.pinHoleRadius, -a.equatorRadius * Math.tan(toRadians(35 / 2))],
    ] as const) {
      const found = texts.filter(({ text }) => text.replaceAll('ـ', '') === word);
      expect(found, word).to.have.length(1);
      const { text, point, size, variations } = found[0];
      const ink = shapeText(withVariations(face, variations), text, size).inkBox();
      expect(point[1], `${word} on the horizontal diameter`).to.equal(0);
      expect(ink.right - ink.left, `${word} 2/3 of the room`).to.be.closeTo((2 / 3) * Math.abs(far - near), 0.1);
      const middle = point[0] + (ink.left + ink.right) / 2;
      expect(middle, `${word} centred in the room`).to.be.closeTo((near + far) / 2, 0.01);
    }
  });

  it('labels both halves of each declination scale and numbers every 3°', () => {
    const { a, texts } = arabicHorizonPlate();
    const { cancerRadius: cancer, equatorRadius: equator, capricornRadius: rim } = a;
    for (let turns = 0; turns < 4; turns++) {
      const turned = texts.map(({ text, direction, point }) => ({
        text,
        direction: rounded(turnBack(direction, turns)),
        point: turnBack(point, turns),
      }));
      // On the upper radius, the southern half on the left and the northern one on the right, numbered where the boxes
      // end, from the equator, along the radius with the tops toward it. The last northern box is too short for كد.
      for (const [side, tropic, count] of [
        [-1, rim, 8],
        [1, cancer, 7],
      ]) {
        const numbers = turned
          .filter(({ point: [x, y] }) => side * x > 4 && side * x < 13 && -y > Math.min(equator, tropic))
          .filter(({ point: [, y] }) => -y < Math.max(equator, tropic))
          .sort((first, second) => side * (first.point[1] - second.point[1]));
        expect(
          numbers.map(({ text }) => text),
          `turn ${turns}, side ${side}`,
        ).to.deep.equal(Array.from({ length: count }, (_, i) => a.scaleNumberInFull(3 * (i + 1))));
        for (const { direction } of numbers) expect(direction, `turn ${turns}, side ${side}`).to.deep.equal([0, -side]);
      }
      // Face each scale name away from the radius, opposite its half of the scale.
      for (const [name, side, direction] of [
        ['الميل الجنوبي', 1, [0, 1]],
        ['الميل الشمالي', -1, [0, -1]],
      ] as const) {
        const found = turned.filter(
          ({ text, point: [x, y] }) => text.replaceAll('ـ', '') === name && side * x > 0 && y < 0,
        );
        expect(found, `${name}, turn ${turns}`).to.have.length(1);
        expect(found[0].direction, `${name}, turn ${turns}`).to.deep.equal(direction);
        expect(-found[0].point[1], `${name}, turn ${turns}`).to.be.within(
          side > 0 ? equator : cancer,
          side > 0 ? rim : equator,
        );
      }
    }
    // The title straddles the horizontal diameter.
    const placeOf = (text: string) => {
      const found = texts.filter((placed) => placed.text.replaceAll('ـ', '') === text);
      expect(found, text).to.have.length(1);
      return found[0].point;
    };
    expect(placeOf('صفيحة افاقية لجميع')[1]).to.be.below(0);
    expect(placeOf('العروض كلها')[1]).to.be.above(0);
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
      const faces = new FontFaceSet(fonts);
      setInscriptionFonts(faces, a);
      const cells = FrontPrintEngine.detailedPlateInscription(a).flat();
      const numbers = new Set(cells.flatMap((runs) => runs.filter((_, i) => i % 2)));
      const words = new Set(cells.flatMap((runs) => runs.flatMap((run, i) => (i % 2 ? [run] : run.split(' ')))));
      // Stretch words and unit letters such as د and ث in decimal labels.
      const canStretch = (text: string) => !numbers.has(text) || (textNumerals !== 'abjad' && /\p{L}/u.test(text));
      // Measure each word's right edge and width after applying features and elongation.
      const placed = drawnTexts(() => FrontPrintEngine.createPlate(faces, a))
        .map(({ text, matrix: [, , , , x, y], size, face }) => ({
          x,
          y,
          text: text.replaceAll('ـ', ''),
          width: shapeText(face, text, size).width,
          isElongated: face.primary.variationSettings.includes('MSHQ'),
        }))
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
    const texts = drawnTexts(() => FrontPrintEngine.createPlate(fonts, a));
    const label = texts.find(({ text }) => text.replaceAll('ـ', '') === 'عرض')!;
    expect(label.face.primary.data === findFace(fonts, 'Astrolabe')!.data).to.equal(true);
    expect(label).to.include({ direction: 'rtl', lang: 'ar' });
    expect(texts.map(({ text }) => text).join()).to.not.include('°');
  });

  it('keeps Arabic plate baselines fixed when dots change', () => {
    const a = arabicAstrolabe();
    a.showUnequalHoursLines = true;
    a.degreeInterval = 2;
    // The city has no alef or lam, the letters that stand above the dots.
    a.location.setLocation('333000N 0361800E');
    a.location.locationName = 'دمشق، سوريا';
    /** Group straight baselines by text and size. Record each direction and distance from the page origin. */
    const baselines = (featureSettings: string) => {
      setArabicFeatures(a, 'serif', featureSettings);
      setArabicFeatures(a, 'numbers', featureSettings);
      const faces = new FontFaceSet(fonts);
      setInscriptionFonts(faces, a);
      const lines = new Map<string, string[]>();
      const texts = drawnTexts(() => FrontPrintEngine.createPlate(faces, a));
      for (const {
        text,
        size,
        matrix: [cos, sin, , , x, y],
      } of texts) {
        const key = `${text.replaceAll('ـ', '')} ${fmt(size)}`;
        lines.set(key, [...(lines.get(key) ?? []), `${cos} ${sin} ${fmt(cos * y - sin * x)}`]);
      }
      return lines;
    };
    const dotless = baselines("'ss01'");
    const dotted = baselines('normal');
    // Near the zenith, dots need more room, so some numbers get a smaller size or are left out. The others keep their
    // baselines, among them the hours, مب, which has a dot below its letters, and the inscription. Rows of the
    // inscription can grow wider, where the font makes room for dots with kashidas.
    const kept = [...dotless.keys()].filter((key) => dotted.has(key));
    expect(kept).to.include.members(['ب 12', 'ج 12', 'ز 12', 'ي 12', 'يا 12', 'يب 12', 'مب 6', 'مدينة 6', 'دمشق 6']);
    for (const key of kept) expect(dotted.get(key), key).to.deep.equal(dotless.get(key));
  });

  it('uses the text font for the whole Arabic inscription and the number font for the scales', () => {
    const a = arabicAstrolabe();
    const faces = new FontFaceSet(fonts);
    const [, latitudeText] = FrontPrintEngine.detailedPlateInscription(a)
      .flat()
      .find(([word]) => word === 'عرض')!;
    const checkFonts = (textFeatures: string, numberFeatures: string) => {
      setInscriptionFonts(faces, a);
      const texts = drawnTexts(() => FrontPrintEngine.createPlate(faces, a));
      const features = (label: string) =>
        texts.find(({ text }) => text.replaceAll('ـ', '') === label)!.face.primary.featureSettings;
      expect(features('عرض')).to.equal(textFeatures);
      expect(features(latitudeText)).to.equal(textFeatures);
      expect(features(a.scaleNumber(90))).to.equal(numberFeatures);
    };
    checkFonts("'ss01'", "'ss01', 'ss02', 'ss05', 'ss06', 'ss07'");
    setArabicFeatures(a, 'serif', "'ss02', 'ss06', 'ss07'");
    setArabicFeatures(a, 'numbers', "'ss07'");
    checkFonts("'ss02', 'ss06', 'ss07'", "'ss07'");
  });

  it('uses the inscription language to select both text and number fonts', () => {
    const a = new Astrolabe();
    a.degreeScaleType = '0-360';
    const faces = new FontFaceSet(fonts);
    const renderFront = () => {
      setInscriptionFonts(faces, a);
      return drawnTexts(() => {
        FrontPrintEngine.createMater(faces, a);
        FrontPrintEngine.createLimb(faces, a);
        FrontPrintEngine.createPlate(faces, a);
      });
    };
    const { data } = fontFor(fonts, 'Astrolabe')!.primary;
    a.inscriptionLanguage = 'ar';
    a.plateLabels = 'detailed';
    const arabicFront = renderFront();
    const family = (pattern: RegExp) => arabicFront.find(({ text }) => pattern.test(text))!.face.primary.family;
    expect(family(/^[IVX]+$/)).to.equal('ar serif');
    expect(family(/^\d+$/)).to.equal('ar numbers');
    expect(family(/°/)).to.equal('ar serif');
    a.inscriptionLanguage = 'en';
    expect(renderFront().some(({ face }) => face.primary.data === data)).to.equal(false);
  });

  it('labels the scales with Arabic-Indic digits', () => {
    const a = arabicAstrolabe();
    a.scaleNumerals = 'arabic';
    a.degreeScaleType = '0-360';
    const faces = new FontFaceSet(fonts);
    setInscriptionFonts(faces, a);
    const svg =
      FrontPrintEngine.createMater(faces, a) +
      FrontPrintEngine.createLimb(faces, a) +
      FrontPrintEngine.createPlate(faces, a);
    expect(svg).to.include('aria-label="٣"');
    expect(svg, 'no European digits left').to.not.match(/aria-label="[^"]*[0-9][^"]*"/);
  });

  it('keeps plate numerals independent of scale numerals', () => {
    const a = arabicAstrolabe();
    a.scaleNumerals = 'arabic';
    const faces = new FontFaceSet(fonts);
    const texts = (textNumerals: TextNumerals) => {
      a.textNumerals = textNumerals;
      setInscriptionFonts(faces, a);
      return writtenTexts(FrontPrintEngine.createPlate(faces, a)).map(({ text }) => text);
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

  it('prints the signed longitude correction for western and eastern cities', () => {
    const a = new Astrolabe();
    for (const [location, expected] of [
      ['404251N 0740022W', 'Time correction: 3 Minutes 58 Seconds'],
      ['395709N 0750949W', 'Time correction: −0 Minutes 39 Seconds'],
      ['300345N 0311459E', 'Time correction: 4 Minutes 59 Seconds'],
      ['311200N 0295457E', 'Time correction: −0 Minutes 20 Seconds'],
    ]) {
      a.location.setLocation(location);
      expect(
        writtenTexts(FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text),
        location,
      ).to.include(expected);
    }
  });

  it('prints exact whole seconds for Tokyo in English and both Arabic numeral styles', () => {
    const a = new Astrolabe();
    // The city selector rounds Tokyo's longitude to 139°41′30″E, or 1,126 seconds of time east of 135°E.
    a.location.setLocation('354122N 1394130E');
    a.location.locationName = 'Tokyo, Japan';
    expect(writtenTexts(FrontPrintEngine.createPlate(fonts, a)).map(({ text }) => text)).to.include(
      'Time correction: 18 Minutes 46 Seconds',
    );
    a.inscriptionLanguage = 'ar';
    a.textNumerals = 'european';
    const digitCorrection = FrontPrintEngine.detailedPlateInscription(a).at(-1)![0][1];
    expect(digitCorrection.match(/\d+/g)).to.deep.equal(['18', '46']);
    a.textNumerals = 'abjad';
    const abjadCorrection = FrontPrintEngine.detailedPlateInscription(a).at(-1)![0];
    expect([abjadCorrection[1], abjadCorrection[3]]).to.deep.equal([a.textNumber(18), a.textNumber(46)]);
  });

  it('keeps western correction signs in the Arabic plate inscription', () => {
    const a = arabicAstrolabe();
    a.textNumerals = 'european';
    for (const [location, negative, numbers] of [
      ['395709N 0750949W', true, ['0', '39']],
      ['404251N 0740022W', false, ['3', '58']],
    ] as const) {
      a.location.setLocation(location);
      const correction = FrontPrintEngine.detailedPlateInscription(a).at(-1)![0][1];
      expect(correction.startsWith('−'), location).to.equal(negative);
      expect(correction.match(/\d+/g), location).to.deep.equal(numbers);
    }
  });

  it('preserves the stored sight-hole size in independent copies for each plate side', () => {
    for (const plateSetBy of ['latitudes', 'places'] as const) {
      const a = new Astrolabe();
      a.plateMode = 'set';
      a.plateSetBy = plateSetBy;
      a.plateLatitudeFrom = 21;
      a.plateLatitudeTo = 24;
      a.plateLatitudeStep = 3;
      a.platePlaces = [Location.at('333900S 1511200E', 'Sydney')];
      a.leftSightHoleDiameter = 1;
      a.rightSightHoleDiameter = 3;
      const sides = FrontPrintEngine.plateSides(a);
      expect(sides, plateSetBy).to.have.length(2);
      for (const side of sides) side.hasSameSightHoles = false;
      expect(
        sides.map((side) => side.leftSightHoleDiameter),
        plateSetBy,
      ).to.deep.equal([1, 1]);
      sides[0].leftSightHoleDiameter = 1.5;
      expect(sides[1].leftSightHoleDiameter, plateSetBy).to.equal(1);
      expect(a.hasSameSightHoles, plateSetBy).to.equal(true);
      a.hasSameSightHoles = false;
      expect(a.leftSightHoleDiameter, plateSetBy).to.equal(1);
    }
  });

  it('limits range plates to latitude and longest day in the selected hemisphere', () => {
    const a = arabicAstrolabe();
    expect(FrontPrintEngine.plateSides(a)).to.deep.equal([a]);
    a.plateMode = 'set';
    a.plateLatitudeFrom = 36;
    a.plateLatitudeTo = 21;
    a.plateLatitudeStep = 3;
    const sides = FrontPrintEngine.plateSides(a);
    expect(sides.map(({ location }) => location.latitude)).to.deep.equal([21, 24, 27, 30, 33, 36]);
    expect(new Set(sides.map(({ location }) => location.latHemisphere))).to.deep.equal(new Set(['N']));
    // As on the plates of Oxford 37148: «عرض» right of the meridian and «ساعاته» left of it, with no place.
    expect(FrontPrintEngine.detailedPlateInscription(sides[3])).to.deep.equal([
      [['عرض'], ['ساعاته']],
      [
        ['', 'ل'],
        ['', 'يج نو'],
      ],
    ]);
    expect([a.showLongitude, a.showTimeCorrection], 'the astrolabe keeps its own').to.deep.equal([true, true]);
    a.location.setLocation('333900S 1511200E');
    expect(new Set(FrontPrintEngine.plateSides(a).map(({ location }) => location.latHemisphere))).to.deep.equal(
      new Set(['S']),
    );
  });

  it('gives each listed place a face with its name, longitude and time correction', () => {
    const a = arabicAstrolabe();
    a.plateMode = 'set';
    a.plateSetBy = 'places';
    a.location = Location.at('300345N 0311459E', 'القاهرة، مصر');
    a.platePlaces = [Location.at('333000N 0361800E', 'دمشق، سوريا')];
    const sides = FrontPrintEngine.plateSides(a);
    expect(sides.map(({ location }) => [location.locationName, location.getDisplayString()])).to.deep.equal([
      ['القاهرة، مصر', '300345N 0311459E'],
      ['دمشق، سوريا', '333000N 0361800E'],
    ]);
    expect(sides.map((side) => [side.showLongitude, side.showTimeCorrection])).to.deep.equal([
      [true, true],
      [true, true],
    ]);
    expect(JSON.stringify(FrontPrintEngine.detailedPlateInscription(sides[1]))).to.include('دمشق');
  });
});
