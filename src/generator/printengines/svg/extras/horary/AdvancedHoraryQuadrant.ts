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

import { Astrolabe } from '../../../../../Astrolabe.ts';
import * as AstroMath from '../../../../../math/AstroMath.ts';
import { toDegrees, toRadians } from '../../../../../math/AstroMath.ts';
import type { Font } from '../../util/Font.ts';
import { PostScript } from '../../util/PostScript.ts';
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
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  /**
   * computes and draws the shadow squares
   *
   */
  private drawShadowSquare(): void {
    const ps = this.ps;
    //compute size of box
    const shadowRadius = 403.0;
    const shadowSide = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagoras
    const div = 12.0;

    // Shadow square
    //Draw bottom right
    // =============== Create Shadow Square =================
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide, 0);
    ps.lineTo(shadowSide, -shadowSide);
    ps.lineTo(0, -shadowSide);
    ps.lineTo(0, 0);
    ps.stroke();
    ps.moveTo(0, 0);

    for (let count = 1; count < div; count++) {
      // print division lines
      ps.moveTo(0, 0);
      ps.lineTo(shadowSide, -((shadowSide / div) * count));
      ps.stroke();
      ps.moveTo(0, 0);
      ps.lineTo((shadowSide / div) * count, -shadowSide);
      ps.stroke();
    }
    ps.newPath();
    ps.setGray(1);
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide - 12, 0);
    ps.lineTo(shadowSide - 12, -(shadowSide - 12));
    ps.lineTo(0, -(shadowSide - 12));
    ps.lineTo(0, 0);
    ps.fill();
    ps.newPath();
    ps.setGray(0);
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide - 12, 0);
    ps.lineTo(shadowSide - 12, -(shadowSide - 12));
    ps.lineTo(0, -(shadowSide - 12));
    ps.lineTo(0, 0);
    ps.stroke();

    //draw 1/2 way mark
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide, -shadowSide / 2.0);
    ps.stroke();
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide / 2.0, -shadowSide);
    ps.stroke();
    ps.newPath();
    ps.setGray(1);
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide - 24, 0);
    ps.lineTo(shadowSide - 24, -(shadowSide - 24));
    ps.lineTo(0, -(shadowSide - 24));
    ps.lineTo(0, 0);
    ps.fill();
    ps.setGray(0);

    // mark 6 line
    ps.moveTo(shadowSide / 2.0 - 17, -(shadowSide - 15));
    ps.setFont(10);
    ps.show('6');
    ps.moveTo(shadowSide - 20, -(shadowSide / 2.0 - 12));
    ps.show('6');

    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide - 24, 0);
    ps.lineTo(shadowSide - 24, -(shadowSide - 24));
    ps.lineTo(0, -(shadowSide - 24));
    ps.lineTo(0, 0);
    ps.stroke();
    ps.moveTo(0, 0);

    // mark 45 line
    ps.lineTo(shadowSide, -shadowSide); // 45 line
    ps.stroke();
    ps.moveTo(shadowSide - 31, -(shadowSide - 15));
    ps.setFont(10);
    ps.show('12');

    // =============== End Right Shadow Square =================
  }

  private drawOutline(myAstrolabe: Astrolabe): void {
    const ps = this.ps;
    // draw outlines
    ps.translate(-36, 36);
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(540, 0);
    ps.lineTo(540, -36);
    ps.lineTo(36, -36);
    ps.lineTo(36, -540);
    ps.lineTo(0, -540);
    ps.lineTo(0, 0);
    ps.stroke();

    ps.newPath();
    ps.arc(36, -36, 504, 270, 360);
    ps.stroke();
    ps.moveTo(72, -490);
    ps.setFont(10);

    const latDegrees = myAstrolabe.location.latDegrees;
    const latMinutes = myAstrolabe.location.latMinutes;
    const degreeString = latDegrees + '° '; //260 is degree symbol
    let minuteString: string;
    if (latMinutes < 10) {
      minuteString = '0' + latMinutes + "'";
    } else {
      minuteString = latMinutes + "'";
    }
    const label = degreeString + minuteString;
    ps.show(label);
  }

  private drawDegreeScale(): void {
    const ps = this.ps;

    // draw arcs
    // degree scale
    ps.arc(0, 0, 494, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 490, 270, 360);
    ps.stroke();

    // create 1 degree marks
    for (let count = 1; count <= 90; count++) {
      ps.moveTo(490, 0);
      ps.lineTo(494, 0);
      ps.stroke();
      ps.rotate(-1);
    }
    ps.rotate(90);

    // create 5 degree marks
    for (let count = 1; count <= 18; count++) {
      ps.moveTo(490, 0);
      ps.lineTo(498, 0);
      ps.stroke();
      ps.rotate(-5);
    }
    ps.rotate(90);

    // create 10 degree marks
    for (let count = 1; count <= 9; count++) {
      ps.moveTo(490, 0);
      ps.lineTo(504, 0);
      ps.stroke();
      ps.rotate(-10);
    }
    ps.rotate(90);

    //Mark degrees
    ps.setFont(8, 'StandardEncoding');
    for (let count = 1; count <= 9; count++) {
      SVGToolKit.drawInsideCircularText(ps, String(count * 10), 5, -90 + count * 10 - 0.75, 502);
    }
  }

  private drawCotangentScale(): void {
    const ps = this.ps;
    const cotangentRadius = 475;

    // draw arcs
    // cotangent scale

    // rotate to place center of scale at 0 degrees and mark
    ps.rotate(-90);
    ps.newPath();
    ps.moveTo(cotangentRadius, 0);
    ps.lineTo(cotangentRadius + 10, 0);
    ps.stroke();

    let angle: number;
    for (let i = 1; i <= 48; i++) {
      angle = toDegrees(Math.atan(i / 12));
      ps.rotate(angle);
      ps.newPath();
      ps.moveTo(cotangentRadius, 0);
      ps.lineTo(cotangentRadius + 7, 0);
      ps.stroke();
      if (i <= 10 || i === 12 || i === 14 || i === 16 || i === 18 || i === 20 || i === 24 || i === 28 ||
        i === 32 || i === 36 || i === 40 || i === 44 || i === 48) {
        ps.setFont(8);
        SVGToolKit.drawInsideCircularText(ps, String(i), 8, 0, cotangentRadius + 13);
      }
      ps.rotate(-angle);
    }
    //rotate back
    ps.rotate(90);

    // draw scale rings
    ps.newPath();
    ps.arc(0, 0, cotangentRadius, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, cotangentRadius + 5, 270, 360);
    ps.stroke();
  }

  private drawTick(alt: number, start: number, end: number, text: string): void {
    const ps = this.ps;

    ps.rotate(alt);
    ps.moveTo(0, start);
    ps.lineTo(0, end);
    ps.stroke();
    ps.rotate(-alt);
    if (text !== '') {
      ps.setFont(8);
      const test = alt + 180;
      if (end === 438) {
        SVGToolKit.drawInsideCircularText(ps, text, 8, -89.4 + test, 430);
      } else if (start === 440) {
        SVGToolKit.drawInsideCircularText(ps, text, 8, -90.6 + test, 453);
      }
    }
  }

  private drawCalendarScale(lat: number): void {
    const ps = this.ps;
    let alt: number;
    const year = this.myAstrolabe.epochYear;
    // draw arcs
    // Calendar scale
    ps.arc(0, 0, 403, 270, 360);
    ps.stroke();

    alt = AstroMath.solarNoonAltitude(11, 22, year, lat);
    this.drawTick(alt - 183, 423, 455, '');
    const lowAngle = alt - 3 + 270;
    alt = AstroMath.solarNoonAltitude(5, 21, year, lat);
    this.drawTick(alt - 177, 423, 455, '');
    const highAngle = alt + 3 + 270;
    ps.arc(0, 0, 423, lowAngle, highAngle);
    ps.stroke();
    ps.arc(0, 0, 433, lowAngle, highAngle);
    ps.stroke();
    ps.arc(0, 0, 438, lowAngle, highAngle);
    ps.stroke();
    ps.arc(0, 0, 440, lowAngle, highAngle);
    ps.stroke();
    ps.arc(0, 0, 445, lowAngle, highAngle);
    ps.stroke();
    ps.arc(0, 0, 455, lowAngle, highAngle);
    ps.stroke();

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
    const ps = this.ps;
    // mark unequal hour lines
    // draw arcs
    // unequal hours
    ps.newPath();
    ps.moveTo(382, 0);
    ps.lineTo(0, 0);
    ps.lineTo(0, -382);
    ps.arc(0, 0, 403, 270, 360);
    ps.clip();
    let Ri: number;
    for (let count = 1; count <= 6; count++) {
      Ri = 403 / (2 * Math.sin(toRadians(15 * count)));
      ps.arc(Ri, 0, Ri, 180, 360);
      ps.stroke();
    }

    //Mark unequal hours
    ps.setFont(8);
    for (let count = 1; count <= 5; count++) {
      SVGToolKit.drawInsideCircularText(ps, String(count), 5, -90 + count * 15 + 0.5, 398);
    }
  }

  private drawSineScale(): void {
    const ps = this.ps;
    const scaleLength = 403.0;
    // draw box 403
    ps.moveTo(0, 0);
    ps.lineTo(0, 15);
    ps.lineTo(scaleLength, 15);
    ps.lineTo(scaleLength, 0);
    ps.stroke();
    ps.moveTo(0, 5);
    ps.lineTo(scaleLength, 5);
    ps.stroke();
    //mark ticks
    const interval = scaleLength / 100.0;
    for (let i = 1; i < 100; i++) {
      ps.moveTo(interval * i, 0);
      if (i === 10 || i === 20 || i === 30 || i === 40 || i === 50 || i === 60 || i === 70 || i === 80 || i === 90) {
        ps.lineTo(interval * i, 15);
        ps.stroke();
        ps.setFont(8);
        ps.moveTo(interval * i, 7);
        SVGToolKit.centerText(ps, String(i));
      } else {
        ps.lineTo(interval * i, 5);
        ps.stroke();
      }
    }

    // draw cosine curve
    ps.arc(0, -scaleLength / 2.0, scaleLength / 2.0, 270, 90);
    ps.stroke();

    // draw obliquity arc
    // radius is the Sine of the obliquity angle times the radius of the scale
    const obl = AstroMath.obliquity(AstroMath.getT(this.myAstrolabe.epochYear));
    const oblRadius = Math.sin(toRadians(obl)) * scaleLength;
    ps.arc(0, 0, oblRadius, 270, 0);
    ps.stroke();
  }

  printQuadrant(myAstrolabe: Astrolabe): string {
    this.myAstrolabe = myAstrolabe;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    SVGToolKit.fillBackground(ps);
    ps.translate(72, 630);
    ps.setLineWidth(0.4);
    ps.gSave();

    this.drawShadowSquare();
    ps.gRestore();
    ps.gSave();
    this.drawDegreeScale();
    ps.gRestore();
    ps.gSave();
    this.drawCotangentScale();
    ps.gRestore();
    ps.gSave();
    this.drawCalendarScale(myAstrolabe.location.latitude);
    ps.gRestore();
    ps.gSave();
    this.drawSineScale();
    ps.gRestore();
    ps.gSave();
    this.drawOutline(myAstrolabe);
    ps.gRestore();
    this.drawUnequalHours();

    return ps.toSVG();
  }
}
