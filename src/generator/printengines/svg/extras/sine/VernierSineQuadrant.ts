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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/sine/VernierSineQuadrant.java
 */

import * as AstroMath from '../../../../../math/AstroMath.ts';
import { toRadians } from '../../../../../math/AstroMath.ts';
import type { Font } from '../../util/Font.ts';
import { GraphicsContext } from '../../util/GraphicsContext.ts';
import * as SVGToolKit from '../../util/SVGToolKit.ts';

/**
 * This Plugin will calculate the components of Horary Quadrant and
 * print the results to an SVG file. Note that
 * This file is static with no inputs. Software is included for reference.
 *
 * link      http://astrolabeproject.com.com
 * link      http://www.astrolabes.org
 */
export class VernierSineQuadrant {
  private color = false;
  private epochYear = 0;
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
  }

  private drawOutline(): void {
    const ctx = this.ctx;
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

  private drawDegreeScale(): void {
    const ctx = this.ctx;
    //504 radius  387
    // ================ Draw Degree Scale =================
    ctx.beginPath();
    ctx.arc(0, 0, 501, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 477, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 482, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    // create 1 degree marks
    for (let count = 1; count < 90; count++) {
      ctx.rotate(toRadians(1));
      ctx.beginPath();
      ctx.moveTo(477, 0);
      ctx.lineTo(482, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(-89));

    // create 5 degree marks
    for (let count = 1; count < 18; count++) {
      ctx.rotate(toRadians(5));
      ctx.beginPath();
      ctx.moveTo(474, 0);
      ctx.lineTo(501, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(-85));

    ctx.font = '20px serif';
    //Mark degrees
    for (let count = 5; count <= 85; count = count + 5) {
      let text = String(count);
      if (count === 5) {
        text = '  ' + text;
      }
      SVGToolKit.drawInsideCircularText(ctx, text, 20, -(-90 + count), 497);
    }
    // ================ End Draw Degree Scale =================
  }

  private drawSineScale(): void {
    const ctx = this.ctx;
    // ================ Draw Sine Scale =================
    const interval1 = 414.0 / 60.0;
    const interval5 = 414.0 / 12.0;
    ctx.font = '12px serif';
    for (let i = 1; i <= 12; i++) {
      ctx.beginPath();
      ctx.moveTo(interval5 * i, -3);
      ctx.lineTo(interval5 * i, -23);
      ctx.stroke();
      if (i > 1) {
        ctx.fillText(String(i * 5), interval5 * i - 14, -5);
      } else {
        ctx.fillText(String(i * 5), interval5 * i - 8, -5);
      }

      ctx.beginPath();
      ctx.moveTo(-3, interval5 * i);
      ctx.lineTo(-23, interval5 * i);
      ctx.stroke();
      if (i > 1) {
        ctx.fillText(String(i * 5), -17, -(-interval5 * i + 2));
      } else {
        ctx.fillText(String(i * 5), -11, -(-interval5 * i + 2));
      }
    }

    ctx.beginPath();
    ctx.moveTo(452, 0);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, 452);
    ctx.arc(0, 0, 414, toRadians(-270), -2 * Math.PI, true);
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
        if (this.color) {
          ctx.strokeStyle = ctx.fillStyle = '#ff0000';
        } else {
          ctx.strokeStyle = ctx.fillStyle = '#808080';
        }
      }
      ctx.beginPath();
      ctx.moveTo(interval1 * i, 0);
      ctx.lineTo(interval1 * i, 414);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, interval1 * i);
      ctx.lineTo(414, interval1 * i);
      ctx.stroke();
    }
    ctx.strokeStyle = ctx.fillStyle = '#000000';

    // draw 45 line
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(414, 414);
    ctx.stroke();

    // ================ Draw asr lines =================
    // draw asr lines
    if (this.color) {
      ctx.strokeStyle = ctx.fillStyle = '#ff0000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }
    for (let i = 0; i < 100; i++) {
      SVGToolKit.drawSmallX(ctx, interval1 * i, interval1 * 12);
      SVGToolKit.drawSmallX(ctx, interval1 * 12, interval1 * i);
      SVGToolKit.drawSmallX(ctx, interval1 * i, interval1 * 7);
      SVGToolKit.drawSmallX(ctx, interval1 * 7, interval1 * i);
    }

    // ================ Draw Asr start Arc  =================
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
    ctx.moveTo(414, 0);
    ctx.lineTo(0, 414);
    ctx.stroke();

    // ================ Draw sine/cosine arcs =================
    // draw sine/cosine arcs
    if (this.color) {
      ctx.strokeStyle = ctx.fillStyle = '#0000ff';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }
    ctx.beginPath();
    ctx.arc(207, 0, 207, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 207, 207, toRadians(-270), toRadians(-90), true);
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    // ================ Draw obliquity arc =================
    // draw obliquity arc
    // radius is the Sine of the obliquity angle times the radius of the scale
    const obl = AstroMath.obliquity(AstroMath.getT(this.epochYear));
    const oblRadius = Math.sin(toRadians(obl)) * 414;
    ctx.beginPath();
    ctx.arc(0, 0, oblRadius, toRadians(-270), 0, true);
    ctx.stroke();
  }

  private drawVernier(): void {
    const ctx = this.ctx;
    // ================ Draw Vernier Scale =================
    ctx.beginPath();
    ctx.arc(0, 0, 414, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 424, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 434, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 444, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 454, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 464, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 474, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    // create 5 degree marks
    for (let count = 1; count < 18; count++) {
      ctx.rotate(toRadians(5));
      ctx.beginPath();
      ctx.moveTo(414, 0);
      ctx.lineTo(474, 0);
      ctx.stroke();
    }
    ctx.rotate(toRadians(-85));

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

  /**
   * The original is 6 3/8" across one limb, this translates to 459 points
   *
   * @return SVG code for printing quadrant
   */
  printQuadrant(epochYear: number): string {
    this.epochYear = epochYear;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup
    SVGToolKit.fillBackground(ctx);
    ctx.translate(36, 166);
    ctx.lineWidth = 0.4;
    ctx.save();
    this.drawOutline();
    ctx.restore();
    ctx.translate(36, 36);
    ctx.save();
    this.drawDegreeScale();
    ctx.restore();
    ctx.save();
    this.drawVernier();
    ctx.restore();
    ctx.save();
    this.drawSineScale();
    ctx.restore();

    return ctx.toSVG();
  }
}
