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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/horary/AdvancedHoraryQuadrant.java
 */

import type { Astrolabe } from '../../../../../Astrolabe.ts';
import * as AstroMath from '../../../../../math/AstroMath.ts';
import { toDegrees, toRadians } from '../../../../../math/AstroMath.ts';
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

// todo: needs limits on latitude, move latitude label out of the way, look at redoing to add color and set up for cutting

export class AdvancedHoraryQuadrant {
  private epochYear = 0;
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
  }

  /**
   * computes and draws the shadow squares
   *
   */
  private drawShadowSquare(): void {
    const ctx = this.ctx;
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
    ctx.font = '10px serif';
    ctx.fillText('6', shadowSide / 2.0 - 17, shadowSide - 15);
    ctx.fillText('6', shadowSide - 20, shadowSide / 2.0 - 12);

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
    ctx.font = '10px serif';
    ctx.fillText('12', shadowSide - 31, shadowSide - 15);

    // =============== End Right Shadow Square =================
  }

  private drawOutline(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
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
    ctx.font = '10px serif';

    const latDegrees = myAstrolabe.location.latDegrees;
    const latMinutes = myAstrolabe.location.latMinutes;
    const degreeString = latDegrees + '° '; //260 is degree symbol
    let minuteString: string;
    if (latMinutes < 10) {
      minuteString = '0' + latMinutes + '′';
    } else {
      minuteString = latMinutes + '′';
    }
    const label = degreeString + minuteString;
    ctx.fillText(label, 72, 490);
  }

  private drawDegreeScale(): void {
    const ctx = this.ctx;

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
    ctx.font = '8px serif';
    for (let count = 1; count <= 9; count++) {
      SVGToolKit.drawInsideCircularText(ctx, String(count * 10), 5, -(-90 + count * 10 - 0.75), 502);
    }
  }

  private drawCotangentScale(): void {
    const ctx = this.ctx;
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
        ctx.font = '8px serif';
        SVGToolKit.drawInsideCircularText(ctx, String(i), 8, 0, cotangentRadius + 13);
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

  private drawTick(alt: number, start: number, end: number, text: string): void {
    const ctx = this.ctx;

    ctx.rotate(toRadians(-alt));
    ctx.beginPath();
    ctx.moveTo(0, -start);
    ctx.lineTo(0, -end);
    ctx.stroke();
    ctx.rotate(toRadians(alt));
    if (text !== '') {
      ctx.font = '8px serif';
      const test = alt + 180;
      if (end === 438) {
        SVGToolKit.drawInsideCircularText(ctx, text, 8, -(-89.4 + test), 430);
      } else if (start === 440) {
        SVGToolKit.drawInsideCircularText(ctx, text, 8, -(-90.6 + test), 453);
      }
    }
  }

  private drawCalendarScale(lat: number): void {
    const ctx = this.ctx;
    let alt: number;
    const year = this.epochYear;
    // draw arcs
    // Calendar scale
    ctx.beginPath();
    ctx.arc(0, 0, 403, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    alt = AstroMath.solarNoonAltitude(11, 22, year, lat);
    this.drawTick(alt - 183, 423, 455, '');
    const lowAngle = alt - 3 + 270;
    alt = AstroMath.solarNoonAltitude(5, 21, year, lat);
    this.drawTick(alt - 177, 423, 455, '');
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

    alt = AstroMath.solarNoonAltitude(0, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'J');
    alt = AstroMath.solarNoonAltitude(0, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(0, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(0, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(0, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(0, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(0, 30, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');

    alt = AstroMath.solarNoonAltitude(1, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'F');
    alt = AstroMath.solarNoonAltitude(1, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(1, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(1, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(1, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(1, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');

    alt = AstroMath.solarNoonAltitude(2, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'M');
    alt = AstroMath.solarNoonAltitude(2, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(2, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(2, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(2, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(2, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(2, 30, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');

    alt = AstroMath.solarNoonAltitude(3, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'A');
    alt = AstroMath.solarNoonAltitude(3, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(3, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(3, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(3, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(3, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');

    alt = AstroMath.solarNoonAltitude(4, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'M');
    alt = AstroMath.solarNoonAltitude(4, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(4, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(4, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(4, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(4, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(4, 30, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');

    alt = AstroMath.solarNoonAltitude(5, 1, year, lat) - 180;
    this.drawTick(alt, 423, 438, 'J');
    alt = AstroMath.solarNoonAltitude(5, 5, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(5, 10, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(5, 15, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(5, 20, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
    alt = AstroMath.solarNoonAltitude(5, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');

    alt = AstroMath.solarNoonAltitude(6, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'J');
    alt = AstroMath.solarNoonAltitude(6, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(6, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(6, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(6, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(6, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(6, 30, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');

    alt = AstroMath.solarNoonAltitude(7, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'A');
    alt = AstroMath.solarNoonAltitude(7, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(7, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(7, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(7, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(7, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(7, 30, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');

    alt = AstroMath.solarNoonAltitude(8, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'S');
    alt = AstroMath.solarNoonAltitude(8, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(8, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(8, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(8, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(8, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');

    alt = AstroMath.solarNoonAltitude(9, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'O');
    alt = AstroMath.solarNoonAltitude(9, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(9, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(9, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(9, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(9, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(9, 30, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');

    alt = AstroMath.solarNoonAltitude(10, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'N');
    alt = AstroMath.solarNoonAltitude(10, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(10, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(10, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(10, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(10, 25, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');

    alt = AstroMath.solarNoonAltitude(11, 1, year, lat) - 180;
    this.drawTick(alt, 440, 455, 'D');
    alt = AstroMath.solarNoonAltitude(11, 5, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(11, 10, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(11, 15, year, lat) - 180;
    this.drawTick(alt, 440, 445, '');
    alt = AstroMath.solarNoonAltitude(11, 20, year, lat) - 180;
    this.drawTick(alt, 440, 449, '');
    alt = AstroMath.solarNoonAltitude(11, 25, year, lat) - 180;
    this.drawTick(alt, 433, 438, '');
    alt = AstroMath.solarNoonAltitude(11, 30, year, lat) - 180;
    this.drawTick(alt, 429, 438, '');
  }

  private drawUnequalHours(): void {
    const ctx = this.ctx;
    // mark unequal hour lines
    // draw arcs
    // unequal hours
    ctx.beginPath();
    ctx.moveTo(382, 0);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, 382);
    ctx.arc(0, 0, 403, toRadians(-270), -2 * Math.PI, true);
    ctx.clip();
    let Ri: number;
    for (let count = 1; count <= 6; count++) {
      Ri = 403 / (2 * Math.sin(toRadians(15 * count)));
      ctx.beginPath();
      ctx.arc(Ri, 0, Ri, toRadians(-180), -2 * Math.PI, true);
      ctx.stroke();
    }

    //Mark unequal hours
    ctx.font = '8px serif';
    for (let count = 1; count <= 5; count++) {
      SVGToolKit.drawInsideCircularText(ctx, String(count), 5, -(-90 + count * 15 + 0.5), 398);
    }
  }

  private drawSineScale(): void {
    const ctx = this.ctx;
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
        ctx.font = '8px serif';
        SVGToolKit.centerText(ctx, String(i), interval * i, -7);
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
    const obl = AstroMath.obliquity(AstroMath.getT(this.epochYear));
    const oblRadius = Math.sin(toRadians(obl)) * scaleLength;
    ctx.beginPath();
    ctx.arc(0, 0, oblRadius, toRadians(-270), 0, true);
    ctx.stroke();
  }

  printQuadrant(myAstrolabe: Astrolabe): string {
    this.epochYear = myAstrolabe.epochYear;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup
    SVGToolKit.fillBackground(ctx);
    ctx.translate(72, 162);
    ctx.lineWidth = 0.4;
    ctx.save();

    this.drawShadowSquare();
    ctx.restore();
    ctx.save();
    this.drawDegreeScale();
    ctx.restore();
    ctx.save();
    this.drawCotangentScale();
    ctx.restore();
    ctx.save();
    this.drawCalendarScale(myAstrolabe.location.latitude);
    ctx.restore();
    ctx.save();
    this.drawSineScale();
    ctx.restore();
    ctx.save();
    this.drawOutline(myAstrolabe);
    ctx.restore();
    this.drawUnequalHours();

    return ctx.toSVG();
  }
}
