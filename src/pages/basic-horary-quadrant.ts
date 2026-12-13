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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/horary/BasicHoraryQuadrant.java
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
import { toRadians } from '../math/astro-math.ts';
import type { FontFaceSet } from '../graphics/font.ts';
import { GraphicsContext, svgPage } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/**
 * computes and draws the shadow squares
 */
function buildShadowSquare(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  //compute size of box
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const shadowSide = 191;
  let count: number;
  const div = 12.0;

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
  ctx.font = `${FONT_SIZES.xSmall}px numbers`;

  // mark 6 line
  ctx.fillText(astrolabe.scaleDigits(6), shadowSide / 2.0 - 8, shadowSide - 7);
  ctx.fillText(astrolabe.scaleDigits(6), shadowSide - 10, shadowSide / 2.0);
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
  ctx.lineTo(shadowSide, shadowSide); // 45 line
  ctx.stroke();
  ctx.font = `${FONT_SIZES.xSmall}px numbers`;
  ctx.fillText(astrolabe.scaleDigits(12), shadowSide - 16, shadowSide - 7);

  // =============== End Right Shadow Square =================
}

export const printQuadrant = svgPage(drawQuadrantPage);

export function drawQuadrantPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  let count: number;
  let ri: number;

  // setup
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.translate(108, 162);
  ctx.lineWidth = 0.4;

  ctx.save();
  // The pin hole lies at the apex.
  SVGToolKit.clipPinHole(ctx, 36, 36);
  ctx.save();
  ctx.translate(36, 36);
  SVGToolKit.fillQuadrant(ctx, 396, 36, ctx.pinHoleRadius);
  ctx.restore();

  // draw limbs
  // draw Limb
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 432);
  ctx.lineTo(36, 432);
  ctx.lineTo(36, 36);
  ctx.lineTo(432, 36);
  ctx.lineTo(432, 0);
  ctx.closePath();
  ctx.stroke();

  // draw quadrants
  // quadrants
  ctx.translate(36, 36);
  ctx.beginPath();
  ctx.arc(0, 0, 396, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 386, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 382, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();

  // create 1 degree marks
  for (count = 1; count <= 90; count++) {
    ctx.beginPath();
    ctx.moveTo(382, 0);
    ctx.lineTo(386, 0);
    ctx.stroke();
    ctx.rotate(toRadians(1));
  }
  ctx.rotate(toRadians(-90));

  // create 5 degree marks
  for (count = 1; count <= 18; count++) {
    ctx.beginPath();
    ctx.moveTo(382, 0);
    ctx.lineTo(390, 0);
    ctx.stroke();
    ctx.rotate(toRadians(5));
  }
  ctx.rotate(toRadians(-90));

  // create 10 degree marks
  for (count = 1; count <= 9; count++) {
    ctx.beginPath();
    ctx.moveTo(382, 0);
    ctx.lineTo(396, 0);
    ctx.stroke();
    ctx.rotate(toRadians(10));
  }
  ctx.rotate(toRadians(-90));

  //Mark degrees
  ctx.font = `${FONT_SIZES.xSmall}px numbers`;
  for (count = 1; count <= 9; count++) {
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(count * 10), -(-90 + count * 10 - 0.5), 392);
  }

  //Shadow Square
  buildShadowSquare(ctx, astrolabe);

  // mark unequal hour lines
  ctx.beginPath();
  ctx.moveTo(382, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(0, 382);
  ctx.arc(0, 0, 382, toRadians(-270), -2 * Math.PI, true);
  ctx.clip();
  for (count = 1; count <= 6; count++) {
    ri = 382 / (2 * Math.sin(toRadians(15 * count)));
    ctx.beginPath();
    ctx.arc(ri, 0, ri, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
  }

  //Mark unequal hours
  ctx.font = `${FONT_SIZES.xSmall}px numbers`;
  for (count = 1; count <= 5; count++) {
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(count), -(-90 + count * 15 + 0.5), 380);
  }
  ctx.restore();

  SVGToolKit.markHole(ctx, 36, 36);

  return ctx;
}
