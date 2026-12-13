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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/sine/SineQuadrant.java
 * and https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/sine/VernierSineQuadrant.java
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
import type { FontFaceSet } from '../graphics/font.ts';
import { GraphicsContext, svgPage } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/** Draws the quarter circle of the given radius across the quadrant. */
function quarterArc(ctx: GraphicsContext, radius: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
}

/** Draws radial marks at step-degree intervals between the given radii, then restores the rotation. */
function radialMarks(ctx: GraphicsContext, step: number, from: number, to: number): void {
  for (let count = 1; count < 90 / step; count++) {
    ctx.rotate(toRadians(step));
    ctx.beginPath();
    ctx.moveTo(from, 0);
    ctx.lineTo(to, 0);
    ctx.stroke();
  }
  ctx.rotate(toRadians(step - 90));
}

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
  // ================ End Draw Outlines =================
}

function drawSight(ctx: GraphicsContext): void {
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
  // Fold the sight up from the same sheet.
  ctx.fillStyle = '#ffffff';
  ctx.fillPart();
  ctx.fillStyle = '#000000';
  ctx.stroke();
}

/** Degree scale arcs, ticks and label radius. */
interface DegreeScale {
  arcs: number[];
  /** Mark groups, each defined by an angular interval and its inner and outer radii. */
  marks: [step: number, from: number, to: number][];
  labelRadius: number;
}

function drawDegreeScale(ctx: GraphicsContext, astrolabe: Astrolabe, scale: DegreeScale): void {
  //504 radius  387
  // ================ Draw Degree Scale =================
  for (const radius of scale.arcs) quarterArc(ctx, radius);
  for (const [step, from, to] of scale.marks) radialMarks(ctx, step, from, to);

  ctx.font = `${FONT_SIZES.xLarge}px numbers`;
  //Mark degrees
  for (let count = 5; count <= 85; count = count + 5) {
    let text = astrolabe.scaleDigits(count);
    if (count === 5) {
      text = '  ' + text;
    }
    SVGToolKit.drawInsideCircularText(ctx, text, -(-90 + count), scale.labelRadius);
  }
  // ================ End Draw Degree Scale =================
}

function drawSineScale(ctx: GraphicsContext, astrolabe: Astrolabe, radius: number, color: boolean): void {
  // ================ Draw Sine Scale =================
  const interval1 = radius / 60.0;
  const interval5 = radius / 12.0;
  ctx.font = `${FONT_SIZES.large}px numbers`;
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
  ctx.moveTo(radius, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(0, radius);
  ctx.arc(0, 0, radius, toRadians(-270), -2 * Math.PI, true);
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
    ctx.lineTo(interval1 * i, radius);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, interval1 * i);
    ctx.lineTo(radius, interval1 * i);
    ctx.stroke();
  }
  ctx.strokeStyle = ctx.fillStyle = '#000000';

  // draw 45 line
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(radius, radius);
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
  ctx.moveTo(radius, 0);
  ctx.lineTo(0, radius);
  ctx.stroke();

  // ================ Draw sine/cosine arcs =================
  // draw sine/cosine arcs
  if (color) {
    ctx.strokeStyle = ctx.fillStyle = '#0000ff';
  } else {
    ctx.strokeStyle = ctx.fillStyle = '#000000';
  }
  ctx.beginPath();
  ctx.arc(radius / 2, 0, radius / 2, toRadians(-180), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, radius / 2, radius / 2, toRadians(-270), toRadians(-90), true);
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
  const oblRadius = Math.sin(toRadians(obl)) * radius;
  ctx.beginPath();
  ctx.arc(0, 0, oblRadius, toRadians(-270), 0, true);
  ctx.stroke();
}

function drawVernier(ctx: GraphicsContext): void {
  // ================ Draw Vernier Scale =================
  for (let radius = 414; radius <= 474; radius += 10) quarterArc(ctx, radius);

  // create 5 degree marks
  radialMarks(ctx, 5, 414, 474);

  // draw vernier lines
  let x1: number;
  let y1: number;
  let x2: number;
  let y2: number;
  let angle: number;

  for (let i = 90; i < 180; i++) {
    angle = toRadians(i);
    x1 = Math.sin(angle) * 414.0;
    y1 = Math.cos(angle) * 414.0;
    angle = toRadians(i + 1);
    x2 = Math.sin(angle) * 474.0;
    y2 = Math.cos(angle) * 474.0;
    ctx.beginPath();
    ctx.moveTo(x1, -y1);
    ctx.lineTo(x2, -y2);
    ctx.stroke();
  }
}

/** Draw the scales 36 points from the corner. Isolate each part's graphics state. */
function buildQuadrant(
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  outline: (ctx: GraphicsContext) => void,
  scales: ((ctx: GraphicsContext) => void)[],
): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.translate(36, 166);
  ctx.lineWidth = 0.4;

  ctx.save();
  ctx.translate(36, 36);
  SVGToolKit.fillQuadrant(ctx, 504, 36);
  ctx.restore();
  ctx.save();
  outline(ctx);
  ctx.restore();
  ctx.translate(36, 36);
  for (const draw of scales) {
    ctx.save();
    draw(ctx);
    ctx.restore();
  }

  return ctx;
}

/**
 * The original is 6 3/8" across one limb, this translates to 459 points
 * @param color boolean
 * @returns svg code to print out sine quadrant
 */
export const printQuadrant = svgPage(drawQuadrantPage);

export function drawQuadrantPage(fonts: FontFaceSet, astrolabe: Astrolabe, color: boolean): GraphicsContext {
  return buildQuadrant(
    fonts,
    astrolabe,
    // Draw the sight first because it shares the top edge of the quadrant.
    (ctx) => {
      drawSight(ctx);
      drawOutline(ctx);
    },
    [
      (ctx) =>
        drawDegreeScale(ctx, astrolabe, {
          arcs: [494, 491, 467, 464, 458, 452],
          marks: [
            [0.5, 458, 452],
            [1, 464, 458],
            [5, 467, 491],
          ],
          labelRadius: 487,
        }),
      (ctx) => drawSineScale(ctx, astrolabe, 452, color),
    ],
  );
}

/**
 * The original is 6 3/8" across one limb, this translates to 459 points
 *
 * @returns SVG code for printing quadrant
 */
export const printVernierQuadrant = svgPage(drawVernierQuadrantPage);

export function drawVernierQuadrantPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildQuadrant(fonts, astrolabe, drawOutline, [
    (ctx) =>
      drawDegreeScale(ctx, astrolabe, {
        arcs: [501, 477, 482],
        marks: [
          [1, 477, 482],
          [5, 474, 501],
        ],
        labelRadius: 497,
      }),
    drawVernier,
    (ctx) => drawSineScale(ctx, astrolabe, 414, false),
  ]);
}
