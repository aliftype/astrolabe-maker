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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/BackPrintEngine.java
 */

import { type LimbNumberForm, abjadOnLimb } from '../abjad.ts';
import { type AltitudeNumerals, Astrolabe } from '../astrolabe.ts';
import { elongate, insertKashida } from '../kashida.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toRadians } from '../math/astro-math.ts';
import { InterSect } from '../math/inter-sect.ts';
import * as ArcsOfTheSigns from './arcs-of-the-signs.ts';
import * as SineGrid from './sine-grid.ts';
import type { FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import * as ZodiacSigns from '../graphics/zodiac-signs.ts';

/**
 * Builds the default offset calendar ring
 */
function buildCalendarRing(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  let calendarRadius = myAstrolabe.backRimInnerRadius - 2; //inside the zodiac ring
  let count: number;
  let count2: number; // counters
  // Put day numbers between the ticks and the month names.
  const abjadForm = ALTITUDE_ABJAD_FORMS[myAstrolabe.altitudeNumerals];
  const useCells = myAstrolabe.backScaleLayout === 'cells';
  const numberBand = useCells ? 12 : 5;
  const depth = myAstrolabe.calendarDepth;

  let totalDays: number; //counter
  // ================ Draw Offset Calendar Ring =================
  const t = AstroMath.getT(myAstrolabe.epochYear); //Time in Julian centuries from J2000.0
  const lineOfApsides = AstroMath.angleOfLineOfApsides(t); //angle of line of apsides
  ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
  // draw Line of Apsides
  ctx.beginPath();
  ctx.moveTo(-myAstrolabe.backRimInnerRadius, 0);
  ctx.lineTo(myAstrolabe.backRimInnerRadius, 0);
  ctx.stroke();

  //step 2 find the offset and set the origin to it
  //orbital eccentricity for this date
  const eccentricityOfOrbit = 0.01670862 - 0.000042037 * t - 0.0000001236 * (t * t) + 0.00000000004 * (t * t * t);
  const delta = 2 * eccentricityOfOrbit * calendarRadius; //offset of calendar ring
  calendarRadius = calendarRadius - delta; // fit ring iside zodiac ring
  const numberInner = calendarRadius - (5 + numberBand);
  ctx.translate(-delta, 0); // center on calendar center

  //step 3 draw the ring outlines
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  ctx.fill(); //use fill to remove hidden parts of line of apsides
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
  const meanAnomaly = AstroMath.manom(t); // compute Mean Anomaly
  const calRotation = meanAnomaly + myAstrolabe.location.longitude / 365.0; //todo test for 0 long
  ctx.rotate(toRadians(-calRotation)); // line up calendar to proper orientation

  //step 5 draw calendar markings and label
  const increment = 360.0 / 365.0; // 360/365 number of degrees for each day tick
  for (count = 1; count <= 365; count++) {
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
    ctx.rotate(toRadians(-increment * Astrolabe.MONTHSDAYS[count]));
  }
  for (count = 0; count <= 11; count++) {
    // Mark every fifth day. The cell dividers span the whole band.
    for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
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
  if (myAstrolabe.inscriptionLanguage === 'arabic') {
    labelArabicMonths(ctx, fonts, myAstrolabe, calendarRadius - depth, numberInner, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.large}px serif`; // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.MONTHS[count],
        FONT_SIZES.large,
        -(totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * increment,
        calendarRadius - (depth - 2),
      );
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
  }
  if (useCells) {
    labelDayCells(ctx, fonts, myAstrolabe, abjadForm, numberInner, calendarRadius - 5, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.xSmall}px serif`; // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            abjadForm ? abjadOnLimb(count2, abjadForm) : myAstrolabe.scaleDigits(count2),
            FONT_SIZES.xSmall,
            -(totalDays * increment + count2 * increment - 1),
            calendarRadius - 9,
          );
        }
      }
      totalDays += Astrolabe.MONTHSDAYS[count];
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
function buildConcentricCalendarRing(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  const calendarRadius = myAstrolabe.backRimInnerRadius - 7; //inside the zodiac ring
  let count: number;
  let count2: number; // counters
  // Put day numbers between the ticks and the month names.
  const abjadForm = ALTITUDE_ABJAD_FORMS[myAstrolabe.altitudeNumerals];
  const useCells = myAstrolabe.backScaleLayout === 'cells';
  const numberBand = useCells ? 12 : 5;
  const depth = myAstrolabe.calendarDepth;
  const numberInner = calendarRadius - (5 + numberBand);

  // ================ Draw Concentric Calendar Ring =================
  const t = AstroMath.getT(myAstrolabe.epochYear); //Time in Julian centuries from J2000.0
  const lineOfApsides = AstroMath.angleOfLineOfApsides(t); //angle of line of apsides
  ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
  // draw Line of Apsides
  ctx.beginPath();
  ctx.moveTo(-myAstrolabe.backRimInnerRadius, 0);
  ctx.lineTo(myAstrolabe.backRimInnerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-lineOfApsides)); // rotate back

  // draw the ring outlines
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
  ctx.fill(); //use fill to remove hidden parts of line of apsides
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
  for (count = 0; count < 365; count++) {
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
    totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
  }

  totalDays = 0;
  for (count = 0; count <= 11; count++) {
    // Mark every fifth day. The cell dividers span the whole band.
    for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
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
    totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
  }
  const angleOfDay = (day: number) => -AstroMath.geolong(t + day * jDay);
  if (myAstrolabe.inscriptionLanguage === 'arabic') {
    labelArabicMonths(ctx, fonts, myAstrolabe, calendarRadius - depth, numberInner, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.large}px serif`; // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      const rotation = AstroMath.geolong(t + (totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * jDay);
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.MONTHS[count],
        FONT_SIZES.large,
        -rotation,
        calendarRadius - (depth - 2),
      );
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
  }
  if (useCells) {
    labelDayCells(ctx, fonts, myAstrolabe, abjadForm, numberInner, calendarRadius - 5, angleOfDay);
  } else {
    ctx.font = `${FONT_SIZES.xSmall}px serif`; // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            abjadForm ? abjadOnLimb(count2, abjadForm) : myAstrolabe.scaleDigits(count2),
            FONT_SIZES.xSmall,
            -rotation,
            calendarRadius - 9,
          );
        }
      }
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
  }
  // ================ End Draw Concentric Calendar Ring =================
}

/**
 * computes and draws the Unequal Hours scales
 */
function buildUnequalHoursBack(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  //compute size of arc that contains the scale and draw it
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const unequalRadius = myAstrolabe.backInnerRadius;
  let i: number;
  let ri: number;
  let myInterSect: InterSect;

  // ================ Draw Unequal Hours =================

  if (
    (myAstrolabe.topLeft === 'unequal-hours' || myAstrolabe.topLeft === 'both') &&
    myAstrolabe.topRight === 'unequal-hours'
  ) {
    //both first and second quadrants unequal hours
    ctx.beginPath();
    ctx.moveTo(-unequalRadius, 0);
    ctx.lineTo(unequalRadius, 0);
    ctx.arc(0, 0, unequalRadius, 0, toRadians(-180), true);
    ctx.stroke();
  } else if (myAstrolabe.topLeft === 'unequal-hours' || myAstrolabe.topLeft === 'both') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -unequalRadius);
    ctx.arc(0, 0, unequalRadius, toRadians(-90), toRadians(-180), true);
    ctx.closePath();
    ctx.stroke();
  } else if (myAstrolabe.topRight === 'unequal-hours') {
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

  if (myAstrolabe.topLeft === 'unequal-hours' || myAstrolabe.topLeft === 'both') {
    // draw unequal hour lines
    for (i = 1; i <= 6; i++) {
      ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
      myInterSect = new InterSect(0, ri, ri, 0, 0, unequalRadius);
      ctx.beginPath();
      ctx.arc(0, -ri, ri, toRadians(-leftIntersection(myInterSect)), toRadians(-270), true);
      ctx.stroke();
    }
  }

  if (myAstrolabe.topRight === 'unequal-hours') {
    // draw unequal hour lines
    for (i = 1; i <= 6; i++) {
      ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
      myInterSect = new InterSect(0, ri, ri, 0, 0, unequalRadius);
      ctx.beginPath();
      ctx.arc(0, -ri, ri, toRadians(-270), toRadians(-rightIntersection(myInterSect)), true);
      ctx.stroke();
    }
  }

  if (
    (myAstrolabe.topLeft === 'unequal-hours' || myAstrolabe.topLeft === 'both') &&
    myAstrolabe.topRight === 'unequal-hours'
  ) {
    //both first and second quadrants unequal hours
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    for (i = 1; i <= 11; i++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        myAstrolabe.scaleDigits(i),
        FONT_SIZES.xSmall,
        -(180 - i * 15),
        unequalRadius + 2,
      );
    }
  } else if (myAstrolabe.topLeft === 'unequal-hours' || myAstrolabe.topLeft === 'both') {
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    for (i = 1; i <= 6; i++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        myAstrolabe.scaleDigits(7 - i),
        FONT_SIZES.xSmall,
        -(90 + (i - 1) * 15),
        unequalRadius + 2,
      );
    }
  } else if (myAstrolabe.topRight === 'unequal-hours') {
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    for (i = 1; i <= 6; i++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        myAstrolabe.scaleDigits(i),
        FONT_SIZES.xSmall,
        -i * 15,
        unequalRadius + 2,
      );
    }
  }

  // ================ End Unequal Hours =================
}

/**
 * computes and draws the cotangent scale
 *
 * @param myAstrolabe the astrolabe object
 */
function buildCotangentScale(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // compute the radius of the scale. Should intersect corners of shadow squares, if any
  const cotangentRadius = myAstrolabe.backInnerRadius - 13;

  // rotate to place center of scale at 0 degrees and mark
  ctx.rotate(toRadians(90));
  ctx.beginPath();
  ctx.moveTo(cotangentRadius, 0);
  ctx.lineTo(cotangentRadius + 10, 0);
  ctx.stroke();

  let angle: number;
  let i: number;

  for (i = 1; i <= 21; i++) {
    angle = AstroMath.toDegrees(Math.atan(i / 7));
    ctx.rotate(toRadians(angle));
    ctx.beginPath();
    ctx.moveTo(cotangentRadius, 0);
    ctx.lineTo(cotangentRadius + 7, 0);
    ctx.stroke();
    if (i <= 12 || i === 14 || i === 16 || i === 18 || i === 21) {
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      SVGToolKit.drawInsideCircularText(ctx, myAstrolabe.scaleDigits(i), FONT_SIZES.xSmall, 0, cotangentRadius + 10);
    }
    ctx.rotate(toRadians(-angle));
  }

  for (i = 1; i <= 32; i++) {
    angle = AstroMath.toDegrees(Math.atan(i / 12));
    ctx.rotate(toRadians(-angle));
    ctx.beginPath();
    ctx.moveTo(cotangentRadius, 0);
    ctx.lineTo(cotangentRadius + 7, 0);
    ctx.stroke();
    if (i <= 10 || i === 12 || i === 14 || i === 16 || i === 18 || i === 20 || i === 24 || i === 28 || i === 32) {
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      SVGToolKit.drawInsideCircularText(ctx, myAstrolabe.scaleDigits(i), FONT_SIZES.xSmall, 0, cotangentRadius + 10);
    }
    ctx.rotate(toRadians(angle));
  }
  //rotate back
  ctx.rotate(toRadians(-+90));

  // draw scale rings
  const startAngle = 270 - AstroMath.toDegrees(Math.atan(21 / 7));
  const endAngle = 270 + AstroMath.toDegrees(Math.atan(32 / 12));
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius, toRadians(-startAngle), toRadians(-endAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius + 5, toRadians(-startAngle), toRadians(-endAngle), true);
  ctx.stroke();
}

/**
 * computes and draws the shadow squares
 */
function buildShadowSquare(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  const isArabic = myAstrolabe.inscriptionLanguage === 'arabic';
  const detailed = myAstrolabe.shadowSquareNumbers === 'detailed';
  //compute size of box
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  let shadowRadius = myAstrolabe.backInnerRadius;
  if (myAstrolabe.showCotangentScale) {
    //if we want to show the cotangent scale make room
    shadowRadius = shadowRadius - 13;
  }
  const shadowSide = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagoras
  let count: number;
  let div = 0.0;

  if (
    myAstrolabe.bottomRight === '7-shadow-square' ||
    myAstrolabe.bottomRight === '10-shadow-square' ||
    myAstrolabe.bottomRight === '12-shadow-square'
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
    if (myAstrolabe.bottomRight === '7-shadow-square') {
      div = 7.0;
    } else if (myAstrolabe.bottomRight === '10-shadow-square') {
      div = 10.0;
    } else if (myAstrolabe.bottomRight === '12-shadow-square') {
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
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 6, 0);
    ctx.lineTo(shadowSide - 6, shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.fill();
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
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide - 12, 0);
      ctx.lineTo(shadowSide - 12, shadowSide - 12);
      ctx.lineTo(0, shadowSide - 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      if (div === 10 && !detailed) {
        // mark 5 line
        ctx.fillText(myAstrolabe.scaleDigits(5), shadowSide / 2.0 - 8, shadowSide - 7);
        ctx.fillText(myAstrolabe.scaleDigits(5), shadowSide - 10, shadowSide / 2.0);
      }
      if (div === 12 && !detailed) {
        // mark 6 line
        ctx.fillText(myAstrolabe.scaleDigits(6), shadowSide / 2.0 - 8, shadowSide - 7);
        ctx.fillText(myAstrolabe.scaleDigits(6), shadowSide - 10, shadowSide / 2.0);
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
      numberShadowSquare(ctx, fonts, myAstrolabe, shadowSide, div, 1);
    } else {
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      ctx.fillText(myAstrolabe.scaleDigits(Math.round(div)), shadowSide - 16, shadowSide - 7); // round to get rid of decimal
    }
    if (isArabic) {
      labelArabicShadowSquare(ctx, fonts, myAstrolabe, shadowSide, 1);
    } else {
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, 'Umbra Recta', shadowSide / 2.0, shadowSide - 15);

      ctx.rotate(toRadians(-90));
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, 'Umbra Versa', -(shadowSide / 2.0), shadowSide - 15);
      ctx.rotate(toRadians(90));
    }
    // =============== End Right Shadow Square =================
  }

  if (
    myAstrolabe.bottomLeft === '7-shadow-square' ||
    myAstrolabe.bottomLeft === '10-shadow-square' ||
    myAstrolabe.bottomLeft === '12-shadow-square'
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
    if (myAstrolabe.bottomLeft === '7-shadow-square') {
      div = 7.0;
    } else if (myAstrolabe.bottomLeft === '10-shadow-square') {
      div = 10.0;
    } else if (myAstrolabe.bottomLeft === '12-shadow-square') {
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
    ctx.moveTo(0, 0);
    ctx.lineTo(-(shadowSide - 6), 0);
    ctx.lineTo(-(shadowSide - 6), shadowSide - 6);
    ctx.lineTo(0, shadowSide - 6);
    ctx.closePath();
    ctx.fill();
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
      ctx.moveTo(0, 0);
      ctx.lineTo(-(shadowSide - 12), 0);
      ctx.lineTo(-(shadowSide - 12), shadowSide - 12);
      ctx.lineTo(0, shadowSide - 12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      // mark mid line
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      if (div === 10 && !detailed) {
        ctx.fillText(myAstrolabe.scaleDigits(5), -(shadowSide / 2.0 - 6), shadowSide - 7);
        ctx.fillText(myAstrolabe.scaleDigits(5), -(shadowSide - 8), shadowSide / 2.0);
      }
      if (div === 12 && !detailed) {
        ctx.fillText(myAstrolabe.scaleDigits(6), -(shadowSide / 2.0 - 6), shadowSide - 7);
        ctx.fillText(myAstrolabe.scaleDigits(6), -(shadowSide - 8), shadowSide / 2.0);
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
      numberShadowSquare(ctx, fonts, myAstrolabe, shadowSide, div, -1);
    } else {
      // mark 45 line
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      ctx.fillText(myAstrolabe.scaleDigits(Math.round(div)), -(shadowSide - 9), shadowSide - 7);
    }
    if (isArabic) {
      labelArabicShadowSquare(ctx, fonts, myAstrolabe, shadowSide, -1);
    } else {
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, 'Umbra Recta', -(shadowSide / 2.0), shadowSide - 15);

      ctx.rotate(toRadians(90));
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, 'Umbra Versa', shadowSide / 2.0, shadowSide - 15);
      ctx.rotate(toRadians(-90));
    }
    // =============== End Left Shadow Square =================
  }

  if (myAstrolabe.bottomLeft === 'horizontal-shadow-scale') {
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

    for (count = 1; count < 7; count++) {
      // label
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      SVGToolKit.centerText(ctx, myAstrolabe.scaleDigits(count), -(count * 28 + 4), 19);
    }

    // =============== End Left Horz Shadow scale =================
  }

  if (myAstrolabe.bottomRight === 'horizontal-shadow-scale') {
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

    for (count = 1; count < 7; count++) {
      // label
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      SVGToolKit.centerText(ctx, myAstrolabe.scaleDigits(count), count * 28 + 4, 19);
    }

    // =============== End Right Horz Shadow scale =================
  }

  if (myAstrolabe.showCotangentScale) {
    ctx.save();
    buildCotangentScale(ctx, myAstrolabe);
    ctx.restore();
  }
}

/**
 * computes and draws the Lunar Mansions
 */
function buildLunarMansions(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  //compute size of shadow square box
  //Needed even if no shadow Squares are to be printed
  let count: number;
  let shadowRadius = myAstrolabe.backInnerRadius;
  if (myAstrolabe.showCotangentScale) {
    //if we want to show the cotangent scale make room
    shadowRadius = shadowRadius - 13;
  }
  let mansionRadius = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagorus
  mansionRadius = mansionRadius - 15; // make space for shadow square scales

  // ==================== Create Lunar Mansions ====================
  // mark background
  ctx.strokeStyle = ctx.fillStyle = '#ffffff'; // set to white
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-mansionRadius, 0);
  ctx.arc(0, 0, mansionRadius, toRadians(-180), -2 * Math.PI, true);
  ctx.closePath();
  ctx.fill();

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

  if (myAstrolabe.inscriptionLanguage === 'arabic') {
    labelArabicMansions(ctx, fonts, mansionRadius);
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
  for (count = 0; count < 28; count++) {
    ctx.fillText(Astrolabe.LUNARHOUSESNAMES[count], -(mansionRadius - 25), 5);
    ctx.rotate(toRadians(-6.43));
  }
  ctx.rotate(toRadians(180));
}

/**
 * Computes the markings for the back bezel
 */
function buildBackLimb(ctx: GraphicsContext, fonts: FontSet, myAstrolabe: Astrolabe): void {
  const outerRadius = myAstrolabe.materRadius;
  let count: number;
  let count1: number;
  // The altitude and zodiac numbers each take 12 units in cells or 5 with tick marks.
  // The sign names fill the rest of the rim. Scale the English names and symbols to fit.
  const abjadForm = ALTITUDE_ABJAD_FORMS[myAstrolabe.altitudeNumerals];
  const useCells = myAstrolabe.backScaleLayout === 'cells';
  const shift = useCells ? 7 : 0;
  const tickInner = outerRadius - 10 - shift;
  let degreeInner = outerRadius - 15;
  if (useCells) degreeInner = myAstrolabe.showZodiacAndCalendar ? outerRadius - 29 : tickInner;
  const rimInner = myAstrolabe.backRimInnerRadius;
  const nameScale = (degreeInner - rimInner) / 15;
  const nameCentre = (degreeInner + rimInner) / 2;

  // ==================== Create Back ====================
  // Draw outer circle
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius, 0, 2 * Math.PI);
  ctx.stroke();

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
  if (myAstrolabe.showZodiacAndCalendar) {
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

  if (myAstrolabe.showZodiacAndCalendar) {
    if (myAstrolabe.zodiacSymbols) {
      //Mark Zodiac symbols
      ctx.save();
      ctx.rotate(toRadians(75));
      for (count = 0; count <= 11; count++) {
        const scale = 0.35 * nameScale;
        ZodiacSigns.placeSignNumAt(ctx, count + 1, { x: 0, y: -(nameCentre + 0.5 * nameScale) }, scale, scale);
        ctx.rotate(toRadians(-30));
      }
      ctx.restore();
    } else if (myAstrolabe.inscriptionLanguage === 'arabic') {
      labelArabicSigns(ctx, fonts, rimInner, degreeInner);
    } else {
      //Mark Zodiac Labels
      const size = SVGToolKit.labelSizeAtMost(FONT_SIZES.large * nameScale);
      ctx.font = `${size}px serif`;
      for (count = 0; count <= 11; count++) {
        const radius = nameCentre - size / 4;
        SVGToolKit.drawOutsideCircularText(ctx, Astrolabe.ZODIAC[count], size, -(count * 30 + 15), radius);
      }
    }

    //Mark Zodiac Degrees
    if (useCells) {
      labelZodiacCells(ctx, fonts, myAstrolabe, abjadForm, degreeInner, tickInner);
    } else {
      ctx.font = `${FONT_SIZES.xSmall}px serif`;
      for (count = 0; count <= 11; count++) {
        for (count1 = 1; count1 <= 3; count1++) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            abjadForm ? abjadOnLimb(count1 * 10, abjadForm) : myAstrolabe.scaleDigits(count1 * 10),
            FONT_SIZES.xSmall,
            -(count * 30 + count1 * 10 - 1),
            outerRadius - 14,
          );
        }
      }
    }
  }

  //Mark degrees
  if (useCells) {
    labelAltitudeCells(ctx, fonts, myAstrolabe, abjadForm, outerRadius - 5 - shift);
  } else {
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    const interval = myAstrolabe.altitudeNumbering;
    for (count = interval; count <= 90; count += interval) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        abjadForm ? abjadOnLimb(count, abjadForm) : myAstrolabe.scaleDigits(count),
        FONT_SIZES.xSmall,
        -(count - 1),
        outerRadius - 4,
      );
    }
    for (count = interval; count <= 90; count += interval) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        abjadForm ? abjadOnLimb(count, abjadForm) : myAstrolabe.scaleDigits(count),
        FONT_SIZES.xSmall,
        -(180 - count + 1),
        outerRadius - 4,
      );
    }
    if (myAstrolabe.altitudeQuadrants === 'all') {
      for (count = interval; count <= 90; count += interval) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          abjadForm ? abjadOnLimb(count, abjadForm) : myAstrolabe.scaleDigits(count),
          FONT_SIZES.xSmall,
          count - 1,
          outerRadius - 4,
        );
      }
      for (count = interval; count <= 90; count += interval) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          abjadForm ? abjadOnLimb(count, abjadForm) : myAstrolabe.scaleDigits(count),
          FONT_SIZES.xSmall,
          180 - count + 1,
          outerRadius - 4,
        );
      }
    }
  }

  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ==================== End Create Back ====================
}

/** The form of the numbers on each abjad altitude scale. */
const ALTITUDE_ABJAD_FORMS: Partial<Record<AltitudeNumerals, LimbNumberForm>> = {
  abjad: 'full',
  'abjad-single-letters': 'single-letters',
};

/** The largest size for labels fitted to the back's rings. */
const RING_LABEL_SIZE = FONT_SIZES.medium;

/**
 * Count from the east–west line to 90° at the throne or bottom. Centre outward-facing labels in the 5° cells ending
 * at their values.
 */
function labelAltitudeCells(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  form: LimbNumberForm | undefined,
  innerRadius: number,
): void {
  const face = fonts.get('arabic')!.forNumbers();
  const interval = myAstrolabe.altitudeNumbering;
  const altitudes = Array.from({ length: 90 / interval }, (_, i) => interval * (i + 1));
  const labels = altitudes.map((altitude) => (form ? abjadOnLimb(altitude, form) : myAstrolabe.scaleDigits(altitude)));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    labels,
    innerRadius,
    myAstrolabe.materRadius,
    toRadians(5),
    1,
    RING_LABEL_SIZE,
    1,
  );
  // Measure cell centres clockwise from east. Angles above the east–west line are negative.
  const sides = myAstrolabe.altitudeQuadrants === 'all' ? [-1, 1] : [-1];
  for (const side of sides) {
    altitudes.forEach((altitude, i) => {
      for (const centre of [altitude - 2.5, 180 - altitude + 2.5]) {
        SVGToolKit.fillBentText(ctx, face, size, labels[i], toRadians(side * centre), baselineRadius, 1);
      }
    });
  }
}

/**
 * Labels the degrees of each sign in the band between the given radii in the selected numerals, as often as the
 * altitude scale: each number is centred in the 5° cell ending at its value, with the tops of the letters pointing
 * out. The signs run counterclockwise from Aries at the east point.
 */
function labelZodiacCells(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  form: LimbNumberForm | undefined,
  innerRadius: number,
  outerRadius: number,
): void {
  const face = fonts.get('arabic')!.forNumbers();
  const interval = myAstrolabe.altitudeNumbering;
  const degrees = Array.from({ length: 30 / interval }, (_, i) => interval * (i + 1));
  const labels = degrees.map((degree) => (form ? abjadOnLimb(degree, form) : myAstrolabe.scaleDigits(degree)));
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
 * Start with Aries at the east point and proceed anticlockwise. Centre the Arabic names facing outwards and stretch
 * them with kashidas to within 3 units of each end.
 */
function labelArabicSigns(ctx: GraphicsContext, fonts: FontSet, innerRadius: number, outerRadius: number): void {
  const face = fonts.get('arabic')!;
  const names = Astrolabe.ARABIC_ZODIAC.map((name) => insertKashida(name));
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
  names.forEach((name, sign) => {
    const elongated = elongate(face, name, size, width);
    SVGToolKit.fillBentText(ctx, elongated, size, name, toRadians(-(30 * sign + 15)), baselineRadius, 1);
  });
}

/**
 * Count signs and lunar mansions anticlockwise from Aries on the left. Use 15° cells in the outer 16 units for
 * inward-facing signs, with 3 units clear at each end.
 *
 * Set the mansions radially 20 to 55 units from the rim in 6.43° cells, reading inwards as on Oxford 38862. Stretch
 * the names with kashidas to a common length of two thirds of the cell or the longest name, whichever is greater.
 */
function labelArabicMansions(ctx: GraphicsContext, fonts: FontSet, radius: number): void {
  const face = fonts.get('arabic')!;
  const signs = Astrolabe.ARABIC_ZODIAC.map((name) => insertKashida(name));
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
  signs.forEach((name, sign) => {
    const elongated = elongate(face, name, size, width);
    SVGToolKit.fillBentText(ctx, elongated, size, name, toRadians(172.5 - 15 * sign), baselineRadius, -1);
  });

  // Centre the unmarked ink on a shared baseline. Leave one unit of clearance at the cell midpoint and 3 units at
  // either end. Keep marks inside the cell. Stretch all names to two thirds of the cell length or the minimum width
  // of the longest name, whichever is greater.
  const [inner, outer] = [radius - 55, radius - 20];
  const names = Astrolabe.ARABIC_LUNAR_MANSIONS.map((name) => insertKashida(name));
  const boxes = names.map((name) => face.inkBox(name, 1));
  const boxesWithoutMarks = names.map((name) => face.inkBoxWithoutMarks(name, 1));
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
  const narrowest = names.map((name) => elongate(face, name, nameSize, 0).inkBox(name, nameSize));
  const length = Math.max(((outer - inner) * 2) / 3 - 3, ...narrowest.map(({ left, right }) => right - left));
  const middle = outer - 3 - length / 2;
  ctx.save();
  ctx.font = `${nameSize}px arabic`;
  ctx.direction = 'rtl';
  ctx.lang = 'ar';
  names.forEach((name, mansion) => {
    // Rotate the cell so the Arabic name starts at the wider, outer end.
    const angle = 180 - (mansion + 0.5) * 6.43;
    ctx.setFont(elongate(face, name, nameSize, length));
    ctx.save();
    ctx.rotate(toRadians(angle));
    SVGToolKit.centerText(ctx, name, middle, inkMiddle * nameSize);
    ctx.restore();
  });
  ctx.setFont(face);
  ctx.restore();
}

/** Numbering interval for each shadow square size, in units. */
const SHADOW_NUMBERING: Record<number, number> = { 7: 1, 10: 2, 12: 3 };

/**
 * Follow Ibn al-Ṣaffār's names. Place «الظل المبسوط» along the bottom and «الظل المنكوس» up the outer edge. Allow 2
 * units of clearance and keep the labels beyond the lunar mansion arc.
 *
 * Mark every third unit on a 12-unit square (Oxford 37148), every unit on a 7-unit square (Oxford 41763) and
 * alternate units on a 10-unit square. Label the diagonal once. Centre the numbers on one baseline, excluding marks.
 */
function numberShadowSquare(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  side: number,
  units: number,
  sign: 1 | -1,
): void {
  const face = fonts.get('arabic')!;
  const numberFace = face.forNumbers();
  const form = ALTITUDE_ABJAD_FORMS[myAstrolabe.altitudeNumerals];
  const band = side - 9;
  const step = SHADOW_NUMBERING[units];
  const label = (value: number) => (form ? abjadOnLimb(value, form) : String(value));
  const numbers = Array.from({ length: units / step }, (_, i) => label(step * (i + 1)));
  const inkMiddle = SVGToolKit.inkMiddleWithoutMarks(numberFace, numbers, FONT_SIZES.small);
  const write = (text: string, x: number, y: number) => SVGToolKit.centerText(ctx, text, x, y + inkMiddle);
  ctx.save();
  ctx.direction = 'rtl';
  ctx.lang = 'ar';
  ctx.setFont(numberFace);
  ctx.font = `${FONT_SIZES.small}px arabic`;
  for (let value = step; value < units; value += step) {
    write(label(value), (sign * band * value) / units, band);
    write(label(value), sign * band, (band * value) / units);
  }
  const last = label(units);
  const { left, right } = numberFace.inkBoxWithoutMarks(last, FONT_SIZES.small);
  write(last, sign * (band - (right - left) / 2 - 1.5), band);
  ctx.restore();
}

/** Write Ibn al-Ṣaffār's «الظل المبسوط» along the bottom and «الظل المنكوس» up the outer side. */
function labelArabicShadowSquare(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  side: number,
  sign: 1 | -1,
): void {
  const face = fonts.get('arabic')!;
  ctx.save();
  ctx.direction = 'rtl';
  ctx.lang = 'ar';
  ctx.setFont(face);
  ctx.font = `${FONT_SIZES.medium}px arabic`;
  const labels = [insertKashida('الظل المبسوط'), insertKashida('الظل المنكوس')];
  const ascent = Math.max(...labels.map((label) => face.inkBox(label, FONT_SIZES.medium).top));
  // Start the labels beyond the lunar mansions arc, which crosses their baseline.
  const baseline = side - 15;
  const start = myAstrolabe.showLunarMansions ? Math.sqrt(baseline ** 2 - (baseline - ascent) ** 2) + 2 : 2;
  const length = side - 17 - ascent - start;
  labels.forEach((label, i) => {
    ctx.setFont(elongate(face, label, FONT_SIZES.medium, length));
    ctx.save();
    if (i) ctx.rotate(toRadians(-90 * sign));
    SVGToolKit.centerText(ctx, label, (i ? -sign : sign) * (start + length / 2), baseline);
    ctx.restore();
  });
  ctx.setFont(face);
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
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  innerRadius: number,
  outerRadius: number,
  angleOfDay: (day: number) => number,
): void {
  const face = fonts.get('arabic')!;
  const names = Astrolabe.ARABIC_MONTHS[myAstrolabe.arabicMonths].map((name) => insertKashida(name));
  // Fit every name within February, the shortest month.
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    names,
    innerRadius,
    outerRadius,
    toRadians(daySpan(angleOfDay, 31, 59)),
    1,
    RING_LABEL_SIZE,
    1,
  );
  let start = 0;
  names.forEach((name, month) => {
    const end = start + Astrolabe.MONTHSDAYS[month];
    const elongated = elongate(face, name, size, toRadians(daySpan(angleOfDay, start, end)) * baselineRadius - 6);
    SVGToolKit.fillBentText(ctx, elongated, size, name, toRadians(angleOfDay((start + end) / 2)), baselineRadius, 1);
    start = end;
  });
}

/**
 * Numbers the days of each month in the calendar band between the given radii in the selected numerals, as often as
 * the altitude scale but not at the end of a month, each number centred in the 5-day cell ending at its day with the
 * tops of the letters pointing out. The angle of a day, counted in days from the start of the year, is in degrees
 * clockwise.
 */
function labelDayCells(
  ctx: GraphicsContext,
  fonts: FontSet,
  myAstrolabe: Astrolabe,
  form: LimbNumberForm | undefined,
  innerRadius: number,
  outerRadius: number,
  angleOfDay: (day: number) => number,
): void {
  const face = fonts.get('arabic')!.forNumbers();
  const interval = myAstrolabe.altitudeNumbering;
  const days = Array.from({ length: 30 / interval }, (_, i) => interval * (i + 1));
  const labels = days.map((day) => (form ? abjadOnLimb(day, form) : myAstrolabe.scaleDigits(day)));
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
  for (const length of Astrolabe.MONTHSDAYS) {
    days.forEach((day, i) => {
      if (day < length) {
        const angle = toRadians(angleOfDay(start + day - 2.5));
        SVGToolKit.fillBentText(ctx, face, size, labels[i], angle, baselineRadius, 1);
      }
    });
    start += length;
  }
}

/**
 * Labels the back of the Astrolabe
 *
 * @param myAstrolabe the astrolabe object
 */
function labelBack(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // get labels
  const owner = myAstrolabe.userName;

  // determine label positions
  let ownerPos: number;

  if (myAstrolabe.showCotangentScale) {
    // make room
    ownerPos = myAstrolabe.backInnerRadius - 24;
  } else {
    ownerPos = myAstrolabe.backInnerRadius - 11;
  }
  ctx.font = `${FONT_SIZES.medium}px serif`;

  if (owner.length > 0 && owner !== 'Your Name') {
    SVGToolKit.centerText(ctx, myAstrolabe.scaleDigits(owner), 0, ownerPos);
  }
}

function drawEOT(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  const outerRadius = myAstrolabe.backInnerRadius - 13;
  const innerRadius = outerRadius / 4.0;

  const points = AstroMath.equationOfTimePoints(innerRadius, outerRadius, AstroMath.getT(myAstrolabe.epochYear));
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
 * @param myAstrolabe the astrolabe object
 * @returns returns the svg code for drawing the back of the astrolabe
 */
export function createBack(fonts: FontSet, myAstrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts);

  // setup

  if (myAstrolabe.showRegistrationMarks) {
    SVGToolKit.registrationMarks(ctx);
  }

  ctx.translate(306, 396);
  ctx.lineWidth = 0.1;

  if (myAstrolabe.showThrone) {
    ctx.save();
    if (myAstrolabe.shapeOption === 'octagonal') {
      SVGToolKit.buildMaterThrone2(ctx, myAstrolabe);
    } else {
      SVGToolKit.buildMaterThrone(ctx, myAstrolabe);
    }
    ctx.restore();
  }
  if (myAstrolabe.shapeOption === 'octagonal') {
    ctx.save();
    SVGToolKit.buildOctagon(ctx, myAstrolabe);
    ctx.restore();
  }
  ctx.save();
  buildBackLimb(ctx, fonts, myAstrolabe);
  ctx.restore();

  if (myAstrolabe.showZodiacAndCalendar) {
    ctx.save();
    if (myAstrolabe.concentricCalendar) {
      buildConcentricCalendarRing(ctx, fonts, myAstrolabe);
    } else {
      buildCalendarRing(ctx, fonts, myAstrolabe);
    }
    ctx.restore();
  }

  //print third and fourth quadrant
  ctx.save();
  buildShadowSquare(ctx, fonts, myAstrolabe);
  ctx.restore();

  labelBack(ctx, myAstrolabe);
  if (myAstrolabe.showLunarMansions) {
    //Arcs
    ctx.save();
    buildLunarMansions(ctx, fonts, myAstrolabe);
    ctx.restore();
  }

  //print first and second quadrant
  ctx.save();
  if (myAstrolabe.topLeft === 'sine-scale' || myAstrolabe.topLeft === 'both') {
    //Sin cos grid
    ctx.save();
    SineGrid.buildSineGrid(ctx, myAstrolabe);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  buildUnequalHoursBack(ctx, myAstrolabe);
  ctx.restore();
  if (myAstrolabe.topRight === 'arcs-of-the-signs-equal' || myAstrolabe.topRight === 'arcs-of-the-signs-projected') {
    //Arcs
    ctx.save();
    if (myAstrolabe.topRight === 'arcs-of-the-signs-equal') {
      ArcsOfTheSigns.buildArcsOfSignsEqual(ctx, myAstrolabe);
    } else {
      ArcsOfTheSigns.buildArcsOfSignsProjected(ctx, myAstrolabe);
    }

    ctx.restore();
  }

  // EOT
  if (myAstrolabe.showEquationOfTime) {
    drawEOT(ctx, myAstrolabe);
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
