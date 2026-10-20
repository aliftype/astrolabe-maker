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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/horary/AdvancedHoraryQuadrant.java
 */

/**
 * This Plugin will calculate the components of Horary Quadrant and
 * print the results to an SVG file. Note that
 * This file is static with no inputs. Software is included for reference.
 *
 * link      https://www.astrolabeproject.com
 * link      https://web.archive.org/web/20170315132439/http://www.astrolabes.org/
 */

import type { Astrolabe } from '../astrolabe.ts';
import type { Location } from '../location.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toDegrees, toRadians } from '../math/astro-math.ts';
import type { FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

// todo: needs limits on latitude, move latitude label out of the way, look at redoing to add color and set up for cutting

/**
 * computes and draws the shadow squares
 */
function drawShadowSquare(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  //compute size of box
  const shadowRadius = 403.0;
  const shadowSide = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagoras
  const div = 12.0;

  // Shadow square
  //Draw bottom right
  // =============== Create Shadow Square =================
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(shadowSide, 0);
  ctx.lineTo(shadowSide, shadowSide);
  ctx.lineTo(0, shadowSide);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);

  for (let count = 1; count < div; count++) {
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
  ctx.lineTo(shadowSide - 12, 0);
  ctx.lineTo(shadowSide - 12, shadowSide - 12);
  ctx.lineTo(0, shadowSide - 12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.moveTo(0, 0);
  ctx.lineTo(shadowSide - 12, 0);
  ctx.lineTo(shadowSide - 12, shadowSide - 12);
  ctx.lineTo(0, shadowSide - 12);
  ctx.closePath();
  ctx.stroke();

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
  ctx.lineTo(shadowSide - 24, 0);
  ctx.lineTo(shadowSide - 24, shadowSide - 24);
  ctx.lineTo(0, shadowSide - 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';

  // mark 6 line
  ctx.font = `${FONT_SIZES.large}px serif`;
  ctx.fillText(astrolabe.scaleDigits(6), shadowSide / 2.0 - 17, shadowSide - 15);
  ctx.fillText(astrolabe.scaleDigits(6), shadowSide - 20, shadowSide / 2.0 - 12);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(shadowSide - 24, 0);
  ctx.lineTo(shadowSide - 24, shadowSide - 24);
  ctx.lineTo(0, shadowSide - 24);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);

  // mark 45 line
  ctx.lineTo(shadowSide, shadowSide); // 45 line
  ctx.stroke();
  ctx.font = `${FONT_SIZES.large}px serif`;
  ctx.fillText(astrolabe.scaleDigits(12), shadowSide - 31, shadowSide - 15);

  // =============== End Right Shadow Square =================
}

function drawOutline(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // draw outlines
  ctx.translate(-36, -36);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(540, 0);
  ctx.lineTo(540, 36);
  ctx.lineTo(36, 36);
  ctx.lineTo(36, 540);
  ctx.lineTo(0, 540);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(36, 36, 504, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.font = `${FONT_SIZES.large}px serif`;

  const latDegrees = myAstrolabe.location.latDegrees;
  const latMinutes = myAstrolabe.location.latMinutes;
  const degreeString = latDegrees + '° '; //260 is degree symbol
  let minuteString: string;
  if (latMinutes < 10) {
    minuteString = '0' + latMinutes + '′';
  } else {
    minuteString = latMinutes + '′';
  }
  const label = myAstrolabe.scaleDigits(degreeString + minuteString);
  ctx.fillText(label, 72, 490);
}

function drawDegreeScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // draw arcs
  // degree scale
  ctx.beginPath();
  ctx.arc(0, 0, 494, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 490, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();

  // create 1 degree marks
  for (let count = 1; count <= 90; count++) {
    ctx.beginPath();
    ctx.moveTo(490, 0);
    ctx.lineTo(494, 0);
    ctx.stroke();
    ctx.rotate(toRadians(1));
  }
  ctx.rotate(toRadians(-90));

  // create 5 degree marks
  for (let count = 1; count <= 18; count++) {
    ctx.beginPath();
    ctx.moveTo(490, 0);
    ctx.lineTo(498, 0);
    ctx.stroke();
    ctx.rotate(toRadians(5));
  }
  ctx.rotate(toRadians(-90));

  // create 10 degree marks
  for (let count = 1; count <= 9; count++) {
    ctx.beginPath();
    ctx.moveTo(490, 0);
    ctx.lineTo(504, 0);
    ctx.stroke();
    ctx.rotate(toRadians(10));
  }
  ctx.rotate(toRadians(-90));

  //Mark degrees
  ctx.font = `${FONT_SIZES.medium}px serif`;
  for (let count = 1; count <= 9; count++) {
    SVGToolKit.drawInsideCircularText(
      ctx,
      astrolabe.scaleDigits(count * 10),
      FONT_SIZES.medium,
      -(-90 + count * 10 - 0.75),
      502,
    );
  }
}

function drawCotangentScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const cotangentRadius = 475;

  // draw arcs
  // cotangent scale

  // rotate to place center of scale at 0 degrees and mark
  ctx.rotate(toRadians(90));
  ctx.beginPath();
  ctx.moveTo(cotangentRadius, 0);
  ctx.lineTo(cotangentRadius + 10, 0);
  ctx.stroke();

  let angle: number;
  for (let i = 1; i <= 48; i++) {
    angle = toDegrees(Math.atan(i / 12));
    ctx.rotate(toRadians(-angle));
    ctx.beginPath();
    ctx.moveTo(cotangentRadius, 0);
    ctx.lineTo(cotangentRadius + 7, 0);
    ctx.stroke();
    if (
      i <= 10 ||
      i === 12 ||
      i === 14 ||
      i === 16 ||
      i === 18 ||
      i === 20 ||
      i === 24 ||
      i === 28 ||
      i === 32 ||
      i === 36 ||
      i === 40 ||
      i === 44 ||
      i === 48
    ) {
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(i), FONT_SIZES.medium, 0, cotangentRadius + 13);
    }
    ctx.rotate(toRadians(angle));
  }
  //rotate back
  ctx.rotate(toRadians(-90));

  // draw scale rings
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, cotangentRadius + 5, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
}

function drawTick(ctx: GraphicsContext, alt: number, start: number, end: number, text: string): void {
  ctx.rotate(toRadians(-alt));
  ctx.beginPath();
  ctx.moveTo(0, -start);
  ctx.lineTo(0, -end);
  ctx.stroke();
  ctx.rotate(toRadians(alt));
  if (text !== '') {
    ctx.font = `${FONT_SIZES.medium}px serif`;
    const test = alt + 180;
    if (end === 438) {
      SVGToolKit.drawInsideCircularText(ctx, text, FONT_SIZES.medium, -(-89.4 + test), 430);
    } else if (start === 440) {
      SVGToolKit.drawInsideCircularText(ctx, text, FONT_SIZES.medium, -(-90.6 + test), 453);
    }
  }
}

function drawCalendarScale(ctx: GraphicsContext, epochYear: number, location: Location): void {
  let alt: number;
  const year = epochYear;
  // draw arcs
  // Calendar scale
  ctx.beginPath();
  ctx.arc(0, 0, 403, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();

  alt = AstroMath.solarNoonAltitude(11, 22, year, location);
  drawTick(ctx, alt - 183, 423, 455, '');
  const lowAngle = alt - 3 + 270;
  alt = AstroMath.solarNoonAltitude(5, 21, year, location);
  drawTick(ctx, alt - 177, 423, 455, '');
  const highAngle = alt + 3 + 270;
  ctx.beginPath();
  ctx.arc(0, 0, 423, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 433, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 438, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 440, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 445, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 455, toRadians(-lowAngle), toRadians(-highAngle), true);
  ctx.stroke();

  alt = AstroMath.solarNoonAltitude(0, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'J');
  alt = AstroMath.solarNoonAltitude(0, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(0, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(0, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(0, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(0, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(0, 30, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');

  alt = AstroMath.solarNoonAltitude(1, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'F');
  alt = AstroMath.solarNoonAltitude(1, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(1, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(1, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(1, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(1, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');

  alt = AstroMath.solarNoonAltitude(2, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'M');
  alt = AstroMath.solarNoonAltitude(2, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(2, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(2, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(2, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(2, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(2, 30, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');

  alt = AstroMath.solarNoonAltitude(3, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'A');
  alt = AstroMath.solarNoonAltitude(3, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(3, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(3, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(3, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(3, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');

  alt = AstroMath.solarNoonAltitude(4, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'M');
  alt = AstroMath.solarNoonAltitude(4, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(4, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(4, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(4, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(4, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(4, 30, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');

  alt = AstroMath.solarNoonAltitude(5, 1, year, location) - 180;
  drawTick(ctx, alt, 423, 438, 'J');
  alt = AstroMath.solarNoonAltitude(5, 5, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(5, 10, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(5, 15, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(5, 20, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
  alt = AstroMath.solarNoonAltitude(5, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');

  alt = AstroMath.solarNoonAltitude(6, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'J');
  alt = AstroMath.solarNoonAltitude(6, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(6, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(6, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(6, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(6, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(6, 30, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');

  alt = AstroMath.solarNoonAltitude(7, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'A');
  alt = AstroMath.solarNoonAltitude(7, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(7, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(7, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(7, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(7, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(7, 30, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');

  alt = AstroMath.solarNoonAltitude(8, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'S');
  alt = AstroMath.solarNoonAltitude(8, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(8, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(8, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(8, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(8, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');

  alt = AstroMath.solarNoonAltitude(9, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'O');
  alt = AstroMath.solarNoonAltitude(9, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(9, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(9, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(9, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(9, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(9, 30, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');

  alt = AstroMath.solarNoonAltitude(10, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'N');
  alt = AstroMath.solarNoonAltitude(10, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(10, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(10, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(10, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(10, 25, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');

  alt = AstroMath.solarNoonAltitude(11, 1, year, location) - 180;
  drawTick(ctx, alt, 440, 455, 'D');
  alt = AstroMath.solarNoonAltitude(11, 5, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(11, 10, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(11, 15, year, location) - 180;
  drawTick(ctx, alt, 440, 445, '');
  alt = AstroMath.solarNoonAltitude(11, 20, year, location) - 180;
  drawTick(ctx, alt, 440, 449, '');
  alt = AstroMath.solarNoonAltitude(11, 25, year, location) - 180;
  drawTick(ctx, alt, 433, 438, '');
  alt = AstroMath.solarNoonAltitude(11, 30, year, location) - 180;
  drawTick(ctx, alt, 429, 438, '');
}

function drawUnequalHours(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // mark unequal hour lines
  // draw arcs
  // unequal hours
  ctx.beginPath();
  ctx.moveTo(382, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(0, 382);
  ctx.arc(0, 0, 403, toRadians(-270), -2 * Math.PI, true);
  ctx.clip();
  let ri: number;
  for (let count = 1; count <= 6; count++) {
    ri = 403 / (2 * Math.sin(toRadians(15 * count)));
    ctx.beginPath();
    ctx.arc(ri, 0, ri, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
  }

  //Mark unequal hours
  ctx.font = `${FONT_SIZES.medium}px serif`;
  for (let count = 1; count <= 5; count++) {
    SVGToolKit.drawInsideCircularText(
      ctx,
      astrolabe.scaleDigits(count),
      FONT_SIZES.medium,
      -(-90 + count * 15 + 0.5),
      398,
    );
  }
}

function drawSineScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const scaleLength = 403.0;
  // draw box 403
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -15);
  ctx.lineTo(scaleLength, -15);
  ctx.lineTo(scaleLength, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(scaleLength, -5);
  ctx.stroke();
  //mark ticks
  const interval = scaleLength / 100.0;
  for (let i = 1; i < 100; i++) {
    ctx.beginPath();
    ctx.moveTo(interval * i, 0);
    if (i === 10 || i === 20 || i === 30 || i === 40 || i === 50 || i === 60 || i === 70 || i === 80 || i === 90) {
      ctx.lineTo(interval * i, -15);
      ctx.stroke();
      ctx.font = `${FONT_SIZES.medium}px serif`;
      SVGToolKit.centerText(ctx, astrolabe.scaleDigits(i), interval * i, -7);
    } else {
      ctx.lineTo(interval * i, -5);
      ctx.stroke();
    }
  }

  // draw cosine curve
  ctx.beginPath();
  ctx.arc(0, scaleLength / 2.0, scaleLength / 2.0, toRadians(-270), toRadians(-90), true);
  ctx.stroke();

  // draw obliquity arc
  // radius is the Sine of the obliquity angle times the radius of the scale
  const obl = AstroMath.obliquity(AstroMath.getT(astrolabe.epochYear));
  const oblRadius = Math.sin(toRadians(obl)) * scaleLength;
  ctx.beginPath();
  ctx.arc(0, 0, oblRadius, toRadians(-270), 0, true);
  ctx.stroke();
}

export function printQuadrant(fonts: FontSet, myAstrolabe: Astrolabe): string {
  const epochYear = myAstrolabe.epochYear;
  const ctx = new GraphicsContext(fonts);

  // setup
  SVGToolKit.registrationMarks(ctx, myAstrolabe);
  ctx.translate(72, 162);
  ctx.lineWidth = 0.4;
  ctx.save();

  drawShadowSquare(ctx, myAstrolabe);
  ctx.restore();
  ctx.save();
  drawDegreeScale(ctx, myAstrolabe);
  ctx.restore();
  ctx.save();
  drawCotangentScale(ctx, myAstrolabe);
  ctx.restore();
  ctx.save();
  drawCalendarScale(ctx, epochYear, myAstrolabe.location);
  ctx.restore();
  ctx.save();
  drawSineScale(ctx, myAstrolabe);
  ctx.restore();
  ctx.save();
  drawOutline(ctx, myAstrolabe);
  ctx.restore();
  drawUnequalHours(ctx, myAstrolabe);

  return ctx.toSVG();
}
