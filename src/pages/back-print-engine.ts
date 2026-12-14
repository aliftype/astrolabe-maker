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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/BackPrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { type SignaturePlaceholder, formatDigits, inscriptionText, signaturePlaceholders } from '../inscriptions.ts';
import { elongate, insertKashida, stretch, stretchWithin } from '../kashida.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toRadians } from '../math/astro-math.ts';
import { InterSect } from '../math/inter-sect.ts';
import * as ArcsOfTheSigns from './arcs-of-the-signs.ts';
import * as SineGrid from './sine-grid.ts';
import { type FontFaceSet, type FontFamily, fontFor } from '../graphics/font.ts';
import { GraphicsContext, svgPage } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import { type Box, shapeText } from '../graphics/text-layout.ts';
import * as ZodiacSigns from '../graphics/zodiac-signs.ts';

/** The Gregorian calendar's month lengths and total days for the selected epoch year. */
function calendarYear(astrolabe: Astrolabe) {
  const monthDays = [...Astrolabe.MONTHSDAYS];
  if (AstroMath.isLeapYear(astrolabe.epochYear)) monthDays[1] = 29;
  return { monthDays, daysInYear: monthDays.reduce((total, days) => total + days, 0) };
}

/** Calendar geometry shared by the offset ring and the equation-of-time curve. */
function offsetCalendarGeometry(astrolabe: Astrolabe) {
  const calendar = calendarYear(astrolabe);
  const t = AstroMath.getT(astrolabe.epochYear);
  const lineOfApsides = AstroMath.angleOfLineOfApsides(t);
  const outerRadius = astrolabe.backRimInnerRadius - 2;
  //orbital eccentricity for this date
  const eccentricityOfOrbit = 0.01670862 - 0.000042037 * t - 0.0000001236 * (t * t) + 0.00000000004 * (t * t * t);
  const delta = 2 * eccentricityOfOrbit * outerRadius;
  const calendarRadius = outerRadius - delta;
  const meanAnomaly = AstroMath.manom(t);
  const calRotation = meanAnomaly + astrolabe.location.longitude / calendar.daysInYear;
  const increment = 360.0 / calendar.daysInYear;
  return {
    ...calendar,
    lineOfApsides,
    delta,
    calendarRadius,
    calRotation,
    increment,
    angleOfDay(day: number): number {
      // Aim from the pivot at the tick's outer end, allowing for the calendar's offset centre.
      const angle = toRadians(calRotation + day * increment);
      const x = calendarRadius * Math.cos(angle) - delta;
      const y = calendarRadius * Math.sin(angle);
      return AstroMath.normal(AstroMath.toDegrees(Math.atan2(y, x)) - lineOfApsides);
    },
  };
}

/**
 * Builds the default offset calendar ring
 */
function buildCalendarRing(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const geometry = offsetCalendarGeometry(astrolabe);
  const { calendarRadius, delta, lineOfApsides, calRotation, increment, monthDays, daysInYear } = geometry;
  let count: number;
  let count2: number; // counters
  // Put day numbers between the ticks and the month names.
  const useCells = astrolabe.backScaleLayout === 'cells';
  const numberBand = useCells ? 12 : 5;
  const depth = astrolabe.calendarDepth;

  let totalDays: number; //counter
  // ================ Draw Offset Calendar Ring =================
  ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
  // draw Line of Apsides
  ctx.beginPath();
  ctx.moveTo(-astrolabe.backRimInnerRadius, 0);
  ctx.lineTo(astrolabe.backRimInnerRadius, 0);
  ctx.stroke();

  //step 2 find the offset and set the origin to it
  const numberInner = calendarRadius - (5 + numberBand);
  ctx.translate(-delta, 0); // center on calendar center

  //step 3 draw the ring outlines
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  // The calendar and pivot have different centres.
  SVGToolKit.tracePinHole(ctx, delta, 0);
  ctx.fillPart('evenodd'); //use fill to remove hidden parts of line of apsides
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius - 5, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, numberInner, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius - depth, 0, 2 * Math.PI);
  ctx.stroke();

  //step 4 compute rotation to start with
  ctx.rotate(toRadians(-calRotation)); // line up calendar to proper orientation

  //step 5 draw calendar markings and label
  for (count = 1; count <= daysInYear; count++) {
    // mark days
    ctx.beginPath();
    ctx.moveTo(calendarRadius - 5, 0);
    ctx.lineTo(calendarRadius, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-increment));
  }
  for (count = 0; count <= 11; count++) {
    // mark months
    ctx.beginPath();
    ctx.moveTo(calendarRadius - depth, 0);
    ctx.lineTo(calendarRadius, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-increment * monthDays[count]));
  }
  for (count = 0; count <= 11; count++) {
    // Mark every fifth day. The cell dividers span the whole band.
    for (count2 = 0; count2 < monthDays[count]; count2++) {
      if (count2 === 10 || count2 === 20 || count2 === 30) {
        ctx.beginPath();
        ctx.moveTo(useCells ? numberInner : calendarRadius - 10, 0);
        ctx.lineTo(calendarRadius, 0);
        ctx.stroke();
      }
      if (count2 === 5 || count2 === 15 || count2 === 25) {
        ctx.beginPath();
        ctx.moveTo(useCells ? numberInner : calendarRadius - 8, 0);
        ctx.lineTo(calendarRadius, 0);
        ctx.stroke();
      }
      ctx.rotate(toRadians(-increment));
    }
  }
  const angleOfDay = (day: number) => -day * increment;
  if (astrolabe.hasArabicScript) {
    labelArabicMonths(ctx, fonts, astrolabe, calendarRadius - depth, numberInner, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.large}px serif`; // label months
    totalDays = 0;
    const monthNames = astrolabe.monthNames;

    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        monthNames[count],
        -(totalDays + Math.trunc(monthDays[count] / 2)) * increment,
        calendarRadius - (depth - 2),
      );
      totalDays += monthDays[count];
    }
  }
  if (useCells) {
    labelDayCells(ctx, fonts, astrolabe, numberInner, calendarRadius - 5, angleOfDay);
  } else {
    ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), FONT_SIZES.xSmall); // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < monthDays[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            astrolabe.scaleNumber(count2),
            -(totalDays * increment + count2 * increment - 1),
            calendarRadius - 9,
          );
        }
      }
      totalDays += monthDays[count];
    }
  }

  //step 5 rotate back and re-center
  ctx.translate(delta, 0);
  ctx.rotate(toRadians(-lineOfApsides));
  // ================ End Draw Offset Calendar Ring =================
}

/**
 * Builds the concentric calendar ring
 */
function buildConcentricCalendarRing(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const { monthDays, daysInYear } = calendarYear(astrolabe);
  const calendarRadius = astrolabe.backRimInnerRadius - 7; //inside the zodiac ring
  let count: number;
  let count2: number; // counters
  // Put day numbers between the ticks and the month names.
  const useCells = astrolabe.backScaleLayout === 'cells';
  const numberBand = useCells ? 12 : 5;
  const depth = astrolabe.calendarDepth;
  const numberInner = calendarRadius - (5 + numberBand);

  // ================ Draw Concentric Calendar Ring =================
  const t = AstroMath.getT(astrolabe.epochYear); //Time in Julian centuries from J2000.0
  const lineOfApsides = AstroMath.angleOfLineOfApsides(t); //angle of line of apsides
  ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
  // draw Line of Apsides
  ctx.beginPath();
  ctx.moveTo(-astrolabe.backRimInnerRadius, 0);
  ctx.lineTo(astrolabe.backRimInnerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-lineOfApsides)); // rotate back

  // draw the ring outlines
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillPart('evenodd'); //use fill to remove hidden parts of line of apsides
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius - 5, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, numberInner, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius - depth, 0, 2 * Math.PI);
  ctx.stroke();

  const jDay = 1.0 / 36525.0; // change in T per day

  // draw calendar markings and label
  for (count = 0; count < daysInYear; count++) {
    // mark days
    const rotation = AstroMath.geolong(t + count * jDay);
    ctx.rotate(toRadians(-rotation));
    ctx.beginPath();
    ctx.moveTo(calendarRadius - 5, 0);
    ctx.lineTo(calendarRadius, 0);
    ctx.stroke();
    ctx.rotate(toRadians(rotation));
  }
  let totalDays = 0;
  for (count = 0; count <= 11; count++) {
    // mark months
    const rotation = AstroMath.geolong(t + totalDays * jDay);
    ctx.rotate(toRadians(-rotation));
    ctx.beginPath();
    ctx.moveTo(calendarRadius - depth, 0);
    ctx.lineTo(calendarRadius, 0);
    ctx.stroke();
    ctx.rotate(toRadians(rotation));
    totalDays = totalDays + monthDays[count];
  }

  totalDays = 0;
  for (count = 0; count <= 11; count++) {
    // Mark every fifth day. The cell dividers span the whole band.
    for (count2 = 0; count2 < monthDays[count]; count2++) {
      const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
      ctx.rotate(toRadians(-rotation));
      if (count2 === 10 || count2 === 20 || count2 === 30) {
        ctx.beginPath();
        ctx.moveTo(useCells ? numberInner : calendarRadius - 10, 0);
        ctx.lineTo(calendarRadius, 0);
        ctx.stroke();
      }
      if (count2 === 5 || count2 === 15 || count2 === 25) {
        ctx.beginPath();
        ctx.moveTo(useCells ? numberInner : calendarRadius - 8, 0);
        ctx.lineTo(calendarRadius, 0);
        ctx.stroke();
      }
      ctx.rotate(toRadians(rotation));
    }
    totalDays = totalDays + monthDays[count];
  }
  const angleOfDay = (day: number) => -AstroMath.geolong(t + day * jDay);
  if (astrolabe.hasArabicScript) {
    labelArabicMonths(ctx, fonts, astrolabe, calendarRadius - depth, numberInner, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.large}px serif`; // label months
    totalDays = 0;
    const monthNames = astrolabe.monthNames;

    for (count = 0; count <= 11; count++) {
      const rotation = AstroMath.geolong(t + (totalDays + Math.trunc(monthDays[count] / 2)) * jDay);
      SVGToolKit.drawOutsideCircularText(ctx, monthNames[count], -rotation, calendarRadius - (depth - 2));
      totalDays += monthDays[count];
    }
  }
  if (useCells) {
    labelDayCells(ctx, fonts, astrolabe, numberInner, calendarRadius - 5, angleOfDay);
  } else {
    ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), FONT_SIZES.xSmall); // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < monthDays[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count2), -rotation, calendarRadius - 9);
        }
      }
      totalDays += monthDays[count];
    }
  }
  // ================ End Draw Concentric Calendar Ring =================
}

/**
 * computes and draws the Unequal Hours scales
 */
function buildUnequalHoursBack(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  //compute size of arc that contains the scale and draw it
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const unequalRadius = astrolabe.backInnerRadius;
  let i: number;
  let ri: number;
  let intersection: InterSect;

  // ================ Draw Unequal Hours =================

  if (
    (astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both') &&
    astrolabe.topRight === 'unequal-hours'
  ) {
    //both first and second quadrants unequal hours
    ctx.beginPath();
    ctx.moveTo(-unequalRadius, 0);
    ctx.lineTo(unequalRadius, 0);
    ctx.arc(0, 0, unequalRadius, 0, toRadians(-180), true);
    ctx.stroke();
  } else if (astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -unequalRadius);
    ctx.arc(0, 0, unequalRadius, toRadians(-90), toRadians(-180), true);
    ctx.closePath();
    ctx.stroke();
  } else if (astrolabe.topRight === 'unequal-hours') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(unequalRadius, 0);
    ctx.arc(0, 0, unequalRadius, 0, toRadians(-90), true);
    ctx.closePath();
    ctx.stroke();
  }

  // Use the intersection on the same side as the quadrant. Rounding can reverse the order returned by InterSect.
  const leftIntersection = (intersect: InterSect) =>
    Math.cos(toRadians(intersect.getAngle1())) <= Math.cos(toRadians(intersect.getAngle2()))
      ? intersect.getAngle1()
      : intersect.getAngle2();
  const rightIntersection = (intersect: InterSect) =>
    leftIntersection(intersect) === intersect.getAngle1() ? intersect.getAngle2() : intersect.getAngle1();

  if (astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both') {
    // draw unequal hour lines
    for (i = 1; i <= 6; i++) {
      ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
      intersection = new InterSect(0, ri, ri, 0, 0, unequalRadius);
      ctx.beginPath();
      ctx.arc(0, -ri, ri, toRadians(-leftIntersection(intersection)), toRadians(-270), true);
      ctx.stroke();
    }
  }

  if (astrolabe.topRight === 'unequal-hours') {
    // draw unequal hour lines
    for (i = 1; i <= 6; i++) {
      ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
      intersection = new InterSect(0, ri, ri, 0, 0, unequalRadius);
      ctx.beginPath();
      ctx.arc(0, -ri, ri, toRadians(-270), toRadians(-rightIntersection(intersection)), true);
      ctx.stroke();
    }
  }

  if (astrolabe.unequalHourNumbers === 'quadrants') {
    labelHourSpaces(ctx, fonts, astrolabe, unequalRadius);
  } else if (
    (astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both') &&
    astrolabe.topRight === 'unequal-hours'
  ) {
    //both first and second quadrants unequal hours
    for (i = 1; i <= 11; i++) {
      const angle = -(180 - i * 15);
      SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, i, angle, unequalRadius + 2, 1);
    }
  } else if (astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both') {
    for (i = 1; i <= 6; i++) {
      const angle = -(90 + (i - 1) * 15);
      SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, 7 - i, angle, unequalRadius + 2, 1);
    }
  } else if (astrolabe.topRight === 'unequal-hours') {
    for (i = 1; i <= 6; i++) {
      SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, i, -i * 15, unequalRadius + 2, 1);
    }
  }

  // ================ End Unequal Hours =================
}

/** Gnomon length, direction from the bottom (1 clockwise, −1 anticlockwise), last shadow and labels. */
interface CotangentSide {
  gnomon: number;
  sign: 1 | -1;
  last: number;
  isNumbered: (shadow: number) => boolean;
}

/**
 * computes and draws the cotangent scale
 *
 * Count clockwise in feet for a 7-unit gnomon and anticlockwise in fingers for a 12-unit gnomon. Mark every unit from
 * the bottom.
 *
 * With ticks, label up to 21 feet and 32 fingers. With cells, extend every fifth mark across the number band and
 * label up to 30 feet and 45 fingers (Oxford 37148 and 41763).
 *
 * @param astrolabe the astrolabe object
 */
function buildCotangentScale(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const cotangentRadius = astrolabe.shadowSquareRadius;
  const useCells = astrolabe.cotangentScaleLayout === 'cells';
  const isFifth = (shadow: number) => shadow % 5 === 0;
  const sides: CotangentSide[] = useCells
    ? [
        { gnomon: 7, sign: 1, last: 30, isNumbered: isFifth },
        { gnomon: 12, sign: -1, last: 45, isNumbered: isFifth },
      ]
    : [
        { gnomon: 7, sign: 1, last: 21, isNumbered: (i) => i <= 12 || i === 14 || i === 16 || i === 18 || i === 21 },
        {
          gnomon: 12,
          sign: -1,
          last: 32,
          isNumbered: (i) =>
            i <= 10 || i === 12 || i === 14 || i === 16 || i === 18 || i === 20 || i === 24 || i === 28 || i === 32,
        },
      ];

  // rotate to place center of scale at 0 degrees and mark
  ctx.rotate(toRadians(90));
  ctx.beginPath();
  ctx.moveTo(cotangentRadius, 0);
  ctx.lineTo(cotangentRadius + (useCells ? 13 : 10), 0);
  ctx.stroke();

  for (const { gnomon, sign, last, isNumbered } of sides) {
    for (let i = 1; i <= last; i++) {
      const angle = sign * AstroMath.toDegrees(Math.atan(i / gnomon));
      let markLength = 7;
      if (useCells) markLength = isNumbered(i) ? 13 : 5;
      ctx.rotate(toRadians(angle));
      ctx.beginPath();
      ctx.moveTo(cotangentRadius, 0);
      ctx.lineTo(cotangentRadius + markLength, 0);
      ctx.stroke();
      if (!useCells && isNumbered(i)) {
        SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, i, 0, cotangentRadius + 10, -1);
      }
      ctx.rotate(toRadians(-angle));
    }
  }
  if (useCells) labelCotangentCells(ctx, fonts, astrolabe, sides, cotangentRadius + 5, cotangentRadius + 13);
  //rotate back
  ctx.rotate(toRadians(-+90));

  // draw scale rings
  const startAngle = 270 - AstroMath.toDegrees(Math.atan(sides[0].last / 7));
  const endAngle = 270 + AstroMath.toDegrees(Math.atan(sides[1].last / 12));
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius, toRadians(-startAngle), toRadians(-endAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius + 5, toRadians(-startAngle), toRadians(-endAngle), true);
  ctx.stroke();
}

function shadowSquareSide(astrolabe: Astrolabe): number {
  return astrolabe.shadowSquareRadius / Math.SQRT2;
}

/** Names of the direct and reversed shadows (umbra recta and umbra versa). */
function namesOfShadows(astrolabe: Astrolabe): string[] {
  return (['recta', 'versa'] as const).map((shadow) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'shadows', shadow),
  );
}

/**
 * computes and draws the shadow squares
 */
function buildShadowSquare(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const isArabic = astrolabe.hasArabicScript;
  const detailed = astrolabe.shadowSquareNumbers === 'detailed';
  const shadowNames = namesOfShadows(astrolabe);
  const shadowSide = shadowSquareSide(astrolabe);
  let count: number;
  let div = 0.0;
  /**
   * Label six divisions in gnomon lengths or sixths. Sign 1 selects the right side and −1 the left. Put Arabic
   * numbers in the preceding cells, following al-Khwārizmī, and English numbers just past the ticks.
   */
  const labelHorizontalShadowScale = (sign: 1 | -1) => {
    const value = (division: number) => (astrolabe.horizontalShadowUnit === 'sixth' ? 6 * division : division);
    const divisions = [1, 2, 3, 4, 5, 6];
    if (isArabic) {
      const numbers = divisions.map((division): [number, number, number] => [
        value(division),
        sign * 28 * (division - 0.5),
        11.5,
      ]);
      centerScaleNumbers(ctx, fonts, astrolabe, FONT_SIZES.small, numbers);
      return;
    }
    for (const division of divisions) {
      const x = sign * (division * 28 + 4);
      SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, value(division), (label) => {
        SVGToolKit.centerText(ctx, label, x, 19);
      });
    }
  };

  if (
    astrolabe.bottomRight === '7-shadow-square' ||
    astrolabe.bottomRight === '10-shadow-square' ||
    astrolabe.bottomRight === '12-shadow-square'
  ) {
    //Draw bottom right
    // =============== Create Right Shadow Square =================
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide, 0);
    ctx.lineTo(shadowSide, shadowSide);
    ctx.lineTo(0, shadowSide);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);

    //How many divisons? 7 10 12
    if (astrolabe.bottomRight === '7-shadow-square') {
      div = 7.0;
    } else if (astrolabe.bottomRight === '10-shadow-square') {
      div = 10.0;
    } else if (astrolabe.bottomRight === '12-shadow-square') {
      div = 12.0;
    }

    for (count = 1; count < div; count++) {
      // print division lines
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide, (shadowSide / div) * count);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((shadowSide / div) * count, shadowSide);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    // Follow the pin hole at the pivot.
    ctx.arc(0, 0, ctx.pinHoleRadius, Math.PI / 2, 0, true);
    ctx.lineTo(shadowSide - 6, 0);
    ctx.lineTo(shadowSide - 6, shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.fillPart();
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 6, 0);
    ctx.lineTo(shadowSide - 6, shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.stroke();

    if (div === 10 || div === 12) {
      // if side is divided into ten or 12 sections
      //draw 1/2 way mark
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide, shadowSide / 2.0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide / 2.0, shadowSide);
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#ffffff';
      // Follow the pin hole at the pivot.
      ctx.arc(0, 0, ctx.pinHoleRadius, Math.PI / 2, 0, true);
      ctx.lineTo(shadowSide - 12, 0);
      ctx.lineTo(shadowSide - 12, shadowSide - 12);
      ctx.lineTo(0, shadowSide - 12);
      ctx.closePath();
      ctx.fillPart();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      if (!detailed) {
        // Mark the midpoint of the 10- and 12-unit squares.
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, div / 2, (label) => {
          ctx.fillText(label, shadowSide / 2.0 - 8, shadowSide - 7);
          ctx.fillText(label, shadowSide - 10, shadowSide / 2.0);
        });
      }
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 12, 0);
    ctx.lineTo(shadowSide - 12, shadowSide - 12);
    ctx.lineTo(0, shadowSide - 12);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    // mark 45 line
    ctx.lineTo(shadowSide, shadowSide);
    ctx.stroke(); // 45 line
    if (detailed) {
      numberShadowSquare(ctx, fonts, astrolabe, shadowSide, div, 1);
    } else {
      // round to get rid of decimal
      SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, Math.round(div), (label) => {
        ctx.fillText(label, shadowSide - 16, shadowSide - 7);
      });
    }
    if (isArabic) {
      labelArabicShadowSquare(ctx, fonts, astrolabe, shadowSide, 1);
    } else {
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, shadowNames[0], shadowSide / 2.0, shadowSide - 15);

      ctx.rotate(toRadians(-90));
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, shadowNames[1], -(shadowSide / 2.0), shadowSide - 15);
      ctx.rotate(toRadians(90));
    }
    // =============== End Right Shadow Square =================
  }

  if (
    astrolabe.bottomLeft === '7-shadow-square' ||
    astrolabe.bottomLeft === '10-shadow-square' ||
    astrolabe.bottomLeft === '12-shadow-square'
  ) {
    //Draw bottomleft
    // =============== Create Left Shadow Square =================
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-shadowSide, 0);
    ctx.lineTo(-shadowSide, shadowSide);
    ctx.lineTo(0, shadowSide);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);

    //How many divisons? 7 10 12
    if (astrolabe.bottomLeft === '7-shadow-square') {
      div = 7.0;
    } else if (astrolabe.bottomLeft === '10-shadow-square') {
      div = 10.0;
    } else if (astrolabe.bottomLeft === '12-shadow-square') {
      div = 12.0;
    }

    for (count = 1; count < div; count++) {
      // print divison lines
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-shadowSide, (shadowSide / div) * count);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-((shadowSide / div) * count), shadowSide);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    // Follow the pin hole at the pivot.
    ctx.arc(0, 0, ctx.pinHoleRadius, Math.PI / 2, Math.PI);
    ctx.lineTo(-(shadowSide - 6), 0);
    ctx.lineTo(-(shadowSide - 6), shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.fillPart();
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.moveTo(0, 0);
    ctx.lineTo(-(shadowSide - 6), 0);
    ctx.lineTo(-(shadowSide - 6), shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.stroke();

    if (div === 10 || div === 12) {
      // if side is divided into ten or 12 sections, add a mark at five
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-shadowSide, shadowSide / 2.0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-shadowSide / 2.0, shadowSide);
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#ffffff';
      // Follow the pin hole at the pivot.
      ctx.arc(0, 0, ctx.pinHoleRadius, Math.PI / 2, Math.PI);
      ctx.lineTo(-(shadowSide - 12), 0);
      ctx.lineTo(-(shadowSide - 12), shadowSide - 12);
      ctx.lineTo(0, shadowSide - 12);
      ctx.closePath();
      ctx.fillPart();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      // mark mid line
      if (!detailed) {
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, div / 2, (label) => {
          ctx.fillText(label, -(shadowSide / 2.0 - 6), shadowSide - 7);
          ctx.fillText(label, -(shadowSide - 8), shadowSide / 2.0);
        });
      }
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-(shadowSide - 12), 0);
    ctx.lineTo(-(shadowSide - 12), shadowSide - 12);
    ctx.lineTo(0, shadowSide - 12);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    // 45 line
    ctx.lineTo(-shadowSide, shadowSide);
    ctx.stroke();
    if (detailed) {
      numberShadowSquare(ctx, fonts, astrolabe, shadowSide, div, -1);
    } else {
      // mark 45 line
      SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, Math.round(div), (label) => {
        ctx.fillText(label, -(shadowSide - 9), shadowSide - 7);
      });
    }
    if (isArabic) {
      labelArabicShadowSquare(ctx, fonts, astrolabe, shadowSide, -1);
    } else {
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, shadowNames[0], -(shadowSide / 2.0), shadowSide - 15);

      ctx.rotate(toRadians(90));
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, shadowNames[1], shadowSide / 2.0, shadowSide - 15);
      ctx.rotate(toRadians(-90));
    }
    // =============== End Left Shadow Square =================
  }

  if (astrolabe.bottomLeft === 'horizontal-shadow-scale') {
    //Draw bottomleft horz shadow scale
    // =============== Create Left Horz Shadow scale =================
    // draw box
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-182, 0);
    ctx.lineTo(-182, 28);
    ctx.lineTo(0, 28);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 23);
    ctx.lineTo(-182, 23);
    ctx.stroke();

    for (count = 0; count < 7; count++) {
      ctx.beginPath();
      ctx.moveTo(-count * 28, 0);
      ctx.lineTo(-count * 28, 28);
      ctx.stroke();
    }

    for (count = 0; count < 26; count++) {
      ctx.beginPath();
      ctx.moveTo(-count * 7, 23);
      ctx.lineTo(-count * 7, 28);
      ctx.stroke();
    }

    labelHorizontalShadowScale(-1);

    // =============== End Left Horz Shadow scale =================
  }

  if (astrolabe.bottomRight === 'horizontal-shadow-scale') {
    //Draw bottom right horz shadow scale
    // =============== Create Right Horz Shadow scale =================
    // draw box
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(182, 0);
    ctx.lineTo(182, 28);
    ctx.lineTo(0, 28);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 23);
    ctx.lineTo(182, 23);
    ctx.stroke();

    for (count = 0; count < 7; count++) {
      ctx.beginPath();
      ctx.moveTo(count * 28, 0);
      ctx.lineTo(count * 28, 28);
      ctx.stroke();
    }

    for (count = 0; count < 26; count++) {
      ctx.beginPath();
      ctx.moveTo(count * 7, 23);
      ctx.lineTo(count * 7, 28);
      ctx.stroke();
    }

    labelHorizontalShadowScale(1);

    // =============== End Right Horz Shadow scale =================
  }

  if (astrolabe.showCotangentScale) {
    ctx.save();
    buildCotangentScale(ctx, fonts, astrolabe);
    ctx.restore();
  }
}

/**
 * computes and draws the Lunar Mansions
 */
function buildLunarMansions(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  let count: number;
  const mansionRadius = shadowSquareSide(astrolabe) - 15;

  // ==================== Create Lunar Mansions ====================
  // mark background
  ctx.strokeStyle = ctx.fillStyle = '#ffffff'; // set to white
  ctx.beginPath();
  // Route the diameter around the pin hole.
  ctx.arc(0, 0, ctx.pinHoleRadius, 0, Math.PI);
  ctx.lineTo(-mansionRadius, 0);
  ctx.arc(0, 0, mansionRadius, toRadians(-180), -2 * Math.PI, true);
  ctx.closePath();
  ctx.fillPart();

  // Draw circles
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, mansionRadius, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, mansionRadius - 16, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, mansionRadius - 20, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, mansionRadius - 55, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, mansionRadius - 59, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mansionRadius, 0);
  ctx.lineTo(-mansionRadius, 0);
  ctx.stroke();

  // Draw zodiac divisons
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  for (count = 1; count < 12; count++) {
    ctx.rotate(toRadians(-15));
    ctx.beginPath();
    ctx.moveTo(-mansionRadius, 0);
    ctx.lineTo(-(mansionRadius - 16), 0);
    ctx.stroke();
  }
  // rotate back
  ctx.rotate(toRadians(165));

  // Draw Lunar House divisons 6.43 degrees each
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  for (count = 1; count < 28; count++) {
    ctx.rotate(toRadians(-6.43));
    ctx.beginPath();
    ctx.moveTo(-(mansionRadius - 20), 0);
    ctx.lineTo(-(mansionRadius - 55), 0);
    ctx.stroke();
  }
  // rotate back
  ctx.rotate(toRadians(173.61));

  if (astrolabe.hasArabicScript) {
    labelArabicMansions(ctx, fonts, astrolabe, mansionRadius);
    return;
  }

  // Label
  //Mark Zodiac Labels
  ctx.save();
  ctx.rotate(toRadians(97.5));
  ctx.font = `${FONT_SIZES.xSmall}px serif`;
  for (count = 0; count <= 11; count++) {
    ctx.rotate(toRadians(-15));
    ZodiacSigns.placeSignNumAt(ctx, count + 1, { x: 0, y: mansionRadius - 8 }, 0.35, 0.35);
  }
  ctx.restore();

  //Mark Mansions Labels
  ctx.font = `${FONT_SIZES.xSmall}px serif`;
  const mansionNames = astrolabe.lunarMansionNames;
  for (count = 0; count < 28; count++) {
    ctx.fillText(mansionNames[count], -(mansionRadius - 25), 5);
    ctx.rotate(toRadians(-6.43));
  }
  ctx.rotate(toRadians(180));
}

/**
 * Computes the markings for the back bezel
 */
function buildBackLimb(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const outerRadius = astrolabe.materRadius;
  let count: number;
  let count1: number;
  // The altitude and zodiac numbers each take 12 units in cells or 5 with tick marks.
  // The sign names fill the rest of the rim. Scale the English names and symbols to fit.
  const useCells = astrolabe.backScaleLayout === 'cells';
  const shift = useCells ? 7 : 0;
  const tickInner = outerRadius - 10 - shift;
  let degreeInner = outerRadius - 15;
  if (useCells) degreeInner = astrolabe.showZodiacAndCalendar ? outerRadius - 29 : tickInner;
  const rimInner = astrolabe.backRimInnerRadius;
  const nameScale = (degreeInner - rimInner) / 15;
  const nameCentre = (degreeInner + rimInner) / 2;

  // ==================== Create Back ====================
  SVGToolKit.drawLimbOutline(ctx, astrolabe);

  // Draw degree rings
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius - 5 - shift, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, tickInner, 0, 2 * Math.PI);
  ctx.stroke();
  if (degreeInner < tickInner) {
    ctx.beginPath();
    ctx.arc(0, 0, degreeInner, 0, 2 * Math.PI);
    ctx.stroke();
  }
  if (astrolabe.showZodiacAndCalendar) {
    ctx.beginPath();
    ctx.arc(0, 0, rimInner, 0, 2 * Math.PI);
    ctx.stroke();

    // create 30 degree marks
    for (count = 1; count <= 12; count++) {
      ctx.beginPath();
      ctx.moveTo(rimInner, 0);
      ctx.lineTo(outerRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-30));
    }
  }

  // create 10 degree marks
  for (count = 1; count <= 36; count++) {
    ctx.beginPath();
    ctx.moveTo(degreeInner, 0);
    ctx.lineTo(outerRadius, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-10));
  }

  // The 5° marks span both number bands in the cell layout.
  ctx.rotate(toRadians(-5)); //we make the 5 deg marks by rotating the 10 deg marks 5 deg
  for (count = 1; count <= 36; count++) {
    ctx.beginPath();
    ctx.moveTo(useCells ? degreeInner : outerRadius - 13, 0);
    ctx.lineTo(useCells ? outerRadius : outerRadius - 2, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-10));
  }
  ctx.rotate(toRadians(5)); //rotate back

  // create degree marks
  for (count = 1; count <= 360; count++) {
    ctx.beginPath();
    ctx.moveTo(tickInner, 0);
    ctx.lineTo(outerRadius - 5 - shift, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-1));
  }

  if (astrolabe.showZodiacAndCalendar) {
    if (astrolabe.zodiacSymbols) {
      //Mark Zodiac symbols
      ctx.save();
      ctx.rotate(toRadians(75));
      for (count = 0; count <= 11; count++) {
        const scale = 0.35 * nameScale;
        ZodiacSigns.placeSignNumAt(ctx, count + 1, { x: 0, y: -(nameCentre + 0.5 * nameScale) }, scale, scale);
        ctx.rotate(toRadians(-30));
      }
      ctx.restore();
    } else if (astrolabe.hasArabicScript) {
      labelArabicSigns(ctx, fonts, astrolabe, rimInner, degreeInner);
    } else {
      //Mark Zodiac Labels
      const size = SVGToolKit.labelSizeAtMost(FONT_SIZES.large * nameScale);
      ctx.font = `${size}px serif`;
      const signNames = astrolabe.signNames;
      for (count = 0; count <= 11; count++) {
        const radius = nameCentre - size / 4;
        SVGToolKit.drawOutsideCircularText(ctx, signNames[count], -(count * 30 + 15), radius);
      }
    }

    //Mark Zodiac Degrees
    if (useCells) {
      labelZodiacCells(ctx, fonts, astrolabe, degreeInner, tickInner);
    } else {
      ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), FONT_SIZES.xSmall);
      for (count = 0; count <= 11; count++) {
        for (count1 = 1; count1 <= 3; count1++) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            astrolabe.scaleNumber(count1 * 10),
            -(count * 30 + count1 * 10 - 1),
            outerRadius - 14,
          );
        }
      }
    }
  }

  //Mark degrees
  if (useCells) {
    labelAltitudeCells(ctx, fonts, astrolabe, outerRadius - 5 - shift);
  } else {
    ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), FONT_SIZES.xSmall);
    const interval = astrolabe.altitudeNumbering;
    for (count = interval; count <= 90; count += interval) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count), -(count - 1), outerRadius - 4);
    }
    for (count = interval; count <= 90; count += interval) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count), -(180 - count + 1), outerRadius - 4);
    }
    if (astrolabe.altitudeQuadrants === 'all') {
      for (count = interval; count <= 90; count += interval) {
        SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count), count - 1, outerRadius - 4);
      }
      for (count = interval; count <= 90; count += interval) {
        SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(count), 180 - count + 1, outerRadius - 4);
      }
    }
  }

  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ==================== End Create Back ====================
}

/** The largest size for labels fitted to the back's rings. */
const RING_LABEL_SIZE = FONT_SIZES.medium;

/**
 * Count from the east–west line to 90° at the throne or the bottom. Centre each number in the 5° cell ending at its
 * value, facing outwards.
 */
function labelAltitudeCells(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, innerRadius: number): void {
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const interval = astrolabe.altitudeNumbering;
  const altitudes = Array.from({ length: 90 / interval }, (_, i) => interval * (i + 1));
  const labels = altitudes.map((altitude) => astrolabe.scaleNumber(altitude));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    astrolabe.materRadius,
    toRadians(5),
    1,
    RING_LABEL_SIZE,
    1,
  );
  // Measure cell centres clockwise from east. Angles above the east–west line are negative.
  const sides = astrolabe.altitudeQuadrants === 'all' ? [-1, 1] : [-1];
  for (const side of sides) {
    altitudes.forEach((altitude, i) => {
      for (const centre of [altitude - 2.5, 180 - altitude + 2.5]) {
        SVGToolKit.fillBentText(ctx, face, size, labels[i], toRadians(side * centre), baselineRadius, 1);
      }
    });
  }
}

/**
 * Number each sign at the same interval as the altitude scale. Centre each number in the 5° cell ending at its
 * value. The signs run counterclockwise from Aries at the east point.
 */
function labelZodiacCells(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  innerRadius: number,
  outerRadius: number,
): void {
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const interval = astrolabe.altitudeNumbering;
  const degrees = Array.from({ length: 30 / interval }, (_, i) => interval * (i + 1));
  const labels = degrees.map((degree) => astrolabe.scaleNumber(degree));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    outerRadius,
    toRadians(5),
    1,
    RING_LABEL_SIZE,
    1,
  );
  for (let sign = 0; sign < 12; sign++) {
    degrees.forEach((degree, i) => {
      SVGToolKit.fillBentText(ctx, face, size, labels[i], toRadians(-(30 * sign + degree - 2.5)), baselineRadius, 1);
    });
  }
}

/**
 * Centre each number in the preceding five-unit cell, facing inwards (Oxford 37148 and 49861). Fit the widest number
 * to the narrowest cell. Measure angles clockwise from the bottom.
 */
function labelCotangentCells(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  sides: CotangentSide[],
  innerRadius: number,
  outerRadius: number,
): void {
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const cells = sides.flatMap(({ gnomon, sign, last }) =>
    Array.from({ length: last / 5 }, (_, i) => {
      const shadow = 5 * (i + 1);
      const start = AstroMath.toDegrees(Math.atan((shadow - 5) / gnomon));
      const end = AstroMath.toDegrees(Math.atan(shadow / gnomon));
      return { shadow, centre: (sign * (start + end)) / 2, width: end - start };
    }),
  );
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    cells.map(({ shadow }) => astrolabe.scaleNumber(shadow)),
    innerRadius,
    outerRadius,
    toRadians(Math.min(...cells.map(({ width }) => width))),
    1,
    RING_LABEL_SIZE,
    -1,
  );
  for (const { shadow, centre } of cells) {
    SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, size, shadow, centre, baselineRadius, -1);
  }
}

/**
 * Count hours 1 to 6 from the east–west line to the meridian (Oxford 51459 and 34314). Centre labels in the outer 8
 * units, facing inwards on the left and outwards on the right (34314). At radius r, each hour ends at 90° − acos(r /
 * radius · sin(15° · hour)) above the east–west line.
 */
function labelHourSpaces(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, radius: number): void {
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const hours = [1, 2, 3, 4, 5, 6];
  const labels = hours.map((hour) => astrolabe.scaleNumber(hour));
  const lineAngle = (hour: number, r: number) =>
    90 - AstroMath.toDegrees(Math.acos((r / radius) * Math.sin(toRadians(15 * hour))));
  // For each quadrant, track visibility, label orientation and the conversion from altitude to clockwise angle from
  // east.
  const quadrants: [boolean, 1 | -1, (above: number) => number][] = [
    [astrolabe.topLeft === 'unequal-hours' || astrolabe.topLeft === 'both', -1, (above) => above - 180],
    [astrolabe.topRight === 'unequal-hours', 1, (above) => -above],
  ];
  // Measure the narrowest cell, the sixth hour beside the meridian, halfway across the band.
  const narrowest = lineAngle(6, radius - 4) - lineAngle(5, radius - 4);
  for (const [isShown, side, angle] of quadrants) {
    if (!isShown) continue;
    const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
      face,
      labels,
      radius - 8,
      radius,
      toRadians(narrowest),
      1,
      RING_LABEL_SIZE,
      side,
    );
    for (const hour of hours) {
      const centre = (lineAngle(hour - 1, baselineRadius) + lineAngle(hour, baselineRadius)) / 2;
      SVGToolKit.drawCircularScaleNumber(ctx, fonts, astrolabe, size, hour, angle(centre), baselineRadius, side);
    }
  }
}

/**
 * Start with Aries at the east point and proceed anticlockwise. Centre the Arabic names facing outwards and stretch
 * them with kashidas to within 3 units of each end.
 */
function labelArabicSigns(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  innerRadius: number,
  outerRadius: number,
): void {
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const signNames = astrolabe.signNames;
  const names = signNames.map((name) => insertKashida(name));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    names,
    innerRadius,
    outerRadius,
    toRadians(30),
    1,
    RING_LABEL_SIZE,
    1,
  );
  const width = toRadians(30) * baselineRadius - 6;
  signNames.forEach((name, sign) => {
    const stretched = stretch(face, name, size, width);
    SVGToolKit.fillBentText(ctx, stretched.face, size, stretched.text, toRadians(-(30 * sign + 15)), baselineRadius, 1);
  });
}

/**
 * Count signs and lunar mansions anticlockwise from Aries on the left. Use 15° cells in the outer 16 units for
 * inward-facing signs, with 3 units clear at each end.
 *
 * Set the mansions radially 20 to 55 units from the rim in 6.43° cells, reading inwards as on Oxford 38862. Stretch
 * the names with kashidas to a common length of two thirds of the cell or the longest name, whichever is greater.
 */
function labelArabicMansions(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, radius: number): void {
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const signNames = astrolabe.signNames;
  const signs = signNames.map((name) => insertKashida(name));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    signs,
    radius - 16,
    radius,
    toRadians(15),
    1,
    FONT_SIZES.large,
    -1,
  );
  const width = toRadians(15) * baselineRadius - 6;
  signNames.forEach((name, sign) => {
    const stretched = stretch(face, name, size, width);
    const angle = toRadians(172.5 - 15 * sign);
    SVGToolKit.fillBentText(ctx, stretched.face, size, stretched.text, angle, baselineRadius, -1);
  });

  // Centre the unmarked ink on a shared baseline. Leave one unit of clearance at the cell midpoint and 3 units at
  // either end. Keep marks inside the cell. Stretch all names to two thirds of the cell length or the minimum width
  // of the longest name, whichever is greater.
  const [inner, outer] = [radius - 55, radius - 20];
  const mansionNames = astrolabe.lunarMansionNames;
  const names = mansionNames.map((name) => insertKashida(name));
  const shaped = names.map((name) => shapeText(face, name, 1));
  const boxes = shaped.map((name) => name.inkBox());
  const boxesWithoutMarks = shaped.map((name) => name.inkBoxWithoutMarks());
  const topWithoutMarks = Math.max(...boxesWithoutMarks.map(({ top }) => top));
  const bottomWithoutMarks = Math.min(...boxesWithoutMarks.map(({ bottom }) => bottom));
  const inkMiddle = (topWithoutMarks + bottomWithoutMarks) / 2;
  const inkHeight = 2 * Math.max(...boxes.map(({ top, bottom }) => Math.max(top - inkMiddle, inkMiddle - bottom)));
  const inkWidth = Math.max(...boxes.map(({ left, right }) => right - left));
  const cellWidth = toRadians(6.43) * ((inner + outer) / 2);
  const nameSize = SVGToolKit.labelSizeAtMost(
    Math.min(
      (cellWidth - 1) / (topWithoutMarks - bottomWithoutMarks),
      cellWidth / inkHeight,
      (outer - inner - 6) / inkWidth,
    ),
  );
  const narrowest = names.map((name) => shapeText(elongate(face, name, nameSize, 0), name, nameSize).inkBox());
  const length = Math.max(((outer - inner) * 2) / 3 - 3, ...narrowest.map(({ left, right }) => right - left));
  const middle = outer - 3 - length / 2;
  ctx.save();
  ctx.direction = 'rtl';
  mansionNames.forEach((name, mansion) => {
    // Rotate the cell so the Arabic name starts at the wider, outer end.
    const angle = 180 - (mansion + 0.5) * 6.43;
    const stretched = stretch(face, name, nameSize, length);
    ctx.save();
    ctx.setFont(stretched.face, nameSize);
    ctx.rotate(toRadians(angle));
    SVGToolKit.centerText(ctx, stretched.text, middle, inkMiddle * nameSize);
    ctx.restore();
  });
  ctx.restore();
}

/** Numbering interval for each shadow square size, in units. */
const SHADOW_NUMBERING: Record<number, number> = { 7: 1, 10: 2, 12: 3 };

/**
 * Centre each number on its x coordinate and use a common baseline that centres the ink without marks on y.
 */
function centerScaleNumbers(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  size: number,
  numbers: [value: number, x: number, y: number][],
): void {
  const labels = numbers.map(([value]) => astrolabe.scaleNumber(value));
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const inkMiddle = SVGToolKit.inkMiddleWithoutMarks(face, labels, size);
  ctx.save();
  if (astrolabe.hasArabicScript || astrolabe.hasAbjadScales) ctx.direction = 'rtl';
  ctx.setFont(face, size);
  numbers.forEach(([, x, y], i) => SVGToolKit.centerText(ctx, labels[i], x, y + inkMiddle));
  ctx.restore();
}

/**
 * Number both shadows every 3 units on a 12-unit square, as on Oxford 37148, every unit on a 7-unit square,
 * as on Oxford 41763, and every 2 on a 10-unit square. Write the last number once, beside the diagonal.
 */
function numberShadowSquare(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  side: number,
  units: number,
  sign: 1 | -1,
): void {
  const band = side - 9;
  const step = SHADOW_NUMBERING[units];
  const numbers: [value: number, x: number, y: number][] = [];
  for (let value = step; value < units; value += step) {
    numbers.push([value, (sign * band * value) / units, band], [value, sign * band, (band * value) / units]);
  }
  const numberFace = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const { left, right } = shapeText(numberFace, astrolabe.scaleNumber(units), FONT_SIZES.small).inkBoxWithoutMarks();
  numbers.push([units, sign * (band - (right - left) / 2 - 1.5), band]);
  centerScaleNumbers(ctx, fonts, astrolabe, FONT_SIZES.small, numbers);
}

/** Write Ibn al-Ṣaffār's «الظل المبسوط» along the bottom and «الظل المنكوس» up the outer side. */
function labelArabicShadowSquare(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  side: number,
  sign: 1 | -1,
): void {
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  ctx.save();
  ctx.direction = 'rtl';
  const labels = namesOfShadows(astrolabe);
  const ascent = Math.max(
    ...labels.map((label) => shapeText(face, insertKashida(label), FONT_SIZES.medium).inkBox().top),
  );
  // Start the labels beyond the lunar mansions arc, which crosses their baseline.
  const baseline = side - 15;
  const start = astrolabe.showLunarMansions ? Math.sqrt(baseline ** 2 - (baseline - ascent) ** 2) + 2 : 2;
  const length = side - 17 - ascent - start;
  labels.forEach((label, i) => {
    const stretched = stretch(face, label, FONT_SIZES.medium, length);
    ctx.save();
    ctx.setFont(stretched.face, FONT_SIZES.medium);
    if (i) ctx.rotate(toRadians(-90 * sign));
    SVGToolKit.centerText(ctx, stretched.text, (i ? -sign : sign) * (start + length / 2), baseline);
    ctx.restore();
  });
  ctx.restore();
}

/**
 * Returns the angular span in degrees between two days of the year. angleOfDay decreases as the year advances.
 */
function daySpan(angleOfDay: (day: number) => number, from: number, to: number): number {
  return (((angleOfDay(from) - angleOfDay(to)) % 360) + 360) % 360;
}

/**
 * Centre each Arabic month name facing outwards. Stretch it with kashidas to within 3 units of each end. Measure day
 * angles clockwise in degrees from the start of the year.
 */
function labelArabicMonths(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  innerRadius: number,
  outerRadius: number,
  angleOfDay: (day: number) => number,
): void {
  const { monthDays } = calendarYear(astrolabe);
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const monthNames = astrolabe.monthNames;
  const names = monthNames.map((name) => insertKashida(name));
  // Fit every name within February, the shortest month.
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    names,
    innerRadius,
    outerRadius,
    toRadians(daySpan(angleOfDay, 31, 31 + monthDays[1])),
    1,
    RING_LABEL_SIZE,
    1,
  );
  let start = 0;
  monthNames.forEach((name, month) => {
    const end = start + monthDays[month];
    const stretched = stretch(face, name, size, toRadians(daySpan(angleOfDay, start, end)) * baselineRadius - 6);
    const angle = toRadians(angleOfDay((start + end) / 2));
    SVGToolKit.fillBentText(ctx, stretched.face, size, stretched.text, angle, baselineRadius, 1);
    start = end;
  });
}

/**
 * Number the days at the same interval as the altitude scale, skipping the last day of the month.
 * Centre each number in the five-day cell ending on that day. Angles run clockwise from the start of the year.
 */
function labelDayCells(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  innerRadius: number,
  outerRadius: number,
  angleOfDay: (day: number) => number,
): void {
  const { monthDays } = calendarYear(astrolabe);
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const interval = astrolabe.altitudeNumbering;
  const days = Array.from({ length: 30 / interval }, (_, i) => interval * (i + 1));
  const labels = days.map((day) => astrolabe.scaleNumber(day));
  // Fit the numbers within the narrowest 5-day cell of the year.
  const cell = Math.min(...Array.from({ length: 73 }, (_, i) => daySpan(angleOfDay, 5 * i, 5 * i + 5)));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    outerRadius,
    toRadians(cell),
    1,
    RING_LABEL_SIZE,
    1,
  );
  let start = 0;
  for (const length of monthDays) {
    days.forEach((day, i) => {
      if (day < length) {
        const angle = toRadians(angleOfDay(start + day - 2.5));
        SVGToolKit.fillBentText(ctx, face, size, labels[i], angle, baselineRadius, 1);
      }
    });
    start += length;
  }
}

/** Position runs by advance and centre the result by ink bounds, including marks and overhangs. */
function measureSignatureLine(
  astrolabe: Astrolabe,
  signature: FontFamily,
  numbers: FontFamily,
  parts: string[],
  stretched?: { texts: string[]; face: FontFamily },
) {
  const isRtl = astrolabe.hasArabicScript;
  const context = { direction: 'inherit', lang: astrolabe.inscriptionLanguage } as const;
  const boxes: Box[] = [];
  const runs = [];
  let pen = 0;
  let left = Infinity,
    right = -Infinity;
  let ascent = 0,
    descent = 0;
  for (const [i, part] of parts.entries()) {
    // Only the words stretch to fill the arc.
    const isNumber = i % 2 === 1;
    const face = isNumber ? numbers : (stretched?.face ?? signature);
    const text = isNumber ? part : (stretched?.texts[i / 2] ?? part);
    if (!text) continue;
    const run = shapeText(face, text, 1, context);
    const x = isRtl ? pen - run.width : pen;
    const ink = run.inkBox((box) => boxes.push({ ...box, left: x + box.left, right: x + box.right }));
    left = Math.min(left, x + ink.left);
    right = Math.max(right, x + ink.right);
    ascent = Math.max(ascent, ink.top);
    descent = Math.max(descent, -ink.bottom);
    runs.push({ text, face, middle: x + run.width / 2 });
    pen = isRtl ? x : x + run.width;
  }
  const centre = boxes.length ? (left + right) / 2 : 0;
  return { runs, boxes, centre, width: Math.max(0, right - left), ascent, descent };
}

/**
 * Curve the signature below the shadow squares, facing inwards (Oxford 52473). Start with the innermost line (Oxford
 * 55331). Keep 3 units clear at each end when stretching Arabic words. Longer lines can use that space at their
 * natural width.
 *
 * The default templates follow Oxford 50853 («صنعه علي بن ابراهيم الجزار … سنة ذكد») and Humfrey Cole's 1574
 * astrolabe (“Made by Humfrey Cole”, “1574”). Both accept name, day, month and year in either language. Use the
 * signature's numeral style for the day and year and its number font for those values and typed digits. Omit the
 * signature if the name is empty.
 */
function signatureLayout(fonts: FontFaceSet, astrolabe: Astrolabe) {
  const owner = astrolabe.userName;
  if (owner.length === 0 || owner === 'Your Name') return;

  const { day, month, year } = astrolabe.signatureDate;
  /** Returns a pattern matching a placeholder in any inscription language. */
  const placeholderPattern = (placeholder: SignaturePlaceholder) =>
    signaturePlaceholders(placeholder)
      .map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
  const textValues: [RegExp, string][] = [
    [new RegExp(placeholderPattern('name'), 'g'), owner],
    [new RegExp(placeholderPattern('month'), 'g'), month],
  ];
  const { signatureNumerals } = astrolabe;
  const dayNumber = astrolabe.textNumber(day, signatureNumerals);
  const yearNumber = astrolabe.textNumber(year, signatureNumerals);
  const numberValues: Record<string, string> = Object.fromEntries([
    ...signaturePlaceholders('day').map((text) => [text, dayNumber]),
    ...signaturePlaceholders('year').map((text) => [text, yearNumber]),
  ]);
  // Keep dates like ١٢/٩/١٤٤٨ together so their digits stay in order in right-to-left text.
  const digits = /\p{Nd}+(?:[./:٫٬,-]\p{Nd}+)*/u;
  const numberPattern = new RegExp(
    `(${placeholderPattern('day')}|${placeholderPattern('year')}|${digits.source})`,
    'u',
  );
  // Odd indices hold numbers, including the day and year when written in abjad.
  const lines = astrolabe.signatureTemplates[astrolabe.inscriptionLanguage]
    .trim()
    .split('\n')
    .map((line) =>
      textValues
        .reduce((text, [pattern, value]) => text.replace(pattern, value), line)
        .split(numberPattern)
        .map((part, i) => (i % 2 ? (numberValues[part] ?? formatDigits(part, signatureNumerals)) : part)),
    );
  const signature = fontFor(fonts, 'signature', astrolabe.inscriptionLanguage)!;
  const numberFont = fontFor(fonts, 'signature-numbers', astrolabe.inscriptionLanguage)!;
  const metrics = lines.map((parts) => measureSignatureLine(astrolabe, signature, numberFont, parts));
  if (!metrics.some((line) => line.boxes.length)) return;
  // Keep the usual 1.25 em spacing unless tall letters or marks need more room.
  const spacing = Math.max(1.25, ...metrics.slice(1).map((line, i) => metrics[i].descent + line.ascent + 0.05));
  const scales = [astrolabe.bottomLeft, astrolabe.bottomRight];
  const side = scales.some((scale) => scale.endsWith('-shadow-square'))
    ? shadowSquareSide(astrolabe)
    : scales.includes('horizontal-shadow-scale')
      ? 28
      : 0;
  const inner = Math.max(
    side,
    astrolabe.showLunarMansions ? shadowSquareSide(astrolabe) - 15 : 0,
    astrolabe.pinHoleRadius / astrolabe.drawingScale,
  );
  const outer = astrolabe.shadowSquareRadius;
  const requested = Math.max(inner + 1, outer / (1 + (2 * astrolabe.signatureOffset) / 100));
  const context = { direction: 'inherit', lang: astrolabe.inscriptionLanguage } as const;
  // Allow for the width of both strokes when checking the finished outlines.
  const clearance = 0.2;
  function estimate(size: number, rows = metrics, adjustment = 0) {
    // Leave a small gap for the strokes and the tilt of letters at the ends of the arc.
    const gap = Math.max(0.5, size / 24);
    const inset = (i: number) => spacing * size * (rows.length - 1 - i);
    // At small offsets move the whole signature inward just enough for the descenders to clear the ring.
    let radius = requested;
    for (const [i, line] of rows.entries()) {
      for (const { left, right, bottom } of line.boxes) {
        // A glyph can rotate around a stem at either edge. Allow at most one em for its straight section because
        // long kashidas follow the arc.
        const span = Math.min(right - left, 1) * size;
        const limit = Math.sqrt(Math.max(0, (outer - gap) ** 2 - span ** 2));
        radius = Math.min(radius, limit + bottom * size + inset(i));
      }
    }
    // Measure how far the ink extends past the usable arc along each baseline.
    const radii = rows.map((_, i) => radius - inset(i) - adjustment);
    // Centre short lines on the bottom of the circle. As a line grows from half to three quarters
    // of the arc, gradually give the gaps at the shadow squares more weight.
    const balance = rows.map(({ width }, i) => {
      const r = radii[i];
      if (!side || r <= side) return 0;
      const fraction = (width * size) / (2 * r * Math.acos(side / r));
      return Math.max(0, Math.min(1, 4 * fraction - 2));
    });
    const excess = rows.map(({ boxes, centre }, i) => {
      const r = radii[i];
      if (!boxes.length) return -Infinity;
      let leftEnd = -Infinity,
        rightEnd = -Infinity;
      for (const { left, right, top } of boxes) {
        const topRadius = r - top * size;
        if (topRadius <= inner + gap) return Infinity;
        const arc = r * Math.acos((side + gap) / topRadius);
        leftEnd = Math.max(leftEnd, (centre - left) * size - arc);
        rightEnd = Math.max(rightEnd, (right - centre) * size - arc);
      }
      // A centred line can use half the difference in clearance between its ends.
      return Math.max(leftEnd, rightEnd) - (balance[i] * Math.abs(leftEnd - rightEnd)) / 2;
    });
    return { radii, balance, excess, fits: excess.every((value) => value <= 0) };
  }
  // Check the bent outlines only after the search has found a size or kashida length that fits the boxes.
  function place(size: number, rows = metrics, adjustment = 0) {
    const { radii, balance, excess, fits } = estimate(size, rows, adjustment);
    const angles = rows.map(() => Math.PI / 2);
    if (!fits || !size) return { radii, angles, excess, fits };
    let spill = 0;
    for (const [i, { runs, centre, boxes }] of rows.entries()) {
      if (!boxes.length) continue;
      const r = radii[i];
      let left = Infinity,
        right = Infinity;
      const points = runs.flatMap(({ text, face, middle }) => {
        const angle = Math.PI / 2 - ((middle - centre) * size) / r;
        return SVGToolKit.bentTextPoints(context, face, size, text, angle, r, -1);
      });
      // Balance a stretched line against the tops of its letters so the wider margins look even.
      let edge = side + clearance;
      if (rows[i].width > metrics[i].width) {
        const top = points.reduce((min, [, y]) => Math.min(min, y), Infinity);
        edge = Math.max(edge, top - clearance);
      }
      for (const [x, y] of points) {
        const distance = Math.hypot(x, y);
        spill = Math.max(spill, distance - outer + clearance);
        const arc = Math.acos(Math.min(1, edge / distance));
        const theta = Math.atan2(x, y);
        left = Math.min(left, arc + theta);
        right = Math.min(right, arc - theta);
      }
      const turn = (balance[i] * (left - right)) / 2;
      angles[i] += turn;
      if (turn > left || -turn > right) return { radii, angles, excess, fits: false };
    }
    // A wide letter can lean past the circle. Move all baselines together to keep the line spacing.
    if (spill > 0 && !adjustment) return place(size, rows, spill + 0.1);
    return { radii, angles, excess, fits: spill === 0 };
  }
  // Search in tenths of a percent, the smallest step the font size field accepts.
  const unit = FONT_SIZES.medium / 1000;
  function largest(high: number, measure: (size: number) => { fits: boolean }) {
    let low = 0;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (measure(mid * unit).fits) low = mid;
      else high = mid;
    }
    return low;
  }
  function fit(percent: number) {
    const limit = largest(Math.ceil((2 * outer) / unit), estimate);
    let tenths = Math.min(percent * 10, limit);
    let layout = place(tenths * unit);
    if (!layout.fits) {
      tenths = largest(Math.ceil(tenths), place);
      layout = place(tenths * unit);
    }
    return { tenths, layout };
  }
  function draw(ctx: GraphicsContext) {
    const fitted = fit(astrolabe.signatureFontSize);
    const size = fitted.tenths * unit;
    if (!size) return;
    let layout = fitted.layout;
    let rows = metrics;
    if (astrolabe.hasArabicScript && astrolabe.hasStretchedSignature) {
      // Allow one em above the innermost baseline and 3 units at each end for the stretch alone.
      const top = layout.radii[0] - size;
      const halfAngle = top > side ? Math.acos(side / top) : 0;
      for (const [i, parts] of lines.entries()) {
        const space = 2 * layout.radii[i] * halfAngle - 6;
        if (!rows[i].boxes.length || layout.excess[i] >= -0.25 || rows[i].width * size >= space) continue;
        const texts = parts.filter((_, j) => j % 2 === 0);
        const withStretch = (texts: string[], face: FontFamily) =>
          rows.with(i, measureSignatureLine(astrolabe, signature, numberFont, parts, { texts, face }));
        const width = (texts: string[], face: FontFamily) => {
          const trial = withStretch(texts, face);
          return estimate(size, trial).fits ? trial[i].width * size : Infinity;
        };
        const stretched = stretchWithin(signature, texts, width, space);
        const candidate = withStretch(stretched.texts, stretched.face);
        if (candidate[i].width * size > space) continue;
        const next = place(size, candidate);
        if (next.fits) {
          rows = candidate;
          layout = next;
        }
      }
    }
    ctx.save();
    ctx.className = 'signature';
    rows.forEach((line, i) => {
      const r = layout.radii[i];
      for (const { text, face, middle } of line.runs) {
        const angle = layout.angles[i] - ((middle - line.centre) * size) / r;
        SVGToolKit.fillBentText(ctx, face, size, text, angle, r, -1);
      }
    });
    ctx.restore();
  }
  return { maxPercent: () => fit(Infinity).tenths / 10, draw };
}

/** Largest font size percentage that fits the current signature. */
export function maxSignatureFontSize(fonts: FontFaceSet, astrolabe: Astrolabe): number {
  return signatureLayout(fonts, astrolabe)?.maxPercent() ?? Infinity;
}

/** Draw just the signature in the same coordinates as the back page. */
export function drawSignature(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.placePart(ctx, astrolabe);
  ctx.lineWidth = 0.1;
  signatureLayout(fonts, astrolabe)?.draw(ctx);
  return ctx;
}

function drawEOT(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const outerRadius = astrolabe.backInnerRadius - 13;
  const innerRadius = outerRadius / 4.0;
  const { daysInYear } = calendarYear(astrolabe);

  const angleOfDay = astrolabe.concentricCalendar ? undefined : offsetCalendarGeometry(astrolabe).angleOfDay;
  const points = AstroMath.equationOfTimePoints(
    innerRadius,
    outerRadius,
    AstroMath.getT(astrolabe.epochYear),
    angleOfDay,
    daysInYear,
  );
  ctx.beginPath();
  ctx.moveTo(points[0].x, -points[0].y);
  for (const point of points) {
    ctx.lineTo(point.x, -point.y);
  }
  ctx.stroke();
}

/**
 * Draws the back of the Astrolabe
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the back of the astrolabe
 */
export const createBack = svgPage(drawBackPage);

export function drawBackPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup

  SVGToolKit.registrationMarks(ctx, astrolabe);

  SVGToolKit.placePart(ctx, astrolabe);
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  SVGToolKit.buildThrone(ctx, astrolabe, 'back');
  ctx.save();
  buildBackLimb(ctx, fonts, astrolabe);
  ctx.restore();

  if (astrolabe.showZodiacAndCalendar) {
    ctx.save();
    if (astrolabe.concentricCalendar) {
      buildConcentricCalendarRing(ctx, fonts, astrolabe);
    } else {
      buildCalendarRing(ctx, fonts, astrolabe);
    }
    ctx.restore();
  }

  //print third and fourth quadrant
  ctx.save();
  buildShadowSquare(ctx, fonts, astrolabe);
  ctx.restore();

  signatureLayout(fonts, astrolabe)?.draw(ctx);
  if (astrolabe.showLunarMansions) {
    //Arcs
    ctx.save();
    buildLunarMansions(ctx, fonts, astrolabe);
    ctx.restore();
  }

  //print first and second quadrant
  ctx.save();
  if (astrolabe.topLeft === 'sine-scale' || astrolabe.topLeft === 'both') {
    //Sin cos grid
    ctx.save();
    SineGrid.buildSineGrid(ctx, astrolabe);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  buildUnequalHoursBack(ctx, fonts, astrolabe);
  ctx.restore();
  if (astrolabe.topRight === 'arcs-of-the-signs-equal' || astrolabe.topRight === 'arcs-of-the-signs-projected') {
    //Arcs
    ctx.save();
    if (astrolabe.topRight === 'arcs-of-the-signs-equal') {
      ArcsOfTheSigns.buildArcsOfSignsEqual(ctx, fonts, astrolabe);
    } else {
      ArcsOfTheSigns.buildArcsOfSignsProjected(ctx, fonts, astrolabe);
    }

    ctx.restore();
  }

  // EOT
  if (astrolabe.showEquationOfTime) {
    drawEOT(ctx, astrolabe);
  }
  ctx.restore();

  // mark pivot point
  // Mark pivot
  SVGToolKit.markPivot(ctx);

  return ctx;
}
