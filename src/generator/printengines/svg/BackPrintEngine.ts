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
import { GraphicsContext } from './util/GraphicsContext.ts';
import * as SVGToolKit from './util/SVGToolKit.ts';
import * as ZodiacSigns from './util/ZodiacSigns.ts';

export class BackPrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
  }

  /**
   * Builds the default offset calendar ring
   *
   */
  private buildCalendarRing(): void {
    const ctx = this.ctx;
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
    ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
    // draw Line of Apsides
    ctx.beginPath();
    ctx.moveTo(-(this.myAstrolabe.materRadius - 30), 0);
    ctx.lineTo(this.myAstrolabe.materRadius - 30, 0);
    ctx.stroke();

    //step 2 find the offset and set the origin to it
    eccentricityOfOrbit = 0.01670862 - 0.000042037 * t - 0.0000001236 * (t * t) + 0.00000000004 * (t * t * t);
    delta = 2 * eccentricityOfOrbit * calendarRadius;
    calendarRadius = calendarRadius - delta; // fit ring iside zodiac ring
    ctx.translate(-delta, 0); // center on calendar center

    //step 3 draw the ring outlines
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
    ctx.fill(); //use fill to remove hidden parts of line of apsides
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 10, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 20, 0, 2 * Math.PI);
    ctx.stroke();

    //step 4 compute rotation to start with
    const MeanAnomaly = AstroMath.manom(t); // compute Mean Anomaly
    const calRotation = MeanAnomaly + this.myAstrolabe.location.longitude / 365.0; //todo test for 0 long
    ctx.rotate(toRadians(-calRotation)); // line up calendar to proper orientation

    //step 5 draw calendar markings and label
    const increment = 360.0 / 365.0; // 360/365 number of degrees for each day tick
    for (count = 1; count <= 365; count++) {
      // mark days
      ctx.beginPath();
      ctx.moveTo(calendarRadius - 5, 0);
      ctx.lineTo(calendarRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-increment));
    }
    for (count = 0; count <= 11; count++) {
      // mark months
      ctx.beginPath();
      ctx.moveTo(calendarRadius - 20, 0);
      ctx.lineTo(calendarRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-increment * Astrolabe.MONTHSDAYS[count]));
    }
    for (count = 0; count <= 11; count++) {
      // mark fifth and tenth days
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          ctx.beginPath();
          ctx.moveTo(calendarRadius - 10, 0);
          ctx.lineTo(calendarRadius, 0);
          ctx.stroke();
        }
        if (count2 === 5 || count2 === 15 || count2 === 25) {
          ctx.beginPath();
          ctx.moveTo(calendarRadius - 8, 0);
          ctx.lineTo(calendarRadius, 0);
          ctx.stroke();
        }
        ctx.rotate(toRadians(-increment));
      }
    }
    ctx.font = '10px serif'; // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.MONTHS[count],
        10,
        -(totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * increment,
        calendarRadius - 18,
      );
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
    ctx.font = '5px serif'; // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(
            ctx,
            String(count2),
            5,
            -(totalDays * increment + count2 * increment - 1),
            calendarRadius - 9,
          );
        }
      }
      totalDays += Astrolabe.MONTHSDAYS[count];
    }

    //step 5 rotate back and re-center
    ctx.translate(delta, 0);
    ctx.rotate(toRadians(-lineOfApsides));
    // ================ End Draw Offset Calendar Ring =================
  }

  /**
   * Builds the concentric calendar ring
   *
   */
  private buildConcentricCalendarRing(): void {
    const ctx = this.ctx;
    const calendarRadius = this.myAstrolabe.materRadius - 37; //astrolabe radius - width of zodiac ring
    let count: number;
    let count2: number; // counters
    let lineOfApsides: number; //angle of line of apsides
    let t: number; //Time in Julian centuries from J2000.0

    // ================ Draw Concentric Calendar Ring =================
    t = AstroMath.getT(this.myAstrolabe.epochYear);
    lineOfApsides = AstroMath.angleOfLineOfApsides(t);
    ctx.rotate(toRadians(lineOfApsides)); // rotate to line up line of apsides with 0 degrees
    // draw Line of Apsides
    ctx.beginPath();
    ctx.moveTo(-(this.myAstrolabe.materRadius - 30), 0);
    ctx.lineTo(this.myAstrolabe.materRadius - 30, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-lineOfApsides)); // rotate back

    // draw the ring outlines
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
    ctx.fill(); //use fill to remove hidden parts of line of apsides
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 10, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, calendarRadius - 20, 0, 2 * Math.PI);
    ctx.stroke();

    const jDay = 1.0 / 36525.0; // change in T per day

    // draw calendar markings and label
    for (count = 0; count < 365; count++) {
      // mark days
      const rotation = AstroMath.geolong(t + count * jDay);
      ctx.rotate(toRadians(-rotation));
      ctx.beginPath();
      ctx.moveTo(calendarRadius - 5, 0);
      ctx.lineTo(calendarRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(rotation));
    }
    let totalDays = 0;
    for (count = 0; count <= 11; count++) {
      // mark months
      const rotation = AstroMath.geolong(t + totalDays * jDay);
      ctx.rotate(toRadians(-rotation));
      ctx.beginPath();
      ctx.moveTo(calendarRadius - 20, 0);
      ctx.lineTo(calendarRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(rotation));
      totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
    }

    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      // mark fifth and tenth days
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        ctx.rotate(toRadians(-rotation));
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          ctx.beginPath();
          ctx.moveTo(calendarRadius - 10, 0);
          ctx.lineTo(calendarRadius, 0);
          ctx.stroke();
        }
        if (count2 === 5 || count2 === 15 || count2 === 25) {
          ctx.beginPath();
          ctx.moveTo(calendarRadius - 8, 0);
          ctx.lineTo(calendarRadius, 0);
          ctx.stroke();
        }
        ctx.rotate(toRadians(rotation));
      }
      totalDays = totalDays + Astrolabe.MONTHSDAYS[count];
    }
    ctx.font = '10px serif'; // label months
    totalDays = 0;

    for (count = 0; count <= 11; count++) {
      const rotation = AstroMath.geolong(t + (totalDays + Math.trunc(Astrolabe.MONTHSDAYS[count] / 2)) * jDay);
      SVGToolKit.drawOutsideCircularText(ctx, Astrolabe.MONTHS[count], 10, -rotation, calendarRadius - 18);
      totalDays += Astrolabe.MONTHSDAYS[count];
    }
    ctx.font = '5px serif'; // label tens of days
    totalDays = 0;
    for (count = 0; count <= 11; count++) {
      for (count2 = 0; count2 < Astrolabe.MONTHSDAYS[count]; count2++) {
        const rotation = AstroMath.geolong(t + (totalDays + count2) * jDay);
        if (count2 === 10 || count2 === 20 || count2 === 30) {
          SVGToolKit.drawOutsideCircularText(ctx, String(count2), 5, -rotation, calendarRadius - 9);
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
    const ctx = this.ctx;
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
      ctx.beginPath();
      ctx.moveTo(-unequalRadius, 0);
      ctx.lineTo(unequalRadius, 0);
      ctx.arc(0, 0, unequalRadius, 0, toRadians(-180), true);
      ctx.stroke();
    } else if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -unequalRadius);
      ctx.arc(0, 0, unequalRadius, toRadians(-90), toRadians(-180), true);
      ctx.closePath();
      ctx.stroke();
    } else if (this.myAstrolabe.topRight === 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(unequalRadius, 0);
      ctx.arc(0, 0, unequalRadius, 0, toRadians(-90), true);
      ctx.closePath();
      ctx.stroke();
    }

    if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      // draw unequal hour lines
      for (i = 1; i <= 6; i++) {
        Ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
        myInterSect = new InterSect(0, Ri, Ri, 0, 0, unequalRadius);
        if (i === 3 || i === 4 || i === 5) {
          ctx.beginPath();
          ctx.arc(0, -Ri, Ri, toRadians(-myInterSect.getAngle2()), toRadians(-270), true);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, -Ri, Ri, toRadians(-myInterSect.getAngle1()), toRadians(-270), true);
          ctx.stroke();
        }
      }
    }

    if (this.myAstrolabe.topRight === 1) {
      // draw unequal hour lines
      for (i = 1; i <= 6; i++) {
        Ri = unequalRadius / (2 * Math.sin(toRadians(15 * i)));
        myInterSect = new InterSect(0, Ri, Ri, 0, 0, unequalRadius);
        if (i === 3 || i === 4 || i === 5) {
          ctx.beginPath();
          ctx.arc(0, -Ri, Ri, toRadians(-270), toRadians(-myInterSect.getAngle1()), true);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, -Ri, Ri, toRadians(-270), toRadians(-myInterSect.getAngle2()), true);
          ctx.stroke();
        }
      }
    }

    if ((this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) && this.myAstrolabe.topRight === 1) {
      //both first and second quadrants unequal hours
      ctx.font = '5px serif';
      for (i = 1; i <= 11; i++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(i), 5, -(180 - i * 15), unequalRadius + 2);
      }
    } else if (this.myAstrolabe.topLeft === 1 || this.myAstrolabe.topLeft === 3) {
      ctx.font = '5px serif';
      for (i = 1; i <= 6; i++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(7 - i), 5, -(90 + (i - 1) * 15), unequalRadius + 2);
      }
    } else if (this.myAstrolabe.topRight === 1) {
      ctx.font = '5px serif';
      for (i = 1; i <= 6; i++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(i), 5, -i * 15, unequalRadius + 2);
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
    const ctx = this.ctx;
    // compute the radius of the scale. Should intersect corners of shadow squares, if any
    const cotangentRadius = myAstrolabe.materRadius - 80;

    // rotate to place center of scale at 0 degrees and mark
    ctx.rotate(toRadians(90));
    ctx.beginPath();
    ctx.moveTo(cotangentRadius, 0);
    ctx.lineTo(cotangentRadius + 10, 0);
    ctx.stroke();

    let angle: number;
    let i: number;

    for (i = 1; i <= 21; i++) {
      angle = AstroMath.toDegrees(Math.atan(i / 7));
      ctx.rotate(toRadians(angle));
      ctx.beginPath();
      ctx.moveTo(cotangentRadius, 0);
      ctx.lineTo(cotangentRadius + 7, 0);
      ctx.stroke();
      if (i <= 12 || i === 14 || i === 16 || i === 18 || i === 21) {
        ctx.font = '5px serif';
        SVGToolKit.drawInsideCircularText(ctx, String(i), 5, 0, cotangentRadius + 10);
      }
      ctx.rotate(toRadians(-angle));
    }

    for (i = 1; i <= 32; i++) {
      angle = AstroMath.toDegrees(Math.atan(i / 12));
      ctx.rotate(toRadians(-angle));
      ctx.beginPath();
      ctx.moveTo(cotangentRadius, 0);
      ctx.lineTo(cotangentRadius + 7, 0);
      ctx.stroke();
      if (i <= 10 || i === 12 || i === 14 || i === 16 || i === 18 || i === 20 || i === 24 || i === 28 || i === 32) {
        ctx.font = '5px serif';
        SVGToolKit.drawInsideCircularText(ctx, String(i), 5, 0, cotangentRadius + 10);
      }
      ctx.rotate(toRadians(angle));
    }
    //rotate back
    ctx.rotate(toRadians(-+90));

    // draw scale rings
    const startAngle = 270 - AstroMath.toDegrees(Math.atan(21 / 7));
    const endAngle = 270 + AstroMath.toDegrees(Math.atan(32 / 12));
    ctx.beginPath();
    ctx.arc(0, 0, cotangentRadius, toRadians(-startAngle), toRadians(-endAngle), true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, cotangentRadius + 5, toRadians(-startAngle), toRadians(-endAngle), true);
    ctx.stroke();
  }

  /**
   * computes and draws the shadow squares
   *
   */
  private buildShadowSquare(): void {
    const ctx = this.ctx;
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

    if (
      this.myAstrolabe.bottomRight === 1 ||
      this.myAstrolabe.bottomRight === 2 ||
      this.myAstrolabe.bottomRight === 3
    ) {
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
      ctx.lineTo(shadowSide - 6, 0);
      ctx.lineTo(shadowSide - 6, shadowSide - 6);
      ctx.lineTo(0, shadowSide - 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide - 6, 0);
      ctx.lineTo(shadowSide - 6, shadowSide - 6);
      ctx.lineTo(0, shadowSide - 6);
      ctx.closePath();
      ctx.stroke();

      if (div === 10 || div === 12) {
        // if side is divided into ten or 12 sections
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
        ctx.lineTo(shadowSide - 12, 0);
        ctx.lineTo(shadowSide - 12, shadowSide - 12);
        ctx.lineTo(0, shadowSide - 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = '#000000';
        ctx.font = '5px serif';
        if (div === 10) {
          // mark 5 line
          ctx.fillText('5', shadowSide / 2.0 - 8, shadowSide - 7);
          ctx.fillText('5', shadowSide - 10, shadowSide / 2.0);
        }
        if (div === 12) {
          // mark 6 line
          ctx.fillText('6', shadowSide / 2.0 - 8, shadowSide - 7);
          ctx.fillText('6', shadowSide - 10, shadowSide / 2.0);
        }
      }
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
      ctx.lineTo(shadowSide, shadowSide);
      ctx.stroke(); // 45 line
      ctx.font = '5px serif';
      ctx.fillText(String(Math.round(div)), shadowSide - 16, shadowSide - 7); // round to get rid of decimal

      // Label
      ctx.font = '8px serif';
      SVGToolKit.centerText(ctx, 'Umbra Recta', shadowSide / 2.0, shadowSide - 15);

      ctx.rotate(toRadians(-90));
      ctx.font = '8px serif';
      SVGToolKit.centerText(ctx, 'Umbra Versa', -(shadowSide / 2.0), shadowSide - 15);
      ctx.rotate(toRadians(90));
      // =============== End Right Shadow Square =================
    }

    if (this.myAstrolabe.bottomLeft === 1 || this.myAstrolabe.bottomLeft === 2 || this.myAstrolabe.bottomLeft === 3) {
      //Draw bottomleft
      // =============== Create Left Shadow Square =================
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-shadowSide, 0);
      ctx.lineTo(-shadowSide, shadowSide);
      ctx.lineTo(0, shadowSide);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 0);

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
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-shadowSide, (shadowSide / div) * count);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-((shadowSide / div) * count), shadowSide);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#ffffff';
      ctx.moveTo(0, 0);
      ctx.lineTo(-(shadowSide - 6), 0);
      ctx.lineTo(-(shadowSide - 6), shadowSide - 6);
      ctx.lineTo(0, shadowSide - 6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      ctx.moveTo(0, 0);
      ctx.lineTo(-(shadowSide - 6), 0);
      ctx.lineTo(-(shadowSide - 6), shadowSide - 6);
      ctx.lineTo(0, shadowSide - 6);
      ctx.closePath();
      ctx.stroke();

      if (div === 10 || div === 12) {
        // if side is divided into ten or 12 sections, add a mark at five
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-shadowSide, shadowSide / 2.0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-shadowSide / 2.0, shadowSide);
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = ctx.fillStyle = '#ffffff';
        ctx.moveTo(0, 0);
        ctx.lineTo(-(shadowSide - 12), 0);
        ctx.lineTo(-(shadowSide - 12), shadowSide - 12);
        ctx.lineTo(0, shadowSide - 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle = '#000000';
        // mark mid line
        ctx.font = '5px serif';
        if (div === 10) {
          ctx.fillText('5', -(shadowSide / 2.0 - 6), shadowSide - 7);
          ctx.fillText('5', -(shadowSide - 8), shadowSide / 2.0);
        }
        if (div === 12) {
          ctx.fillText('6', -(shadowSide / 2.0 - 6), shadowSide - 7);
          ctx.fillText('6', -(shadowSide - 8), shadowSide / 2.0);
        }
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-(shadowSide - 12), 0);
      ctx.lineTo(-(shadowSide - 12), shadowSide - 12);
      ctx.lineTo(0, shadowSide - 12);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      // 45 line
      ctx.lineTo(-shadowSide, shadowSide);
      ctx.stroke();
      // mark 45 line
      ctx.font = '5px serif';
      ctx.fillText(String(Math.round(div)), -(shadowSide - 9), shadowSide - 7);

      // Label
      ctx.font = '8px serif';
      SVGToolKit.centerText(ctx, 'Umbra Recta', -(shadowSide / 2.0), shadowSide - 15);

      ctx.rotate(toRadians(90));
      ctx.font = '8px serif';
      SVGToolKit.centerText(ctx, 'Umbra Versa', shadowSide / 2.0, shadowSide - 15);
      ctx.rotate(toRadians(-90));
      // =============== End Left Shadow Square =================
    }

    if (this.myAstrolabe.bottomLeft === 4) {
      //Draw bottomleft horz shadow scale
      // =============== Create Left Horz Shadow scale =================
      // draw box
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-182, 0);
      ctx.lineTo(-182, 28);
      ctx.lineTo(0, 28);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 23);
      ctx.lineTo(-182, 23);
      ctx.stroke();

      for (count = 0; count < 7; count++) {
        ctx.beginPath();
        ctx.moveTo(-count * 28, 0);
        ctx.lineTo(-count * 28, 28);
        ctx.stroke();
      }

      for (count = 0; count < 26; count++) {
        ctx.beginPath();
        ctx.moveTo(-count * 7, 23);
        ctx.lineTo(-count * 7, 28);
        ctx.stroke();
      }

      for (count = 1; count < 7; count++) {
        // label
        ctx.font = '5px serif';
        SVGToolKit.centerText(ctx, String(count), -(count * 28 + 4), 19);
      }

      // =============== End Left Horz Shadow scale =================
    }

    if (this.myAstrolabe.bottomRight === 4) {
      //Draw bottom right horz shadow scale
      // =============== Create Right Horz Shadow scale =================
      // draw box
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(182, 0);
      ctx.lineTo(182, 28);
      ctx.lineTo(0, 28);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 23);
      ctx.lineTo(182, 23);
      ctx.stroke();

      for (count = 0; count < 7; count++) {
        ctx.beginPath();
        ctx.moveTo(count * 28, 0);
        ctx.lineTo(count * 28, 28);
        ctx.stroke();
      }

      for (count = 0; count < 26; count++) {
        ctx.beginPath();
        ctx.moveTo(count * 7, 23);
        ctx.lineTo(count * 7, 28);
        ctx.stroke();
      }

      for (count = 1; count < 7; count++) {
        // label
        ctx.font = '5px serif';
        SVGToolKit.centerText(ctx, String(count), count * 28 + 4, 19);
      }

      // =============== End Right Horz Shadow scale =================
    }

    if (this.myAstrolabe.showCotangentScale) {
      ctx.save();
      this.buildCotangentScale(this.myAstrolabe);
      ctx.restore();
    }
  }

  /**
   * computes and draws the Lunar Mansions
   *
   */
  private buildLunarMansions(): void {
    const ctx = this.ctx;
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
    ctx.strokeStyle = ctx.fillStyle = '#ffffff'; // set to white
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-mansionRadius, 0);
    ctx.arc(0, 0, mansionRadius, toRadians(-180), -2 * Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // Draw circles
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, mansionRadius, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, mansionRadius - 16, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, mansionRadius - 20, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, mansionRadius - 55, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, mansionRadius - 59, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mansionRadius, 0);
    ctx.lineTo(-mansionRadius, 0);
    ctx.stroke();

    // Draw zodiac divisons
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    for (count = 1; count < 12; count++) {
      ctx.rotate(toRadians(-15));
      ctx.beginPath();
      ctx.moveTo(-mansionRadius, 0);
      ctx.lineTo(-(mansionRadius - 16), 0);
      ctx.stroke();
    }
    // rotate back
    ctx.rotate(toRadians(165));

    // Draw Lunar House divisons 6.43 degrees each
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    for (count = 1; count < 28; count++) {
      ctx.rotate(toRadians(-6.43));
      ctx.beginPath();
      ctx.moveTo(-(mansionRadius - 20), 0);
      ctx.lineTo(-(mansionRadius - 55), 0);
      ctx.stroke();
    }
    // rotate back
    ctx.rotate(toRadians(173.61));

    // Label
    //Mark Zodiac Labels
    ctx.save();
    ctx.rotate(toRadians(97.5));
    ctx.font = '5px serif';
    for (count = 0; count <= 11; count++) {
      ctx.rotate(toRadians(-15));
      ZodiacSigns.placeSignNumAt(ctx, count + 1, { x: 0, y: mansionRadius - 8 }, 0.35, 0.35);
    }
    ctx.restore();

    //Mark Mansions Labels
    ctx.font = '5px serif';
    for (count = 0; count < 28; count++) {
      ctx.fillText(Astrolabe.LUNARHOUSESNAMES[count], -(mansionRadius - 25), 5);
      ctx.rotate(toRadians(-6.43));
    }
    ctx.rotate(toRadians(180));
  }

  /**
   * Computes the markings for the back bezel
   *
   */
  private buildBackLimb(): void {
    const ctx = this.ctx;
    const outerRadius = this.myAstrolabe.materRadius;
    let count: number;
    let count1: number;

    // ==================== Create Back ====================
    // Draw outer circle
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius, 0, 2 * Math.PI);
    ctx.stroke();

    // Draw degree rings
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius - 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius - 10, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius - 15, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius - 30, 0, 2 * Math.PI);
    ctx.stroke();

    // create 30 degree marks
    for (count = 1; count <= 12; count++) {
      ctx.beginPath();
      ctx.moveTo(outerRadius - 30, 0);
      ctx.lineTo(outerRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-30));
    }

    // create 10 degree marks
    for (count = 1; count <= 36; count++) {
      ctx.beginPath();
      ctx.moveTo(outerRadius - 15, 0);
      ctx.lineTo(outerRadius, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-10));
    }

    // create 5 degree marks
    ctx.rotate(toRadians(-5)); //we make the 5 deg marks by rotating the 10 deg marks 5 deg
    for (count = 1; count <= 36; count++) {
      ctx.beginPath();
      ctx.moveTo(outerRadius - 13, 0);
      ctx.lineTo(outerRadius - 2, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-10));
    }
    ctx.rotate(toRadians(5)); //rotate back

    // create degree marks
    for (count = 1; count <= 360; count++) {
      ctx.beginPath();
      ctx.moveTo(outerRadius - 10, 0);
      ctx.lineTo(outerRadius - 5, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-1));
    }

    if (this.myAstrolabe.zodiacSymbols) {
      //Mark Zodiac symbols
      ctx.save();
      ctx.rotate(toRadians(75));
      for (count = 0; count <= 11; count++) {
        ZodiacSigns.placeSignNumAt(ctx, count + 1, { x: 0, y: -(outerRadius - 22) }, 0.35, 0.35);
        ctx.rotate(toRadians(-30));
      }
      ctx.restore();
    } else {
      //Mark Zodiac Labels
      ctx.font = '10px serif';
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, Astrolabe.ZODIAC[count], 10, -(count * 30 + 15), outerRadius - 25);
      }
    }

    //Mark Zodiac Degrees
    ctx.font = '5px serif';
    for (count = 0; count <= 11; count++) {
      for (count1 = 1; count1 <= 3; count1++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          String(count1 * 10),
          5,
          -(count * 30 + count1 * 10 - 1),
          outerRadius - 14,
        );
      }
    }

    //Mark degrees
    ctx.font = '5px serif';
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), 5, -(count * 10 - 1), outerRadius - 4);
    }
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), 5, -(180 - count * 10 + 1), outerRadius - 4);
    }

    ctx.strokeStyle = ctx.fillStyle = '#000000';
    // ==================== End Create Back ====================
  }

  /**
   * Labels the back of the Astrolabe
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  labelBack(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    // get labels
    const meFecit = 'astrolabeproject.com me fecit';
    const owner = myAstrolabe.userName;
    const local = myAstrolabe.location.locationName;

    const lonDegrees = myAstrolabe.location.lonDegrees;
    const lonMinutes = myAstrolabe.location.lonMinutes;
    const degreeString = lonDegrees + '° '; //260 is degree symbol
    const minuteString = lonMinutes + '′';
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
    ctx.font = '5px serif';
    SVGToolKit.drawInsideCircularText(ctx, meFecit, 5, 90, fecitPos);

    ctx.font = '7px serif';

    if (owner.length > 0 && owner !== 'Your Name') {
      SVGToolKit.centerText(ctx, owner, 0, ownerPos);
    }

    if (myAstrolabe.showTimeCorrection) {
      SVGToolKit.centerText(
        ctx,
        AstroMath.getTimeCorrection(
          myAstrolabe.location.lonDegrees,
          myAstrolabe.location.lonMinutes,
          myAstrolabe.location.lonSeconds,
          myAstrolabe.location.lonHemisphere,
        ),
        0,
        correctionPos,
      );
    }

    SVGToolKit.centerText(ctx, longitudeLabel, 0, lonLabelPos);

    if (local.length > 0) {
      SVGToolKit.centerText(ctx, local, 0, localPos);
    }
  }

  drawEOT(): void {
    const ctx = this.ctx;
    const outerRadius = this.myAstrolabe.materRadius - 80;
    const innerRadius = outerRadius / 4.0;

    const points = AstroMath.equationOfTimePoints(innerRadius, outerRadius, AstroMath.getT(this.myAstrolabe.epochYear));
    ctx.beginPath();
    ctx.moveTo(points[0].x, -points[0].y);
    for (const point of points) {
      ctx.lineTo(point.x, -point.y);
    }
    ctx.stroke();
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
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup

    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ctx);
    }

    ctx.translate(306, 396);
    ctx.lineWidth = 0.1;

    if (this.myAstrolabe.showThrone) {
      ctx.save();
      if (this.myAstrolabe.shapeOption === 1) {
        SVGToolKit.buildMaterThrone2(ctx, this.myAstrolabe);
      } else {
        SVGToolKit.buildMaterThrone(ctx, this.myAstrolabe);
      }
      ctx.restore();
    }
    if (this.myAstrolabe.shapeOption === 1) {
      ctx.save();
      SVGToolKit.buildOctagon(ctx, this.myAstrolabe);
      ctx.restore();
    }
    ctx.save();
    this.buildBackLimb();
    ctx.restore();
    ctx.save();

    if (this.myAstrolabe.concentricCalendar) {
      this.buildConcentricCalendarRing();
    } else {
      this.buildCalendarRing();
    }

    ctx.restore();

    //print third and fourth quadrant
    ctx.save();
    this.buildShadowSquare();
    ctx.restore();

    this.labelBack(this.myAstrolabe);
    if (this.myAstrolabe.showLunarMansions) {
      //Arcs
      ctx.save();
      this.buildLunarMansions();
      ctx.restore();
    }

    //print first and second quadrant
    ctx.save();
    if (this.myAstrolabe.topLeft === 2 || this.myAstrolabe.topLeft === 3) {
      //Sin cos grid
      ctx.save();
      const sineGridTool = new SineGrid(this.myAstrolabe);
      sineGridTool.buildSineGrid(ctx);
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    this.buildUnequalHoursBack();
    ctx.restore();
    if (this.myAstrolabe.topRight === 2 || this.myAstrolabe.topRight === 3) {
      //Arcs
      ctx.save();
      const arcsTool = new ArcsOfTheSigns(this.myAstrolabe);
      if (this.myAstrolabe.topRight === 2) {
        arcsTool.buildArcsOfSignsEqual(ctx);
      } else {
        arcsTool.buildArcsOfSignsProjected(ctx);
      }

      ctx.restore();
    }

    // EOT
    if (this.myAstrolabe.showEquationOfTime) {
      this.drawEOT();
    }

    // mark pivot point
    // Mark pivot
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.stroke();

    return ctx.toSVG();
  }
}
