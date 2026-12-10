/**
 * The Astrolabe Maker is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Maker is distributed in the hope that it will be
 * useful, but WITHOUT ANY WARRANTY; without even the implied warranty
 * of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
 *
 * Copyright (c) 2017 Timothy J. Mitchell
 *
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/FrontPrintEngine.java
 */

import svgpath from 'svgpath';
import { Astrolabe } from '../astrolabe.ts';
import type { InscriptionMessages } from '../inscription-messages.ts';
import { formatDigits, inscriptionText } from '../inscriptions.ts';
import { elongate, insertKashida, stretch, stretchWithin } from '../kashida.ts';
import { Location } from '../location.ts';
import { InterSect } from '../math/inter-sect.ts';
import { ThreePointCenter } from '../math/three-point-center.ts';
import {
  getTimeCorrection,
  longestDay,
  timeCorrectionParts,
  timeCorrectionWords,
  toDegrees,
  toRadians,
} from '../math/astro-math.ts';
import { type FontFaceSet, type FontFamily, fontFor, withVariations } from '../graphics/font.ts';
import { type ShapedText, shapeText } from '../graphics/text-layout.ts';
import { BRASS_FILL, GraphicsContext, fmt, svgPage } from '../graphics/graphics-context.ts';
import { cutOutline } from '../graphics/laser.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import { MATER_EDGE, THRONE_LAYER, templateCircle, templateDrawing, templateLayer } from './drawing.ts';

/** Translate a plate label in the inscription language. */
function plateWord(astrolabe: Astrolabe, word: InscriptionMessages['plate'], args?: Record<string, string | number>) {
  return inscriptionText(astrolabe.inscriptionLanguage, 'plate', word, args);
}

/**
 * computes the circles for the tropics and equator
 * given the diameter of the plate
 *
 * @param astrolabe the astrolabe object
 */
function computeTropics(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // draws the circles for the tropics and equator
  // ================ Draw Tropics =================
  ctx.arc(0, 0, astrolabe.capricornRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.equatorRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.cancerRadius, 0, 2 * Math.PI);
  ctx.stroke();
  // ================ End Tropics =================
}

/**
 * Put the city first (Oxford 55331, Sarma C031). When longitude is present, put latitude and the longest day on one
 * row. Otherwise put each value below its label, as on Oxford 37148 («عرض ل», «ساعاته يج نح»).
 *
 * Omit zeros in abjad. Spell out the units for angles under 1° and for the time correction, which goes below its
 * label. With digits, use degree and minute signs and put the correction beside its label. Separate hours and minutes
 * with a figure space in Arabic and a colon in English.
 *
 * A row contains one centred cell or two cells in reading order. Each cell alternates words and numbers and can start
 * with an empty word.
 */
export function detailedPlateInscription(astrolabe: Astrolabe): string[][][] {
  const { city, latDegrees, latMinutes, latHemisphere, latitude } = astrolabe.location;
  const { lonDegrees, lonMinutes, lonSeconds, lonHemisphere } = astrolabe.location;
  const isAbjad = astrolabe.textNumerals === 'abjad';
  const text = (n: number) => astrolabe.textNumber(n);
  const withMinutes = (whole: number, minutes: number) =>
    [text(whole), minutes ? text(minutes) : ''].filter(Boolean).join(isAbjad ? ' ' : '\u2007');
  const angle = (degrees: number, minutes: number) => {
    if (!isAbjad) return [`${text(degrees)}°` + (minutes ? `${text(minutes)}′` : '')];
    if (!degrees && minutes) return [text(minutes), plateWord(astrolabe, 'minutes', { count: minutes })];
    return [withMinutes(degrees, minutes)];
  };
  // The plate uses a fixed obliquity of 23.44° for both tropics.
  const minutes = Math.round(longestDay(latitude, 23.44) * 60);
  const [latitudeValue, ...latitudeWords] = angle(latDegrees, latMinutes);
  if (latHemisphere === 'S') latitudeWords.push(plateWord(astrolabe, 'south'));
  const [longitudeValue, ...longitudeWords] = angle(lonDegrees, lonMinutes);
  const wholeHours = Math.floor(minutes / 60);
  const hours =
    isAbjad || astrolabe.hasArabicScript
      ? withMinutes(wholeHours, minutes % 60)
      : `${text(wholeHours)}:${text(minutes % 60).padStart(2, text(0))}`;
  const [latitudeWord, longestDayWord] = [plateWord(astrolabe, 'latitude'), plateWord(astrolabe, 'longest-day')];
  const rows: string[][][] = [];
  if (astrolabe.showCity && city.length > 0) {
    rows.push([[plateWord(astrolabe, 'city', { city: formatDigits(city, astrolabe.textNumerals) })]]);
  }
  const showLongitude = astrolabe.showLongitude && longitudeValue !== '';
  if (!latitudeValue) {
    rows.push([[longestDayWord, hours]]);
  } else if (showLongitude) {
    rows.push([[latitudeWord, latitudeValue, [...latitudeWords, longestDayWord].join(' '), hours]]);
  } else {
    rows.push(
      [[latitudeWord], [longestDayWord]],
      [
        ['', latitudeValue, ...latitudeWords],
        ['', hours],
      ],
    );
  }
  if (showLongitude) {
    const direction = plateWord(astrolabe, lonHemisphere === 'W' ? 'west' : 'east');
    rows.push([[plateWord(astrolabe, 'longitude'), longitudeValue, [...longitudeWords, direction].join(' ')]]);
  }
  if (astrolabe.showTimeCorrection) {
    const correction = timeCorrectionParts(lonDegrees, lonMinutes, lonSeconds, lonHemisphere);
    const correctionWord = plateWord(astrolabe, 'time-correction');
    if (isAbjad) {
      const words = timeCorrectionWords(astrolabe.inscriptionLanguage, correction, text);
      if (words.length) rows.push([[correctionWord]], [['', ...words]]);
    } else {
      const { negative, minutes: correctionMinutes, seconds: correctionSeconds } = correction;
      const sign = negative ? '−' : '';
      const [minuteLetter, secondLetter] = [
        plateWord(astrolabe, 'minute-letter'),
        plateWord(astrolabe, 'second-letter'),
      ];
      rows.push([
        [correctionWord, `${sign}${text(correctionMinutes)}${minuteLetter} ${text(correctionSeconds)}${secondLetter}`],
      ]);
    }
  }
  return rows;
}

/** Label the plate with the location, latitude, longitude and time correction. */
function labelSimplePlate(ctx: GraphicsContext, astrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const rtl = astrolabe.hasArabicScript;
  ctx.save();
  if (rtl) ctx.direction = 'rtl';
  const write = (label: string, baseline: number) => {
    // Leave the joins between Arabic letters clear of the meridian.
    if (rtl) leaveMeridianGap(ctx, gaps, label, baseline);
    SVGToolKit.centerText(ctx, label, 0, baseline);
  };
  const text = (n: number) => astrolabe.textNumber(n);
  const angle = (degrees: number, minutes: number, padMinutes = false) => {
    const degreeText = text(degrees);
    let minuteText = text(minutes);
    if (padMinutes && astrolabe.textNumerals !== 'abjad') minuteText = minuteText.padStart(2, text(0));
    return [degreeText && degreeText + '°', minuteText && minuteText + '′'].filter(Boolean).join(' ');
  };
  const { latDegrees, latMinutes, latHemisphere } = astrolabe.location;
  let label = angle(latDegrees, latMinutes, true);
  if (label && latHemisphere === 'S') {
    label = (rtl ? label + ' ' : ' ' + label) + plateWord(astrolabe, 'south');
  }

  const y = (astrolabe.capricornRadius + astrolabe.equatorRadius) / 2;
  const { locationName, lonDegrees, lonMinutes, lonSeconds, lonHemisphere } = astrolabe.location;

  ctx.font = `${FONT_SIZES.large}px serif`;
  if (label) write(label, y);
  // Put the place name above the latitude and the longitude and time correction below it.
  ctx.font = `${FONT_SIZES.medium}px serif`;
  if (astrolabe.showCity && locationName.length > 0) {
    write(plateWord(astrolabe, 'city', { city: formatDigits(locationName, astrolabe.textNumerals) }), y - 14);
  }
  let baseline = label ? y : y - 10;
  const longitudeValue = angle(lonDegrees, lonMinutes);
  if (astrolabe.showLongitude && longitudeValue) {
    baseline += 10;
    const [longitude, hemisphere] = [
      plateWord(astrolabe, 'longitude'),
      plateWord(astrolabe, lonHemisphere === 'W' ? 'west' : 'east'),
    ];
    write(`${longitude}: ${longitudeValue}${rtl ? ' ' : ''}${hemisphere}`, baseline);
  }
  if (astrolabe.showTimeCorrection) {
    baseline += 10;
    const correction = getTimeCorrection(
      astrolabe.inscriptionLanguage,
      lonDegrees,
      lonMinutes,
      lonSeconds,
      lonHemisphere,
      text,
    );
    if (correction) write(correction, baseline);
  }
  ctx.restore();
}

/** Almucantar radius and vertical offset from the plate centre. Altitude and latitude are in degrees. */
function almucantar(
  astrolabe: Astrolabe,
  altitude: number,
  latitude = Math.abs(astrolabe.location.latitude),
): { center: number; radius: number } {
  const denominator = Math.sin(toRadians(latitude)) + Math.sin(toRadians(altitude));
  return {
    center: astrolabe.equatorRadius * (Math.cos(toRadians(latitude)) / denominator),
    radius: astrolabe.equatorRadius * (Math.cos(toRadians(altitude)) / denominator),
  };
}

type MeridianGap = { top: number; bottom: number };

/** Break the meridian where it crosses a label. */
function leaveMeridianGap(ctx: GraphicsContext, gaps: MeridianGap[], label: string, baseline: number): void {
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(label);
  gaps.push({ top: baseline - ascent - 0.5, bottom: baseline + descent + 0.5 });
}

function numberAlmucantar(
  ctx: GraphicsContext,
  astrolabe: Astrolabe,
  gaps: MeridianGap[],
  label: string,
  baseline: number,
  width?: number,
): void {
  if (astrolabe.almucantarNumbers === 'both-sides') {
    const x = (width ?? inkWidth(ctx, label)) / 2 + 1;
    SVGToolKit.centerText(ctx, label, -x, baseline);
    SVGToolKit.centerText(ctx, label, x, baseline);
  } else {
    leaveMeridianGap(ctx, gaps, label, baseline);
    SVGToolKit.centerText(ctx, label, 0, baseline);
  }
}

function computeAlmucantars(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const interval = astrolabe.almucanterInterval;
  // Intervals in degrees for heavy lines and labels.
  const heavyInterval = interval % 3 === 0 ? 30 : interval <= 2 ? 10 : 20;
  const labelInterval = interval % 3 === 0 ? 30 : 20;
  let altitude = 0;

  if (astrolabe.location.latDegrees === 0) {
    altitude = interval; // fixes issue with equator
  }
  // ================ Draw Almucantars =================
  while (altitude <= 85) {
    //stop at 85 deg
    ctx.beginPath();

    const { center, radius } = almucantar(astrolabe, altitude);

    // if interval is every 1 or 2 degrees mark every tenth with heavier lines
    // if interval is every 5 or 10 mark every 20 deg with heavier lines
    // Use 30° for 3° and 6° intervals because neither includes 20° or 40°.
    ctx.lineWidth = altitude % heavyInterval === 0 ? 0.4 : 0.1;
    // clearZenith redraws the rim after clearing the circle.
    if (altitude !== astrolabe.zenithCircleAltitude) {
      ctx.arc(0, -center, radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    if (astrolabe.plateLabels === 'simple' && altitude > 0 && altitude <= 60 && altitude % labelInterval === 0) {
      if (astrolabe.almucantarNumbers === 'both-sides' || astrolabe.hasAbjadScales) {
        const sign = astrolabe.location.latitude < 0 && !astrolabe.hasAbjadScales ? '−' : '';
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.small, altitude, (number) => {
          const label = sign + number;
          for (const crossing of [-(center + radius), -(center - radius)]) {
            const y = almucantarLabelBaseline(ctx, label, crossing);
            numberAlmucantar(ctx, astrolabe, gaps, label, y);
          }
        });
      } else {
        // The meridian passes through the space between the two digits.
        const tens = astrolabe.scaleDigits(`${altitude / 10} 0`);
        const label = astrolabe.location.latitude < 0 ? `−${tens} ` : tens;
        ctx.font = `${FONT_SIZES.small}px serif`;
        for (const crossing of [-(center + radius), -(center - radius)]) {
          SVGToolKit.centerText(ctx, label, 0, almucantarLabelBaseline(ctx, label, crossing));
        }
      }
    }
    altitude = altitude + interval;
  }

  // Twilight line
  if (astrolabe.showTwilightLines) {
    ctx.save();
    // Limit twilight lines to the region the Sun can reach between the tropics.
    ctx.beginPath();
    ctx.arc(0, 0, astrolabe.capricornRadius, 0, 2 * Math.PI);
    ctx.moveTo(astrolabe.cancerRadius, 0);
    ctx.arc(0, 0, astrolabe.cancerRadius, 0, 2 * Math.PI);
    ctx.clip('evenodd');
    ctx.beginPath();
    ctx.setLineDash([4, 4]); // set dashed line

    if (astrolabe.showAllTwilightLines) {
      for (let count = 1; count <= 3; count++) {
        drawTwilightLine(ctx, astrolabe, -6 * count);
      }
    } else {
      // compute and draw just the 18 degree twilight line
      drawTwilightLine(ctx, astrolabe, -18);
    }

    ctx.restore();
  }
  // ================ End Almucantars =================
}

/**
 * At altitude −latitude the almucantar passes through the projection pole and projects to a straight line. Nearby
 * circles are too large to draw but deviate from that line by less than 0.02 points across the plate. Both cross the
 * meridian at centre minus radius.
 */
function drawTwilightLine(ctx: GraphicsContext, astrolabe: Astrolabe, altitude: number): void {
  const latitude = Math.abs(astrolabe.location.latitude);
  const { center, radius } = almucantar(astrolabe, altitude);
  if (Math.abs(radius) < 1e6) {
    ctx.beginPath();
    ctx.arc(0, -center, Math.abs(radius), 0, 2 * Math.PI);
  } else {
    const y = -astrolabe.equatorRadius * Math.tan(toRadians((latitude - altitude) / 2));
    ctx.beginPath();
    ctx.moveTo(-astrolabe.capricornRadius, -y);
    ctx.lineTo(astrolabe.capricornRadius, -y);
  }
  ctx.stroke();
}

/** Draw full horizons every 5° from 10° to 70°. */
function drawFullHorizons(ctx: GraphicsContext, astrolabe: Astrolabe, gaps: MeridianGap[]): void {
  let latitude = 10;
  const interval = 5;
  // ================ Draw Horizons =================
  while (latitude <= 70) {
    //10 to 70
    ctx.beginPath();
    const { center, radius } = almucantar(astrolabe, 0, latitude);
    //draw
    ctx.arc(0, -center, radius, 0, 2 * Math.PI);
    ctx.stroke();
    if (latitude === 20 || latitude === 40 || latitude === 60) {
      ctx.save();
      let label: string;
      if (astrolabe.hasAbjadScales) {
        ctx.lang = 'ar';
        ctx.font = `${FONT_SIZES.small}px numbers`;
        ctx.direction = 'rtl';
        label = astrolabe.scaleNumber(latitude);
      } else {
        label = astrolabe.scaleDigits(`${latitude / 10} 0`);
        ctx.font = `${FONT_SIZES.small}px serif`;
      }
      const baseline = -(center - radius - 2);
      if (astrolabe.hasAbjadScales) leaveMeridianGap(ctx, gaps, label, baseline);
      SVGToolKit.centerText(ctx, label, 0, baseline);
      ctx.restore();
    }
    latitude = latitude + interval;
  }

  // ================ End Horizons =================
}

/**
 * Fit the labels as close as possible to their anchors in the least-squares sense. Subtract the cumulative gaps so
 * the only constraint is that positions stay in order. Apply isotonic regression (pool adjacent violators), cap the
 * result at the upper limit and restore the gaps.
 */
function separatedPositions(anchors: number[], distances: number[], limit: number): number[] {
  const offsets = anchors.map((_, i) => distances.slice(0, i).reduce((sum, distance) => sum + distance, 0));
  const pools: { sum: number; count: number }[] = [];
  anchors.forEach((anchor, i) => {
    pools.push({ sum: anchor - offsets[i], count: 1 });
    while (pools.length > 1 && pools.at(-2)!.sum * pools.at(-1)!.count > pools.at(-1)!.sum * pools.at(-2)!.count) {
      const { sum, count } = pools.pop()!;
      pools.at(-1)!.sum += sum;
      pools.at(-1)!.count += count;
    }
  });
  const positions = pools
    .flatMap(({ sum, count }) => Array<number>(count).fill(sum / count))
    .map((mean, i) => mean + offsets[i]);
  for (let i = positions.length - 1; i >= 0; i--) {
    positions[i] = Math.min(positions[i], i < positions.length - 1 ? positions[i + 1] - distances[i] : limit);
  }
  return positions;
}

/**
 * Follow Oxford 37148 and Najm al-Dīn's construction «من الأربع جهات». Each of four sets of half-horizons meets at a
 * point where a diameter crosses the equator. Starting at the upper left and going anticlockwise, the sets start at
 * 32°, 33°, 34° and 35° and advance by 4° up to 89°. Lower latitudes would overlap the radii.
 *
 * In the upper right set, each arc runs from its north point on the left radius through the top of the equator to the
 * tropic of Capricorn. From 90° − ε onwards, the arc starts and ends beyond the declination scales. Rotate this
 * construction by quarter turns for the other sets.
 *
 * Label both ends of each arc. As on Oxford 37148, labels may cross adjacent arcs where they converge near the
 * equator or at low latitudes. Mark declination in degrees and number the 3° cells from the equator to the tropics.
 * On the upper radius, south is on the left and north on the right.
 */
function drawHalfHorizons(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const { cancerRadius: cancer, equatorRadius: equator, capricornRadius: rim } = astrolabe;
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const numberFace = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  // Font sizes for latitudes and names.
  const size = FONT_SIZES.medium;
  // Widths of the degree and cell bands.
  const [tickBandWidth, boxes] = [4, 9];
  const scaleWidth = tickBandWidth + boxes;
  // Inset of the latitude label from the end of the arc.
  const numberOffset = 0.15 * equator;
  const obliquity = 90 - 2 * toDegrees(Math.atan(cancer / equator));
  /** Distance from the centre for a declination, positive north. */
  const declinationRadius = (declination: number) => equator * Math.tan(toRadians(45 - declination / 2));
  /**
   * Circle and angular limits of a half-horizon in the upper right set. Flag each end that extends beyond the
   * declination scale.
   */
  const halfHorizon = (latitude: number) => {
    const centre = equator / Math.tan(toRadians(latitude));
    const radius = equator / Math.sin(toRadians(latitude));
    const isPastScales = equator * Math.tan(toRadians(latitude / 2)) >= cancer;
    const scaleAngle = Math.asin(scaleWidth / radius);
    const start = isPastScales ? scaleAngle - Math.PI : -Math.PI;
    const end = isPastScales ? -scaleAngle : -Math.acos((rim ** 2 - centre ** 2 - radius ** 2) / (2 * centre * radius));
    return { centre, radius, start, end, isPastScales };
  };
  /** Latitudes for a set, counting quarter turns clockwise from the upper right. */
  const familyLatitudes = (turn: number) => {
    const lowest = 35 - turn;
    return Array.from({ length: Math.floor((89 - lowest) / 4) + 1 }, (_, i) => lowest + 4 * i);
  };
  /**
   * Fit all latitudes to the smallest common width. Start with one kashida per joined run and take the widest label
   * at minimum MSHQ. Stretch the others to match, centring any that fall short.
   */
  const justify = (latitudes: number[], justifiedSize: number) => {
    const labels = latitudes.map((latitude) => insertKashida(astrolabe.scaleNumberInFull(latitude)));
    const width = Math.max(
      ...labels.map((label) => {
        const { left, right } = shapeText(elongate(numberFace, label, justifiedSize, 0), label, justifiedSize).inkBox();
        return right - left;
      }),
    );
    const numbers = new Map(
      latitudes.map((latitude) => {
        const stretched = stretch(numberFace, astrolabe.scaleNumberInFull(latitude), justifiedSize, width);
        const { text: label, face: elongated } = stretched;
        return [latitude, { label, elongated, ink: shapeText(elongated, label, justifiedSize).inkBox() }];
      }),
    );
    return { width, numbers };
  };
  // Place the latitude labels across each radius at their north points. Use size 6 and a common width. Move them as
  // little as possible to leave one unit between labels and before the scale name at the tropic of Cancer.
  const radialLabelSize = FONT_SIZES.small;
  const acrossLatitudes = [0, 1, 2, 3].map((turn) =>
    familyLatitudes(turn).filter((latitude) => !halfHorizon(latitude).isPastScales),
  );
  const { width: radialLabelWidth, numbers: radialLabels } = justify(acrossLatitudes.flat(), radialLabelSize);
  const across = acrossLatitudes.map((latitudes) => {
    const numbers = latitudes.map((latitude) => ({
      ...radialLabels.get(latitude)!,
      northPoint: equator * Math.tan(toRadians(latitude / 2)),
    }));
    // Face the tops of the letters towards the centre.
    const descents = numbers.map(({ ink }) => Math.max(0, -ink.bottom));
    const distances = numbers.slice(1).map(({ ink }, i) => descents[i] + 1 + ink.top);
    const anchors = numbers.map(({ northPoint }) => northPoint);
    const positions = separatedPositions(anchors, distances, cancer - descents.at(-1)!);
    return numbers.map((number, i) => ({ ...number, position: positions[i] }));
  });
  // Line up the labels beyond the scales in two columns along each radius, one for each end of the arcs.
  const { width: pastWidth, numbers: pastNumbers } = justify(
    [0, 1, 2, 3].flatMap(familyLatitudes).filter((latitude) => halfHorizon(latitude).isPastScales),
    size,
  );
  /** Measure each glyph's ink along the baseline and above and below it. */
  const glyphInks = (shaped: ShapedText) =>
    shaped.glyphs().flatMap(({ outline, x, dx, dy }) => {
      const values = outline.flatMap((segment) => segment.values);
      const xs = values.filter((_, i) => i % 2 === 0).map((value) => x + dx + value);
      const ys = values.filter((_, i) => i % 2 === 1).map((value) => dy + value);
      if (!xs.length) return [];
      return [{ left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) }];
    });
  // Use each half-horizon as its label's baseline. Start labels one unit beyond the scale. Shift them radially just
  // enough to leave one unit between neighbouring glyphs.
  const outerLabelPositions = new Map<number, { angle: number; radius: number; side: 1 | -1 }[]>();
  for (let turn = 0; turn < 4; turn++) {
    const latitudes = familyLatitudes(turn).filter((latitude) => halfHorizon(latitude).isPastScales);
    const columns = (['end', 'start'] as const).map((column) => {
      const numbers = latitudes.map((latitude) => {
        const { centre, radius, start } = halfHorizon(latitude);
        const { label, elongated, ink } = pastNumbers.get(latitude)!;
        // At the end, read towards the endpoint inside the arc. At the start, read away from it with the tops of the
        // letters towards the plate centre. If that puts the text upside down, switch sides and reverse direction.
        const side: 1 | -1 = column === 'end' || Math.sin(start + (turn * Math.PI) / 2) >= -0.5 ? -1 : 1;
        const middle =
          column === 'end' ? -Math.asin((scaleWidth + numberOffset) / radius) : start + (1 + pastWidth / 2) / radius;
        // The next higher latitude lies inside the arc at the end and outside it at the start.
        const upward = column === 'end' ? -1 : 1;
        // Measure each glyph along the arc from the label centre and across it towards both neighbours.
        const inkMiddle = (ink.left + ink.right) / 2;
        const shaped = shapeText(elongated, label, size);
        const glyphs = glyphInks(shaped).map(({ left, right, top, bottom }) => ({
          near: Math.min(side * (left - inkMiddle), side * (right - inkMiddle)),
          far: Math.max(side * (left - inkMiddle), side * (right - inkMiddle)),
          up: side === upward ? top : -bottom,
          down: side === upward ? -bottom : top,
        }));
        const inkOffset = inkMiddle - shaped.width / 2;
        return { centre, radius, side, middle, upward, glyphs, inkOffset };
      });
      type PastNumber = (typeof numbers)[number];
      /** Distance from the label centre to the next higher half-horizon. */
      const gap = ({ centre, radius, middle }: PastNumber, next: PastNumber) => {
        const [x, y] = [centre + radius * Math.cos(middle), radius * Math.sin(middle)];
        return Math.abs(Math.hypot(x - next.centre, y) - next.radius);
      };
      /** Minimum baseline spacing for one unit of clearance between labels. */
      const separation = (number: PastNumber, next: PastNumber) => {
        const facing = number.glyphs.flatMap((glyph) =>
          next.glyphs
            .filter((other) => other.near < glyph.far + 1 && glyph.near < other.far + 1)
            .map((other) => glyph.up + 1 + other.down),
        );
        return Math.max(0, ...facing);
      };
      const gaps = numbers.slice(1).map((next, i) => gap(numbers[i], next));
      const separations = numbers.slice(1).map((next, i) => separation(numbers[i], next));
      const anchors = gaps.reduce((sums, distance) => [...sums, sums.at(-1)! + distance], [0]);
      const positions = separatedPositions(anchors, separations, Infinity);
      return numbers.map(({ radius, side, middle, upward, inkOffset }, i) => {
        const baseline = radius + upward * (positions[i] - anchors[i]);
        return { angle: middle - (side * inkOffset) / baseline, radius: baseline, side };
      });
    });
    latitudes.forEach((latitude, i) => outerLabelPositions.set(latitude, [columns[0][i], columns[1][i]]));
  }
  const boxLabels = Array.from({ length: 8 }, (_, i) => astrolabe.scaleNumberInFull(3 * (i + 1)));
  /** Narrow the number along MSHQ only if it exceeds the available width. */
  const boxFace = (boxLabel: string, size: number, room: number) => {
    const { left, right } = shapeText(numberFace, boxLabel, size).inkBox();
    return right - left <= room ? numberFace : elongate(numberFace, boxLabel, size, room);
  };
  /** Can the number fit at this size after narrowing? */
  const fitsBox = (boxLabel: string, size: number, room: number) => {
    const { left, right } = shapeText(boxFace(boxLabel, size, room), boxLabel, size).inkBox();
    return right - left <= room;
  };
  // Fit each number into its cell with 0.25 units to spare at either end. Try narrowing before reducing the size
  // from 8. Skip numbers that still won't fit.
  const numberedBoxes = [-1, 1].flatMap((sign) =>
    boxLabels.flatMap((boxLabel, i) => {
      const near = declinationRadius(sign * 3 * i);
      const far = declinationRadius(sign * Math.min(3 * (i + 1), obliquity));
      const room = Math.abs(far - near) - 0.5;
      const boxSize = SVGToolKit.LABEL_SIZES.find(
        (labelSize) => labelSize <= FONT_SIZES.medium && fitsBox(boxLabel, labelSize, room),
      );
      return boxSize ? [{ sign, boxLabel, near, far, room, boxSize }] : [];
    }),
  );
  // Start each scale name one unit from the tropic. Adjust MSHQ to leave one unit before the lowest half-horizon
  // where possible.
  const { centre: lowestCentre, radius: lowestRadius } = halfHorizon(32);
  const halves = (['south', 'north'] as const).map((half) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'declinations', half),
  );
  const nameHalves = halves.map((half, i) => {
    const sign = i ? 1 : -1;
    const { top, bottom } = shapeText(face, insertKashida(half), size).inkBox();
    const near = Math.sqrt(lowestRadius ** 2 - (lowestCentre + sign * (top - bottom + 2)) ** 2);
    const far = sign < 0 ? rim - 1 : cancer + 1;
    const room = Math.abs(far - near);
    const { text: name, face: elongated } = stretch(face, half, size, room);
    const { left, right } = shapeText(elongated, name, size).inkBox();
    // The English names are longer than the band and have no elongation axis.
    const scale = astrolabe.hasArabicScript ? 1 : Math.min(1, room / (right - left));
    const length = Math.max(room, (right - left) * scale);
    return {
      name,
      sign,
      descent: -bottom * scale,
      middle: far + (Math.sign(near - far) * length) / 2,
      elongated,
      scale,
    };
  });
  ctx.save();
  ctx.direction = astrolabe.hasArabicScript ? 'rtl' : 'ltr';
  for (let turn = 0; turn < 4; turn++) {
    ctx.save();
    ctx.rotate((turn * Math.PI) / 2);
    for (const latitude of familyLatitudes(turn)) {
      const { centre, radius, start, end, isPastScales } = halfHorizon(latitude);
      ctx.beginPath();
      ctx.arc(centre, 0, radius, start, end, false);
      ctx.stroke();
      ctx.save();
      ctx.translate(centre, 0);
      // Inside the circle, reading toward the end.
      const endAngle = isPastScales
        ? -Math.asin((scaleWidth + numberOffset) / radius)
        : -Math.acos(((rim - numberOffset) ** 2 - centre ** 2 - radius ** 2) / (2 * centre * radius));
      if (isPastScales) {
        const { label, elongated } = pastNumbers.get(latitude)!;
        for (const { angle, radius: baseline, side } of outerLabelPositions.get(latitude)!) {
          SVGToolKit.fillBentText(ctx, elongated, size, label, angle, baseline, side);
        }
      } else {
        SVGToolKit.fillBentText(ctx, numberFace, size, astrolabe.scaleNumberInFull(latitude), endAngle, radius, -1);
      }
      ctx.restore();
    }
    // Read upwards from below the left radius, leaving one unit clear.
    for (const { label, elongated, ink, position } of across[turn]) {
      ctx.save();
      ctx.setFont(elongated, radialLabelSize);
      ctx.translate(-position, 0);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'left';
      ctx.fillText(label, 1 + (radialLabelWidth - ink.left - ink.right) / 2, 0);
      ctx.restore();
    }
    // South lies to the left of the scale and north to the right.
    ctx.beginPath();
    for (const sign of [-1, 1]) {
      const tropic = sign < 0 ? rim : cancer;
      for (const x of [tickBandWidth, scaleWidth]) {
        ctx.moveTo(sign * x, -equator);
        ctx.lineTo(sign * x, -tropic);
      }
      for (let degree = 0; degree < obliquity; degree++) {
        ctx.moveTo(0, -declinationRadius(sign * degree));
        ctx.lineTo(sign * (degree % 3 ? tickBandWidth : scaleWidth), -declinationRadius(sign * degree));
      }
    }
    ctx.stroke();
    for (const { sign, boxLabel, near, far, room, boxSize } of numberedBoxes) {
      ctx.save();
      ctx.setFont(boxFace(boxLabel, boxSize, room), boxSize);
      ctx.translate(sign * (tickBandWidth + boxes / 2), -(near + far) / 2);
      ctx.rotate((-sign * Math.PI) / 2);
      SVGToolKit.centerText(ctx, boxLabel, 0, SVGToolKit.inkMiddleWithoutMarks(numberFace, boxLabels, boxSize));
      ctx.restore();
    }
    for (const { name, sign, descent, middle, elongated, scale } of nameHalves) {
      ctx.save();
      ctx.setFont(elongated, size * scale);
      ctx.translate(-sign * (1 + descent), -middle);
      ctx.rotate((-sign * Math.PI) / 2);
      SVGToolKit.centerText(ctx, name, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  // Centre each word of the equatorial horizon label between the pin hole and the nearest obstruction. Stretch it to
  // two thirds of that space. The first latitude label limits the right side and the lowest half-horizon limits the
  // left.
  ctx.textAlign = 'left';
  const { position: firstPosition, ink: firstInk } = across[2][0];
  const lowestNorthPoint = equator * Math.tan(toRadians(familyLatitudes(0)[0] / 2));
  const hole = ctx.pinHoleRadius;
  for (const [word, near, far] of [
    [inscriptionText(astrolabe.inscriptionLanguage, 'horizons-plate', 'horizon'), hole, firstPosition - firstInk.top],
    [inscriptionText(astrolabe.inscriptionLanguage, 'horizons-plate', 'equator'), -hole, -lowestNorthPoint],
  ] as const) {
    const { text, face: elongated } = stretch(face, word, size, (2 / 3) * Math.abs(far - near));
    const { left, right } = shapeText(elongated, text, size).inkBox();
    const room = Math.abs(far - near) - 2;
    if (room <= 0) continue;
    const scale = Math.min(1, room / (right - left));
    ctx.setFont(elongated, size * scale);
    ctx.fillText(text, (near + far) / 2 - (scale * (left + right)) / 2, 0);
  }
  // Centre the two title lines 0.15 equatorial radii above and below the centre. Stretch each to within one unit of
  // the nearest half-horizons.
  const titleSize = FONT_SIZES.large;
  /** Horizontal position of the lowest half-horizon at a given height. */
  const crossing = (turn: number, y: number, side: number) => {
    const { centre, radius } = halfHorizon(familyLatitudes(turn)[0]);
    const [x0, y0] = [
      [centre, 0],
      [0, centre],
      [-centre, 0],
      [0, -centre],
    ][turn];
    return x0 + side * Math.sqrt(radius ** 2 - (y - y0) ** 2);
  };
  const titleRows = (['title-start', 'title-end'] as const).map((row) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'horizons-plate', row),
  );
  titleRows.forEach((row, i) => {
    const sign = i ? 1 : -1;
    // Check the edge furthest from the horizontal diameter, where the half-horizons are closest.
    const { top, bottom } = shapeText(face, insertKashida(row), titleSize).inkBox();
    const edge = sign * (0.15 * equator + (top - bottom) / 2);
    const [leftTurn, rightTurn] = sign < 0 ? [0, 1] : [3, 2];
    const [start, end] = [crossing(leftTurn, edge, -1) + 1, crossing(rightTurn, edge, 1) - 1];
    const { text, face: elongated } = stretch(face, row, titleSize, end - start);
    const { left, right } = shapeText(elongated, text, titleSize).inkBox();
    const scale = Math.min(1, (end - start) / (right - left));
    ctx.setFont(elongated, titleSize * scale);
    const middle = SVGToolKit.inkMiddleWithoutMarks(elongated, [text], titleSize * scale);
    const baseline = sign * 0.15 * equator + middle;
    if (!astrolabe.hasArabicScript) leaveMeridianGap(ctx, gaps, text, baseline);
    ctx.fillText(text, (start + end) / 2 - (scale * (left + right)) / 2, baseline);
  });
  ctx.restore();
}

/**
 * Computes the unequal hour lines
 *
 * @param astrolabe the astrolabe object
 */
function computeUnequalHours(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // ================ Draw Unequal Hours =================

  if (Math.abs(astrolabe.location.latitude) > 60.0) {
    // unequal hours do not draw properly above about 60 degrees
    return;
  } else if (Math.abs(astrolabe.location.latitude) < 0.5) {
    // at the equator the unequal hour lines are not arcs, but radial lines
    // Below a half degree latitude they don't draw properly, so substitute radial lines
    for (let i = 1; i < 12; i++) {
      ctx.rotate(toRadians(15));
      ctx.beginPath();
      ctx.moveTo(astrolabe.capricornRadius, 0);
      ctx.lineTo(astrolabe.cancerRadius, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(-165));
  } else {
    let temp = Math.tan(toRadians(Math.abs(astrolabe.location.latitude))) * Math.tan(toRadians(23.44));
    if (temp > 1) {
      temp = temp - 1;
    }
    const cI = toDegrees(Math.acos(temp)) / 6.0;
    let radius: number;
    let x: number;
    let centerX: number;
    let centerY: number;
    for (let i = 1; i <= 6; i++) {
      x =
        (Math.pow(astrolabe.equatorRadius, 2) - Math.pow(astrolabe.cancerRadius, 2)) /
        (2 * astrolabe.cancerRadius * Math.sin(toRadians(15 * i - cI * i)));
      radius = Math.sqrt(Math.pow(astrolabe.equatorRadius, 2) + Math.pow(x, 2));
      centerX = x * Math.cos(toRadians(15.0 * i));
      centerY = x * Math.sin(toRadians(15.0 * i));
      //compute clipping
      const intersection = new InterSect(centerX, centerY, radius, 0, 0, astrolabe.cancerRadius);
      const mirroredIntersection = new InterSect(-centerX, centerY, radius, 0, 0, astrolabe.cancerRadius);
      ctx.beginPath();
      ctx.arc(centerX, -centerY, radius, toRadians(-intersection.getAngle2()), -2 * Math.PI, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-centerX, -centerY, radius, toRadians(-90), toRadians(-mirroredIntersection.getAngle1()), true);
      ctx.stroke();
    }
  }
  // ================ End Unequal Hours =================
}

/** Draws the circle of the given azimuth in degrees above the horizon. */
function drawAzimuth(ctx: GraphicsContext, astrolabe: Astrolabe, azimuth: number): void {
  const azLine = astrolabe.equatorRadius / Math.cos(toRadians(Math.abs(astrolabe.location.latitude)));
  const centerY = -(
    azLine -
    astrolabe.equatorRadius * Math.tan(toRadians((90 - Math.abs(astrolabe.location.latitude)) / 2.0))
  );
  //Compute center
  const centerX = azLine * Math.tan(toRadians(azimuth));
  //compute radius
  const radius = azLine / Math.cos(toRadians(azimuth));

  if (Math.abs(astrolabe.location.latitude) === 0.0) {
    // there is no horizon circle at 0 degrees, so intersecting will not work
    // use hardcoded 0-180 instead
    ctx.beginPath();
    ctx.arc(centerX, -centerY, radius, 0, toRadians(-180), true);
    ctx.stroke();
  } else {
    //compute intersection with horizon circle
    const horizon = almucantar(astrolabe, 0);
    const intersection = new InterSect(centerX, centerY, radius, 0, horizon.center, horizon.radius);
    ctx.beginPath();
    ctx.arc(
      centerX,
      -centerY,
      radius,
      toRadians(-intersection.getAngle1()),
      toRadians(-intersection.getAngle2()),
      true,
    );
    ctx.stroke();
  }
}

/**
 * Computes the azimuth lines
 *
 * @param astrolabe the astrolabe object
 */
function computeAzimuthLines(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // todo problem with azimuth intervals less than 5 at less the 1 degree

  //Compute Azimuths
  // ================ Draw Azimuth Lines =================
  if (Math.abs(astrolabe.location.latitude) === 90.0) {
    // at 90 degrees latitude the azimuths are not circles but radial lines
    // Horizon circle will be at the equator line
    for (let i = 0; i < 180; i = i + astrolabe.azimuthInterval) {
      ctx.beginPath();
      ctx.moveTo(-astrolabe.equatorRadius, 0);
      ctx.lineTo(astrolabe.equatorRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-astrolabe.azimuthInterval));
    }
  } else {
    // draw circles for azimuths
    // The meridian already covers azimuths of ±90°.
    let azimuth = -90 + astrolabe.azimuthInterval;

    while (azimuth <= 89) {
      // mark 0, 45 and 90 with heavier lines
      if (azimuth === 0 || azimuth === 45 || azimuth === -45) {
        ctx.lineWidth = 0.4;
      } else {
        ctx.lineWidth = 0.1;
      }
      drawAzimuth(ctx, astrolabe, azimuth);
      azimuth = azimuth + astrolabe.azimuthInterval;
    }
  }
  // ================ End Azimuth Lines =================
}

/** Clears the lines inside the zenith circle, then redraws its rim and the 0° azimuth. */
function clearZenith(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const zenith = almucantar(astrolabe, astrolabe.zenithCircleAltitude);
  const holeRadius = ctx.pinHoleRadius;
  if (zenith.center + zenith.radius <= holeRadius) return;

  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (Math.abs(zenith.radius - zenith.center) < holeRadius) {
    // At (±x, y), follow the edge of the pin hole inside the circle.
    const y = (zenith.radius ** 2 - holeRadius ** 2 - zenith.center ** 2) / (2 * zenith.center);
    const x = Math.sqrt(holeRadius ** 2 - y ** 2);
    ctx.arc(0, -zenith.center, zenith.radius, Math.atan2(y + zenith.center, -x), Math.atan2(y + zenith.center, x));
    ctx.arc(0, 0, holeRadius, Math.atan2(y, x), Math.atan2(y, -x), true);
  } else {
    ctx.arc(0, -zenith.center, zenith.radius, 0, 2 * Math.PI);
    // Near the poles the circle encloses the pivot.
    if (zenith.center + holeRadius <= zenith.radius) SVGToolKit.tracePinHole(ctx);
  }
  ctx.fillPart('evenodd');
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // Use the heavier stroke for the 80° almucantar.
  ctx.lineWidth = astrolabe.zenithCircleAltitude === 80 ? 0.4 : 0.1;
  ctx.beginPath();
  ctx.arc(0, -zenith.center, zenith.radius, 0, 2 * Math.PI);
  ctx.stroke();

  if (Math.abs(astrolabe.location.latitude) < 90.0) {
    // at 90 degrees the zenith is the center of the plate, so no mark is necessary
    //reprint 0 azimuth line
    ctx.lineWidth = 0.4;
    drawAzimuth(ctx, astrolabe, 0);
    ctx.lineWidth = 0.1;
  }
}

/** Draws text with its ink centred on a point. */
function centerTextOnPoint(ctx: GraphicsContext, text: string, x: number, y: number): void {
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(text);
  SVGToolKit.centerText(ctx, text, x, y + (ascent - descent) / 2);
}

/** Returns the width of the text's ink in the current font. */
function inkWidth(ctx: GraphicsContext, text: string): number {
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = ctx.measureText(text);
  return left + right;
}

/**
 * Put the label one unit above the almucantar on the meridian. Move it one unit below if it would overlap the pin
 * hole.
 */
function almucantarLabelBaseline(ctx: GraphicsContext, text: string, crossing: number): number {
  const { actualBoundingBoxAscent: ascent } = ctx.measureText(text);
  return crossing > 0 && crossing - 1 - ascent < ctx.pinHoleRadius ? crossing + 1 + ascent : crossing - 1;
}

/**
 * Centre the inscription on the meridian below the horizon's north point (Oxford 47632, 52473 and 55331).
 *
 * Curve المشرق and المغرب below the horizon on the left and right, following al-Bīrūnī, Oxford 47632 and al-Sahlī's
 * Madrid astrolabe. Count azimuths from zero at east and west as al-Khwārizmī does. Mark the zenith 90 or ص in abjad
 * (Sibṭ al-Māridīnī) and number seasonal hours west to east (al-Ṣūfī).
 *
 * Fit خط الزوال west of the meridian between the equator and the tropic of Capricorn (Oxford 52473 and 55331). Leave
 * 3 units at either end. Use the serif font for words and the number font for both text and scale numerals.
 */
function labelDetailedPlate(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const latitude = toRadians(Math.abs(astrolabe.location.latitude));
  const { cancerRadius, equatorRadius, capricornRadius } = astrolabe;
  const textFont = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const numberFont = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const rtl = astrolabe.hasArabicScript;
  ctx.save();
  ctx.direction = rtl ? 'rtl' : 'ltr';
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  // Split rows at the meridian (Oxford 47632 and 37148). Use the widest half-row for both columns. Stretch words and
  // unit letters in decimal numbers, centring anything that cannot stretch far enough. Keep 3 units clear at the
  // boundaries.
  const northPoint = equatorRadius * Math.tan(latitude / 2);
  ctx.font = `${FONT_SIZES.large}px serif`;
  const space = ctx.measureText(' ').width;
  // Measure each word at size 12, keeping numbers intact. Ignore marks when measuring ascent.
  const rows = detailedPlateInscription(astrolabe).map((cells) =>
    cells.map((runs) =>
      runs.flatMap((run, i) => {
        const face = i % 2 ? numberFont : textFont;
        ctx.setFont(face, FONT_SIZES.large);
        return (i % 2 ? [run] : run.split(' '))
          .filter((text) => text.length > 0)
          .map((text) => {
            const { width, actualBoundingBoxDescent: descent } = ctx.measureText(text);
            return {
              text,
              face,
              width,
              ascent: shapeText(face, text, FONT_SIZES.large).inkBoxWithoutMarks().top,
              descent,
            };
          });
      }),
    ),
  );
  type Word = (typeof rows)[number][number][number];
  const wordsWidth = (words: Word[]) => words.reduce((sum, { width }) => sum + width + space, -space);
  const firstAscent = Math.max(...rows[0].flat().map(({ ascent }) => ascent));
  const rowDescents = rows.map((cells) => Math.max(...cells.flat().map(({ descent }) => descent)));
  /** Split the row at the word boundary that best balances the two columns. */
  const firstColumnLength = (words: Word[]) => {
    const imbalance = (count: number) => Math.abs(wordsWidth(words.slice(0, count)) - wordsWidth(words.slice(count)));
    let count = 1;
    for (let next = 2; next < words.length; next++) if (imbalance(next) < imbalance(count)) count = next;
    return count;
  };
  /** Only unit letters such as د and ث can stretch. Keep abjad numbers intact. */
  const isStretchable = (number: string) => astrolabe.textNumerals !== 'abjad' && /\p{L}/u.test(number);
  /** Stretch the words to fill the line if possible. */
  const justify = (words: Word[], width: number) => {
    const arabicWords = words.filter(({ face }) => face === textFont);
    /** Returns the words in the elongated face, with the given texts for the Arabic ones. */
    const measureWords = (arabicTexts: string[], elongated: FontFamily) => {
      const elongatedNumbers = withVariations(numberFont, elongated.primary.variationSettings);
      return words.map((word) => {
        if (word.face === textFont) {
          const text = arabicTexts[arabicWords.indexOf(word)];
          return { ...word, text, face: elongated, width: shapeText(elongated, text, FONT_SIZES.large).width };
        }
        return isStretchable(word.text)
          ? { ...word, face: elongatedNumbers, width: shapeText(elongatedNumbers, word.text, FONT_SIZES.large).width }
          : word;
      });
    };
    const stretched = stretchWithin(
      textFont,
      arabicWords.map(({ text }) => text),
      (arabicTexts, elongated) => wordsWidth(measureWords(arabicTexts, elongated)),
      width,
    );
    const justified = measureWords(stretched.texts, stretched.face);
    return width - wordsWidth(justified) < 0.5 ? justified : words;
  };
  // Keep the two columns in reading order.
  const unadjustedRows = rows.map((cells) => {
    const count = cells.length === 2 ? 0 : firstColumnLength(cells[0]);
    const sides = cells.length === 2 ? cells : [cells[0].slice(0, count), cells[0].slice(count)];
    return sides.map((words, side) => ({ words, side })).filter(({ words }) => words.length > 0);
  });
  const columnWidth = Math.max(...unadjustedRows.flat().map(({ words }) => wordsWidth(words)));
  const parts = unadjustedRows.map((row) =>
    row.map(({ words, side }) => ({
      words: rtl && wordsWidth(words) < columnWidth ? justify(words, columnWidth) : words,
      side,
    })),
  );
  /** Returns the baseline of each row at the given size. */
  const baselines = (size: number) =>
    rows.map((_, row) => northPoint + 3 + (size / FONT_SIZES.large) * firstAscent + 1.25 * size * row);
  const fits = (size: number) =>
    baselines(size).every((baseline, row) =>
      parts[row].every((part) => {
        const scale = size / FONT_SIZES.large;
        const outer = 3 + (scale * (columnWidth + wordsWidth(part.words))) / 2;
        return Math.hypot(outer, baseline + scale * rowDescents[row]) <= cancerRadius - 3;
      }),
    );
  const size =
    SVGToolKit.LABEL_SIZES.find((labelSize) => labelSize <= FONT_SIZES.large && fits(labelSize)) ??
    SVGToolKit.LABEL_SIZES.at(-1)!;
  const scale = size / FONT_SIZES.large;
  const direction = rtl ? -1 : 1;
  const columnCentre = 3 + (scale * columnWidth) / 2;
  baselines(size).forEach((baseline, row) => {
    for (const { words, side } of parts[row]) {
      // The first column is on the right in Arabic and on the left in English.
      const centre = side ? columnCentre : -columnCentre;
      let x = direction * (centre - (scale * wordsWidth(words)) / 2);
      for (const { text, face, width } of words) {
        ctx.setFont(face, size);
        ctx.fillText(text, x, baseline);
        x += direction * scale * (width + space);
      }
    }
  });

  ctx.setFont(numberFont, FONT_SIZES.medium);
  const zenithY = -(equatorRadius * Math.cos(latitude)) / (Math.sin(latitude) + 1);
  centerTextOnPoint(ctx, astrolabe.scaleNumber(90), 0, zenithY);
  // Label the cell above each almucantar up to the zenith circle (RMG AST0545 at 2°, Oxford 51459 at 3°). At 1°
  // intervals, skip alternate labels. Oxford 37148 labels every degree, but the letters would be too small to print.
  //
  // Centre the unmarked glyphs with 0.5 units of clearance. Use the largest size up to 8 that also keeps the marks
  // inside the cell. Omit labels that cannot fit near the zenith (Oxford 37148 and 54193).
  /**
   * Returns the y coordinate where an almucantar crosses the meridian above the zenith.
   * Altitude is in degrees.
   */
  const meridianCrossing = (altitude: number) => {
    const { center, radius } = almucantar(astrolabe, altitude);
    return -(center + radius);
  };
  const step = Math.max(2, astrolabe.almucanterInterval);
  let maxLabelSize: number = FONT_SIZES.medium;
  for (let altitude = step; altitude <= astrolabe.zenithCircleAltitude; altitude += step) {
    const bottom = meridianCrossing(altitude) - 0.5;
    const cellTop = meridianCrossing(altitude - step) + 0.5;
    const top = Math.max(cellTop, 0.5 - capricornRadius);
    const label = astrolabe.scaleNumber(altitude);
    const shaped = shapeText(numberFont, label, 1);
    const inkWithoutMarks = shaped.inkBoxWithoutMarks();
    const inkMiddle = (inkWithoutMarks.top + inkWithoutMarks.bottom) / 2;
    const ink = shaped.inkBox();
    const fittedSize = Math.min(
      (bottom - top) / (inkWithoutMarks.top - inkWithoutMarks.bottom),
      (bottom - top + 1) / (2 * Math.max(ink.top - inkMiddle, inkMiddle - ink.bottom)),
    );
    if (fittedSize < SVGToolKit.LABEL_SIZES.at(-1)!) continue;
    const size = SVGToolKit.labelSizeAtMost(Math.min(maxLabelSize, fittedSize));
    // Keep labels from growing toward the zenith. Ignore cells cut by the rim when setting the size limit.
    if (cellTop > -capricornRadius) maxLabelSize = size;
    ctx.setFont(numberFont, size);
    const width = (inkWithoutMarks.right - inkWithoutMarks.left) * size;
    const baseline = (bottom + top) / 2 + inkMiddle * size;
    numberAlmucantar(ctx, astrolabe, gaps, label, baseline, width);
  }

  // The horizon passes through (±equatorRadius, 0). Its centre is equatorRadius / tan(latitude) above the plate's
  // centre. horizonPoint returns the eastern point at distance r from the plate's centre and the rotation that
  // aligns text with the horizon.
  const horizonPoint = (r: number) => {
    const y = ((equatorRadius ** 2 - r ** 2) * Math.tan(latitude)) / (2 * equatorRadius);
    const x = -Math.sqrt(r ** 2 - y ** 2);
    return { x, y, angle: Math.atan2(-x * Math.tan(latitude), y * Math.tan(latitude) + equatorRadius) };
  };
  // Curve the names below the horizon from the east and west points to the rim, with the tops of the letters towards
  // the horizon. At the equator the horizon is straight.
  ctx.font = `${FONT_SIZES.large}px serif`;
  const { center: horizonCenter, radius: horizonRadius } = almucantar(astrolabe, 0);
  [plateWord(astrolabe, 'horizon-east'), plateWord(astrolabe, 'horizon-west')].forEach((name, i) => {
    const side = i ? 1 : -1;
    const measured = ctx.measureText(insertKashida(name));
    const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = measured;
    if (latitude === 0) {
      const { text, face } = stretch(textFont, name, FONT_SIZES.large, capricornRadius - equatorRadius - 9);
      ctx.save();
      ctx.setFont(face, FONT_SIZES.large);
      SVGToolKit.centerText(ctx, text, (side * (capricornRadius + equatorRadius + 3)) / 2, 2 + ascent);
      ctx.restore();
    } else {
      const radius = horizonRadius + 2 + ascent;
      // Allow for descenders when finding the end of the baseline near the rim. If the horizon never comes that
      // close to the rim, stop at the south point.
      const pointAngle = Math.atan2(horizonCenter, side * equatorRadius);
      const rimRadius = capricornRadius - 2 - descent;
      const sine = (radius ** 2 + horizonCenter ** 2 - rimRadius ** 2) / (2 * horizonCenter * radius);
      const rimAngle =
        Math.abs(sine) <= 1
          ? side < 0
            ? Math.PI - Math.asin(sine)
            : Math.asin(sine)
          : pointAngle - (side * Math.PI) / 2;
      // Leave 6 units free at the east or west point.
      const startAngle = pointAngle + (Math.sign(rimAngle - pointAngle) * 6) / radius;
      const { text, face } = stretch(textFont, name, FONT_SIZES.large, radius * Math.abs(rimAngle - startAngle));
      ctx.save();
      ctx.translate(0, -horizonCenter);
      SVGToolKit.fillBentText(ctx, face, FONT_SIZES.large, text, (startAngle + rimAngle) / 2, radius, -1);
      ctx.restore();
    }
  });

  // At the poles, the azimuth circles are the plate's radii, and the horizon has no east and west points.
  if (astrolabe.showAzimuthLines && latitude < Math.PI / 2) {
    const interval = astrolabe.azimuthInterval;
    // Distance from the plate's centre to the horizon point at an azimuth, counted from the east point toward north.
    const radiusAt = (azimuth: number) =>
      equatorRadius * Math.tan((Math.PI / 2 - Math.asin(Math.sin(toRadians(azimuth)) * Math.cos(latitude))) / 2);
    ctx.setFont(numberFont, FONT_SIZES.medium);
    for (let value = interval; value <= 90; value += interval) {
      // Label the cells north of the east and west points, and south of them up to the rim.
      for (const direction of [1, -1]) {
        const near = radiusAt(direction * (value - interval));
        const far = radiusAt(direction * value);
        const label = astrolabe.scaleNumber(value);
        if (direction < 0 && far > capricornRadius - 2) continue;
        if (distance(horizonPoint(near), horizonPoint(far)) < inkWidth(ctx, label) + 1) continue;
        const point = horizonPoint(radiusAt(direction * (value - interval / 2)));
        for (const side of [1, -1]) {
          ctx.save();
          ctx.translate(side * point.x, point.y);
          ctx.rotate(side * point.angle);
          SVGToolKit.centerText(ctx, label, 0, -1.5);
          ctx.restore();
        }
      }
    }
  }

  // Up to latitude 60°, divide the night arcs on the tropic of Cancer and the equator into twelve hours. Centre each
  // label between the corresponding segment midpoints. Measure clockwise from the top. The arc on Cancer spans twice
  // cancerSemiArc around the bottom, and the equatorial arc runs half a turn from the west point.
  if (astrolabe.showUnequalHoursLines && Math.abs(astrolabe.location.latitude) <= 60) {
    const cancerSemiArc = Math.acos(Math.tan(latitude) * Math.tan(toRadians(23.44)));
    const pointOnCircle = (radius: number, angle: number) => ({
      x: radius * Math.sin(angle),
      y: -radius * Math.cos(angle),
    });
    ctx.setFont(numberFont, FONT_SIZES.large);
    const hours = Array.from({ length: 12 }, (_, i) => astrolabe.scaleNumber(i + 1));
    const inkMiddle = SVGToolKit.inkMiddleWithoutMarks(numberFont, hours, FONT_SIZES.large);
    for (let hour = 1; hour <= 12; hour++) {
      const cancerPoint = pointOnCircle(
        astrolabe.cancerRadius,
        Math.PI - cancerSemiArc + ((hour - 0.5) * 2 * cancerSemiArc) / 12,
      );
      const equatorPoint = pointOnCircle(equatorRadius, Math.PI / 2 + ((hour - 0.5) * Math.PI) / 12);
      const [x, y] = [(cancerPoint.x + equatorPoint.x) / 2, (cancerPoint.y + equatorPoint.y) / 2];
      ctx.save();
      ctx.translate(x, y);
      // Face the numbers inwards. Use a common baseline that centres all twelve numbers without their marks.
      ctx.rotate(Math.atan2(x, -y) - Math.PI);
      SVGToolKit.centerText(ctx, hours[hour - 1], 0, inkMiddle);
      ctx.restore();
    }
  }

  const meridianTop = equatorRadius + 3;
  const meridianBottom = capricornRadius - 3;
  const meridian = stretch(textFont, plateWord(astrolabe, 'meridian'), FONT_SIZES.large, meridianBottom - meridianTop);
  const { text: meridianName, face: meridianFace } = meridian;
  const { left, right } = shapeText(meridianFace, meridianName, FONT_SIZES.large).inkBox();
  const meridianSize = SVGToolKit.labelSizeAtMost(
    FONT_SIZES.large * Math.min(1, (meridianBottom - meridianTop) / (right - left)),
  );
  if (((right - left) * meridianSize) / FONT_SIZES.large <= meridianBottom - meridianTop) {
    ctx.save();
    ctx.setFont(meridianFace, meridianSize);
    ctx.translate(1 + ctx.measureText(meridianName).actualBoundingBoxDescent, (meridianTop + meridianBottom) / 2);
    ctx.rotate(Math.PI / 2);
    SVGToolKit.centerText(ctx, meridianName, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Draws the plate and its lines: the lines for the astrolabe's location, or the horizons of a plate of horizons
 */
function buildPlate(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, isHorizonPlate: boolean): void {
  const gaps: MeridianGap[] = [];
  // ==================== Build Plate ====================
  // Set Clipping
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.capricornRadius, 0, 2 * Math.PI);
  ctx.clip();

  // Find center of page and mark it
  ctx.arc(0, 0, ctx.pinHoleRadius, 0, 2 * Math.PI);
  ctx.stroke();

  // draw The Tropics
  ctx.beginPath();
  computeTropics(ctx, astrolabe);

  if (isHorizonPlate) {
    // if we want the horizon plate
    ctx.beginPath();
    if (astrolabe.horizonPlateStyle === 'half') drawHalfHorizons(ctx, fonts, astrolabe, gaps);
    else drawFullHorizons(ctx, astrolabe, gaps);
  } else {
    // otherwise...
    // Label the Plate
    ctx.beginPath();
    if (astrolabe.plateLabels === 'simple') labelSimplePlate(ctx, astrolabe, gaps);

    // draw The Almucantars
    ctx.beginPath();
    computeAlmucantars(ctx, fonts, astrolabe, gaps);

    if (astrolabe.showUnequalHoursLines) {
      // draw The Unequal Hour Lines
      ctx.beginPath();
      computeUnequalHours(ctx, astrolabe);
    }
    if (astrolabe.showAzimuthLines) {
      // draw The azimuth Lines
      ctx.beginPath();
      computeAzimuthLines(ctx, astrolabe);
    }
    if (astrolabe.showHousesofHeavenLines) {
      // draw The azimuth Lines
      ctx.beginPath();
      computeHousesofHeaven(ctx, fonts, astrolabe);
    }
    // Clear zenith circle
    clearZenith(ctx, astrolabe);
    if (astrolabe.plateLabels === 'detailed') labelDetailedPlate(ctx, fonts, astrolabe, gaps);
  }
  // draw compass points
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-astrolabe.capricornRadius, 0);
  ctx.lineTo(astrolabe.capricornRadius, 0);
  let y = astrolabe.capricornRadius;
  for (const { top, bottom } of gaps.sort((a, b) => b.bottom - a.bottom)) {
    if (bottom < -astrolabe.capricornRadius) break;
    if (bottom < y) {
      ctx.moveTo(0, y);
      ctx.lineTo(0, bottom);
    }
    y = Math.min(y, top);
  }
  if (y > -astrolabe.capricornRadius) {
    ctx.moveTo(0, y);
    ctx.lineTo(0, -astrolabe.capricornRadius);
  }
  ctx.stroke();
  ctx.lineWidth = 0.1;

  // ==================== End Build Plate ====================
}

/**
 * Draws the limb of the Astrolabe and labels it
 */
function drawLimbScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  let count: number;
  let rotationIncrement: number;

  if (astrolabe.degreeScaleType !== 'none') {
    // If the scale is in degrees, not minutes
    if (astrolabe.hourMarkings === 'alphabet' || astrolabe.hourMarkings === 'none') {
      // Symbol markings
      // show the front degree scale
      ctx.beginPath();
      ctx.arc(0, 0, astrolabe.materRadius - 4, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, astrolabe.innerLimbRadius + 10, 0, 2 * Math.PI);
      ctx.stroke();
      rotationIncrement = 1.0;
      // create degree marks
      for (count = 1; count <= 360; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius + 5, 0);
        ctx.lineTo(astrolabe.innerLimbRadius + 10, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-rotationIncrement));
      }
      // create 5 degree marks
      for (count = 1; count <= 72; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius, 0);
        ctx.lineTo(astrolabe.innerLimbRadius + 10, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-5 * rotationIncrement));
      }
    } else {
      // anything else
      // show the front degree scale
      ctx.beginPath();
      ctx.arc(0, 0, astrolabe.innerLimbRadius + 20, 0, 2 * Math.PI);
      ctx.stroke();
      rotationIncrement = 1.0;
      // create degree marks
      for (count = 1; count <= 360; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius + 15, 0);
        ctx.lineTo(astrolabe.innerLimbRadius + 20, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-rotationIncrement));
      }
      // create 10 degree marks
      for (count = 1; count <= 36; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius + 20, 0);
        ctx.lineTo(astrolabe.innerLimbRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-10 * rotationIncrement));
      }
      // create 5 degree marks
      ctx.rotate(toRadians(-5));
      for (count = 1; count <= 36; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius + 10, 0);
        ctx.lineTo(astrolabe.innerLimbRadius + 20, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-10 * rotationIncrement));
      }
      ctx.rotate(toRadians(5));
      // create hour marks 15 degree
      for (count = 1; count <= 24; count++) {
        ctx.beginPath();
        ctx.moveTo(astrolabe.innerLimbRadius + 20, 0);
        ctx.lineTo(astrolabe.innerLimbRadius + 25, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-15 * rotationIncrement));
      }
    }
  } else {
    // Scale is in minutes not degrees
    ctx.beginPath();
    ctx.arc(0, 0, astrolabe.innerLimbRadius + 5, 0, 2 * Math.PI);
    ctx.stroke();
    // create 5 minute marks
    rotationIncrement = 360 / 1440; //degrees per minute
    for (count = 1; count <= 288; count++) {
      ctx.beginPath();
      ctx.moveTo(astrolabe.innerLimbRadius + 5, 0);
      ctx.lineTo(astrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-5 * rotationIncrement));
    }
    // create 15 minute marks
    for (count = 1; count <= 96; count++) {
      ctx.beginPath();
      ctx.moveTo(astrolabe.innerLimbRadius + 10, 0);
      ctx.lineTo(astrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-15 * rotationIncrement));
    }
    // create hour marks
    for (count = 1; count <= 24; count++) {
      ctx.beginPath();
      ctx.moveTo(astrolabe.innerLimbRadius + 15, 0);
      ctx.lineTo(astrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-60 * rotationIncrement));
    }
  }
}

/**
 * Labels the limb of the Astrolabe
 */
function labelLimbScale(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  let count: number;
  let radiusOffset: number;
  let fontSizeText: number;
  let hourArray: readonly string[];

  // check for degree scale
  if (astrolabe.degreeScaleType !== 'none') {
    //There is a Degree scale
    radiusOffset = 8;
    fontSizeText = FONT_SIZES.medium;
  } else {
    // no degree scale
    radiusOffset = 18;
    fontSizeText = FONT_SIZES.large;
  }

  //Mark Hours
  if (astrolabe.hourMarkings === 'roman') {
    //Roman
    // check for southern hemisphere
    if (astrolabe.location.latHemisphere === 'S') {
      hourArray = Astrolabe.S_ROMANHOURS;
    } else {
      hourArray = Astrolabe.ROMANHOURS;
    }

    ctx.font = `${fontSizeText}px serif`;
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        -(-90 + count * 15),
        astrolabe.materRadius - radiusOffset,
      );
    }
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        -(-270 + count * 15),
        astrolabe.materRadius - radiusOffset,
      );
    }
  } else if (astrolabe.hourMarkings === 'digits' && astrolabe.hasAbjadScales) {
    labelAbjadHours(ctx, fonts, astrolabe, fontSizeText);
  } else if (astrolabe.hourMarkings === 'digits') {
    const hours = astrolabe.location.latHemisphere === 'S' ? Astrolabe.S_DIGITHOURS : Astrolabe.DIGITHOURS;
    hourArray = hours.map((hour) => astrolabe.scaleDigits(hour));

    // mark hours
    ctx.font = `${fontSizeText}px serif`;
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        -(-90 + count * 15),
        astrolabe.materRadius - radiusOffset,
      );
    }
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        -(-270 + count * 15),
        astrolabe.materRadius - radiusOffset,
      );
    }
  } else if (astrolabe.hourMarkings === 'alphabet') {
    //symbol
    ctx.font = `${FONT_SIZES.large}px serif`;
    // draw cross at noon
    SVGToolKit.cross(ctx, 0, -(astrolabe.materRadius - 14));
    for (count = 0; count < 23; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.SYMBOLLETTERS[count],
        -90 + (count + 1) * 15,
        astrolabe.materRadius - 18,
      );
    }
    ctx.rotate(toRadians(-7.5));
    for (count = 0; count <= 23; count++) {
      SVGToolKit.diamond(ctx, astrolabe.materRadius - 14, 0);
      ctx.rotate(toRadians(-15));
    }
    ctx.rotate(toRadians(7.5));
  }

  if (astrolabe.degreeScaleType === 'none') return;
  if (astrolabe.limbNumbering === 5) {
    labelLimbCells(ctx, fonts, astrolabe);
    return;
  }

  let labelRadius: number;
  let fontSize: number;

  if (astrolabe.hourMarkings !== 'none') {
    //if there is a visible Hour Scale
    labelRadius = astrolabe.innerLimbRadius + 5;
    fontSize = FONT_SIZES.medium;
  } else {
    labelRadius = astrolabe.materRadius - 18;
    fontSize = FONT_SIZES.large;
  }

  ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), fontSize);
  if (astrolabe.degreeScaleType === '0-90') {
    //0-90
    //Mark degrees
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count * 10), -count * 10, labelRadius);
    }
    for (count = 1; count < 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count * 10), -(180 - count * 10), labelRadius);
    }
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count * 10), count * 10, labelRadius);
    }
    for (count = 1; count < 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count * 10), 180 - count * 10, labelRadius);
    }
    if (!astrolabe.hasAbjadScales) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleDigits('00'), 0, labelRadius);
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleDigits('00'), -180, labelRadius);
    }
  } else if (astrolabe.degreeScaleType === '0-360') {
    // Abjad has no zero.
    for (count = astrolabe.hasAbjadScales ? 1 : 0; count < 36; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count * 10), -90 + count * 10, labelRadius);
    }
  }
}

/**
 * Count clockwise from the throne to 360° (Oxford's Kufic astrolabes) or restart at each quadrant (Lahore, Sarma
 * 2018, p. 34). Centre each abjad number in the cell ending at its value, facing inwards. Put the cells outside the
 * degree ticks unless the hour ring occupies that space.
 */
function labelLimbCells(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const { innerLimbRadius, materRadius } = astrolabe;
  const hasHourRing = astrolabe.hourMarkings !== 'none';
  const [innerRadius, outerRadius] = hasHourRing
    ? [innerLimbRadius, innerLimbRadius + 10]
    : [innerLimbRadius + 10, materRadius - 4];
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const span = astrolabe.degreeScaleType === '0-90' ? 90 : 360;
  const labels = Array.from({ length: 72 }, (_, i) => astrolabe.scaleNumber((5 * (i + 1)) % span || span));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    outerRadius,
    toRadians(5),
    2,
    hasHourRing ? FONT_SIZES.medium : FONT_SIZES.large,
    -1,
  );
  if (!hasHourRing) {
    for (let degree = 0; degree < 360; degree += 5) {
      const angle = toRadians(degree - 90);
      ctx.beginPath();
      ctx.moveTo(innerRadius * Math.cos(angle), innerRadius * Math.sin(angle));
      ctx.lineTo(outerRadius * Math.cos(angle), outerRadius * Math.sin(angle));
      ctx.stroke();
    }
  }
  labels.forEach((label, i) => {
    SVGToolKit.fillBentText(ctx, face, size, label, toRadians(5 * i + 2.5 - 90), baselineRadius, -1);
  });
}

/** Centre abjad hours between the ticks and the rim, facing outwards like the other hour labels. */
function labelAbjadHours(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, maxSize: number): void {
  const hours = astrolabe.location.latHemisphere === 'S' ? Astrolabe.S_DIGITHOURS : Astrolabe.DIGITHOURS;
  const face = fontFor(fonts, 'numbers', 'ar')!;
  const labels = hours.map((hour) => astrolabe.scaleNumber(Number(hour)));
  // The hour ticks reach 25 units out from the inner edge of the limb on a degree scale, and 15 on the minute scale.
  const innerRadius = astrolabe.innerLimbRadius + (astrolabe.degreeScaleType === 'none' ? 15 : 25);
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    astrolabe.materRadius,
    toRadians(15),
    1,
    maxSize,
    1,
  );
  // Each half of the scale counts the hours from the bottom and from the top.
  for (const start of [90, 270]) {
    labels.forEach((label, i) => {
      SVGToolKit.fillBentText(ctx, face, size, label, toRadians(start - 15 * i), baselineRadius, 1);
    });
  }
}

/**
 * Draws the limb of the Astrolabe and labels it
 *
 * since   0.1
 */
function buildMaterLimb(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  // ==================== Create Mater Limb ====================
  SVGToolKit.drawLimbOutline(ctx, astrolabe);

  drawLimbScale(ctx, astrolabe);
  labelLimbScale(ctx, fonts, astrolabe);

  // ==================== End Create Mater Limb ====================
}

/**
 * Draws the Quadratum Nauticum of an astrolabe
 */
function buildNauticum(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  //compute size of box
  const boxRadius = astrolabe.capricornRadius;
  const boxHalfSide = Math.sqrt((boxRadius * boxRadius) / 2.0); //from pythagorus
  let currentBoxHalfSide: number;
  let degreeInterval: number;
  let count: number;
  let count1: number;

  ctx.strokeStyle = ctx.fillStyle = '#000000';

  //draw box
  currentBoxHalfSide = boxHalfSide;
  // =============== Create Nauticum =================
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
  ctx.closePath();
  ctx.stroke();

  currentBoxHalfSide = currentBoxHalfSide - 4;
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
  ctx.closePath();
  ctx.stroke();

  currentBoxHalfSide = currentBoxHalfSide - 12;
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
  ctx.closePath();
  ctx.stroke();

  currentBoxHalfSide = currentBoxHalfSide - 4;
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
  ctx.closePath();
  ctx.stroke();

  // draw degrees
  currentBoxHalfSide = boxHalfSide - 20;
  degreeInterval = currentBoxHalfSide / 90.0;

  for (count1 = 0; count1 < 4; count1++) {
    for (count = 0; count <= 90; count++) {
      ctx.beginPath(); // top
      ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
      ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 4));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
      ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 4));
      ctx.stroke();
    }
    ctx.rotate(toRadians(-90));
  }

  // draw 5 degree marks
  currentBoxHalfSide = boxHalfSide - 20;
  degreeInterval = currentBoxHalfSide / 18.0;

  for (count1 = 0; count1 < 4; count1++) {
    for (count = 0; count <= 18; count++) {
      ctx.beginPath(); // top
      ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
      ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 8));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
      ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 8));
      ctx.stroke();
    }
    ctx.rotate(toRadians(-90));
  }

  // draw 10 degree marks
  currentBoxHalfSide = boxHalfSide - 20;
  degreeInterval = currentBoxHalfSide / 9.0;
  // Centre digits over their ticks. Centre abjad numbers without their marks in the cells ending at those ticks.
  let tensY = -(currentBoxHalfSide + 8);
  if (astrolabe.hasAbjadScales) {
    const tens = Array.from({ length: 9 }, (_, i) => astrolabe.scaleNumber(10 * (i + 1)));
    const face = fontFor(fonts, 'numbers', 'ar')!;
    tensY = -(currentBoxHalfSide + 12) + SVGToolKit.inkMiddleWithoutMarks(face, tens, FONT_SIZES.xSmall);
  }

  for (count1 = 0; count1 < 4; count1++) {
    for (count = 0; count <= 9; count++) {
      ctx.beginPath(); // top
      ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
      ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 16));
      ctx.stroke();
      const tensX = (astrolabe.hasAbjadScales ? count - 0.5 : count) * degreeInterval;
      if (count > 0) {
        // mark tens
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, count * 10, (label) => {
          SVGToolKit.centerText(ctx, label, tensX, tensY);
        });
      }

      if (count === 3 || count === 6) {
        //draw grid at 30 and 60
        ctx.beginPath();
        ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
        ctx.lineTo(count * degreeInterval, currentBoxHalfSide);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
      ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 16));
      ctx.stroke();
      if (count > 0) {
        // mark tens
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, count * 10, (label) => {
          SVGToolKit.centerText(ctx, label, -tensX, tensY);
        });
      }
    }
    ctx.rotate(toRadians(-90));
  }

  // draw diagonal divisions
  ctx.beginPath();
  ctx.moveTo(0, -currentBoxHalfSide);
  ctx.lineTo(0, currentBoxHalfSide);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, 0);
  ctx.lineTo(-currentBoxHalfSide, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-currentBoxHalfSide, -currentBoxHalfSide);
  ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
  ctx.stroke();

  // draw wind rose
  const windRose = boxHalfSide / 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, windRose, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, windRose - 4, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, windRose - 16, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, windRose - 20, 0, 2 * Math.PI);
  ctx.stroke();

  for (count = 0; count < 32; count++) {
    ctx.beginPath();
    ctx.moveTo(0, -(windRose - 4));
    ctx.lineTo(0, -(windRose - 16));
    ctx.stroke();
    ctx.rotate(toRadians(-11.25));
  }

  for (count = 0; count < 16; count++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -(windRose - 16));
    ctx.stroke();
    ctx.rotate(toRadians(-22.5));
  }

  // Centre the Arabic cardinal directions on the four sides. Stretch each name to a third of its side using
  // kashidas.
  const isArabic = astrolabe.hasArabicScript;
  const [north, south, west, east] = (['north', 'south', 'west', 'east'] as const).map((direction) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'directions', direction),
  );
  const size = FONT_SIZES.xLarge;
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  /** Centre the name on the vertical axis. */
  const label = (name: string, y: number): void => {
    if (!isArabic) {
      SVGToolKit.centerText(ctx, name, 0, y);
      return;
    }
    const { text, face: elongated } = stretch(face, name, size, (2 * boxHalfSide) / 3);
    const { left, right } = shapeText(elongated, text, size).inkBox();
    ctx.setFont(elongated, size);
    ctx.fillText(text, -(left + right) / 2, y);
  };
  ctx.save();
  if (isArabic) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
  }
  ctx.font = `${size}px serif`;
  label(north, -(boxHalfSide + 10));
  label(south, boxHalfSide + 20);
  ctx.rotate(toRadians(-90));
  label(west, -(boxHalfSide + 10));
  ctx.rotate(toRadians(-180));
  label(east, -(boxHalfSide + 10));
  ctx.restore();
}

/**
 * Draws the houses of heaven of an astrolabe
 *
 * @param astrolabe the astrolabe object
 */
function computeHousesofHeaven(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  if (Math.abs(astrolabe.location.latitude) > 60.0) {
    //todo remove multiple calls to astrolabe.getLocation()
    // Houses do not draw properly above about 60 degrees
    return;
  }

  // ================ Draw Houses of Heaven Lines =================
  ctx.setLineDash([2, 2]); // set dashed line

  if (Math.abs(astrolabe.location.latitude) < 1.0) {
    // at the equator the lines are not arcs, but radial lines
    // Below a half degree latitude they don't draw properly, so substitute radial lines
    for (let i = 0; i <= 5; i++) {
      ctx.rotate(toRadians(-30));
      ctx.beginPath();
      ctx.moveTo(-astrolabe.capricornRadius, 0);
      ctx.lineTo(astrolabe.capricornRadius, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(180));
  } else {
    const northPoint = { x: 0, y: 0 };
    const southPoint = { x: 0, y: 0 };
    const equatorPoint = { x: 0, y: 0 };

    const horizon = almucantar(astrolabe, 0);

    // Locate North point
    northPoint.y = horizon.center - horizon.radius;
    northPoint.x = 0.0;
    // locate South point - Note: where horizon crosses meridian
    southPoint.y = horizon.center + horizon.radius;
    southPoint.x = 0.0;

    let circle: ThreePointCenter;

    for (let i = 0; i <= 2; i++) {
      equatorPoint.x = Math.cos(toRadians(30 * i)) * astrolabe.equatorRadius;
      equatorPoint.y = Math.sin(toRadians(30 * i)) * astrolabe.equatorRadius;

      circle = new ThreePointCenter(northPoint, southPoint, equatorPoint);

      if (circle.isCircle) {
        ctx.beginPath();
        ctx.arc(circle.center.x, -circle.center.y, circle.radius, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-circle.center.x, -circle.center.y, circle.radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }
  ctx.setLineDash([]); // set solid line
  // ================ End Draw Houses of Heaven Lines =================
  // ================ Label Houses of Heaven =================
  ctx.font = `${FONT_SIZES.large}px serif`;
  ctx.strokeStyle = ctx.fillStyle = '#808080';

  // check for southern hemisphere
  let hourArray: readonly string[];
  if (astrolabe.location.latHemisphere === 'S') {
    hourArray = Astrolabe.S_ROMAN;
  } else {
    hourArray = Astrolabe.ROMAN;
  }

  // Use Roman numerals for the houses with European digits. Otherwise use the scale numerals.
  for (let i = 0; i <= 11; i++) {
    const angle = -(-165 + i * 30);
    const radius = astrolabe.equatorRadius - 5;
    if (astrolabe.scaleNumerals === 'european') {
      SVGToolKit.drawOutsideCircularText(ctx, hourArray[i], angle, radius);
    } else {
      const house = Astrolabe.ROMAN.indexOf(hourArray[i]) + 1;
      SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.large, house, angle, radius, 1);
    }
  }
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ================ End Label Houses of Heaven =================
}

/**
 * Tab and notch dimensions as fractions of the plate radius. The tab at the bottom of the ring holds the plate in
 * place.
 */
const PLATE_TAB = { width: 0.08, depth: 0.05 };

/** Start at the inner edge of the limb, where the rete turns. */
function traceLimbEdge(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.innerLimbRadius, 0, 2 * Math.PI);
}

/** Add the circular or octagonal outline of the mater. */
function traceMaterOutline(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  if (astrolabe.shapeOption === 'octagonal') {
    SVGToolKit.traceOctagonOutline(ctx, astrolabe);
  } else {
    ctx.moveTo(astrolabe.materRadius, 0);
    ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  }
}

/** Trace the plate and its bottom notch, allowing for clearance on each side. */
function tracePlateOutline(ctx: GraphicsContext, astrolabe: Astrolabe, clearance = 0): void {
  const radius = astrolabe.plateRadius + clearance;
  const halfWidth = (astrolabe.plateRadius * PLATE_TAB.width) / 2 - clearance;
  const bottom = astrolabe.plateRadius * (1 - PLATE_TAB.depth) + clearance;
  const halfAngle = Math.asin(halfWidth / radius);
  ctx.beginPath();
  ctx.arc(0, 0, radius, Math.PI / 2 - halfAngle, Math.PI / 2 + halfAngle, true);
  ctx.lineTo(-halfWidth, bottom);
  ctx.lineTo(halfWidth, bottom);
  ctx.closePath();
}

/** Trace the ring's inner edge, including the tab. Allow half the clearance on each side of the plate. */
function traceWombOutline(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  tracePlateOutline(ctx, astrolabe, astrolabe.clearancePoints / 2);
}

/** Mask the parts beneath the plate, leaving the pin hole open. */
function drawPlateOutline(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  tracePlateOutline(ctx, astrolabe);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';
  tracePlateOutline(ctx, astrolabe);
  ctx.stroke();
}

/**
 * Returns the SVG of the front of the mater's back plate: its outline with the throne, the nauticum or a horizons plate
 * in the womb, and the pivot. The ring and the limb, made separately, are joined on top of it.
 */
export const createMater = svgPage(drawMaterPage);

export function drawMaterPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  SVGToolKit.buildThrone(ctx, astrolabe);
  ctx.save();
  SVGToolKit.drawMaterOutline(ctx, astrolabe, true);
  ctx.restore();

  drawWomb(ctx, fonts, astrolabe);
  ctx.restore();

  SVGToolKit.markPivot(ctx);

  return ctx;
}

/** Draw the selected womb engraving, if any. */
function drawWomb(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  if (astrolabe.womb === 'nauticum') {
    ctx.save();
    buildNauticum(ctx, fonts, astrolabe);
    ctx.restore();
  } else if (astrolabe.womb === 'horizon-plate') {
    ctx.save();
    buildPlate(ctx, fonts, astrolabe, true);
    ctx.restore();
  }
}

/**
 * Returns the SVG of the limb, made separately and joined on top of the ring on the mater's back plate: the ring with
 * the scales round the rete, and the throne, which all three pieces carry.
 */
export const createLimb = svgPage(drawLimbPage);

export function drawLimbPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  drawLimb(ctx, fonts, astrolabe);
  SVGToolKit.markCentre(ctx, 0, 0);

  return ctx;
}

/** Draws the limb with the throne, hollow inside the circle of the plates. */
function drawLimb(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  ctx.save();
  // Keep the limb and throne outside the plate circle.
  SVGToolKit.clipOutside(ctx, () => traceLimbEdge(ctx, astrolabe));
  SVGToolKit.buildThrone(ctx, astrolabe, 'front');
  ctx.save();
  buildMaterLimb(ctx, fonts, astrolabe);
  ctx.restore();
  ctx.restore();
  traceLimbEdge(ctx, astrolabe);
  ctx.stroke();
}

/**
 * The retaining ring fits between the mater and the limb. Its tab fits the plate notch, and all three layers share
 * the throne outline.
 */
export const createRing = svgPage(drawRingPage);

export function drawRingPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  drawRing(ctx, astrolabe);

  return ctx;
}

/**
 * Custom throne template in points from the mater centre. Frame contains the mater outline, inner rim and centreline.
 * Throne contains the editable outline.
 */
export function createThroneTemplate(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const { materRadius, innerLimbRadius } = astrolabe;
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.buildThrone(ctx, astrolabe);
  const shape = svgpath(cutOutline(ctx.toLaserPage())).round(3).toString();
  return templateDrawing(astrolabe.paperSize, [
    ...templateLayer(
      'Frame',
      ' style="fill:none;stroke:#808080;stroke-width:0.25"',
      'The circles and the middle line of the mater, in points from its centre. The app takes the centre of the ' +
        'mater and the scale of the drawing from the circle of its outer edge.',
      [
        templateCircle(MATER_EDGE, 'Mater, outer edge', materRadius),
        templateCircle('frame-limb-inner', 'Limb, inner edge', innerLimbRadius),
        `<path id="frame-middle-line" d="M0 ${fmt(-(materRadius + 100))}V${fmt(materRadius)}"><title>Middle line</title></path>`,
      ],
    ),
    ...templateLayer(
      THRONE_LAYER,
      '',
      'The shapes of the throne. The app joins the fills and the strokes of the paths and the rectangles of this ' +
        'group into one outline. Black fills and strokes are engraved rather than added to the outline. A stroke ' +
        'must have butt ends and miter joins. The hole for the shackle is a hole in a shape. The mater covers the part ' +
        'of the throne inside its outer edge.',
      [`<path style="fill:${BRASS_FILL};fill-rule:evenodd;stroke:none" d="${shape}"/>`],
    ),
  ]);
}

/** Mask the parts below the ring. Omit the seam where the throne meets the ring. */
function drawRing(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  ctx.save();
  // Clip the throne to the outside of the ring.
  SVGToolKit.clipOutside(ctx, () => traceWombOutline(ctx, astrolabe));
  SVGToolKit.buildThrone(ctx, astrolabe);
  ctx.restore();
  traceWombOutline(ctx, astrolabe);
  traceMaterOutline(ctx, astrolabe);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';
  traceWombOutline(ctx, astrolabe);
  ctx.stroke();
  ctx.save();
  SVGToolKit.clipThrone(ctx, astrolabe);
  ctx.beginPath();
  traceMaterOutline(ctx, astrolabe);
  ctx.stroke();
  ctx.restore();
}

/** Assemble the retaining ring and limb on the mater base. */
export const createAssembledMater = svgPage(drawAssembledMaterPage);

export function drawAssembledMaterPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  // The back plate shows in the womb, filled white, but for the hole for the pin, to cover what is drawn under it.
  traceWombOutline(ctx, astrolabe);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';
  drawRing(ctx, astrolabe);
  drawLimb(ctx, fonts, astrolabe);
  ctx.save();
  traceWombOutline(ctx, astrolabe);
  ctx.clip();
  drawWomb(ctx, fonts, astrolabe);
  ctx.restore();
  ctx.restore();

  SVGToolKit.markPivot(ctx);

  return ctx;
}

/** The 3D limb includes the throne and the rim around the rete. */
export function createLimbShape(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe);
  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  SVGToolKit.buildThrone(ctx, astrolabe);
  traceLimbEdge(ctx, astrolabe);
  traceMaterOutline(ctx, astrolabe);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');

  return ctx.toSVG();
}

/** Include the notch for the retaining ring on both local and horizons plates. */
export const createPlate = svgPage(drawPlatePage);

export function drawPlatePage(fonts: FontFaceSet, astrolabe: Astrolabe, isHorizonPlate = false): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  drawPlateOutline(ctx, astrolabe);
  ctx.save();
  buildPlate(ctx, fonts, astrolabe, isHorizonPlate);
  ctx.restore();
  ctx.restore();

  SVGToolKit.markPivot(ctx);

  return ctx;
}

/**
 * List plate faces in front–back order. For a single plate use the current location. For a set, use the listed places
 * or a range of latitudes in the same hemisphere. Omit place names, longitude and time correction for a latitude
 * range.
 */
export function plateSides(astrolabe: Astrolabe): Astrolabe[] {
  if (astrolabe.plateMode === 'one') return [astrolabe];
  const sideAt = (location: Location): Astrolabe => astrolabe.withSettings({ location });
  if (astrolabe.plateSetBy === 'places') return [astrolabe.location, ...astrolabe.platePlaces].map(sideAt);
  const { plateLatitudeFrom: from, plateLatitudeTo: to, plateLatitudeStep: step } = astrolabe;
  const sides: Astrolabe[] = [];
  for (let latitude = Math.min(from, to); latitude <= Math.max(from, to); latitude += step) {
    const side = sideAt(new Location('', latitude, 0, 0, astrolabe.location.latHemisphere ?? 'N', 0, 0, 0, 'E'));
    side.showLongitude = false;
    side.showTimeCorrection = false;
    sides.push(side);
  }
  return sides;
}
