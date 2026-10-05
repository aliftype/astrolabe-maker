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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/sine/SineQuadrant.java
 */

import * as AstroMath from '../../../../../math/AstroMath.ts';
import { toRadians } from '../../../../../math/AstroMath.ts';
import type { Font } from '../../util/Font.ts';
import { PostScript } from '../../util/PostScript.ts';
import * as SVGToolKit from '../../util/SVGToolKit.ts';

/**
 * This Plugin will calculate the components of the Sine Quadrant and
 * print the results to an SVG file. Note that
 * This file is static with no inputs. Software is included for reference.
 *
 * link      http://astrolabeproject.com.com
 * link      http://www.astrolabes.org
 */
export class SineQuadrant {
  private color = false;
  private epochYear = 0;
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  private drawOutline(): void {
    const ps = this.ps;
    //459 limb - 36 = 423 (540)
    // ================ Draw Outlines =================
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(540, 0);
    ps.lineTo(540, -36);
    ps.stroke();
    ps.moveTo(0, 0);
    ps.lineTo(0, -540);
    ps.lineTo(36, -540);
    ps.stroke();
    ps.arc(36, -36, 504, 270, 360);
    ps.stroke();

    ps.newPath();
    ps.moveTo(10, -10);
    ps.lineTo(540, -10);
    ps.stroke();
    ps.newPath();
    ps.moveTo(13, -13);
    ps.lineTo(540, -13);
    ps.stroke();
    ps.newPath();
    ps.moveTo(13, -33);
    ps.lineTo(540, -33);
    ps.stroke();
    ps.newPath();
    ps.moveTo(13, -36);
    ps.lineTo(540, -36);
    ps.stroke();

    ps.newPath();
    ps.moveTo(10, -10);
    ps.lineTo(10, -540);
    ps.stroke();
    ps.newPath();
    ps.moveTo(13, -13);
    ps.lineTo(13, -540);
    ps.stroke();
    ps.newPath();
    ps.moveTo(33, -13);
    ps.lineTo(33, -540);
    ps.stroke();
    ps.newPath();
    ps.moveTo(36, -13);
    ps.lineTo(36, -540);
    ps.stroke();

    // sight
    const interval5 = 452.0 / 12.0;
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(0, 36);
    ps.lineTo(interval5 * 4, 36);
    ps.lineTo(interval5 * 4, 18);
    ps.lineTo(interval5 * 10, 18);
    ps.lineTo(interval5 * 10, 36);
    ps.lineTo(540, 36);
    ps.lineTo(540, 0);
    ps.stroke();
    // ================ End Draw Outlines =================
  }

  private drawDegreeScale(): void {
    const ps = this.ps;
    //504 radius  387
    // ================ Draw Degree Scale =================
    ps.arc(0, 0, 494, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 491, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 467, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 464, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 458, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 452, 270, 360);
    ps.stroke();

    // create 1/2 degree marks
    for (let count = 1; count < 180; count++) {
      ps.rotate(-0.5);
      ps.moveTo(458, 0);
      ps.lineTo(452, 0);
      ps.stroke();
    }
    ps.rotate(89.5);

    // create 1 degree marks
    for (let count = 1; count < 90; count++) {
      ps.rotate(-1);
      ps.moveTo(464, 0);
      ps.lineTo(458, 0);
      ps.stroke();
    }
    ps.rotate(89);

    // create 5 degree marks
    for (let count = 1; count < 18; count++) {
      ps.rotate(-5);
      ps.moveTo(467, 0);
      ps.lineTo(491, 0);
      ps.stroke();
    }
    ps.rotate(85);

    ps.setFont(20);
    //Mark degrees
    for (let count = 5; count <= 85; count = count + 5) {
      let text = String(count);
      if (count === 5) {
        text = '  ' + text;
      }
      SVGToolKit.drawInsideCircularText(ps, text, 20, -90 + count, 487);
    }
    // ================ End Draw Degree Scale =================
  }

  private drawSineScale(): void {
    const ps = this.ps;
    // ================ Draw Sine Scale =================
    const interval1 = 452.0 / 60.0;
    const interval5 = 452.0 / 12.0;
    ps.setFont(12);
    for (let i = 1; i <= 12; i++) {
      ps.newPath();
      ps.moveTo(interval5 * i, 3);
      ps.lineTo(interval5 * i, 23);
      ps.stroke();
      if (i > 1) {
        ps.moveTo(interval5 * i - 14, 5);
      } else {
        ps.moveTo(interval5 * i - 8, 5);
      }
      ps.show(String(i * 5));

      ps.newPath();
      ps.moveTo(-3, -interval5 * i);
      ps.lineTo(-23, -interval5 * i);
      ps.stroke();
      if (i > 1) {
        ps.moveTo(-17, -interval5 * i + 2);
      } else {
        ps.moveTo(-11, -interval5 * i + 2);
      }
      ps.show(String(i * 5));
    }

    ps.newPath();
    ps.moveTo(452, 0);
    ps.lineTo(0, 0);
    ps.lineTo(0, -452);
    ps.arc(0, 0, 452, 270, 360);
    ps.clip(); // set clipping

    // draw unit lines
    for (let i = 1; i < 60; i++) {
      if (i === 5 || i === 10 || i === 15 || i === 20 || i === 25 || i === 30 || i === 35 || i === 40 || i === 45 || i === 50 || i === 55) {
        ps.setGray(0);
        ps.setLineWidth(0.8);
      } else {
        ps.setLineWidth(0.4);
        ps.setGray(0.5);
      }
      ps.newPath();
      ps.moveTo(interval1 * i, 0);
      ps.lineTo(interval1 * i, -452);
      ps.stroke();
      ps.newPath();
      ps.moveTo(0, -interval1 * i);
      ps.lineTo(452, -interval1 * i);
      ps.stroke();
    }
    ps.setGray(0);

    // draw 45 line
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(452, -452);
    ps.stroke();

    // ================ Draw asr lines =================
    // draw asr lines
    for (let i = 0; i < 100; i++) {
      SVGToolKit.drawSmallX(ps, interval1 * i, -interval1 * 12);
      SVGToolKit.drawSmallX(ps, interval1 * 12, -interval1 * i);
      SVGToolKit.drawSmallX(ps, interval1 * i, -interval1 * 7);
      SVGToolKit.drawSmallX(ps, interval1 * 7, -interval1 * i);
    }

    // ================ Draw Asr start Arc  =================
    if (this.color) {
      ps.setRGBColor(1, 0, 0);
    } else {
      ps.setGray(0);
    }
    let asrLine = AstroMath.defineAsrLine(interval1, 1.0);
    ps.newPath();
    ps.moveTo(asrLine[0].y, -asrLine[0].x); //todo fix this so it isn't reversed yx
    for (let i = 1; i < 90; i++) {
      ps.lineTo(asrLine[i].y, -asrLine[i].x);
    }
    ps.lineTo(asrLine[90].y, -asrLine[90].x);
    ps.stroke();

    // ================ Draw Asr End arc =================
    asrLine = AstroMath.defineAsrLine(interval1, 2.0);
    ps.newPath();
    ps.moveTo(asrLine[0].y, -asrLine[0].x); //todo fix this so it isn't reversed yx
    for (let i = 1; i < 90; i++) {
      ps.lineTo(asrLine[i].y, -asrLine[i].x);
    }
    ps.lineTo(asrLine[90].y, -asrLine[90].x);
    ps.stroke();

    ps.setGray(0);
    // ================ Draw tangent Line =================
    // draw mystery line
    ps.newPath();
    ps.moveTo(452, 0);
    ps.lineTo(0, -452);
    ps.stroke();

    // ================ Draw sine/cosine arcs =================
    // draw sine/cosine arcs
    if (this.color) {
      ps.setRGBColor(0, 0, 1);
    } else {
      ps.setGray(0);
    }
    ps.arc(226, 0, 226, 180, 360);
    ps.stroke();
    ps.arc(0, -226, 226, 270, 90);
    ps.stroke();
    ps.setGray(0);
    // ================ Draw obliquity arc =================
    // draw obliquity arc
    // radius is the Sine of the obliquity angle times the radius of the scale
    if (this.color) {
      ps.setRGBColor(1, 0, 1);
    } else {
      ps.setGray(0);
    }
    const obl = AstroMath.obliquity(AstroMath.getT(this.epochYear));
    const oblRadius = Math.sin(toRadians(obl)) * 452;
    ps.arc(0, 0, oblRadius, 270, 0);
    ps.stroke();
  }

  /**
   * The original is 6 3/8" across one limb, this translates to 459 points
   * @param useColor boolean
   * @return svg code to print out sine quadrant
   */
  printQuadrant(useColor: boolean, epochYear: number): string {
    this.color = useColor;
    this.epochYear = epochYear;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    SVGToolKit.fillBackground(ps);
    ps.translate(36, 626);
    ps.setLineWidth(0.4);

    ps.gSave();
    this.drawOutline();
    ps.gRestore();
    ps.translate(36, -36);
    ps.gSave();
    this.drawDegreeScale();
    ps.gRestore();
    ps.gSave();
    this.drawSineScale();
    ps.gRestore();

    return ps.toSVG();
  }
}
