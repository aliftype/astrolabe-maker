/**
 * The Astrolabe Generator is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Generator is distributed in the hope that it will be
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

import { abjad, abjadOnLimb, abjadOnScale, type LimbNumberForm } from '../abjad.ts';
import { Astrolabe, type DegreeScaleType } from '../astrolabe.ts';
import { elongate, insertKashida } from '../kashida.ts';
import { InterSect } from '../math/inter-sect.ts';
import { ThreePointCenter } from '../math/three-point-center.ts';
import { getTimeCorrection, longestDay, timeCorrection, toDegrees, toRadians } from '../math/astro-math.ts';
import { FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/**
 * computes the circles for the tropics and equator
 * given the diameter of the plate
 *
 * @param myAstrolabe the astrolabe object
 */
function computeTropics(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // draws the circles for the tropics and equator
  // ================ Draw Tropics =================
  ctx.arc(0, 0, myAstrolabe.capricornRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.equatorRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.cancerRadius, 0, 2 * Math.PI);
  ctx.stroke();
  // ================ End Tropics =================
}

/**
 * Put the city first (Oxford 55331, Sarma C031). When showing longitude, put the latitude and longest day on one row.
 * Otherwise put the two values under their labels on opposite sides of the meridian, as on Oxford 37148. Each cell
 * starts with words, possibly empty, and alternates words and numbers.
 */
export function detailedPlateInscription(myAstrolabe: Astrolabe): string[][][] {
  const { locationName, latDegrees, latMinutes, latHemisphere, latitude } = myAstrolabe.location;
  const { lonDegrees, lonMinutes, lonSeconds, lonHemisphere } = myAstrolabe.location;
  const formatSexagesimal = (whole: number, minutes: number) =>
    [whole ? abjad(whole) : '', minutes ? abjad(minutes) : ''].filter(Boolean).join(' ');
  // The plate uses a fixed obliquity of 23.44° for both tropics.
  const minutes = Math.round(longestDay(latitude, 23.44) * 60);
  const latitudeValue = formatSexagesimal(latDegrees, latMinutes);
  const south = latHemisphere === 'S' ? ['جنوبي'] : [];
  const hours = formatSexagesimal(Math.floor(minutes / 60), minutes % 60);
  const rows = myAstrolabe.showLongitude
    ? [
        [['عرض', latitudeValue, [...south, 'ساعاته'].join(' '), hours]],
        [['طول', formatSexagesimal(lonDegrees, lonMinutes), lonHemisphere === 'W' ? 'غربي' : 'شرقي']],
      ]
    : [
        [['عرض'], ['ساعاته']],
        [
          ['', latitudeValue, ...south],
          ['', hours],
        ],
      ];
  // Use the part of the place name before the country separator.
  const city = locationName.split(/[،,]/)[0].trim();
  if (city.length > 0) rows.unshift([[`مدينة ${city}`]]);
  if (myAstrolabe.showTimeCorrection) {
    const correction = timeCorrection(lonDegrees, lonMinutes, lonSeconds, lonHemisphere);
    const correctionMinutes = Math.trunc(Math.abs(correction));
    const correctionSeconds = Math.trunc((Math.abs(correction) - correctionMinutes) * 60);
    // Choose the unit's grammatical form to agree with the number.
    const plurals = new Intl.PluralRules('ar');
    const minuteWords = { zero: 'دقيقة', one: 'دقيقة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' };
    const secondWords = { zero: 'ثانية', one: 'ثانية', two: 'ثانيتان', few: 'ثوان', many: 'ثانية', other: 'ثانية' };
    const words: string[] = [];
    if (correctionMinutes) words.push(abjad(correctionMinutes), minuteWords[plurals.select(correctionMinutes)]);
    if (correctionSeconds) words.push(abjad(correctionSeconds), secondWords[plurals.select(correctionSeconds)]);
    if (words.length) {
      if (correction < 0) words[0] = '−' + words[0];
      rows.push([['تصحيح الوقت']], [['', ...words]]);
    }
  }
  return rows;
}

/**
 * places the location name, latitude, longitude and time correction labels on the plate
 *
 * @param myAstrolabe The astrolabe object
 */
function labelSimplePlate(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  const latDegrees = myAstrolabe.location.latDegrees;

  const latMinutes = myAstrolabe.location.latMinutes;
  const degreeString = latDegrees + '° '; //260 is degree symbol
  let minuteString: string;
  if (latMinutes < 10) {
    minuteString = '0' + latMinutes + '′';
  } else {
    minuteString = latMinutes + '′';
  }

  let label = degreeString + minuteString;
  if (myAstrolabe.location.latHemisphere === 'S') {
    label = ' ' + label + 'S';
  }

  const y = -((myAstrolabe.capricornRadius + myAstrolabe.equatorRadius) / 2.0);
  const { locationName, lonDegrees, lonMinutes, lonSeconds, lonHemisphere } = myAstrolabe.location;

  // ================ Draw Front Labels =================
  // Label latitude of plate
  ctx.font = `${FONT_SIZES.large}px serif`;
  SVGToolKit.centerText(ctx, myAstrolabe.scaleDigits(label), 0, -y);
  // Put the place name above the latitude and the longitude and time correction below it.
  ctx.font = `${FONT_SIZES.medium}px serif`;
  if (locationName.length > 0) {
    SVGToolKit.centerText(ctx, myAstrolabe.scaleDigits(locationName), 0, -y - 14);
  }
  let baseline = -y;
  if (myAstrolabe.showLongitude) {
    baseline += 10;
    SVGToolKit.centerText(
      ctx,
      myAstrolabe.scaleDigits(`Longitude: ${lonDegrees}° ${lonMinutes}′${lonHemisphere}`),
      0,
      baseline,
    );
  }
  if (myAstrolabe.showTimeCorrection) {
    baseline += 10;
    SVGToolKit.centerText(
      ctx,
      myAstrolabe.scaleDigits(getTimeCorrection(lonDegrees, lonMinutes, lonSeconds, lonHemisphere)),
      0,
      baseline,
    );
  }
  // ================ End Front Labels =================
}

type MeridianGap = { top: number; bottom: number };

/** Break the meridian where it crosses a label. */
function leaveMeridianGap(ctx: GraphicsContext, gaps: MeridianGap[], label: string, baseline: number): void {
  const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(label);
  gaps.push({ top: baseline - ascent - 0.5, bottom: baseline + descent + 0.5 });
}

function numberAlmucantar(
  ctx: GraphicsContext,
  myAstrolabe: Astrolabe,
  gaps: MeridianGap[],
  label: string,
  baseline: number,
  width?: number,
): void {
  if (myAstrolabe.almucantarNumbers === 'both-sides') {
    const x = (width ?? inkWidth(ctx, label)) / 2 + 1;
    SVGToolKit.centerText(ctx, label, -x, baseline);
    SVGToolKit.centerText(ctx, label, x, baseline);
  } else {
    leaveMeridianGap(ctx, gaps, label, baseline);
    SVGToolKit.centerText(ctx, label, 0, baseline);
  }
}

function computeAlmucantars(ctx: GraphicsContext, myAstrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const interval = myAstrolabe.almucanterInterval;
  let altitude = 0;
  let radius: number;
  let center: number;
  let label = '';

  if (myAstrolabe.location.latDegrees === 0) {
    altitude = interval; // fixes issue with equator
  }
  // ================ Draw Almucantars =================
  while (altitude <= 85) {
    //stop at 85 deg
    ctx.beginPath();

    //Compute center
    center =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(altitude))));
    //compute radius
    radius =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(altitude)) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(altitude))));

    if (
      (interval === 1 || interval === 2) &&
      (altitude === 10 || altitude === 30 || altitude === 50 || altitude === 70)
    ) {
      // if interval is every 1 or 2 degrees mark every tenth with heavier lines
      ctx.lineWidth = 0.4;
    } else if (altitude === 0 || altitude === 20 || altitude === 40 || altitude === 60 || altitude === 80) {
      // if interval is every 5 or 10 mark every 20 deg with heavier lines
      ctx.lineWidth = 0.4;
    } else {
      ctx.lineWidth = 0.1;
    }
    ctx.arc(0, -center, radius, 0, 2 * Math.PI);
    ctx.stroke();
    if (myAstrolabe.plateLabels === 'simple' && (altitude === 20 || altitude === 40 || altitude === 60)) {
      if (altitude === 20) {
        if (myAstrolabe.location.latitude < 0) {
          label = myAstrolabe.scaleDigits('−2 0 ');
        } else {
          label = myAstrolabe.scaleDigits('2 0');
        }
      }
      if (altitude === 40) {
        if (myAstrolabe.location.latitude < 0) {
          label = myAstrolabe.scaleDigits('−4 0 ');
        } else {
          label = myAstrolabe.scaleDigits('4 0');
        }
      }
      if (altitude === 60) {
        if (myAstrolabe.location.latitude < 0) {
          label = myAstrolabe.scaleDigits('−6 0 ');
        } else {
          label = myAstrolabe.scaleDigits('6 0');
        }
      }
      //mark altitude
      // Label Almucantar
      ctx.font = `${FONT_SIZES.small}px serif`;
      if (myAstrolabe.almucantarNumbers === 'both-sides') {
        const number = label.replace(' ', '').trim();
        numberAlmucantar(ctx, myAstrolabe, gaps, number, -(center + radius + 1));
        numberAlmucantar(ctx, myAstrolabe, gaps, number, -(center - radius + 1));
      } else {
        SVGToolKit.centerText(ctx, label, 0, -(center + radius + 1));
        SVGToolKit.centerText(ctx, label, 0, -(center - radius + 1));
      }
    }
    altitude = altitude + interval;
  }

  // Twilight line
  if (myAstrolabe.showTwilightLines) {
    ctx.save();
    // Limit twilight lines to the region the Sun can reach between the tropics.
    ctx.beginPath();
    ctx.arc(0, 0, myAstrolabe.capricornRadius, 0, 2 * Math.PI);
    ctx.moveTo(myAstrolabe.cancerRadius, 0);
    ctx.arc(0, 0, myAstrolabe.cancerRadius, 0, 2 * Math.PI);
    ctx.clip('evenodd');
    ctx.beginPath();
    ctx.setLineDash([4, 4]); // set dashed line

    if (myAstrolabe.showAllTwilightLines) {
      for (let count = 1; count <= 3; count++) {
        drawTwilightLine(ctx, myAstrolabe, -6 * count);
      }
    } else {
      // compute and draw just the 18 degree twilight line
      drawTwilightLine(ctx, myAstrolabe, -18);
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
function drawTwilightLine(ctx: GraphicsContext, myAstrolabe: Astrolabe, altitude: number): void {
  const latitude = Math.abs(myAstrolabe.location.latitude);
  const denominator = Math.sin(toRadians(latitude)) + Math.sin(toRadians(altitude));
  //Compute center
  const center = myAstrolabe.equatorRadius * (Math.cos(toRadians(latitude)) / denominator);
  //compute radius
  const radius = myAstrolabe.equatorRadius * (Math.cos(toRadians(altitude)) / denominator);
  if (Math.abs(radius) < 1e6) {
    ctx.beginPath();
    ctx.arc(0, -center, Math.abs(radius), 0, 2 * Math.PI);
  } else {
    const y = -myAstrolabe.equatorRadius * Math.tan(toRadians((latitude - altitude) / 2));
    ctx.beginPath();
    ctx.moveTo(-myAstrolabe.capricornRadius, -y);
    ctx.lineTo(myAstrolabe.capricornRadius, -y);
  }
  ctx.stroke();
}

/**
 * Computes the horizon plate
 *
 * @param myAstrolabe the astrolabe object
 */
function computeHorizonPlate(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  let latitude = 10;
  const interval = 5;
  let radius: number;
  let center: number;
  let label = '';

  // ================ Draw Horizons =================
  while (latitude <= 70) {
    //10 to 70
    ctx.beginPath();
    //Compute center
    center =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(latitude)) / (Math.sin(toRadians(latitude)) + Math.sin(toRadians(0))));
    //compute radius
    radius =
      myAstrolabe.equatorRadius * (Math.cos(toRadians(0)) / (Math.sin(toRadians(latitude)) + Math.sin(toRadians(0))));
    //draw
    ctx.arc(0, -center, radius, 0, 2 * Math.PI);
    ctx.stroke();
    if (latitude === 20 || latitude === 40 || latitude === 60) {
      if (latitude === 20) {
        label = myAstrolabe.scaleDigits('2 0');
      }
      if (latitude === 40) {
        label = myAstrolabe.scaleDigits('4 0');
      }
      if (latitude === 60) {
        label = myAstrolabe.scaleDigits('6 0');
      }
      //mark altitude
      // Label Almucantar
      ctx.save();
      const arabicFont = fonts.get('arabic')!;
      if (myAstrolabe.inscriptionLanguage === 'arabic') {
        // Use number features for the abjad labels.
        ctx.setFont(arabicFont.forNumbers());
        ctx.font = `${FONT_SIZES.small}px arabic`;
        ctx.direction = 'rtl';
        ctx.lang = 'ar';
        label = abjad(latitude);
      } else {
        ctx.font = `${FONT_SIZES.small}px serif`;
      }
      SVGToolKit.centerText(ctx, label, 0, -(center - radius - 2));
      ctx.setFont(arabicFont);
      ctx.restore();
    }
    latitude = latitude + interval;
  }

  // ================ End Horizons =================
}

/**
 * Computes the unequal hour lines
 *
 * @param myAstrolabe the astrolabe object
 */
function computeUnequalHours(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // ================ Draw Unequal Hours =================

  if (Math.abs(myAstrolabe.location.latitude) > 60.0) {
    // unequal hours do not draw properly above about 60 degrees
    return;
  } else if (Math.abs(myAstrolabe.location.latitude) < 0.5) {
    // at the equator the unequal hour lines are not arcs, but radial lines
    // Below a half degree latitude they don't draw properly, so substitute radial lines
    for (let i = 1; i < 12; i++) {
      ctx.rotate(toRadians(15));
      ctx.beginPath();
      ctx.moveTo(myAstrolabe.capricornRadius, 0);
      ctx.lineTo(myAstrolabe.cancerRadius, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(-165));
  } else {
    let temp = Math.tan(toRadians(Math.abs(myAstrolabe.location.latitude))) * Math.tan(toRadians(23.44));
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
        (Math.pow(myAstrolabe.equatorRadius, 2) - Math.pow(myAstrolabe.cancerRadius, 2)) /
        (2 * myAstrolabe.cancerRadius * Math.sin(toRadians(15 * i - cI * i)));
      radius = Math.sqrt(Math.pow(myAstrolabe.equatorRadius, 2) + Math.pow(x, 2));
      centerX = x * Math.cos(toRadians(15.0 * i));
      centerY = x * Math.sin(toRadians(15.0 * i));
      //compute clipping
      const myInterSect = new InterSect(centerX, centerY, radius, 0, 0, myAstrolabe.cancerRadius);
      const myInterSect2 = new InterSect(-centerX, centerY, radius, 0, 0, myAstrolabe.cancerRadius);
      ctx.beginPath();
      ctx.arc(centerX, -centerY, radius, toRadians(-myInterSect.getAngle2()), -2 * Math.PI, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-centerX, -centerY, radius, toRadians(-90), toRadians(-myInterSect2.getAngle1()), true);
      ctx.stroke();
    }
  }
  // ================ End Unequal Hours =================
}

/**
 * Computes the azimuth lines
 *
 * @param myAstrolabe the astrolabe object
 */
function computeAzimuthLines(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // todo problem with azimuth intervals less than 5 at less the 1 degree

  //Compute Azimuths
  // ================ Draw Azimuth Lines =================
  if (Math.abs(myAstrolabe.location.latitude) === 90.0) {
    // at 90 degrees latitude the azimuths are not circles but radial lines
    // Horizon circle will be at the equator line
    for (let i = 0; i < 180; i = i + myAstrolabe.azimuthInterval) {
      ctx.beginPath();
      ctx.moveTo(-myAstrolabe.equatorRadius, 0);
      ctx.lineTo(myAstrolabe.equatorRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-myAstrolabe.azimuthInterval));
    }
  } else {
    // draw circles for azimuths
    const azLine = myAstrolabe.equatorRadius / Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude)));
    const centerY = -(
      azLine -
      myAstrolabe.equatorRadius * Math.tan(toRadians((90 - Math.abs(myAstrolabe.location.latitude)) / 2.0))
    );
    let centerX: number;
    let radius: number;

    //Compute center of Horizon Circle
    const hCenter =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));
    //Compute radius of Horizon Circle
    const hRadius =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(0)) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));

    // Azimuths of -90° and 90° lie on the meridian, which is drawn separately.
    let azimuth = -90 + myAstrolabe.azimuthInterval;

    while (azimuth <= 89) {
      //Compute center
      centerX = azLine * Math.tan(toRadians(azimuth));
      //compute radius
      radius = azLine / Math.cos(toRadians(azimuth));

      // mark 0, 45 and 90 with heavier lines
      if (azimuth === 0 || azimuth === 45 || azimuth === -45) {
        ctx.lineWidth = 0.4;
      } else {
        ctx.lineWidth = 0.1;
      }

      if (Math.abs(myAstrolabe.location.latitude) === 0.0) {
        // there is no horizon circle at 0 degrees, so intersecting will not work
        // use hardcoded 0-180 instead
        ctx.beginPath();
        ctx.arc(centerX, -centerY, radius, 0, toRadians(-180), true);
        ctx.stroke();
      } else {
        //compute intersection with horizon circle
        const myInterSect = new InterSect(centerX, centerY, radius, 0, hCenter, hRadius);
        ctx.beginPath();
        ctx.arc(
          centerX,
          -centerY,
          radius,
          toRadians(-myInterSect.getAngle1()),
          toRadians(-myInterSect.getAngle2()),
          true,
        );
        ctx.stroke();
      }
      azimuth = azimuth + myAstrolabe.azimuthInterval;
    }
  }
  // ================ End Azimuth Lines =================
}

/**
 * Overwrites the zenith with a 10 deg circle and places an X at zenith
 *
 * @param myAstrolabe the astrolabe object
 */
function clearZenith(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  const zenithCenter =
    myAstrolabe.equatorRadius *
    (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
      (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(80))));
  const zenithRadius =
    myAstrolabe.equatorRadius *
    (Math.cos(toRadians(80)) /
      (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(80))));

  //draw over zenith
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -zenithCenter, zenithRadius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, -zenithCenter, zenithRadius, 0, 2 * Math.PI);
  ctx.stroke();

  if (Math.abs(myAstrolabe.location.latitude) < 90.0) {
    // at 90 degrees the zenith is the center of the plate, so no mark is necessary
    //reprint 0 azimuth line
    ctx.lineWidth = 0.4;
    //Compute center of Horizon Circle
    const hCenter =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));
    //Compute radius of Horizon Circle
    const hRadius =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(0)) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));

    const azLine = myAstrolabe.equatorRadius / Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude)));
    const centerY = -(
      azLine -
      myAstrolabe.equatorRadius * Math.tan(toRadians((90 - Math.abs(myAstrolabe.location.latitude)) / 2.0))
    );
    const centerX = azLine * Math.tan(toRadians(0));
    const radius = azLine / Math.cos(toRadians(0));

    if (Math.abs(myAstrolabe.location.latitude) === 0.0) {
      // there is no horizon circle at 0 degrees, so intersecting will not work
      // use hardcoded 0-180 instead
      ctx.beginPath();
      ctx.arc(centerX, -centerY, radius, 0, toRadians(-180), true);
      ctx.stroke();
    } else {
      //compute intersection with horizon circle
      const myInterSect = new InterSect(centerX, centerY, radius, 0, hCenter, hRadius);
      ctx.beginPath();
      ctx.arc(
        centerX,
        -centerY,
        radius,
        toRadians(-myInterSect.getAngle1()),
        toRadians(-myInterSect.getAngle2()),
        true,
      );
      ctx.stroke();
    }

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
 * Centre the inscription on the meridian below the horizon's north point (Oxford 47632, 52473 and 55331).
 *
 * Curve المشرق and المغرب below the horizon on the left and right, following al-Bīrūnī, Oxford 47632 and al-Sahlī's
 * Madrid astrolabe. Count azimuths from zero at east and west as al-Khwārizmī does. Mark the zenith ص (Sibṭ
 * al-Māridīnī) and number seasonal hours west to east (al-Ṣūfī).
 *
 * Fit خط الزوال west of the meridian between the equator and the tropic of Capricorn (Oxford 52473 and 55331). Leave
 * 3 units at either end. Apply separate OpenType features to words and numbers.
 */
function labelDetailedPlate(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe, gaps: MeridianGap[]): void {
  const latitude = toRadians(Math.abs(myAstrolabe.location.latitude));
  const { cancerRadius, equatorRadius, capricornRadius } = myAstrolabe;
  const arabicFont = fonts.get('arabic')!;
  const numberFont = arabicFont.forNumbers();
  ctx.save();
  ctx.direction = 'rtl';
  ctx.lang = 'ar';
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  // Balance a single cell at a word boundary (Oxford 47632) or centre two cells on opposite sides of the meridian
  // (Oxford 37148). Leave 3 units of clearance above the unmarked ink and inside the tropic of Cancer. Fit at up to
  // size 12 with 1.25 em line spacing.
  const northPoint = equatorRadius * Math.tan(latitude / 2);
  ctx.font = `${FONT_SIZES.large}px arabic`;
  const space = ctx.measureText(' ').width;
  // Measure each word at size 12, keeping numbers intact. Ignore marks when measuring ascent.
  const rows = detailedPlateInscription(myAstrolabe).map((cells) =>
    cells.map((runs) =>
      runs.flatMap((run, i) => {
        const face = i % 2 ? numberFont : arabicFont;
        ctx.setFont(face);
        return (i % 2 ? [run] : run.split(' '))
          .filter((text) => text.length > 0)
          .map((text) => {
            const { width, actualBoundingBoxDescent: descent } = ctx.measureText(text);
            return { text, face, width, ascent: face.inkBoxWithoutMarks(text, FONT_SIZES.large).top, descent };
          });
      }),
    ),
  );
  type Word = (typeof rows)[number][number][number];
  const wordsWidth = (words: Word[]) => words.reduce((sum, { width }) => sum + width + space, -space);
  const firstAscent = Math.max(...rows[0].flat().map(({ ascent }) => ascent));
  const rowDescents = rows.map((cells) => Math.max(...cells.flat().map(({ descent }) => descent)));
  // Each side of the meridian is as wide as its widest cell in the rows of two cells.
  const sideWidths = [0, 1].map((side) =>
    Math.max(0, ...rows.filter((cells) => cells.length === 2).map((cells) => wordsWidth(cells[side]))),
  );
  /** Choose the word boundary that best balances the two columns. */
  const rightWordCount = (words: Word[]) => {
    const imbalance = (count: number) => Math.abs(wordsWidth(words.slice(0, count)) - wordsWidth(words.slice(count)));
    let count = 1;
    for (let next = 2; next < words.length; next++) if (imbalance(next) < imbalance(count)) count = next;
    return count;
  };
  /** Measure each half-row at the selected scale and record its right edge. */
  const rowParts = (cells: Word[][], scale: number) => {
    if (cells.length === 2) {
      return cells.map((words, side) => ({
        words,
        right: (side ? -1 : 1) * ((scale * sideWidths[side]) / 2 + 3) + (scale * wordsWidth(words)) / 2,
      }));
    }
    const count = rightWordCount(cells[0]);
    const [right, left] = [cells[0].slice(0, count), cells[0].slice(count)];
    return [
      { words: right, right: 3 + scale * wordsWidth(right) },
      { words: left, right: -3 },
    ].filter(({ words }) => words.length > 0);
  };
  /** Returns the baseline of each row at the given size. */
  const baselines = (size: number) =>
    rows.map((_, row) => northPoint + 3 + (size / FONT_SIZES.large) * firstAscent + 1.25 * size * row);
  const fits = (size: number) =>
    baselines(size).every((baseline, row) =>
      rowParts(rows[row], size / FONT_SIZES.large).every(
        ({ words, right }) =>
          Math.hypot(
            Math.max(Math.abs(right), Math.abs(right - (size / FONT_SIZES.large) * wordsWidth(words))),
            baseline + (size / FONT_SIZES.large) * rowDescents[row],
          ) <=
          cancerRadius - 3,
      ),
    );
  const size =
    SVGToolKit.LABEL_SIZES.find((labelSize) => labelSize <= FONT_SIZES.large && fits(labelSize)) ??
    SVGToolKit.LABEL_SIZES.at(-1)!;
  const scale = size / FONT_SIZES.large;
  ctx.font = `${size}px arabic`;
  baselines(size).forEach((baseline, row) => {
    for (const { words, right } of rowParts(rows[row], scale)) {
      // Start each half-row at its right edge.
      let x = right;
      for (const { text, face, width } of words) {
        ctx.setFont(face);
        SVGToolKit.rightJustifyText(ctx, text, x, baseline);
        x -= scale * (width + space);
      }
    }
  });
  ctx.setFont(arabicFont);

  ctx.setFont(numberFont);
  ctx.font = `${FONT_SIZES.medium}px arabic`;
  centerTextOnPoint(ctx, 'ص', 0, -(equatorRadius * Math.cos(latitude)) / (Math.sin(latitude) + 1));
  // Label cells up to 80° (RMG AST0545 and Oxford 51459). At 1° intervals skip alternate labels because the letters
  // on Oxford 37148 would be too small to print. Fit labels up to size 8 and omit those that cannot fit near the
  // zenith (Oxford 37148 and 54193). Centre the ink without marks and keep marks within the cell. Leave 0.5 units of
  // clearance for the unmarked ink.
  /**
   * Returns the y coordinate where an almucantar crosses the meridian above the zenith.
   * Altitude is in degrees.
   */
  const meridianCrossing = (altitude: number) =>
    (-equatorRadius * (Math.cos(latitude) + Math.cos(toRadians(altitude)))) /
    (Math.sin(latitude) + Math.sin(toRadians(altitude)));
  const step = Math.max(2, myAstrolabe.almucanterInterval);
  let maxLabelSize: number = FONT_SIZES.medium;
  for (let altitude = step; altitude <= 80; altitude += step) {
    const bottom = meridianCrossing(altitude) - 0.5;
    const cellTop = meridianCrossing(altitude - step) + 0.5;
    const top = Math.max(cellTop, 0.5 - capricornRadius);
    const label = abjadOnScale(altitude);
    const inkWithoutMarks = numberFont.inkBoxWithoutMarks(label, 1);
    const inkMiddle = (inkWithoutMarks.top + inkWithoutMarks.bottom) / 2;
    const ink = numberFont.inkBox(label, 1);
    const fittedSize = Math.min(
      (bottom - top) / (inkWithoutMarks.top - inkWithoutMarks.bottom),
      (bottom - top + 1) / (2 * Math.max(ink.top - inkMiddle, inkMiddle - ink.bottom)),
    );
    if (fittedSize < SVGToolKit.LABEL_SIZES.at(-1)!) continue;
    const size = SVGToolKit.labelSizeAtMost(Math.min(maxLabelSize, fittedSize));
    // Keep labels from growing toward the zenith. Ignore cells cut by the rim when setting the size limit.
    if (cellTop > -capricornRadius) maxLabelSize = size;
    ctx.font = `${size}px arabic`;
    const width = (inkWithoutMarks.right - inkWithoutMarks.left) * size;
    const baseline = (bottom + top) / 2 + inkMiddle * size;
    numberAlmucantar(ctx, myAstrolabe, gaps, label, baseline, width);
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
  ctx.setFont(arabicFont);
  ctx.font = `${FONT_SIZES.large}px arabic`;
  const horizonCenter = equatorRadius / Math.tan(latitude);
  const horizonRadius = equatorRadius / Math.sin(latitude);
  [insertKashida('المشرق'), insertKashida('المغرب')].forEach((text, i) => {
    const side = i ? 1 : -1;
    const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(text);
    if (latitude === 0) {
      ctx.setFont(elongate(arabicFont, text, FONT_SIZES.large, capricornRadius - equatorRadius - 9));
      SVGToolKit.centerText(ctx, text, (side * (capricornRadius + equatorRadius + 3)) / 2, 2 + ascent);
      ctx.setFont(arabicFont);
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
      const face = elongate(arabicFont, text, FONT_SIZES.large, radius * Math.abs(rimAngle - startAngle));
      ctx.save();
      ctx.translate(0, -horizonCenter);
      SVGToolKit.fillBentText(ctx, face, FONT_SIZES.large, text, (startAngle + rimAngle) / 2, radius, -1);
      ctx.restore();
    }
  });

  ctx.setFont(numberFont);
  // At the poles, the azimuth circles are the plate's radii, and the horizon has no east and west points.
  if (myAstrolabe.showAzimuthLines && latitude < Math.PI / 2) {
    const interval = myAstrolabe.azimuthInterval;
    // Distance from the plate's centre to the horizon point at an azimuth, counted from the east point toward north.
    const radiusAt = (azimuth: number) =>
      equatorRadius * Math.tan((Math.PI / 2 - Math.asin(Math.sin(toRadians(azimuth)) * Math.cos(latitude))) / 2);
    ctx.font = `${FONT_SIZES.medium}px arabic`;
    for (let value = interval; value <= 90; value += interval) {
      // Label the cells north of the east and west points, and south of them up to the rim.
      for (const direction of [1, -1]) {
        const near = radiusAt(direction * (value - interval));
        const far = radiusAt(direction * value);
        const label = abjadOnScale(value);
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
  if (myAstrolabe.showUnequalHoursLines && Math.abs(myAstrolabe.location.latitude) <= 60) {
    const cancerSemiArc = Math.acos(Math.tan(latitude) * Math.tan(toRadians(23.44)));
    const pointOnCircle = (radius: number, angle: number) => ({
      x: radius * Math.sin(angle),
      y: -radius * Math.cos(angle),
    });
    ctx.font = `${FONT_SIZES.large}px arabic`;
    const hours = Array.from({ length: 12 }, (_, i) => abjad(i + 1));
    const inkMiddle = SVGToolKit.inkMiddleWithoutMarks(numberFont, hours, FONT_SIZES.large);
    for (let hour = 1; hour <= 12; hour++) {
      const cancerPoint = pointOnCircle(
        myAstrolabe.cancerRadius,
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
  ctx.setFont(arabicFont);

  const meridianTop = equatorRadius + 3;
  const meridianBottom = capricornRadius - 3;
  const meridianName = insertKashida('خط الزوال');
  const meridianFace = elongate(arabicFont, meridianName, FONT_SIZES.large, meridianBottom - meridianTop);
  const { left, right } = meridianFace.inkBox(meridianName, FONT_SIZES.large);
  if (right - left <= meridianBottom - meridianTop) {
    ctx.setFont(meridianFace);
    ctx.font = `${FONT_SIZES.large}px arabic`;
    ctx.save();
    ctx.translate(1 + ctx.measureText(meridianName).actualBoundingBoxDescent, (meridianTop + meridianBottom) / 2);
    ctx.rotate(Math.PI / 2);
    SVGToolKit.centerText(ctx, meridianName, 0, 0);
    ctx.restore();
    ctx.setFont(arabicFont);
  }
  ctx.restore();
}

/**
 * Draws the plate and its lines
 */
function buildPlate(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  const gaps: MeridianGap[] = [];
  // ==================== Build Plate ====================
  if (myAstrolabe.frontPrintOption === 'climate-only') {
    // if the plate alone is being drawn, draw line for edge (inner rim of limb)
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.arc(0, 0, myAstrolabe.innerLimbRadius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  // Set Clipping
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.capricornRadius, 0, 2 * Math.PI);
  ctx.clip();

  // Find center of page and mark it
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();

  // draw The Tropics
  ctx.beginPath();
  computeTropics(ctx, myAstrolabe);

  if (myAstrolabe.showHorizonPlate) {
    // if we want the horizon plate
    ctx.beginPath();
    computeHorizonPlate(ctx, fonts, myAstrolabe);
  } else {
    // otherwise...
    // Label the Plate
    ctx.beginPath();
    if (myAstrolabe.plateLabels === 'simple') labelSimplePlate(ctx, myAstrolabe);

    // draw The Almucantars
    ctx.beginPath();
    computeAlmucantars(ctx, myAstrolabe, gaps);

    if (myAstrolabe.showUnequalHoursLines) {
      // draw The Unequal Hour Lines
      ctx.beginPath();
      computeUnequalHours(ctx, myAstrolabe);
    }
    if (myAstrolabe.showAzimuthLines) {
      // draw The azimuth Lines
      ctx.beginPath();
      computeAzimuthLines(ctx, myAstrolabe);
    }
    if (myAstrolabe.showHousesofHeavenLines) {
      // draw The azimuth Lines
      ctx.beginPath();
      computeHousesofHeaven(ctx, myAstrolabe);
    }
    // Clear zenith circle
    clearZenith(ctx, myAstrolabe);
    if (myAstrolabe.plateLabels === 'detailed') labelDetailedPlate(ctx, fonts, myAstrolabe, gaps);
  }
  // draw compass points
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-myAstrolabe.capricornRadius, 0);
  ctx.lineTo(myAstrolabe.capricornRadius, 0);
  let y = myAstrolabe.capricornRadius;
  for (const { top, bottom } of gaps.sort((a, b) => b.bottom - a.bottom)) {
    if (bottom < -myAstrolabe.capricornRadius) break;
    if (bottom < y) {
      ctx.moveTo(0, y);
      ctx.lineTo(0, bottom);
    }
    y = Math.min(y, top);
  }
  if (y > -myAstrolabe.capricornRadius) {
    ctx.moveTo(0, y);
    ctx.lineTo(0, -myAstrolabe.capricornRadius);
  }
  ctx.stroke();
  ctx.lineWidth = 0.1;

  // ==================== End Build Plate ====================
}

/**
 * Draws the limb of the Astrolabe and labels it
 */
function drawLimbScale(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  let count: number;
  let rotationIncrement: number;

  if (myAstrolabe.degreeScaleType !== 'none') {
    // If the scale is in degrees, not minutes
    if (myAstrolabe.hourMarkings === 'alphabet' || myAstrolabe.hourMarkings === 'none') {
      // Symbol markings
      // show the front degree scale
      ctx.beginPath();
      ctx.arc(0, 0, myAstrolabe.materRadius - 4, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, myAstrolabe.innerLimbRadius + 10, 0, 2 * Math.PI);
      ctx.stroke();
      rotationIncrement = 1.0;
      // create degree marks
      for (count = 1; count <= 360; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius + 5, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius + 10, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-rotationIncrement));
      }
      // create 5 degree marks
      for (count = 1; count <= 72; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius + 10, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-5 * rotationIncrement));
      }
    } else {
      // anything else
      // show the front degree scale
      ctx.beginPath();
      ctx.arc(0, 0, myAstrolabe.innerLimbRadius + 20, 0, 2 * Math.PI);
      ctx.stroke();
      rotationIncrement = 1.0;
      // create degree marks
      for (count = 1; count <= 360; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius + 15, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius + 20, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-rotationIncrement));
      }
      // create 10 degree marks
      for (count = 1; count <= 36; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius + 20, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-10 * rotationIncrement));
      }
      // create 5 degree marks
      ctx.rotate(toRadians(-5));
      for (count = 1; count <= 36; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius + 10, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius + 20, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-10 * rotationIncrement));
      }
      ctx.rotate(toRadians(5));
      // create hour marks 15 degree
      for (count = 1; count <= 24; count++) {
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.innerLimbRadius + 20, 0);
        ctx.lineTo(myAstrolabe.innerLimbRadius + 25, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-15 * rotationIncrement));
      }
    }
  } else {
    // Scale is in minutes not degrees
    ctx.beginPath();
    ctx.arc(0, 0, myAstrolabe.innerLimbRadius + 5, 0, 2 * Math.PI);
    ctx.stroke();
    // create 5 minute marks
    rotationIncrement = 360 / 1440; //degrees per minute
    for (count = 1; count <= 288; count++) {
      ctx.beginPath();
      ctx.moveTo(myAstrolabe.innerLimbRadius + 5, 0);
      ctx.lineTo(myAstrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-5 * rotationIncrement));
    }
    // create 15 minute marks
    for (count = 1; count <= 96; count++) {
      ctx.beginPath();
      ctx.moveTo(myAstrolabe.innerLimbRadius + 10, 0);
      ctx.lineTo(myAstrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-15 * rotationIncrement));
    }
    // create hour marks
    for (count = 1; count <= 24; count++) {
      ctx.beginPath();
      ctx.moveTo(myAstrolabe.innerLimbRadius + 15, 0);
      ctx.lineTo(myAstrolabe.innerLimbRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-60 * rotationIncrement));
    }
  }
}

/**
 * Labels the limb of the Astrolabe
 */
function labelLimbScale(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  let count: number;
  let radiusOffset: number;
  let fontSizeText: number;
  let hourArray: readonly string[];

  // check for degree scale
  if (myAstrolabe.degreeScaleType !== 'none') {
    //There is a Degree scale
    radiusOffset = 8;
    fontSizeText = FONT_SIZES.medium;
  } else {
    // no degree scale
    radiusOffset = 18;
    fontSizeText = FONT_SIZES.large;
  }

  //Mark Hours
  if (myAstrolabe.hourMarkings === 'roman') {
    //Roman
    // check for southern hemisphere
    if (myAstrolabe.location.latHemisphere === 'S') {
      hourArray = Astrolabe.S_ROMANHOURS;
    } else {
      hourArray = Astrolabe.ROMANHOURS;
    }

    ctx.font = `${fontSizeText}px serif`;
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        10,
        -(-90 + count * 15),
        myAstrolabe.materRadius - radiusOffset,
      );
    }
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        10,
        -(-270 + count * 15),
        myAstrolabe.materRadius - radiusOffset,
      );
    }
  } else if (myAstrolabe.hourMarkings === 'digits') {
    const hours = myAstrolabe.location.latHemisphere === 'S' ? Astrolabe.S_DIGITHOURS : Astrolabe.DIGITHOURS;
    hourArray = hours.map((hour) => myAstrolabe.scaleDigits(hour));

    // mark hours
    ctx.font = `${fontSizeText}px serif`;
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        10,
        -(-90 + count * 15),
        myAstrolabe.materRadius - radiusOffset,
      );
    }
    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        hourArray[count],
        10,
        -(-270 + count * 15),
        myAstrolabe.materRadius - radiusOffset,
      );
    }
  } else if (myAstrolabe.hourMarkings === 'alphabet') {
    //symbol
    ctx.font = `${FONT_SIZES.large}px serif`;
    // draw cross at noon
    SVGToolKit.cross(ctx, 0, -(myAstrolabe.materRadius - 14));
    for (count = 0; count < 23; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.SYMBOLLETTERS[count],
        10,
        -90 + (count + 1) * 15,
        myAstrolabe.materRadius - 18,
      );
    }
    ctx.rotate(toRadians(-7.5));
    for (count = 0; count <= 23; count++) {
      SVGToolKit.diamond(ctx, myAstrolabe.materRadius - 14, 0);
      ctx.rotate(toRadians(-15));
    }
    ctx.rotate(toRadians(7.5));
  }

  // Label the degree scale, if any
  let labelRadius: number;
  let fontSize: number;

  if (myAstrolabe.hourMarkings !== 'none') {
    //if there is a visible Hour Scale
    labelRadius = myAstrolabe.innerLimbRadius + 5;
    fontSize = FONT_SIZES.medium;
    ctx.font = `${fontSize}px serif`;
  } else {
    labelRadius = myAstrolabe.materRadius - 18;
    fontSize = FONT_SIZES.large;
    ctx.font = `${fontSize}px serif`;
  }

  const abjadForm = ABJAD_FORMS[myAstrolabe.degreeScaleType];
  if (myAstrolabe.degreeScaleType === 'none') return;
  if (myAstrolabe.limbNumbering === 5) {
    labelLimbCells(ctx, fonts, myAstrolabe, abjadForm);
  } else if (myAstrolabe.degreeScaleType === '0-90') {
    //0-90
    //Mark degrees
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, myAstrolabe.scaleDigits(count * 10), fontSize, -count * 10, labelRadius);
    }
    for (count = 1; count < 9; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        myAstrolabe.scaleDigits(count * 10),
        fontSize,
        -(180 - count * 10),
        labelRadius,
      );
    }
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, myAstrolabe.scaleDigits(count * 10), fontSize, count * 10, labelRadius);
    }
    for (count = 1; count < 9; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        myAstrolabe.scaleDigits(count * 10),
        fontSize,
        180 - count * 10,
        labelRadius,
      );
    }
    //Mark 00
    SVGToolKit.drawOutsideCircularText(ctx, myAstrolabe.scaleDigits('00'), fontSize, 0, labelRadius);
    SVGToolKit.drawOutsideCircularText(ctx, myAstrolabe.scaleDigits('00'), fontSize, -180, labelRadius);
  } else if (myAstrolabe.degreeScaleType === '0-360' || abjadForm) {
    //0-360
    // draw cross at noon
    for (count = abjadForm ? 1 : 0; count < 36; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        abjadForm ? abjadOnLimb(count * 10, abjadForm) : myAstrolabe.scaleDigits(count * 10),
        fontSize,
        -90 + count * 10,
        labelRadius,
      );
    }
  }
}

/** The form of the numbers on each abjad degree scale. */
const ABJAD_FORMS: Partial<Record<DegreeScaleType, LimbNumberForm>> = {
  abjad: 'full',
  'abjad-without-hundreds': 'without-hundreds',
  'abjad-single-letters': 'single-letters',
};

/**
 * Count clockwise from the throne in 5° steps, with inward-facing labels centred in the preceding cells. Move them
 * inside the ticks when the hour ring occupies the outer band.
 */
function labelLimbCells(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  form: LimbNumberForm | undefined,
): void {
  const { innerLimbRadius, materRadius } = myAstrolabe;
  const hasHourRing = myAstrolabe.hourMarkings !== 'none';
  const [innerRadius, outerRadius] = hasHourRing
    ? [innerLimbRadius, innerLimbRadius + 10]
    : [innerLimbRadius + 10, materRadius - 4];
  const face = fonts.get('arabic')!.forNumbers();
  const labels = Array.from({ length: 72 }, (_, i) =>
    form ? abjadOnLimb(5 * (i + 1), form) : myAstrolabe.scaleDigits(5 * (i + 1)),
  );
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

/**
 * Draws the limb of the Astrolabe and labels it
 *
 * since   0.1
 */
function buildMaterLimb(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  // ==================== Create Mater Limb ====================
  // Draw outer circle
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.materRadius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.materRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, myAstrolabe.innerLimbRadius, 0, 2 * Math.PI);
  ctx.stroke();

  drawLimbScale(ctx, myAstrolabe);
  labelLimbScale(ctx, fonts, myAstrolabe);

  // ==================== End Create Mater Limb ====================
}

/**
 * Draws the Quadratum Nauticum of an astrolabe
 */
function buildNauticum(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  //compute size of box
  const boxRadius = myAstrolabe.capricornRadius;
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

  for (count1 = 0; count1 < 4; count1++) {
    for (count = 0; count <= 9; count++) {
      ctx.beginPath(); // top
      ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
      ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 16));
      ctx.stroke();
      if (count > 0) {
        // mark tens
        ctx.font = `${FONT_SIZES.xSmall}px serif`;
        SVGToolKit.centerText(
          ctx,
          myAstrolabe.scaleDigits(count * 10),
          count * degreeInterval,
          -(currentBoxHalfSide + 8),
        );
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
        ctx.font = `${FONT_SIZES.xSmall}px serif`;
        SVGToolKit.centerText(
          ctx,
          myAstrolabe.scaleDigits(count * 10),
          -(count * degreeInterval),
          -(currentBoxHalfSide + 8),
        );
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

  // Label
  ctx.font = `${FONT_SIZES.xLarge}px serif`;
  SVGToolKit.centerText(ctx, 'SEPTENTRIO', 0, -(boxHalfSide + 10));
  ctx.font = `${FONT_SIZES.xLarge}px serif`;
  SVGToolKit.centerText(ctx, 'MERIDIES', 0, boxHalfSide + 20);
  ctx.rotate(toRadians(-90));
  ctx.font = `${FONT_SIZES.xLarge}px serif`;
  SVGToolKit.centerText(ctx, 'OCCIDENS', 0, -(boxHalfSide + 10));
  ctx.rotate(toRadians(-180));
  ctx.font = `${FONT_SIZES.xLarge}px serif`;
  SVGToolKit.centerText(ctx, 'ORIENS', 0, -(boxHalfSide + 10));
  ctx.rotate(toRadians(-90));
}

/**
 * Draws the houses of heaven of an astrolabe
 *
 * @param myAstrolabe the astrolabe object
 */
function computeHousesofHeaven(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  if (Math.abs(myAstrolabe.location.latitude) > 60.0) {
    //todo remove multiple calls to myAstrolabe.getLocation()
    // Houses do not draw properly above about 60 degrees
    return;
  }

  // ================ Draw Houses of Heaven Lines =================
  ctx.setLineDash([2, 2]); // set dashed line

  if (Math.abs(myAstrolabe.location.latitude) < 1.0) {
    // at the equator the lines are not arcs, but radial lines
    // Below a half degree latitude they don't draw properly, so substitute radial lines
    for (let i = 0; i <= 5; i++) {
      ctx.rotate(toRadians(-30));
      ctx.beginPath();
      ctx.moveTo(-myAstrolabe.capricornRadius, 0);
      ctx.lineTo(myAstrolabe.capricornRadius, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(180));
  } else {
    const northPoint = { x: 0, y: 0 };
    const southPoint = { x: 0, y: 0 };
    const equatorPoint = { x: 0, y: 0 };

    //Compute center of horizon
    const center =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
        Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))));
    //compute radius of horizon
    const radius =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(0)) / Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))));

    // Locate North point
    northPoint.y = center - radius;
    northPoint.x = 0.0;
    // locate South point - Note: where horizon crosses meridian
    southPoint.y = center + radius;
    southPoint.x = 0.0;

    let myCircle: ThreePointCenter;

    for (let i = 0; i <= 2; i++) {
      equatorPoint.x = Math.cos(toRadians(30 * i)) * myAstrolabe.equatorRadius;
      equatorPoint.y = Math.sin(toRadians(30 * i)) * myAstrolabe.equatorRadius;

      myCircle = new ThreePointCenter(northPoint, southPoint, equatorPoint);

      if (myCircle.isCircle) {
        ctx.beginPath();
        ctx.arc(myCircle.center.x, -myCircle.center.y, myCircle.radius, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-myCircle.center.x, -myCircle.center.y, myCircle.radius, 0, 2 * Math.PI);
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
  if (myAstrolabe.location.latHemisphere === 'S') {
    hourArray = Astrolabe.S_ROMAN;
  } else {
    hourArray = Astrolabe.ROMAN;
  }

  for (let i = 0; i <= 11; i++) {
    SVGToolKit.drawOutsideCircularText(
      ctx,
      hourArray[i],
      FONT_SIZES.large,
      -(-165 + i * 30),
      myAstrolabe.equatorRadius - 5,
    );
  }
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ================ End Label Houses of Heaven =================
}

/**
 * Draws the front of an astrolabe
 *
 * @param myAstrolabe the astrolabe object
 * @returns returns the svg code for drawing the front of the astrolabe
 */
export function createFront(fonts: FontSet, myAstrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts);

  // setup

  if (myAstrolabe.showRegistrationMarks) {
    SVGToolKit.registrationMarks(ctx);
  }

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  if (myAstrolabe.showThrone && myAstrolabe.frontPrintOption !== 'climate-only') {
    ctx.save();
    if (myAstrolabe.shapeOption === 'octagonal') {
      SVGToolKit.buildMaterThrone2(ctx, myAstrolabe);
    } else {
      SVGToolKit.buildMaterThrone(ctx, myAstrolabe);
    }
    ctx.restore();
  }
  if (myAstrolabe.frontPrintOption !== 'climate-only') {
    // not just the plate
    if (myAstrolabe.shapeOption === 'octagonal') {
      ctx.save();
      SVGToolKit.buildOctagon(ctx, myAstrolabe);
      ctx.restore();
    }
    ctx.save();
    buildMaterLimb(ctx, fonts, myAstrolabe);
    ctx.restore();
  }

  if (myAstrolabe.frontPrintOption === 'mater-and-nauticum') {
    // if the mater and quad
    ctx.save();
    buildNauticum(ctx, myAstrolabe);
    ctx.restore();
  }
  if (myAstrolabe.frontPrintOption === 'climate-and-mater' || myAstrolabe.frontPrintOption === 'climate-only') {
    // if not just the mater
    ctx.save();
    buildPlate(ctx, fonts, myAstrolabe);
    ctx.restore();
  }

  // mark pivot point
  // Mark pivot
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, 5);
  ctx.stroke();

  return ctx.toSVG();
}
