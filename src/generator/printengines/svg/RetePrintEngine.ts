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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RetePrintEngine.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import { Star } from '../../../Star.ts';
import * as AstroMath from '../../../math/AstroMath.ts';
import { toDegrees, toRadians } from '../../../math/AstroMath.ts';
import type { Font } from './util/Font.ts';
import { PostScript } from './util/PostScript.ts';
import * as SVGToolKit from './util/SVGToolKit.ts';
import * as ZodiacSigns from './util/ZodiacSigns.ts';

/**
 * Class object to define a line on the ecliptic
 *
 */
class EclipticLine {
  start: { x: number; y: number };
  end: { x: number; y: number };

  /**
   * Constructor for the EclipticLine object
   *
   * @param start Beginning point
   * @param end Beginning point
   *
   */
  constructor(start: { x: number; y: number }, end: { x: number; y: number }) {
    this.start = { x: start.x, y: start.y };
    this.end = { x: end.x, y: end.y };
  }
}

export class RetePrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  /**
   * Draws the Rete outlines
   *
   */
  private buildRete(): void {
    const ps = this.ps;

    const plateEdge = this.myAstrolabe.innerLimbRadius;
    const capricorn = this.myAstrolabe.capricornRadius;
    const cancer = this.myAstrolabe.cancerRadius;
    const equator = this.myAstrolabe.equatorRadius;
    const reteType = this.myAstrolabe.reteType;

    // ==================== Create Rete ====================

    if (reteType === 0 || reteType === 1) {
      // draw outer circle at radius of Tropic of Capricorn
      // Draw outer circle
      ps.setGray(0.7);
      ps.arc(0, 0, plateEdge, 0, 360);
      ps.fill();
      ps.setGray(1);
      ps.arc(0, 0, plateEdge - 15, 0, 360);
      ps.fill();

      // compute locaton of zodiac ring and draw it
      // Draw Zodiac

      const zodiacRadius = (capricorn + cancer) / 2.0;
      const deltaY = capricorn - zodiacRadius;

      // move center to zodiac center
      ps.translate(0, deltaY);
      // draw whitespace around zodiac
      ps.setGray(1);
      ps.arc(0, 0, zodiacRadius + 20, 0, 360);
      ps.fill();
      // draw zodiac ring and remove center
      ps.setGray(0.7);
      ps.arc(0, 0, zodiacRadius, 0, 360);
      ps.fill();
      ps.setGray(1);
      ps.arc(0, 0, zodiacRadius - 25, 0, 360);
      ps.fill();
      // re-center
      ps.translate(0, -deltaY);

      // Mark center pivot
      ps.setGray(0.7);
      // Mark rule pivot
      ps.newPath();
      ps.arc(0, 0, 25, 0, 360);
      ps.fill();

      // mark index
      // Mark index
      ps.newPath();
      ps.moveTo(-8, plateEdge - 30);
      ps.lineTo(-8, plateEdge - 4);
      ps.lineTo(-4, plateEdge);
      ps.lineTo(4, plateEdge);
      ps.lineTo(8, plateEdge - 4);
      ps.lineTo(8, plateEdge - 30);
      ps.lineTo(-8, plateEdge - 30);
      ps.fill();
      ps.setGray(0);
      ps.newPath();
      ps.moveTo(0, plateEdge - 7);
      ps.lineTo(0, plateEdge);
      ps.stroke();
      ps.setGray(0.7);

      // mark vertical support
      ps.setLineWidth(10);
      // Mark vertical
      ps.newPath();
      ps.moveTo(5, equator);
      ps.lineTo(5, 55);
      ps.lineTo(-5, 55);
      ps.lineTo(-5, 0);
      ps.lineTo(5, 0);
      ps.lineTo(5, -75);
      ps.lineTo(-5, -75);
      ps.lineTo(-5, -equator);
      ps.stroke();
      ps.newPath();
      ps.moveTo(5, -equator);
      ps.lineTo(5, -capricorn);
      ps.stroke();

      // mark horizonal support
      // Mark Horizonal
      ps.newPath();
      ps.moveTo(-capricorn, -5);
      ps.lineTo(-120, -5);
      ps.lineTo(-120, 5);
      ps.lineTo(-60, 5);
      ps.lineTo(-60, -5);
      ps.lineTo(60, -5);
      ps.lineTo(60, 5);
      ps.lineTo(120, 5);
      ps.lineTo(120, -5);
      ps.lineTo(capricorn, -5);
      ps.stroke();

      // draw top arc
      ps.newPath();
      ps.moveTo(105, 140);
      ps.arc(0, 0, equator + 5, 60, 120);
      ps.lineTo(-105, 140);
      ps.stroke();

      // draw bottom arc
      ps.newPath();
      ps.moveTo(-180, -110);
      ps.arc(0, 0, equator + 5, 210, 330);
      ps.lineTo(180, -110);
      ps.stroke();

      // draw top supports
      ps.newPath();
      ps.moveTo(-170, 120);
      ps.lineTo(-125, 100);
      ps.stroke();
      ps.newPath();
      ps.moveTo(170, 120);
      ps.lineTo(125, 100);
      ps.stroke();

      ps.setLineWidth(0.1);
    }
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

    //mark rim of rete
    ps.setGray(0);
    ps.arc(0, 0, plateEdge, 0, 360);
    ps.stroke();

    // ==================== End Create Rete ====================
  }

  /**
   * Draws the Zodiac on the rete
   *
   *  Calculates the end points for the lines that represent each degree of solar
   *  longitude around the ecliptic and stores the coordinates in the
   *  ArrayList<EclipticLine> eclipticTic.
   *  The coordinates of the inner end of the lines at 10 and 20 deg are stored in
   *  the array "label" to define the position of the labels. The ecliptic divisions
   *  are the same for north and south latitudes.
   *
   */
  private zodiac(): void {
    const ps = this.ps;
    let lin: number;
    let gl: number;
    let xro: number;
    let yro: number;
    let i: number;
    let j: number; //counter for ten degree lines
    let k: number; // counter for fifteen degree lines (zodiac names)
    let tenLine: boolean;
    let fifteenLine: boolean;

    let lonLine: { b: number; xb: number; yb: number; rr: number };

    const label: { angle: number; x: number; y: number }[] = [];
    const name: { angle: number; x: number; y: number }[] = [];

    const eclipticTic: EclipticLine[] = [];

    // Sidereal time pointer
    let ticStart = { x: -this.myAstrolabe.innerLimbRadius, y: 0.0 };
    let ticEnd = { x: -this.myAstrolabe.equatorRadius + this.myAstrolabe.LONGL, y: 0.0 };
    let tic = new EclipticLine(ticStart, ticEnd);
    eclipticTic.push(tic);

    //Count ecliptic lines
    j = 0;
    k = 0;

    // Calculate geocentric longitude for each degree from Aries 0
    for (i = 1; i <= 360; i++) {
      gl = (i + 180) % 360;
      //if (gl == 0)
      if (i === 90) {
        ticStart = { x: 0.0, y: -this.myAstrolabe.cancerRadius };
        ticEnd = { x: 0.0, y: -this.myAstrolabe.cancerRadius + this.myAstrolabe.LONGL };
        tic = new EclipticLine(ticStart, ticEnd);
        eclipticTic.push(tic);
        continue;
      }
      lonLine = this.ecliptic(gl); //Get line for longitude

      // Calculate line ends and tic length
      tenLine = false;
      fifteenLine = false;
      if (i % 30 === 0) {
        lin = this.myAstrolabe.LONGL;
      } else {
        if (i % 10 === 0) {
          lin = this.myAstrolabe.TENL;
          tenLine = true;
        } else if (i % 5 === 0) {
          lin = this.myAstrolabe.MED;
          if (i % 15 === 0) {
            // if 15 degree mark place note for Names
            fifteenLine = true;
          }
        } else {
          lin = this.myAstrolabe.SHORT;
        }
      }
      ticStart = { x: lonLine.xb, y: lonLine.yb };
      xro = (lonLine.rr - lin) * Math.cos(lonLine.b);
      yro = (lonLine.rr - lin) * Math.sin(lonLine.b);
      ticEnd = { x: xro, y: yro };
      tic = new EclipticLine(ticStart, ticEnd);
      eclipticTic.push(tic);

      if (tenLine) {
        //Save 10 deg positions for labels
        label[j] = { angle: toDegrees(lonLine.b), x: xro, y: yro };
        j++;
      }

      if (fifteenLine) {
        //Save 15 deg positions for Names
        name[k] = { angle: toDegrees(lonLine.b), x: xro, y: yro };
        k++;
      }
    }

    //draw ecliptic
    // ================ Draw Ecliptic Zodiac =================

    // compute locaton of zodiac ring and draw it
    ps.newPath();
    // Draw Zodiac
    const zodiacRadius = (this.myAstrolabe.capricornRadius + this.myAstrolabe.cancerRadius) / 2.0;
    const deltaY = this.myAstrolabe.capricornRadius - zodiacRadius;
    // move center to zodiac center
    ps.translate(0, deltaY);
    // draw zodiac ring
    ps.setGray(0);
    ps.arc(0, 0, zodiacRadius, 0, 360);
    ps.stroke();
    // re-center
    ps.translate(0, -deltaY);

    //draw ticks
    for (const thisTic of eclipticTic) {
      ps.newPath();
      ps.moveTo(thisTic.start.x, thisTic.start.y);
      ps.lineTo(thisTic.end.x, thisTic.end.y);
      ps.stroke();
    }

    // translate positions saved in label[] and names[] from centered on rete to
    // centered on ecliptic, then compute angle for each
    //
    // Note that deltaY contains the y coord diffence and the x coord diff is 0

    // translate
    for (i = 0; i < 24; i++) {
      label[i].y = label[i].y - deltaY;
    }
    for (i = 0; i < 12; i++) {
      name[i].y = name[i].y - deltaY;
    }

    //compute angle from 0,0 to x,y , with angle measured from left horizontal anticlockwise
    // var angle = Math.atan2(y2 - y1,x2 - x1);
    for (i = 0; i < 24; i++) {
      label[i].angle = toDegrees(Math.atan2(label[i].y - 0, label[i].x - 0));
    }
    for (i = 0; i < 12; i++) {
      name[i].angle = toDegrees(Math.atan2(name[i].y - 0, name[i].x - 0));
    }

    let marking: string;
    // center on ecliptic
    ps.translate(0, deltaY);
    if (this.myAstrolabe.location.latHemisphere === 'S') {
      ps.setFont(5);
      //mark ten degree lines
      marking = '20';
      for (i = 0; i < 24; i++) {
        SVGToolKit.drawOutsideCircularText(ps, marking, 10, label[i].angle, zodiacRadius - 12);
        if (marking === '20') {
          marking = '10';
        } else {
          marking = '20';
        }
      }
      if (this.myAstrolabe.reteType === 1) {
        //Mark Zodiac Symbols
        ps.gSave();
        ps.rotate(-90);
        for (i = 0; i <= 11; i++) {
          ps.gSave();
          ps.rotate(name[i].angle);
          ZodiacSigns.placeSignNumAt(ps, 12 - i, 0.0, zodiacRadius - 17, 0.4, 0.4);
          ps.gRestore();
        }
        ps.gRestore();
      } else {
        // place sign names
        ps.setFont(8);
        for (i = 0; i < 12; i++) {
          SVGToolKit.drawOutsideCircularText(ps, Astrolabe.ZODIAC[11 - i], 10, name[i].angle, zodiacRadius - 20);
        }
      }
    } else {
      ps.setFont(5);
      //mark ten degree lines
      marking = '10';
      for (i = 0; i < 24; i++) {
        SVGToolKit.drawOutsideCircularText(ps, marking, 10, label[i].angle, zodiacRadius - 12);
        if (marking === '10') {
          marking = '20';
        } else {
          marking = '10';
        }
      }

      if (this.myAstrolabe.reteType === 1) {
        // we want zodiac symbols
        //Mark Zodiac Symbols
        ps.gSave();
        ps.rotate(-90);
        for (i = 0; i <= 11; i++) {
          ps.gSave();
          ps.rotate(name[i].angle);
          ZodiacSigns.placeSignNumAt(ps, i + 1, 0.0, zodiacRadius - 17, 0.4, 0.4);
          ps.gRestore();
        }
        ps.gRestore();
      } else {
        // place sign names
        ps.setFont(8);
        for (i = 0; i < 12; i++) {
          SVGToolKit.drawOutsideCircularText(ps, Astrolabe.ZODIAC[i], 10, name[i].angle, zodiacRadius - 20);
        }
      }
    }

    // recenter back
    ps.translate(0, -deltaY);
    // ================ END Ecliptic Zodiac =================
  }

  private ecliptic(gl: number): { b: number; xb: number; yb: number; rr: number } {
    let a: number;
    let m1: number;
    let qa: number;
    let qb: number;
    let qc: number;
    let ac: number;
    let f1: number;
    let f2: number;
    let f3: number;
    let x1: number;
    let x2: number;
    let y1: number;
    let y2: number;
    let b1: number;
    let b2: number;

    let t: number; //Time in Julian centuries from J2000.0
    t = AstroMath.getT(this.myAstrolabe.epochYear);

    const rec = (this.myAstrolabe.capricornRadius + this.myAstrolabe.cancerRadius) / 2.0;
    const yec = this.myAstrolabe.capricornRadius - rec;
    const obr = toRadians(AstroMath.obliquity(t));
    const yep = this.myAstrolabe.equatorRadius * Math.tan(obr / 2.0);

    const result = { b: 0, xb: 0, yb: 0, rr: 0 };

    if (gl % 90 === 0) {
      //Points at quadrants
      result.b = toRadians(gl);
      result.xb = this.myAstrolabe.equatorRadius * Math.sign(90 - gl) + this.myAstrolabe.equatorRadius * (gl === 270 ? 1 : 0);

      if (gl === 180 || gl === 0) {
        result.yb = 0.0;
      } else if (gl === 90) {
        result.yb = this.myAstrolabe.capricornRadius;
      } else if (gl === 270) {
        result.yb = this.myAstrolabe.cancerRadius;
      }
    } else {
      //Points not at quadrants
      a = toRadians(gl);
      m1 = (this.myAstrolabe.equatorRadius * Math.sin(a) - yep) / (this.myAstrolabe.equatorRadius * Math.cos(a)); //Slope from ecl pole to equ
      qa = 1.0 + m1 * m1; //Quadratic Terms
      qb = -2.0 * (yep + yec * m1 * m1);
      qc = yep * yep + m1 * m1 * (yec * yec - rec * rec);
      ac = 4.0 * qa * qc; //4AC Part of Discriminanat
      b2 = qb * qb; //B^2 Part of Discriminant
      f1 = -qb;
      f2 = Math.sqrt(b2 - ac);
      f3 = 2.0 * qa; //Parts of Quadratic Solution
      y1 = (f1 + f2) / f3;
      y2 = (f1 - f2) / f3; //Roots are Y-Coordinates of Intersection
      x1 = (y1 - yep) / m1; //X-Coordinates are Where Int. Line Meets Y
      x2 = (y2 - yep) / m1;
      b1 = AstroMath.polar(y1, x1); //Angles
      b2 = AstroMath.polar(y2, x2);

      //Determine correct roots
      if (gl <= 180.0) {
        if (b1 < b2) {
          result.b = b1;
          result.xb = x1;
          result.yb = y1;
        } else {
          result.b = b2;
          result.xb = x2;
          result.yb = y2;
        }
      } else {
        if (b1 > b2) {
          result.b = b1;
          result.xb = x1;
          result.yb = y1;
        } else {
          result.b = b2;
          result.xb = x2;
          result.yb = y2;
        }
      }
      if (gl > 90.0 && result.b < Math.PI / 2.0) {
        if (b1 > b2) {
          result.b = b1;
          result.xb = x1;
          result.yb = y1;
        } else {
          result.b = b2;
          result.xb = x2;
          result.yb = y2;
        }
      }
    }

    // Calculate radius vector
    const rr = Math.sqrt(result.xb * result.xb + result.yb * result.yb);
    result.rr = rr;

    return result;
  }

  private placeStar(star: Star): void {
    const ps = this.ps;
    // compute angle and radius
    let angle: number;
    let radius: number;
    if (this.myAstrolabe.location.latHemisphere === 'S') {
      //southern hemisphere
      angle = (-star.ra * 15) + 180;
      radius = this.myAstrolabe.equatorRadius * Math.tan(toRadians(90 - (-star.dec)) / 2.0);
    } else {
      angle = (star.ra * 15) + 180;
      radius = this.myAstrolabe.equatorRadius * Math.tan(toRadians(90 - star.dec) / 2.0);
    }
    const starLocation = { x: radius * Math.cos(toRadians(angle)), y: radius * Math.sin(toRadians(angle)) };

    ps.newPath();
    ps.arc(starLocation.x, starLocation.y, 1, 0, 360);
    ps.fill();
    ps.newPath();
    // Label Star
    ps.setFont(6);
    ps.moveTo(starLocation.x, starLocation.y);
    ps.show(' ' + star.name);
  }

  private drawStars(): void {
    //get star position
    // ================ Draw Stars =================
    const stars = Star.getStarsList(this.myAstrolabe.location.latHemisphere);
    for (const star of stars) {
      const star1 = AstroMath.precess(star.ra, star.dec, AstroMath.getT(this.myAstrolabe.epochYear));
      star.ra = star1.precessedRA;
      star.dec = star1.precessedDec;
      this.placeStar(star);
    }
    // ================ END Stars =================
  }

  /**
   * Locates pointer to star properly
   * @param starPointer Star containing settings for the pointer
   */
  private placeStarPointer(starPointer: Star): void {
    const ps = this.ps;
    // compute angle and radius
    let angle: number;
    let radius: number;
    if (this.myAstrolabe.location.latHemisphere === 'S') {
      //southern hemisphere
      angle = (-starPointer.ra * 15) + 180;
      radius = this.myAstrolabe.equatorRadius * Math.tan(toRadians(90 - (-starPointer.dec)) / 2.0);
    } else {
      angle = (starPointer.ra * 15) + 180;
      radius = this.myAstrolabe.equatorRadius * Math.tan(toRadians(90 - starPointer.dec) / 2.0);
    }
    const starLocation = { x: radius * Math.cos(toRadians(angle)), y: radius * Math.sin(toRadians(angle)) };

    // draw pointer
    if (starPointer.base1.x === 0 && starPointer.base1.y === 0 && starPointer.base2.x === 0 && starPointer.base2.y === 0) {
      // if the star position is over an arm of the rete we need a hole not a pointer
      ps.setGray(1); //white
      ps.newPath();
      ps.arc(starLocation.x, starLocation.y, 3, 0, 360);
      ps.fill();
      ps.setGray(0); //black
      ps.newPath();
      ps.arc(starLocation.x, starLocation.y, 1, 0, 360);
      ps.fill();
    } else {
      ps.setGray(0.7); //grey
      ps.newPath();
      ps.moveTo(starPointer.base1.x, starPointer.base1.y);
      ps.lineTo(starPointer.base2.x, starPointer.base2.y);
      ps.lineTo(starLocation.x, starLocation.y);
      ps.lineTo(starPointer.base1.x, starPointer.base1.y);
      ps.fill();
      ps.setGray(0); //black
    }
  }

  /**
   * Labels a given starpointer
   * @param starLabel Star containing settings for the pointer
   */
  private labelStarPointer(starLabel: Star): void {
    const ps = this.ps;
    // label star
    //20 300 12 80 (text1) outputtext
    ps.newPath();
    // Label Star
    SVGToolKit.outputText(ps, starLabel.labelPos.x, starLabel.labelPos.y, 6, starLabel.labelOrient, starLabel.name);
  }

  /**
   * Draws the pointers for the Rete
   */
  private drawStarPointers(): void {
    //get star position
    // ================ Draw Star pointers =================
    const stars = Star.getStarsList(this.myAstrolabe.location.latHemisphere);
    // ================ Draw pointers =================
    for (const star of stars) {
      //get precessed star position
      const starPointer = new Star();
      const star1 = AstroMath.precess(star.ra, star.dec, AstroMath.getT(this.myAstrolabe.epochYear));
      starPointer.ra = star1.precessedRA;
      starPointer.dec = star1.precessedDec;
      starPointer.base1 = { x: star.base1.x, y: star.base1.y };
      starPointer.base2 = { x: star.base2.x, y: star.base2.y };

      // draw star pointer
      this.placeStarPointer(starPointer);
    }
    // ================ Label pointers =================
    for (const star of stars) {
      const starLabel = new Star();
      starLabel.name = star.name;
      starLabel.labelPos = { x: star.labelPos.x, y: star.labelPos.y };
      starLabel.labelOrient = star.labelOrient;

      // Label star pointer
      this.labelStarPointer(starLabel);
    }
    // ================ END pointers =================
  }

  /**
   * Draws the rete and rules
   * @param myAstrolabeIn Astrolabe containing settings
   * @return returns String containing SVG code for Rete printing
   */
  createRete(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup
    ps.setLineWidth(0.1);

    ps.gSave();
    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ps);
    }

    ps.gRestore();
    ps.gSave();
    ps.translate(306, 396);

    this.buildRete();

    if (this.myAstrolabe.reteType === 0 || this.myAstrolabe.reteType === 1) {
      this.drawStarPointers();
    } else {
      this.drawStars();
    }

    this.zodiac();

    ps.gRestore();

    return ps.toSVG();
  }
}
