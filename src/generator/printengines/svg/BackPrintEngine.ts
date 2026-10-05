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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/BackPrintEngine.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import * as AstroMath from '../../../math/AstroMath.ts';
import { toRadians } from '../../../math/AstroMath.ts';
import { InterSect } from '../../../math/InterSect.ts';
import { ArcsOfTheSigns } from './ArcsOfTheSigns.ts';
import { SineGrid } from './SineGrid.ts';
import type { Font } from './util/Font.ts';
import { PostScript } from './util/PostScript.ts';
import * as SVGToolKit from './util/SVGToolKit.ts';
import * as ZodiacSigns from './util/ZodiacSigns.ts';

export class BackPrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ps: PostScript;

  constructor(font: Font) {
    this.font = font;
    this.ps = new PostScript(font);
  }

  /**
   * Builds the default offset calendar ring
   *
   */
  private buildCalendarRing(): void {
    const ps = this.ps;
    let calendarRadius = this.myAstrolabe.materRadius - 32; //astrolabe radius - width of zodiac ring
    let count: number;
    let count2: number; // counters
    let lineOfApsides: number; //angle of line of apsides
    let eccentricityOfOrbit: number; //orbital eccentricity for this date
    let t: number; //Time in Julian centuries from J2000.0
    let delta: number; //offset of calendar ring

    let totalDays: number; //counter
    // ================ Draw Offset Calendar Ring =================
    t = AstroMath.getT(this.myAstrolabe.epochYear);
    lineOfApsides = AstroMath.angleOfLineOfApsides(t);
    ps.rotate(-lineOfApsides); // rotate to line up line of apsides with 0 degrees
    // draw Line of Apsides
    ps.newPath();
    ps.moveTo(-(this.myAstrolabe.materRadius - 30), 0);
    ps.lineTo(this.myAstrolabe.materRadius - 30, 0);
    ps.stroke();

    //step 2 find the offset and set the origin to it
    eccentricityOfOrbit = 0.01670862 - 0.000042037 * t - 0.0000001236 * (t * t) + 0.00000000004 * (t * t * t);
    delta = 2 * eccentricityOfOrbit * calendarRadius;
    calendarRadius = calendarRadius - delta; // fit ring iside zodiac ring
    ps.translate(-delta, 0); // center on calendar center

    //step 3 draw the ring outlines
    ps.setGray(1);
    ps.arc(0, 0, calendarRadius, 0, 360);
    ps.fill(); //use fill to remove hidden parts of line of apsides
    ps.setGray(0);
    ps.arc(0, 0, calendarRadius, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 5, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 10, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 20, 0, 360);
    ps.stroke();

    //step 4 compute rotation to start with
    const MeanAnomaly = AstroMath.manom(t); // compute Mean Anomaly
    const calRotation = MeanAnomaly + this.myAstrolabe.location.longitude / 365.0; //todo test for 0 long
    ps.rotate(calRotation); // line up calendar to proper orientation

    //step 5 draw calendar markings and label
    const increment = 360.0 / 365.0; // 360/365 number of degrees for each day tick
    for (count = 1; count <= 365; count++) { // mark days
      ps.moveTo(calendarRadius - 5, 0);
      ps.lineTo(calendarRadius, 0);
      ps.stroke();
      ps.rotate(increment);
    }
    for (count = 0; count <= 11; count++) { // mark months
      ps.moveTo(calendarRadius - 20, 0);
      ps.lineTo(calendarRadius, 0);
      ps.stroke();
      ps.rotate(increment * Astrolabe.MONTHSDAYS[count]);
    }
    for (count = 0; count <= 11; count++) { // mark fifth and tenth days
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          ps.moveTo(calendarRadius - 10, 0);
          ps.lineTo(calendarRadius, 0);
          ps.stroke();
        }
        if (count2 === 5 || count2 === 15 || count2 === 25) {
          ps.moveTo(calendarRadius - 8, 0);
          ps.lineTo(calendarRadius, 0);
          ps.stroke();
        }
        ps.rotate(increment);
      }
    }
    ps.setFont(10); // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(ps, Astrolabe.MONTHS[count], 10,
        (totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * increment, calendarRadius - 18);
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
    ps.setFont(5); // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(ps, String(count2), 5,
            totalDays * increment + count2 * increment - 1, calendarRadius - 9);
        }
      }
      totalDays += Astrolabe.MONTHSDAYS[count];
    }

    //step 5 rotate back and re-center
    ps.translate(delta, 0);
    ps.rotate(lineOfApsides);
    // ================ End Draw Offset Calendar Ring =================
  }

  /**
   * Builds the concentric calendar ring
   *
   */
  private buildConcentricCalendarRing(): void {
    const ps = this.ps;
    const calendarRadius = this.myAstrolabe.materRadius - 37; //astrolabe radius - width of zodiac ring
    let count: number;
    let count2: number; // counters
    let lineOfApsides: number; //angle of line of apsides
    let t: number; //Time in Julian centuries from J2000.0

    // ================ Draw Concentric Calendar Ring =================
    t = AstroMath.getT(this.myAstrolabe.epochYear);
    lineOfApsides = AstroMath.angleOfLineOfApsides(t);
    ps.rotate(-lineOfApsides); // rotate to line up line of apsides with 0 degrees
    // draw Line of Apsides
    ps.newPath();
    ps.moveTo(-(this.myAstrolabe.materRadius - 30), 0);
    ps.lineTo(this.myAstrolabe.materRadius - 30, 0);
    ps.stroke();
    ps.rotate(lineOfApsides); // rotate back

    // draw the ring outlines
    ps.setGray(1);
    ps.arc(0, 0, calendarRadius, 0, 360);
    ps.fill(); //use fill to remove hidden parts of line of apsides
    ps.setGray(0);
    ps.arc(0, 0, calendarRadius, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 5, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 10, 0, 360);
    ps.stroke();
    ps.arc(0, 0, calendarRadius - 20, 0, 360);
    ps.stroke();

    const jDay = 1.0 / 36525.0; // change in T per day

    // draw calendar markings and label
    for (count = 0; count < 365; count++) { // mark days
      const rotation = AstroMath.geolong(t + count * jDay);
      ps.rotate(rotation);
      ps.moveTo(calendarRadius - 5, 0);
      ps.lineTo(calendarRadius, 0);
      ps.stroke();
      ps.rotate(-rotation);
    }
    let totalDays = 0;
    for (count = 0; count <= 11; count++) { // mark months
      const rotation = AstroMath.geolong(t + totalDays * jDay);
      ps.rotate(rotation);
      ps.moveTo(calendarRadius - 20, 0);
      ps.lineTo(calendarRadius, 0);
      ps.stroke();
      ps.rotate(-rotation);
      totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
    }

    totalDays = 0;
    for (count = 0; count <= 11; count++) { // mark fifth and tenth days
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        ps.rotate(rotation);
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          ps.moveTo(calendarRadius - 10, 0);
          ps.lineTo(calendarRadius, 0);
          ps.stroke();
        }
        if (count2 === 5 || count2 === 15 || count2 === 25) {
          ps.moveTo(calendarRadius - 8, 0);
          ps.lineTo(calendarRadius, 0);
          ps.stroke();
        }
        ps.rotate(-rotation);
      }
      totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
    }
    ps.setFont(10); // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      const rotation = AstroMath.geolong(t + (totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * jDay);
      SVGToolKit.drawOutsideCircularText(ps, Astrolabe.MONTHS[count], 10, rotation, calendarRadius - 18);
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
    ps.setFont(5); // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(ps, String(count2), 5, rotation, calendarRadius - 9);
        }
      }
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
    // ================ End Draw Concentric Calendar Ring =================
  }

  /**
   * computes and draws the Unequal Hours scales
   *
   */
  private buildUnequalHoursBack(): void {
    const ps = this.ps;
    //compute size of arc that contains the scale and draw it
    // note eventually this will be done by looking at what rings are drawn and figuring
    // the remaining radius
    const unequalRadius = this.myAstrolabe.materRadius - 67;
    let i: number;
    let Ri: number;
    let myInterSect: InterSect;

    // ================ Draw Unequal Hours =================

    if ((this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) && this.myAstrolabe.topRight === 1) {
      //both first and second quadrants unequal hours
      ps.newPath();
      ps.moveTo(-unequalRadius, 0);
      ps.lineTo(unequalRadius, 0);
      ps.arc(0, 0, unequalRadius, 0, 180);
      ps.stroke();
    } else if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(0, unequalRadius);
      ps.arc(0, 0, unequalRadius, 90, 180);
      ps.lineTo(0, 0);
      ps.stroke();
    } else if (this.myAstrolabe.topRight === 1) {
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(unequalRadius, 0);
      ps.arc(0, 0, unequalRadius, 0, 90);
      ps.lineTo(0, 0);
      ps.stroke();
    }

    if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      // draw unequal hour lines
      for (i = 1; i <= 6; i++) {
        Ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
        myInterSect = new InterSect(0, Ri, Ri, 0, 0, unequalRadius);
        if (i === 3 || i === 4 || i === 5) {
          ps.arc(0, Ri, Ri, myInterSect.getAngle2(), 270);
          ps.stroke();
        } else {
          ps.arc(0, Ri, Ri, myInterSect.getAngle1(), 270);
          ps.stroke();
        }
      }
    }

    if (this.myAstrolabe.topRight === 1) {
      // draw unequal hour lines
      for (i = 1; i <= 6; i++) {
        Ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
        myInterSect = new InterSect(0, Ri, Ri, 0, 0, unequalRadius);
        if (i === 3 || i === 4 || i === 5) {
          ps.arc(0, Ri, Ri, 270, myInterSect.getAngle1());
          ps.stroke();
        } else {
          ps.arc(0, Ri, Ri, 270, myInterSect.getAngle2());
          ps.stroke();
        }
      }
    }

    if ((this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) && this.myAstrolabe.topRight === 1) {
      //both first and second quadrants unequal hours
      ps.setFont(5);
      for (i = 1; i <= 11; i++) {
        SVGToolKit.drawOutsideCircularText(ps, String(i), 5, 180 - i * 15, unequalRadius + 2);
      }
    } else if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      ps.setFont(5);
      for (i = 1; i <= 6; i++) {
        SVGToolKit.drawOutsideCircularText(ps, String(7 - i), 5, 90 + (i - 1) * 15, unequalRadius + 2);
      }
    } else if (this.myAstrolabe.topRight === 1) {
      ps.setFont(5);
      for (i = 1; i <= 6; i++) {
        SVGToolKit.drawOutsideCircularText(ps, String(i), 5, i * 15, unequalRadius + 2);
      }
    }

    // ================ End Unequal Hours =================
  }

  /**
   * computes and draws the cotangent scale
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private buildCotangentScale(myAstrolabe: Astrolabe): void {
    const ps = this.ps;
    // compute the radius of the scale. Should intersect corners of shadow squares, if any
    const cotangentRadius = myAstrolabe.materRadius - 80;

    // rotate to place center of scale at 0 degrees and mark
    ps.rotate(-90);
    ps.newPath();
    ps.moveTo(cotangentRadius, 0);
    ps.lineTo(cotangentRadius + 10, 0);
    ps.stroke();

    let angle: number;
    let i: number;

    for (i = 1; i <= 21; i++) {
      angle = AstroMath.toDegrees(Math.atan(i / 7));
      ps.rotate(-angle);
      ps.newPath();
      ps.moveTo(cotangentRadius, 0);
      ps.lineTo(cotangentRadius + 7, 0);
      ps.stroke();
      if (i <= 12 || i === 14 || i === 16 || i === 18 || i === 21) {
        ps.setFont(5);
        SVGToolKit.drawInsideCircularText(ps, String(i), 5, 0, cotangentRadius + 10);
      }
      ps.rotate(angle);
    }

    for (i = 1; i <= 32; i++) {
      angle = AstroMath.toDegrees(Math.atan(i / 12));
      ps.rotate(angle);
      ps.newPath();
      ps.moveTo(cotangentRadius, 0);
      ps.lineTo(cotangentRadius + 7, 0);
      ps.stroke();
      if (i <= 10 || i === 12 || i === 14 || i === 16 || i === 18 || i === 20 || i === 24 || i === 28 || i === 32) {
        ps.setFont(5);
        SVGToolKit.drawInsideCircularText(ps, String(i), 5, 0, cotangentRadius + 10);
      }
      ps.rotate(-angle);
    }
    //rotate back
    ps.rotate(+90);

    // draw scale rings
    const startAngle = 270 - AstroMath.toDegrees(Math.atan(21 / 7));
    const endAngle = 270 + AstroMath.toDegrees(Math.atan(32 / 12));
    ps.newPath();
    ps.arc(0, 0, cotangentRadius, startAngle, endAngle);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, cotangentRadius + 5, startAngle, endAngle);
    ps.stroke();
  }

  /**
   * computes and draws the shadow squares
   *
   */
  private buildShadowSquare(): void {
    const ps = this.ps;
    //compute size of box
    // note eventually this will be done by looking at what rings are drawn and figuring
    // the remaining radius
    let shadowRadius = this.myAstrolabe.materRadius - 67;
    if (this.myAstrolabe.showCotangentScale) {
      //if we want to show the cotangent scale make room
      shadowRadius = shadowRadius - 13;
    }
    const shadowSide = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagoras
    let count: number;
    let div = 0.0;

    if (this.myAstrolabe.bottomRight === 1 || this.myAstrolabe.bottomRight === 2 || this.myAstrolabe.bottomRight === 3) {
      //Draw bottom right
      // =============== Create Right Shadow Square =================
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(shadowSide, 0);
      ps.lineTo(shadowSide, -shadowSide);
      ps.lineTo(0, -shadowSide);
      ps.lineTo(0, 0);
      ps.stroke();
      ps.moveTo(0, 0);

      //How many divisons? 7 10 12
      if (this.myAstrolabe.bottomRight === 1) {
        div = 7.0;
      } else if (this.myAstrolabe.bottomRight === 2) {
        div = 10.0;
      } else if (this.myAstrolabe.bottomRight === 3) {
        div = 12.0;
      }

      for (count = 1; count < div; count++) {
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
      ps.lineTo(shadowSide - 6, 0);
      ps.lineTo(shadowSide - 6, -(shadowSide - 6));
      ps.lineTo(0, -(shadowSide - 6));
      ps.lineTo(0, 0);
      ps.fill();
      ps.newPath();
      ps.setGray(0);
      ps.moveTo(0, 0);
      ps.lineTo(shadowSide - 6, 0);
      ps.lineTo(shadowSide - 6, -(shadowSide - 6));
      ps.lineTo(0, -(shadowSide - 6));
      ps.lineTo(0, 0);
      ps.stroke();

      if (div === 10 || div === 12) {
        // if side is divided into ten or 12 sections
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
        ps.lineTo(shadowSide - 12, 0);
        ps.lineTo(shadowSide - 12, -(shadowSide - 12));
        ps.lineTo(0, -(shadowSide - 12));
        ps.lineTo(0, 0);
        ps.fill();
        ps.setGray(0);
        ps.moveTo(shadowSide / 2.0 - 8, -(shadowSide - 7));
        ps.setFont(5);
        if (div === 10) {
          // mark 5 line
          ps.show('5');
          ps.moveTo(shadowSide - 10, -(shadowSide / 2.0));
          ps.show('5');
        }
        if (div === 12) {
          // mark 6 line
          ps.show('6');
          ps.moveTo(shadowSide - 10, -(shadowSide / 2.0));
          ps.show('6');
        }
      }
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(shadowSide - 12, 0);
      ps.lineTo(shadowSide - 12, -(shadowSide - 12));
      ps.lineTo(0, -(shadowSide - 12));
      ps.lineTo(0, 0);
      ps.stroke();
      ps.moveTo(0, 0);
      // mark 45 line
      ps.lineTo(shadowSide, -shadowSide);
      ps.stroke(); // 45 line
      ps.moveTo(shadowSide - 16, -(shadowSide - 7));
      ps.setFont(5);
      ps.show(String(Math.round(div))); // round to get rid of decimal

      // Label
      ps.moveTo(shadowSide / 2.0, -(shadowSide - 15));
      ps.setFont(8);
      SVGToolKit.centerText(ps, 'Umbra Recta');

      ps.rotate(90);
      ps.moveTo(-(shadowSide / 2.0), -(shadowSide - 15));
      ps.setFont(8);
      SVGToolKit.centerText(ps, 'Umbra Versa');
      ps.rotate(-90);
      // =============== End Right Shadow Square =================
    }

    if (this.myAstrolabe.bottomLeft === 1 || this.myAstrolabe.bottomLeft === 2 || this.myAstrolabe.bottomLeft === 3) {
      //Draw bottomleft
      // =============== Create Left Shadow Square =================
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(-shadowSide, 0);
      ps.lineTo(-shadowSide, -shadowSide);
      ps.lineTo(0, -shadowSide);
      ps.lineTo(0, 0);
      ps.stroke();

      ps.moveTo(0, 0);

      //How many divisons? 7 10 12
      if (this.myAstrolabe.bottomLeft === 1) {
        div = 7.0;
      } else if (this.myAstrolabe.bottomLeft === 2) {
        div = 10.0;
      } else if (this.myAstrolabe.bottomLeft === 3) {
        div = 12.0;
      }

      for (count = 1; count < div; count++) {
        // print divison lines
        ps.moveTo(0, 0);
        ps.lineTo(-shadowSide, -((shadowSide / div) * count));
        ps.stroke();
        ps.moveTo(0, 0);
        ps.lineTo(-((shadowSide / div) * count), -shadowSide);
        ps.stroke();
      }

      ps.newPath();
      ps.setGray(1);
      ps.moveTo(0, 0);
      ps.lineTo(-(shadowSide - 6), 0);
      ps.lineTo(-(shadowSide - 6), -(shadowSide - 6));
      ps.lineTo(0, -(shadowSide - 6));
      ps.lineTo(0, 0);
      ps.fill();
      ps.newPath();
      ps.setGray(0);
      ps.moveTo(0, 0);
      ps.lineTo(-(shadowSide - 6), 0);
      ps.lineTo(-(shadowSide - 6), -(shadowSide - 6));
      ps.lineTo(0, -(shadowSide - 6));
      ps.lineTo(0, 0);
      ps.stroke();

      if (div === 10 || div === 12) {
        // if side is divided into ten or 12 sections, add a mark at five
        ps.moveTo(0, 0);
        ps.lineTo(-shadowSide, -shadowSide / 2.0);
        ps.stroke();
        ps.moveTo(0, 0);
        ps.lineTo(-shadowSide / 2.0, -shadowSide);
        ps.stroke();
        ps.newPath();
        ps.setGray(1);
        ps.moveTo(0, 0);
        ps.lineTo(-(shadowSide - 12), 0);
        ps.lineTo(-(shadowSide - 12), -(shadowSide - 12));
        ps.lineTo(0, -(shadowSide - 12));
        ps.lineTo(0, 0);
        ps.fill();
        ps.setGray(0);
        // mark mid line
        ps.moveTo(-(shadowSide / 2.0 - 6), -(shadowSide - 7));
        ps.setFont(5);
        if (div === 10) {
          ps.show('5');
          ps.moveTo(-(shadowSide - 8), -(shadowSide / 2.0));
          ps.show('5');
        }
        if (div === 12) {
          ps.show('6');
          ps.moveTo(-(shadowSide - 8), -(shadowSide / 2.0));
          ps.show('6');
        }
      }
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(-(shadowSide - 12), 0);
      ps.lineTo(-(shadowSide - 12), -(shadowSide - 12));
      ps.lineTo(0, -(shadowSide - 12));
      ps.lineTo(0, 0);
      ps.stroke();
      ps.moveTo(0, 0);
      // 45 line
      ps.lineTo(-shadowSide, -shadowSide);
      ps.stroke();
      // mark 45 line
      ps.moveTo(-(shadowSide - 9), -(shadowSide - 7));
      ps.setFont(5);
      ps.show(String(Math.round(div)));

      // Label
      ps.moveTo(-(shadowSide / 2.0), -(shadowSide - 15));
      ps.setFont(8);
      SVGToolKit.centerText(ps, 'Umbra Recta');

      ps.rotate(-90);
      ps.moveTo(shadowSide / 2.0, -(shadowSide - 15));
      ps.setFont(8);
      SVGToolKit.centerText(ps, 'Umbra Versa');
      ps.rotate(90);
      // =============== End Left Shadow Square =================
    }

    if (this.myAstrolabe.bottomLeft === 4) {
      //Draw bottomleft horz shadow scale
      // =============== Create Left Horz Shadow scale =================
      // draw box
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(-182, 0);
      ps.lineTo(-182, -28);
      ps.lineTo(0, -28);
      ps.lineTo(0, 0);
      ps.stroke();

      ps.newPath();
      ps.moveTo(0, -23);
      ps.lineTo(-182, -23);
      ps.stroke();

      for (count = 0; count < 7; count++) {
        ps.newPath();
        ps.moveTo(-count * 28, 0);
        ps.lineTo(-count * 28, -28);
        ps.stroke();
      }

      for (count = 0; count < 26; count++) {
        ps.newPath();
        ps.moveTo(-count * 7, -23);
        ps.lineTo(-count * 7, -28);
        ps.stroke();
      }

      for (count = 1; count < 7; count++) {
        // label
        ps.moveTo(-(count * 28 + 4), -19);
        ps.setFont(5);
        SVGToolKit.centerText(ps, String(count));
      }

      // =============== End Left Horz Shadow scale =================
    }

    if (this.myAstrolabe.bottomRight === 4) {
      //Draw bottom right horz shadow scale
      // =============== Create Right Horz Shadow scale =================
      // draw box
      ps.newPath();
      ps.moveTo(0, 0);
      ps.lineTo(182, 0);
      ps.lineTo(182, -28);
      ps.lineTo(0, -28);
      ps.lineTo(0, 0);
      ps.stroke();

      ps.newPath();
      ps.moveTo(0, -23);
      ps.lineTo(182, -23);
      ps.stroke();

      for (count = 0; count < 7; count++) {
        ps.newPath();
        ps.moveTo(count * 28, 0);
        ps.lineTo(count * 28, -28);
        ps.stroke();
      }

      for (count = 0; count < 26; count++) {
        ps.newPath();
        ps.moveTo(count * 7, -23);
        ps.lineTo(count * 7, -28);
        ps.stroke();
      }

      for (count = 1; count < 7; count++) { // label
        ps.moveTo(count * 28 + 4, -19);
        ps.setFont(5);
        SVGToolKit.centerText(ps, String(count));
      }

      // =============== End Right Horz Shadow scale =================
    }

    if (this.myAstrolabe.showCotangentScale) {
      ps.gSave();
      this.buildCotangentScale(this.myAstrolabe);
      ps.gRestore();
    }
  }

  /**
   * computes and draws the Lunar Mansions
   *
   */
  private buildLunarMansions(): void {
    const ps = this.ps;
    //compute size of shadow square box
    //Needed even if no shadow Squares are to be printed
    let count: number;
    let shadowRadius = this.myAstrolabe.materRadius - 67;
    if (this.myAstrolabe.showCotangentScale) {
      //if we want to show the cotangent scale make room
      shadowRadius = shadowRadius - 13;
    }
    let mansionRadius = Math.sqrt((shadowRadius * shadowRadius) / 2.0); //from pythagorus
    mansionRadius = mansionRadius - 15; // make space for shadow square scales

    // ==================== Create Lunar Mansions ====================
    // mark background
    ps.setGray(1); // set to white
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(-mansionRadius, 0);
    ps.arc(0, 0, mansionRadius, 180, 360);
    ps.lineTo(0, 0);
    ps.fill();

    // Draw circles
    ps.setGray(0);
    ps.newPath();
    ps.arc(0, 0, mansionRadius, 180, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, mansionRadius - 16, 180, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, mansionRadius - 20, 180, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, mansionRadius - 55, 180, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, mansionRadius - 59, 180, 360);
    ps.stroke();
    ps.newPath();
    ps.moveTo(mansionRadius, 0);
    ps.lineTo(-mansionRadius, 0);
    ps.stroke();

    // Draw zodiac divisons
    ps.setGray(0);
    for (count = 1; count < 12; count++) {
      ps.rotate(15);
      ps.newPath();
      ps.moveTo(-mansionRadius, 0);
      ps.lineTo(-(mansionRadius - 16), 0);
      ps.stroke();
    }
    // rotate back
    ps.rotate(-165);

    // Draw Lunar House divisons 6.43 degrees each
    ps.setGray(0);
    for (count = 1; count < 28; count++) {
      ps.rotate(6.43);
      ps.newPath();
      ps.moveTo(-(mansionRadius - 20), 0);
      ps.lineTo(-(mansionRadius - 55), 0);
      ps.stroke();
    }
    // rotate back
    ps.rotate(-173.61);

    // Label
    //Mark Zodiac Labels
    ps.gSave();
    ps.rotate(-97.5);
    ps.setFont(5);
    for (count = 0; count <= 11; count++) {
      ps.rotate(15);
      ZodiacSigns.placeSignNumAt(ps, count + 1, { x: 0, y: -(mansionRadius - 8) }, 0.35, 0.35);
    }
    ps.gRestore();

    //Mark Mansions Labels
    ps.setFont(5);
    for (count = 0; count < 28; count++) {
      ps.moveTo(-(mansionRadius - 25), -5);
      ps.show(Astrolabe.LUNARHOUSESNAMES[count]);
      ps.rotate(6.43);
    }
    ps.rotate(-180);
  }

  /**
   * Computes the markings for the back bezel
   *
   */
  private buildBackLimb(): void {
    const ps = this.ps;
    const outerRadius = this.myAstrolabe.materRadius;
    let count: number;
    let count1: number;

    // ==================== Create Back ====================
    // Draw outer circle
    ps.setGray(1);
    ps.arc(0, 0, outerRadius, 0, 360);
    ps.fill();
    ps.setGray(0);
    ps.arc(0, 0, outerRadius, 0, 360);
    ps.stroke();

    // Draw degree rings
    ps.setGray(0);
    ps.arc(0, 0, outerRadius - 5, 0, 360);
    ps.stroke();
    ps.arc(0, 0, outerRadius - 10, 0, 360);
    ps.stroke();
    ps.arc(0, 0, outerRadius - 15, 0, 360);
    ps.stroke();
    ps.arc(0, 0, outerRadius - 30, 0, 360);
    ps.stroke();

    // create 30 degree marks
    for (count = 1; count <= 12; count++) {
      ps.moveTo(outerRadius - 30, 0);
      ps.lineTo(outerRadius, 0);
      ps.stroke();
      ps.rotate(30);
    }

    // create 10 degree marks
    for (count = 1; count <= 36; count++) {
      ps.moveTo(outerRadius - 15, 0);
      ps.lineTo(outerRadius, 0);
      ps.stroke();
      ps.rotate(10);
    }

    // create 5 degree marks
    ps.rotate(5); //we make the 5 deg marks by rotating the 10 deg marks 5 deg
    for (count = 1; count <= 36; count++) {
      ps.moveTo(outerRadius - 13, 0);
      ps.lineTo(outerRadius - 2, 0);
      ps.stroke();
      ps.rotate(10);
    }
    ps.rotate(-5); //rotate back

    // create degree marks
    for (count = 1; count <= 360; count++) {
      ps.moveTo(outerRadius - 10, 0);
      ps.lineTo(outerRadius - 5, 0);
      ps.stroke();
      ps.rotate(1);
    }

    if (this.myAstrolabe.zodiacSymbols) {
      //Mark Zodiac symbols
      ps.gSave();
      ps.rotate(-75);
      for (count = 0; count <= 11; count++) {
        ZodiacSigns.placeSignNumAt(ps, count + 1, { x: 0, y: outerRadius - 22 }, 0.35, 0.35);
        ps.rotate(30);
      }
      ps.gRestore();
    } else {
      //Mark Zodiac Labels
      ps.setFont(10);
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(ps, Astrolabe.ZODIAC[count], 10, count * 30 + 15, outerRadius - 25);
      }
    }

    //Mark Zodiac Degrees
    ps.setFont(5);
    for (count = 0; count <= 11; count++) {
      for (count1 = 1; count1 <= 3; count1++) {
        SVGToolKit.drawOutsideCircularText(ps, String(count1 * 10), 5, count * 30 + count1 * 10 - 1, outerRadius - 14);
      }
    }

    //Mark degrees
    ps.setFont(5);
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ps, String(count * 10), 5, count * 10 - 1, outerRadius - 4);
    }
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ps, String(count * 10), 5, 180 - count * 10 + 1, outerRadius - 4);
    }

    ps.setGray(0);
    // ==================== End Create Back ====================
  }

  /**
   * Labels the back of the Astrolabe
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  labelBack(myAstrolabe: Astrolabe): void {
    const ps = this.ps;
    // get labels
    const meFecit = 'astrolabeproject.com me fecit';
    const owner = myAstrolabe.userName;
    const local = myAstrolabe.location.locationName;

    const lonDegrees = myAstrolabe.location.lonDegrees;
    const lonMinutes = myAstrolabe.location.lonMinutes;
    const degreeString = lonDegrees + '° '; //260 is degree symbol
    const minuteString = lonMinutes + "'";
    const longitudeLabel = 'Longitude: ' + degreeString + minuteString + myAstrolabe.location.lonHemisphere;

    // determine label positions
    let fecitPos: number;
    let ownerPos: number;
    let correctionPos: number;
    let lonLabelPos: number;
    let localPos: number;

    if (myAstrolabe.concentricCalendar) {
      fecitPos = myAstrolabe.materRadius - 60;
    } else {
      fecitPos = myAstrolabe.materRadius - 37;
    }
    if (myAstrolabe.showCotangentScale) {
      // make room
      ownerPos = myAstrolabe.materRadius - 91;
      correctionPos = myAstrolabe.materRadius - 101;
      lonLabelPos = myAstrolabe.materRadius - 111;
      localPos = myAstrolabe.materRadius - 121;
    } else {
      ownerPos = myAstrolabe.materRadius - 78;
      correctionPos = myAstrolabe.materRadius - 88;
      lonLabelPos = myAstrolabe.materRadius - 98;
      localPos = myAstrolabe.materRadius - 108;
    }
    ps.setFont(5);
    SVGToolKit.drawInsideCircularText(ps, meFecit, 5, -90, fecitPos);

    ps.setFont(7);

    if (owner.length > 0 && owner !== 'Your Name') {
      ps.moveTo(0, -ownerPos);
      SVGToolKit.centerText(ps, owner);
    }

    if (myAstrolabe.showTimeCorrection) {
      ps.moveTo(0, -correctionPos);
      SVGToolKit.centerText(ps, AstroMath.getTimeCorrection(myAstrolabe.location.lonDegrees, myAstrolabe.location.lonMinutes,
        myAstrolabe.location.lonSeconds, myAstrolabe.location.lonHemisphere));
    }

    ps.moveTo(0, -lonLabelPos);
    SVGToolKit.centerText(ps, longitudeLabel);

    if (local.length > 0) {
      ps.moveTo(0, -localPos);
      SVGToolKit.centerText(ps, local);
    }
  }

  drawEOT(): void {
    const ps = this.ps;
    const outerRadius = this.myAstrolabe.materRadius - 80;
    const innerRadius = outerRadius / 4.0;

    const points = AstroMath.equationOfTimePoints(innerRadius, outerRadius, AstroMath.getT(this.myAstrolabe.epochYear));
    ps.newPath();
    ps.moveTo(points[0].x, points[0].y);
    for (const point of points) {
      ps.lineTo(point.x, point.y);
    }
    ps.stroke();
  }

  /**
   * Draws the back of the Astrolabe
   *
   * @param   myAstrolabeIn    the astrolabe object
   * @return  returns the svg code for drawing the back of the astrolabe
   *
   *
   */
  createBack(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    // setup

    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ps);
    }

    ps.translate(306, 396);
    ps.setLineWidth(0.1);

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
    ps.gSave();
    this.buildBackLimb();
    ps.gRestore();
    ps.gSave();

    if (this.myAstrolabe.concentricCalendar) {
      this.buildConcentricCalendarRing();
    } else {
      this.buildCalendarRing();
    }

    ps.gRestore();

    //print third and fourth quadrant
    ps.gSave();
    this.buildShadowSquare();
    ps.gRestore();

    this.labelBack(this.myAstrolabe);
    if (this.myAstrolabe.showLunarMansions) {
      //Arcs
      ps.gSave();
      this.buildLunarMansions();
      ps.gRestore();
    }

    //print first and second quadrant
    ps.gSave();
    if (this.myAstrolabe.topLeft === 2 || this.myAstrolabe.topLeft === 3) {
      //Sin cos grid
      ps.gSave();
      const sineGridTool = new SineGrid(this.myAstrolabe);
      sineGridTool.buildSineGrid(ps);
      ps.gRestore();
    }
    ps.gRestore();
    ps.gSave();
    this.buildUnequalHoursBack();
    ps.gRestore();
    if (this.myAstrolabe.topRight === 2 || this.myAstrolabe.topRight === 3) {
      //Arcs
      ps.gSave();
      const arcsTool = new ArcsOfTheSigns(this.myAstrolabe);
      if (this.myAstrolabe.topRight === 2) {
        arcsTool.buildArcsOfSignsEqual(ps);
      } else {
        arcsTool.buildArcsOfSignsProjected(ps);
      }

      ps.gRestore();
    }

    // EOT
    if (this.myAstrolabe.showEquationOfTime) {
      this.drawEOT();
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

    return ps.toSVG();
  }
}
