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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/universal/UniversalPrintEngine.java
 */

import { Astrolabe } from '../../../../../Astrolabe.ts';
import { toRadians } from '../../../../../math/AstroMath.ts';
import { ThreePointCenter } from '../../../../../math/ThreePointCenter.ts';
import type { Font } from '../../util/Font.ts';
import { PostScript } from '../../util/PostScript.ts';
import * as SVGToolKit from '../../util/SVGToolKit.ts';

export class UniversalPrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  /**
   * Draws the plate and its lines
   *
   */
  private buildPlate(): void {
    const ps = this.ps;
    // ==================== Build Plate ====================
    ps.newPath();
    ps.setGray(0);
    ps.arc(0, 0, this.myAstrolabe.universalLimbRadius, 0, 360);
    ps.stroke();

    // Find center of page and mark it
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    // draw compass points
    ps.setLineWidth(0.4);
    ps.newPath();
    ps.moveTo(-this.myAstrolabe.universalLimbRadius, 0);
    ps.lineTo(this.myAstrolabe.universalLimbRadius, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, -this.myAstrolabe.universalLimbRadius);
    ps.lineTo(0, this.myAstrolabe.universalLimbRadius);
    ps.stroke();

    // ==================== End Build Plate ====================
  }

  private buildSaphea(isRete: boolean): void {
    const ps = this.ps;
    // ==================== Build Saphea ====================
    // Set Clipping
    ps.arc(0, 0, this.myAstrolabe.universalLimbRadius, 0, 360);
    ps.clip();

    // Draw Polar arcs
    // Equation is:
    //  x = R * tan(a/2)
    // Where x is the intersection of the arc on the x axis, R is the radius of the plate and a is the longitude
    // Use the poles and x to find the center and radius
    const northPoint = { x: 0, y: this.myAstrolabe.universalLimbRadius };
    const southPoint = { x: 0, y: -this.myAstrolabe.universalLimbRadius };
    const equatorPoint = { x: 0, y: 0 };
    let MyCircle: ThreePointCenter;
    for (let count = 1; count < 36; count++) {
      equatorPoint.x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians((count * 5) / 2.0));
      MyCircle = new ThreePointCenter(northPoint, southPoint, equatorPoint);
      if (MyCircle.isCircle) {
        if (count % 2 === 0) {
          if (!isRete) {
            ps.newPath();
            ps.arc(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 90, 270);
            ps.stroke();
            ps.newPath();
            ps.arc(-MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 270, 90);
            ps.stroke();
          } else {
            ps.newPath();
            ps.arc(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 90, 180);
            ps.stroke();
            ps.newPath();
            ps.arc(-MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 0, 90);
            ps.stroke();
          }
        } else {
          ps.setGray(0.5);
          if (!isRete) {
            ps.newPath();
            ps.arc(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 90, 270);
            ps.stroke();
            ps.newPath();
            ps.arc(-MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 270, 90);
            ps.stroke();
          } else {
            ps.newPath();
            ps.arc(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 90, 180);
            ps.stroke();
            ps.newPath();
            ps.arc(-MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 0, 90);
            ps.stroke();
          }
          ps.setGray(0);
        }
      }
    }

    // Draw Parallels
    // Equation is:
    //  y = R/sin a
    //  r = R/tan a
    // Where y is the y-axis position of the center, r is the radius of the circle,
    // R is the radius of the plate and a is the latitude angle

    // First clear poles above 86 degrees for neatness
    let y = this.myAstrolabe.universalLimbRadius / Math.sin(toRadians(86));
    let r = this.myAstrolabe.universalLimbRadius / Math.tan(toRadians(86));
    ps.setGray(1);
    ps.arc(0, y, r, 0, 360);
    ps.fill();
    if (!isRete) {
      ps.arc(0, -y, r, 0, 360);
      ps.fill();
    }
    ps.setGray(0);

    for (let count = 1; count <= 44; count++) {
      y = this.myAstrolabe.universalLimbRadius / Math.sin(toRadians(count * 2));
      r = this.myAstrolabe.universalLimbRadius / Math.tan(toRadians(count * 2));
      if (count % 5 === 0) {
        ps.arc(0, y, r, 0, 360);
        ps.stroke();
        if (!isRete) {
          ps.arc(0, -y, r, 0, 360);
          ps.stroke();
        }
      } else {
        ps.setGray(0.5);
        ps.arc(0, y, r, 0, 360);
        ps.stroke();
        if (!isRete) {
          ps.arc(0, -y, r, 0, 360);
          ps.stroke();
        }
        ps.setGray(0);
      }
    }

    if (!isRete) {
      // Label hours = Note I'm kludging this, no need for mathematical exactness
      // First define the parallel that we will use for the arc of hours (30.5)
      y = this.myAstrolabe.universalLimbRadius / Math.sin(toRadians(30.5));
      r = this.myAstrolabe.universalLimbRadius / Math.tan(toRadians(30.5));
      const fontSize = 7.0;
      ps.newPath();
      ps.setFont(7);
      // define angles kludge
      const angles = [3.7, 8.0, 12.4, 17.2, 23.0];
      const anglesLeft = [4.4, 8.7, 13.2, 18.2, 23.9];
      ps.translate(0, y);
      SVGToolKit.drawInsideCircularText(ps, '6', fontSize, 269.5, r);
      for (let i = 0; i < 5; i++) {
        SVGToolKit.drawInsideCircularText(ps, String(i + 7), fontSize, 270.0 + angles[i], r);
      }
      for (let i = 0; i < 5; i++) {
        SVGToolKit.drawInsideCircularText(ps, String(5 - i), fontSize, 270.0 - anglesLeft[i], r);
      }
      ps.translate(0, -y);

      ps.rotate(180);
      ps.newPath();
      ps.setFont(7);
      // define angles kludge
      ps.translate(0, y);
      SVGToolKit.drawInsideCircularText(ps, '6', fontSize, 270.5, r);
      for (let i = 0; i < 5; i++) {
        SVGToolKit.drawInsideCircularText(ps, String(i + 7), fontSize, 270.0 + angles[i], r);
      }
      for (let i = 0; i < 5; i++) {
        SVGToolKit.drawInsideCircularText(ps, String(5 - i), fontSize, 270.0 - anglesLeft[i], r);
      }
      ps.translate(0, -y);
      ps.rotate(-180);
    }

    // Draw tropics
    if (!isRete) {
      y = this.myAstrolabe.universalLimbRadius / Math.sin(toRadians(23.44));
      r = this.myAstrolabe.universalLimbRadius / Math.tan(toRadians(23.44));
      ps.newPath();
      ps.setDash([4, 4], 0); // set dashed line
      ps.setRGBColor(1, 0, 0);
      ps.arc(0, y, r, 0, 360);
      ps.stroke();
      ps.arc(0, -y, r, 0, 360);
      ps.stroke();
      ps.setGray(0);
      ps.setDash([], 0); // set solid line
    }

    // Draw Ecliptic
    // todo: Divide by degrees and calendar options
    if (!isRete) {
      ps.rotate(23.44);
      ps.setRGBColor(1, 0, 0);
      //draw line
      ps.newPath();
      ps.moveTo(-this.myAstrolabe.universalLimbRadius, 0);
      ps.lineTo(this.myAstrolabe.universalLimbRadius, 0);
      ps.stroke();
      //draw ticks
      let x: number;
      for (let i = 1; i < 90; i++) {
        x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians(i / 2.0));
        if (i % 10 === 0) {
          ps.newPath();
          ps.moveTo(x, 5);
          ps.lineTo(x, -5);
          ps.stroke();
          ps.newPath();
          ps.moveTo(-x, 5);
          ps.lineTo(-x, -5);
          ps.stroke();
        } else {
          ps.newPath();
          ps.moveTo(x, 2);
          ps.lineTo(x, -2);
          ps.stroke();
          ps.newPath();
          ps.moveTo(-x, 2);
          ps.lineTo(-x, -2);
          ps.stroke();
        }
      }

      //label signs
      ps.setFont(10);
      for (let i = 0; i < 3; i++) {
        const loc = [15, 45, 75];
        x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians(loc[i] / 2.0));
        ps.moveTo(x, 5);
        SVGToolKit.centerText(ps, Astrolabe.ZODIAC[i]);
        ps.moveTo(-x, 5);
        SVGToolKit.centerText(ps, Astrolabe.ZODIAC[11 - i]);
      }
      ps.rotate(180); // flip
      for (let i = 0; i < 3; i++) {
        const loc = [15, 45, 75];
        x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians(loc[i] / 2.0));
        ps.moveTo(x, 5);
        SVGToolKit.centerText(ps, Astrolabe.ZODIAC[i + 6]);
        ps.moveTo(-x, 5);
        SVGToolKit.centerText(ps, Astrolabe.ZODIAC[5 - i]);
      }

      ps.setGray(0);
    }

    // ==================== End Build Saphea ====================
  }

  /**
   * Draws the limb of the Astrolabe and labels it
   *
   */
  private drawLimbScale(): void {
    const ps = this.ps;
    let count: number;
    let rotationIncrement: number;

    // show the front degree scale
    rotationIncrement = 1.0;
    // create degree marks
    for (count = 1; count <= 360; count++) {
      ps.moveTo(this.myAstrolabe.universalLimbRadius, 0);
      ps.lineTo(this.myAstrolabe.universalLimbRadius + 5, 0);
      ps.stroke();
      ps.rotate(rotationIncrement);
    }
    // create 10 degree marks
    for (count = 1; count <= 36; count++) {
      ps.moveTo(this.myAstrolabe.universalLimbRadius, 0);
      ps.lineTo(this.myAstrolabe.universalLimbRadius + 10, 0);
      ps.stroke();
      ps.rotate(10 * rotationIncrement);
    }
    // create 5 degree marks
    ps.rotate(5);
    for (count = 1; count <= 36; count++) {
      ps.moveTo(this.myAstrolabe.universalLimbRadius, 0);
      ps.lineTo(this.myAstrolabe.universalLimbRadius + 7, 0);
      ps.stroke();
      ps.rotate(10 * rotationIncrement);
    }
    ps.rotate(-5);
  }

  /**
   * Labels the limb of the Astrolabe
   *
   */
  private labelLimbScale(): void {
    const ps = this.ps;
    let count: number;

    // Label the degree scale
    let labelRadius: number;
    let fontSize: number;

    labelRadius = this.myAstrolabe.universalLimbRadius + 10;
    fontSize = 8.0;
    ps.setFont(8);

    //Mark degrees
    for (let i = 0; i < 4; i++) {
      for (count = 1; count <= 9; count++) {
        SVGToolKit.drawOutsideCircularText(ps, String(count * 10), fontSize, count * 10, labelRadius);
      }
      ps.rotate(90);
    }
  }

  /**
   * Draws the limb of the Astrolabe and labels it
   *
   * since   0.1
   *
   */
  private buildMaterLimb(): void {
    const ps = this.ps;
    // ==================== Create Mater Limb ====================
    // Draw outer circle
    ps.setGray(1);
    ps.arc(0, 0, this.myAstrolabe.materRadius, 0, 360);
    ps.fill();
    ps.setGray(0);
    ps.arc(0, 0, this.myAstrolabe.materRadius, 0, 360);
    ps.stroke();
    ps.arc(0, 0, this.myAstrolabe.universalLimbRadius, 0, 360);
    ps.stroke();

    this.drawLimbScale();
    this.labelLimbScale();

    // ==================== End Create Mater Limb ====================
  }

  /**
   * Draws the front of an astrolabe
   *
   *@param myAstrolabeIn the astrolabe object
   *@return  returns the svg code for drawing the front of the astrolabe
   *
   */
  createRete(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup

    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ps);
    }

    ps.translate(306, 396);
    ps.setLineWidth(0.4);

    // Draw the Saphea
    ps.gSave();
    this.buildSaphea(true);
    ps.gRestore();

    // Draw edge and diameters
    this.buildPlate();

    return ps.toSVG();
  }

  createRegula(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    ps.translate(306, 250);
    ps.setLineWidth(0.4);

    // Draw the Regula
    ps.gSave();
    const regulaLength = this.myAstrolabe.universalLimbRadius;

    // ==================== Create Regula ====================

    // draw rule
    ps.newPath();
    ps.moveTo(0, -20);
    ps.lineTo(-regulaLength, -20);
    ps.stroke();
    ps.newPath();
    ps.arc(-regulaLength, 0, 20, 180, 270);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-(regulaLength + 20), 0);
    ps.lineTo(regulaLength + 20, 0);
    ps.stroke();
    ps.newPath();
    ps.arc(regulaLength, 0, 20, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(regulaLength, -20);
    ps.lineTo(0, -20);
    ps.stroke();

    // draw rule pivot
    // Mark pivot
    ps.arc(0, 0, 15, 0, 180);
    ps.stroke();
    ps.setGray(1);
    ps.arc(0, 0, 5, 0, 360);
    ps.fill();
    ps.setGray(0);
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    //mark
    ps.newPath();
    ps.moveTo(-this.myAstrolabe.universalLimbRadius, -4);
    ps.lineTo(this.myAstrolabe.universalLimbRadius, -4);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-this.myAstrolabe.universalLimbRadius, 0);
    ps.lineTo(-this.myAstrolabe.universalLimbRadius, -20);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(0, -20);
    ps.stroke();
    ps.newPath();
    ps.moveTo(this.myAstrolabe.universalLimbRadius, 0);
    ps.lineTo(this.myAstrolabe.universalLimbRadius, -20);
    ps.stroke();
    //draw ticks
    let x: number;
    for (let i = 1; i < 90; i++) {
      x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians(i / 2.0));
      if (i % 10 === 0) {
        ps.newPath();
        ps.moveTo(x, 0);
        ps.lineTo(x, -20);
        ps.stroke();
        ps.newPath();
        ps.moveTo(-x, 0);
        ps.lineTo(-x, -20);
        ps.stroke();
      } else if (i % 5 === 0) {
        ps.newPath();
        ps.moveTo(x, 0);
        ps.lineTo(x, -8);
        ps.stroke();
        ps.newPath();
        ps.moveTo(-x, 0);
        ps.lineTo(-x, -8);
        ps.stroke();
      } else {
        ps.newPath();
        ps.moveTo(x, 0);
        ps.lineTo(x, -4);
        ps.stroke();
        ps.newPath();
        ps.moveTo(-x, 0);
        ps.lineTo(-x, -4);
        ps.stroke();
      }
    }

    //label ticks
    for (let i = 1; i <= 9; i++) {
      x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians((i * 10) / 2.0));
      ps.setFont(7);
      ps.moveTo(x - 1, -10);
      SVGToolKit.rightJustifyText(ps, String(i * 10));
      if (i < 9) {
        // We will do 270 later
        ps.moveTo(-(x + 1), -10);
        SVGToolKit.rightJustifyText(ps, String(360 - i * 10));
      }
    }
    for (let i = 0; i <= 9; i++) {
      x = this.myAstrolabe.universalLimbRadius * Math.tan(toRadians((i * 10) / 2.0));
      ps.setFont(7);
      if (i < 9) {
        // don't need 90
        ps.moveTo(x, -18);
        ps.show(' ' + (180 - i * 10));
      }
      if (i > 0) {
        // We only need one 0
        ps.moveTo(-x, -18);
        ps.show(' ' + (180 + i * 10));
      }
    }

    // Draw the Brachiolus
    const sectionLength = this.myAstrolabe.universalLimbRadius / 2;
    ps.translate(0, 150);

    //right pivot
    ps.newPath();
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    //left pivot
    ps.arc(-sectionLength, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-(sectionLength + 5), 0);
    ps.lineTo(-(sectionLength - 5), 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-sectionLength, 5);
    ps.lineTo(-sectionLength, -5);
    ps.stroke();

    //outline
    ps.arc(0, 0, 15, 270, 90);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 15);
    ps.lineTo(-5, 15);
    ps.lineTo(-25, 5);
    const bar = sectionLength - 50;
    ps.lineTo(-(bar + 25), 5);
    ps.lineTo(-(bar + 45), 15);
    ps.lineTo(-(bar + 50), 15);
    ps.stroke();
    ps.arc(-sectionLength, 0, 15, 90, 270);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-(bar + 50), -15);
    ps.lineTo(-(bar + 45), -15);
    ps.lineTo(-(bar + 25), -5);
    ps.lineTo(-25, -5);
    ps.lineTo(-5, -15);
    ps.lineTo(0, -15);
    ps.stroke();

    //second section
    ps.translate(0, 75);

    //pivot
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    //outline
    ps.arc(0, 0, 15, 90, 270);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 15);
    ps.lineTo(5, 15);
    ps.lineTo(20, 5);
    ps.lineTo(sectionLength - 17, 8);
    ps.lineTo(sectionLength - 10, 3);
    ps.lineTo(sectionLength, 0);
    ps.lineTo(sectionLength - 10, -3);
    ps.lineTo(sectionLength - 17, -8);
    ps.lineTo(20, -5);
    ps.lineTo(5, -15);
    ps.lineTo(0, -15);
    ps.stroke();

    return ps.toSVG();
  }

  /**
   * Draws the front of an astrolabe
   *
   *@param myAstrolabeIn the astrolabe object
   *@return  returns the svg code for drawing the front of the astrolabe
   *
   */
  createPlate(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup

    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ps);
    }

    ps.translate(306, 396);
    ps.setLineWidth(0.4);

    if (this.myAstrolabe.showThrone) {
      ps.gSave();
      if (this.myAstrolabe.shapeOption === 1) {
        SVGToolKit.buildMaterThrone2(ps, this.myAstrolabe);
      } else {
        SVGToolKit.buildMaterThrone(ps, this.myAstrolabe);
      }
      ps.gRestore();
    }

    if (this.myAstrolabe.shapeOption === 1) {
      ps.gSave();
      SVGToolKit.buildOctagon(ps, this.myAstrolabe);
      ps.gRestore();
    }

    // Build the limb
    ps.gSave();
    this.buildMaterLimb();
    ps.gRestore();

    // Draw the Saphea
    ps.gSave();
    this.buildSaphea(false);
    ps.gRestore();

    // Build the plate
    ps.gSave();
    this.buildPlate();
    ps.gRestore();

    // mark pivot point
    // Mark pivot
    ps.setGray(1);
    ps.arc(0, 0, 5, 0, 360);
    ps.fill();
    ps.setGray(0);
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-5, 0);
    ps.lineTo(5, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 5);
    ps.lineTo(0, -5);
    ps.stroke();

    return ps.toSVG();
  }
}
