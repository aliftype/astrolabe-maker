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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/sine/SineQuadrant.java
 */

/**
 * This Plugin will calculate the components of the Sine Quadrant and
 * print the results to an SVG file. Note that
 * This file is static with no inputs. Software is included for reference.
 *
 * link      https://www.astrolabeproject.com
 * link      https://web.archive.org/web/20170315132439/http://www.astrolabes.org/
 */

import type { Astrolabe } from '../astrolabe.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toRadians } from '../math/astro-math.ts';
import type { FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

function drawOutline(ctx: GraphicsContext): void {
  //459 limb - 36 = 423 (540)
  // ================ Draw Outlines =================
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(540, 0);
  ctx.lineTo(540, 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 540);
  ctx.lineTo(36, 540);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(36, 36, 504, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(540, 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 13);
  ctx.lineTo(540, 13);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 33);
  ctx.lineTo(540, 33);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 36);
  ctx.lineTo(540, 36);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(10, 540);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 13);
  ctx.lineTo(13, 540);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(33, 13);
  ctx.lineTo(33, 540);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, 13);
  ctx.lineTo(36, 540);
  ctx.stroke();

  // sight
  const interval5 = 452.0 / 12.0;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -36);
  ctx.lineTo(interval5 * 4, -36);
  ctx.lineTo(interval5 * 4, -18);
  ctx.lineTo(interval5 * 10, -18);
  ctx.lineTo(interval5 * 10, -36);
  ctx.lineTo(540, -36);
  ctx.lineTo(540, 0);
  ctx.stroke();
  // ================ End Draw Outlines =================
}

function drawDegreeScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  //504 radius  387
  // ================ Draw Degree Scale =================
  ctx.beginPath();
  ctx.arc(0, 0, 494, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 491, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 467, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 464, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 458, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 452, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();

  // create 1/2 degree marks
  for (let count = 1; count < 180; count++) {
    ctx.rotate(toRadians(0.5));
    ctx.beginPath();
    ctx.moveTo(458, 0);
    ctx.lineTo(452, 0);
    ctx.stroke();
  }
  ctx.rotate(toRadians(-89.5));

  // create 1 degree marks
  for (let count = 1; count < 90; count++) {
    ctx.rotate(toRadians(1));
    ctx.beginPath();
    ctx.moveTo(464, 0);
    ctx.lineTo(458, 0);
    ctx.stroke();
  }
  ctx.rotate(toRadians(-89));

  // create 5 degree marks
  for (let count = 1; count < 18; count++) {
    ctx.rotate(toRadians(5));
    ctx.beginPath();
    ctx.moveTo(467, 0);
    ctx.lineTo(491, 0);
    ctx.stroke();
  }
  ctx.rotate(toRadians(-85));

  ctx.font = `${FONT_SIZES.xLarge}px serif`;
  //Mark degrees
  for (let count = 5; count <= 85; count = count + 5) {
    let text = astrolabe.scaleDigits(count);
    if (count === 5) {
      text = '  ' + text;
    }
    SVGToolKit.drawInsideCircularText(ctx, text, FONT_SIZES.xLarge, -(-90 + count), 487);
  }
  // ================ End Draw Degree Scale =================
}

function drawSineScale(ctx: GraphicsContext, astrolabe: Astrolabe, color: boolean): void {
  // ================ Draw Sine Scale =================
  const interval1 = 452.0 / 60.0;
  const interval5 = 452.0 / 12.0;
  ctx.font = `${FONT_SIZES.large}px serif`;
  for (let i = 1; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(interval5 * i, -3);
    ctx.lineTo(interval5 * i, -23);
    ctx.stroke();
    const label = astrolabe.scaleDigits(i * 5);
    ctx.fillText(label, interval5 * i - (i > 1 ? 14 : 8), -5);

    ctx.beginPath();
    ctx.moveTo(-3, interval5 * i);
    ctx.lineTo(-23, interval5 * i);
    ctx.stroke();
    ctx.fillText(label, i > 1 ? -17 : -11, interval5 * i - 2);
  }

  ctx.beginPath();
  ctx.moveTo(452, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(0, 452);
  ctx.arc(0, 0, 452, toRadians(-270), -2 * Math.PI, true);
  ctx.clip(); // set clipping

  // draw unit lines
  for (let i = 1; i < 60; i++) {
    if (
      i === 5 ||
      i === 10 ||
      i === 15 ||
      i === 20 ||
      i === 25 ||
      i === 30 ||
      i === 35 ||
      i === 40 ||
      i === 45 ||
      i === 50 ||
      i === 55
    ) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      ctx.lineWidth = 0.8;
    } else {
      ctx.lineWidth = 0.4;
      ctx.strokeStyle = ctx.fillStyle = '#808080';
    }
    ctx.beginPath();
    ctx.moveTo(interval1 * i, 0);
    ctx.lineTo(interval1 * i, 452);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, interval1 * i);
    ctx.lineTo(452, interval1 * i);
    ctx.stroke();
  }
  ctx.strokeStyle = ctx.fillStyle = '#000000';

  // draw 45 line
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(452, 452);
  ctx.stroke();

  // ================ Draw asr lines =================
  // draw asr lines
  for (let i = 0; i < 100; i++) {
    SVGToolKit.drawSmallX(ctx, interval1 * i, interval1 * 12);
    SVGToolKit.drawSmallX(ctx, interval1 * 12, interval1 * i);
    SVGToolKit.drawSmallX(ctx, interval1 * i, interval1 * 7);
    SVGToolKit.drawSmallX(ctx, interval1 * 7, interval1 * i);
  }

  // ================ Draw Asr start Arc  =================
  if (color) {
    ctx.strokeStyle = ctx.fillStyle = '#ff0000';
  } else {
    ctx.strokeStyle = ctx.fillStyle = '#000000';
  }
  let asrLine = AstroMath.defineAsrLine(interval1, 1.0);
  ctx.beginPath();
  ctx.moveTo(asrLine[0].y, asrLine[0].x); //todo fix this so it isn't reversed yx
  for (let i = 1; i < 90; i++) {
    ctx.lineTo(asrLine[i].y, asrLine[i].x);
  }
  ctx.lineTo(asrLine[90].y, asrLine[90].x);
  ctx.stroke();

  // ================ Draw Asr End arc =================
  asrLine = AstroMath.defineAsrLine(interval1, 2.0);
  ctx.beginPath();
  ctx.moveTo(asrLine[0].y, asrLine[0].x); //todo fix this so it isn't reversed yx
  for (let i = 1; i < 90; i++) {
    ctx.lineTo(asrLine[i].y, asrLine[i].x);
  }
  ctx.lineTo(asrLine[90].y, asrLine[90].x);
  ctx.stroke();

  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ================ Draw tangent Line =================
  // draw mystery line
  ctx.beginPath();
  ctx.moveTo(452, 0);
  ctx.lineTo(0, 452);
  ctx.stroke();

  // ================ Draw sine/cosine arcs =================
  // draw sine/cosine arcs
  if (color) {
    ctx.strokeStyle = ctx.fillStyle = '#0000ff';
  } else {
    ctx.strokeStyle = ctx.fillStyle = '#000000';
  }
  ctx.beginPath();
  ctx.arc(226, 0, 226, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 226, 226, toRadians(-270), toRadians(-90), true);
  ctx.stroke();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  // ================ Draw obliquity arc =================
  // draw obliquity arc
  // radius is the Sine of the obliquity angle times the radius of the scale
  if (color) {
    ctx.strokeStyle = ctx.fillStyle = '#ff00ff';
  } else {
    ctx.strokeStyle = ctx.fillStyle = '#000000';
  }
  const obl = AstroMath.obliquity(AstroMath.getT(astrolabe.epochYear));
  const oblRadius = Math.sin(toRadians(obl)) * 452;
  ctx.beginPath();
  ctx.arc(0, 0, oblRadius, toRadians(-270), 0, true);
  ctx.stroke();
}

/**
 * The original is 6 3/8" across one limb, this translates to 459 points
 * @param color boolean
 * @returns svg code to print out sine quadrant
 */
export function printQuadrant(fonts: FontSet, astrolabe: Astrolabe, color: boolean): string {
  const ctx = new GraphicsContext(fonts);

  // setup
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.translate(36, 166);
  ctx.lineWidth = 0.4;

  ctx.save();
  drawOutline(ctx);
  ctx.restore();
  ctx.translate(36, 36);
  ctx.save();
  drawDegreeScale(ctx, astrolabe);
  ctx.restore();
  ctx.save();
  drawSineScale(ctx, astrolabe, color);
  ctx.restore();

  return ctx.toSVG();
}
