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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/horary/EqualHours.java
 */

import { Astrolabe } from '../../../../../Astrolabe.ts';
import * as AstroMath from '../../../../../math/AstroMath.ts';
import { toDegrees, toRadians } from '../../../../../math/AstroMath.ts';
import { InterSect } from '../../../../../math/InterSect.ts';
import { ThreePointCenter } from '../../../../../math/ThreePointCenter.ts';
import type { Font } from '../../util/Font.ts';
import { GraphicsContext } from '../../util/GraphicsContext.ts';
import * as SVGToolKit from '../../util/SVGToolKit.ts';

/**
 * This Plugin will calculate the components of an equal hours style Horary
 * Quadrant and  print the results to an SVG file.
 * Note that this file is static with no inputs. Software is included for reference.
 *
 * link      http://astrolabeproject.com.com
 * link      http://www.astrolabes.org
 */
export class EqualHours {
  //todo add colors, add latitude

  private myAstrolabe: Astrolabe = new Astrolabe();
  private isColor = false; // color version toggle
  private forCAD = false; // Each layer a separate color for using with CAD/cutting software
  private lineWidth = 0.4;
  private workingRadius = 435.0;
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font, myAstrolabe: Astrolabe, isColor: boolean, forCAD: boolean) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
    this.myAstrolabe = myAstrolabe;
    this.isColor = isColor;
    this.forCAD = forCAD;
  }

  private drawCutLines(orientation: string): void {
    const ctx = this.ctx;
    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#ff0000'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    if (orientation === 'right') {
      // draw outlines
      ctx.beginPath();
      ctx.moveTo(508, 0);
      ctx.lineTo(508, -40);
      ctx.lineTo(-40, -40);
      ctx.lineTo(-40, 508);
      ctx.lineTo(0, 508);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 508, toRadians(-270), -2 * Math.PI, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, 2 * Math.PI);
      ctx.stroke();
    } else if (orientation === 'left') {
      // draw outlines
      ctx.translate(468, 0);
      ctx.beginPath();
      ctx.moveTo(-508, 0);
      ctx.lineTo(-508, -40);
      ctx.lineTo(40, -40);
      ctx.lineTo(40, 508);
      ctx.lineTo(0, 508);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 508, toRadians(-180), toRadians(-270), true);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }

  private drawOutline(orientation: string): void {
    const ctx = this.ctx;
    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#ff0000'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    if (orientation === 'right') {
      // draw outlines
      ctx.beginPath();
      ctx.moveTo(504, 0);
      ctx.lineTo(504, -36);
      ctx.lineTo(-36, -36);
      ctx.lineTo(-36, 504);
      ctx.lineTo(0, 504);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 504, toRadians(-270), -2 * Math.PI, true);
      ctx.stroke();
    } else if (orientation === 'left') {
      // draw outlines
      ctx.translate(468, 0);
      ctx.beginPath();
      ctx.moveTo(-504, 0);
      ctx.lineTo(-504, -36);
      ctx.lineTo(36, -36);
      ctx.lineTo(36, 504);
      ctx.lineTo(0, 504);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 504, toRadians(-180), toRadians(-270), true);
      ctx.stroke();
    }
  }

  private drawScales(): void {
    const ctx = this.ctx;
    let count: number;

    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#ff0000'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    // draw arms
    // draw arms
    ctx.beginPath();
    ctx.moveTo(504, 0);
    ctx.lineTo(-36, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(0, 504);
    ctx.stroke();

    // draw scales
    ctx.beginPath();
    ctx.arc(0, 0, 504, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 494, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 484, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 469, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 467, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 452, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 437, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 435, toRadians(-270), -2 * Math.PI, true);
    ctx.stroke();

    // create 1 degree marks
    for (count = 0; count < 90; count++) {
      if (count % 5 === 0) {
        // longer mark at each 5 degrees
        if (count === 45) {
          //unless it is 45
          const start = Math.sqrt((this.workingRadius / 2.0) * (this.workingRadius / 2.0) * 2);
          ctx.beginPath();
          ctx.moveTo(start, 0);
        } else {
          ctx.beginPath();
          ctx.moveTo(484, 0);
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(494, 0);
      }
      ctx.lineTo(504, 0);
      ctx.stroke();
      ctx.rotate(toRadians(1));
    }
    ctx.rotate(toRadians(-90));

    //Mark degrees
    ctx.font = '10px serif';
    for (count = 1; count <= 9; count++) {
      if (count === 9) {
        // 90 is offset
        SVGToolKit.drawInsideCircularText(ctx, '+' + count * 10 + '', 5, -(-90 + count * 10 - 1.2), 482);
      } else {
        SVGToolKit.drawInsideCircularText(ctx, '+' + count * 10 + '+', 5, -(-90 + count * 10), 482);
      }
    }
  }

  private drawHourLines(): void {
    const ctx = this.ctx;
    const noonRadius = this.workingRadius / 2.0;

    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#ff0000'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    // draw hour lines
    // draw noon line
    ctx.beginPath();
    ctx.arc(noonRadius, 0, noonRadius, toRadians(-180), -2 * Math.PI, true);
    ctx.stroke();

    //draw equinox and solstice lines
    const lat = this.myAstrolabe.location.latitude;
    const obl = AstroMath.obliquity(AstroMath.getT(this.myAstrolabe.epochYear));

    const solarSummerSolstice = 90.0 - lat + obl;
    const solarNoonEquinox = 90.0 - lat;
    const solarWinterSolstice = 90.0 - lat - obl;

    const summerRadius = 2.0 * Math.cos(toRadians(90.0 - solarSummerSolstice)) * noonRadius;
    const equinoxRadius = 2.0 * Math.cos(toRadians(90.0 - solarNoonEquinox)) * noonRadius;
    const winterRadius = 2.0 * Math.cos(toRadians(90.0 - solarWinterSolstice)) * noonRadius;
    const winterRadius2 = winterRadius - 2;

    const interSectSS = new InterSect(0, 0, summerRadius, noonRadius, 0, noonRadius);
    const interSectEq = new InterSect(0, 0, equinoxRadius, noonRadius, 0, noonRadius);
    const interSectWS = new InterSect(0, 0, winterRadius, noonRadius, 0, noonRadius);
    const interSectWS2 = new InterSect(0, 0, winterRadius2, noonRadius, 0, noonRadius);

    ctx.beginPath();
    ctx.arc(0, 0, summerRadius, toRadians(-270), toRadians(-interSectSS.getAngle2()), true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, equinoxRadius, toRadians(-270), toRadians(-interSectEq.getAngle2()), true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, winterRadius, toRadians(-270), toRadians(-interSectWS.getAngle2()), true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, winterRadius2, toRadians(-270), toRadians(-interSectWS2.getAngle2()), true);
    ctx.stroke();

    let count = 8;

    if (this.myAstrolabe.location.latDegrees > 55) {
      count = 10;
    } else if (this.myAstrolabe.location.latDegrees <= 55 && this.myAstrolabe.location.latDegrees > 50) {
      count = 9;
    } else if (this.myAstrolabe.location.latDegrees <= 50 && this.myAstrolabe.location.latDegrees > 45) {
      count = 8;
    } else if (this.myAstrolabe.location.latDegrees <= 45 && this.myAstrolabe.location.latDegrees > 40) {
      count = 8;
    } else if (this.myAstrolabe.location.latDegrees <= 40 && this.myAstrolabe.location.latDegrees > 35) {
      count = 8;
    } else if (this.myAstrolabe.location.latDegrees <= 35 && this.myAstrolabe.location.latDegrees > 30) {
      count = 8;
    } else if (this.myAstrolabe.location.latDegrees <= 30 && this.myAstrolabe.location.latDegrees >= 25) {
      count = 7;
    }

    for (let i = 1; i < count; i++) {
      // get angles for each arc
      const solarAltitude1 = toDegrees(
        Math.acos(
          Math.cos(toRadians(i * 15)) * Math.cos(toRadians(obl)) * Math.cos(toRadians(lat)) +
            Math.sin(toRadians(obl)) * Math.sin(toRadians(lat)),
        ),
      );

      const solarAltitude2 = toDegrees(
        Math.acos(
          Math.cos(toRadians(i * 15)) * Math.cos(toRadians(0)) * Math.cos(toRadians(lat)) +
            Math.sin(toRadians(0)) * Math.sin(toRadians(lat)),
        ),
      );

      const solarAltitude3 = toDegrees(
        Math.acos(
          Math.cos(toRadians(i * 15)) * Math.cos(toRadians(-obl)) * Math.cos(toRadians(lat)) +
            Math.sin(toRadians(-obl)) * Math.sin(toRadians(lat)),
        ),
      );

      //find intersection point for each angle/arc pair to get three points
      let x: number;
      let y: number;
      // polar to Cartesian
      x = Math.cos(toRadians(solarAltitude1)) * summerRadius;
      y = -Math.sin(toRadians(solarAltitude1)) * summerRadius;
      const point1 = { x, y };

      x = Math.cos(toRadians(solarAltitude2)) * equinoxRadius;
      y = -Math.sin(toRadians(solarAltitude2)) * equinoxRadius;
      const point2 = { x, y };

      x = Math.cos(toRadians(solarAltitude3)) * winterRadius;
      y = -Math.sin(toRadians(solarAltitude3)) * winterRadius;
      const point3 = { x, y };

      // compute center and radius of the circle defined by these three points and draw
      const MyCircle = new ThreePointCenter(point1, point2, point3);

      if (MyCircle.isCircle) {
        const interSect1 = new InterSect(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, 0, 0, winterRadius);
        const interSect2 = new InterSect(
          MyCircle.center.x,
          MyCircle.center.y,
          MyCircle.radius,
          0,
          0,
          this.workingRadius,
        );

        const interSect3 = new InterSect(
          0,
          0,
          this.workingRadius,
          MyCircle.center.x,
          MyCircle.center.y,
          MyCircle.radius,
        );

        const angle1 = interSect1.getAngle2();
        const angle2 = interSect2.getAngle2();
        const labelAngle1 = interSect3.getAngle1();
        const labelAngle2 = interSect3.getAngle2();

        // label
        ctx.font = '10px serif';
        if (labelAngle1 > 270) {
          SVGToolKit.drawInsideCircularText(ctx, String(12 - i), 5, -labelAngle1, this.workingRadius + 13);
          SVGToolKit.drawInsideCircularText(ctx, String(i), 5, -labelAngle1, this.workingRadius + 28);
        } else {
          SVGToolKit.drawInsideCircularText(ctx, String(12 - i), 5, -labelAngle2, this.workingRadius + 13);
          SVGToolKit.drawInsideCircularText(ctx, String(i), 5, -labelAngle2, this.workingRadius + 28);
        }
        SVGToolKit.drawInsideCircularText(ctx, '12', 5, -359, this.workingRadius + 13);

        //set clipping
        ctx.beginPath();
        ctx.save();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, this.workingRadius, toRadians(-270), -2 * Math.PI, true);
        ctx.clip();

        ctx.beginPath();
        ctx.arc(MyCircle.center.x, -MyCircle.center.y, MyCircle.radius, toRadians(-angle1), toRadians(-angle2), true);
        ctx.stroke();

        //remove clipping
        ctx.restore();
      }
    }
  }

  private drawBackGrid(): void {
    const ctx = this.ctx;
    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#ff00ff'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    // draw back arms
    ctx.translate(468, 0);

    // draw arms
    // draw arms
    ctx.beginPath();
    ctx.moveTo(-504, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(0, 504);
    ctx.stroke();

    // draw 31 radials
    for (let i = 1; i < 31; i++) {
      const rotation = (90.0 / 31.0) * i;
      ctx.rotate(toRadians(rotation));
      ctx.beginPath();
      ctx.moveTo(0, 316.8);
      ctx.lineTo(0, 504);
      ctx.stroke();
      ctx.rotate(toRadians(-rotation));
    }

    // draw arcs
    for (let i = 1; i < 14; i++) {
      const x = 504 - i * 14.4;
      ctx.beginPath();
      ctx.moveTo(-x, 0);
      ctx.lineTo(-x, -36);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, x, toRadians(-180), toRadians(-270), true);
      ctx.stroke();
    }
  }

  private labelBackGrid(): void {
    const ctx = this.ctx;
    if (this.forCAD) {
      ctx.strokeStyle = ctx.fillStyle = '#00ff00'; //set red
    } else if (this.isColor) {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }

    // label back arcs

    ctx.translate(468, 0);
    // Add months
    ctx.font = '10px serif';
    ctx.rotate(toRadians(90));
    for (let i = 0; i < 12; i++) {
      const x = 489.6 - i * 14.4 - 3;
      ctx.fillText(Astrolabe.MONTHS[11 - i].substring(0, 3).toUpperCase(), -30, x);
    }
    ctx.rotate(toRadians(-90));

    // add days
    const interval = 90.0 / 31.0;
    for (let count = 1; count <= 31; count++) {
      SVGToolKit.drawInsideCircularText(ctx, String(count), 5, -(-180 + count * interval - interval / 2.0), 500);
    }

    // compute and add data
    const altitudeList: string[] = []; //todo test for accuracy
    let currentAltitude = 0;
    let newAltitude: number;
    const year = this.myAstrolabe.epochYear;
    const days = AstroMath.isLeapYear(year) ? 366 : 365;
    for (let i = 1; i <= days; i++) {
      newAltitude = AstroMath.solarNoonAltitude(i, year, this.myAstrolabe.location.latitude);
      if (Math.trunc(newAltitude) !== currentAltitude) {
        altitudeList.push(SVGToolKit.formatNumber(Math.trunc(newAltitude)));
        currentAltitude = Math.trunc(newAltitude);
      } else {
        altitudeList.push('');
      }
    }

    // print data
    let index = 0;
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 31; j++) {
        //test for legal date
        if (AstroMath.isLegalDate(j, i + 1, year)) {
          SVGToolKit.drawInsideCircularText(
            ctx,
            altitudeList[index],
            5,
            -(-180 + j * interval + interval / 2.0),
            316.8 + i * 14.4 + 10,
          );
          index++;
        } else {
          SVGToolKit.drawInsideCircularText(
            ctx,
            'o',
            5,
            -(-180 + j * interval + interval / 2.0),
            316.8 + i * 14.4 + 10,
          );
        }
      }
    }
  }

  private drawMedallion(): void {
    const ctx = this.ctx;

    const medallionRadius = 316.8 / (Math.sqrt(2.0) + 1);

    // draw medallion
    // move center to center of medallion
    ctx.translate(468 - medallionRadius, medallionRadius);

    //set initial rotation
    ctx.rotate(toRadians(45));

    //draw circles
    ctx.beginPath();
    ctx.arc(0, 0, medallionRadius - 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, medallionRadius - 7, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, medallionRadius - 22, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, medallionRadius - 37, 0, 2 * Math.PI);
    ctx.stroke();

    // label segments
    const dominicalSeguenceList: string[] = [];
    const year = this.myAstrolabe.epochYear;
    for (let i = 0; i < 28; i++) {
      dominicalSeguenceList.push(AstroMath.getDominicalLetter(year + i));
    }

    // label medallion as "Tabula Bisexti"
    // Label Tabula Bisexti
    ctx.font = '20px serif';
    ctx.beginPath();
    SVGToolKit.centerText(ctx, 'Tabula Bisexti', 0, 5);

    // draw box for ribbon
    ctx.beginPath();
    const length = medallionRadius - 65;
    ctx.moveTo(-length, -15);
    ctx.lineTo(length, -15);
    ctx.lineTo(length, 15);
    ctx.lineTo(-length, 15);
    ctx.closePath();
    ctx.stroke();

    //left ribbon
    ctx.beginPath();
    ctx.moveTo(-(length - 15), -15);
    ctx.lineTo(-(length - 15), -25);
    ctx.lineTo(-(length + 15), -25);
    ctx.lineTo(-(length + 10), -15);
    ctx.lineTo(-(length + 20), -20);
    ctx.lineTo(-(length + 20), 0);
    ctx.lineTo(-(length + 10), -5);
    ctx.lineTo(-(length + 15), 5);
    ctx.lineTo(-length, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-length, -15);
    ctx.lineTo(-(length - 15), -25);
    ctx.stroke();

    //right ribbon
    ctx.beginPath();
    ctx.moveTo(length - 15, 15);
    ctx.lineTo(length - 15, 25);
    ctx.lineTo(length + 15, 25);
    ctx.lineTo(length + 10, 15);
    ctx.lineTo(length + 20, 20);
    ctx.lineTo(length + 20, 0);
    ctx.lineTo(length + 10, 5);
    ctx.lineTo(length + 15, -5);
    ctx.lineTo(length, -5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(length, 15);
    ctx.lineTo(length - 15, 25);
    ctx.stroke();

    // Label location, Latitude, time correction
    // Label location and latitude
    ctx.font = '12px serif';
    ctx.beginPath();
    SVGToolKit.centerText(ctx, this.latitudeLabel(), 0, -40);
    ctx.beginPath();
    SVGToolKit.centerText(ctx, this.myAstrolabe.location.locationName, 0, 60);
    ctx.font = '10px serif';
    ctx.beginPath();
    SVGToolKit.centerText(
      ctx,
      AstroMath.getTimeCorrection(
        this.myAstrolabe.location.lonDegrees,
        this.myAstrolabe.location.lonMinutes,
        this.myAstrolabe.location.lonSeconds,
        this.myAstrolabe.location.lonHemisphere,
      ),
      0,
      40,
    );

    // label year
    // Label year
    ctx.rotate(toRadians(90));
    ctx.font = '18px serif';
    ctx.fillText(String(year), -170, 6);
    ctx.beginPath();
    ctx.moveTo(-175, 10);
    ctx.lineTo(-128, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-175, -+10);
    ctx.lineTo(-128, -+10);
    ctx.stroke();
    ctx.rotate(toRadians(-90));

    // mark segments
    const markRotation = 360.0 / 28.0 / 2.0;
    for (let i = 0; i < 28; i++) {
      const rotation = (360.0 / 28.0) * i;
      ctx.rotate(toRadians(rotation));
      ctx.beginPath();
      ctx.font = '12px serif';
      if (dominicalSeguenceList[i].length > 1) {
        ctx.beginPath();
        SVGToolKit.centerText(ctx, dominicalSeguenceList[i].substring(0, 1), 0, -(medallionRadius - 33));
        ctx.beginPath();
        SVGToolKit.centerText(ctx, dominicalSeguenceList[i].substring(1), 0, -(medallionRadius - 18));

        ctx.rotate(toRadians(markRotation));
        ctx.beginPath();
        ctx.moveTo(medallionRadius - 7, 0);
        ctx.lineTo(medallionRadius - 37, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-markRotation));
      } else {
        SVGToolKit.centerText(ctx, dominicalSeguenceList[i], 0, -(medallionRadius - 18));

        let markIndex = i;
        if (markIndex === 0) {
          markIndex = dominicalSeguenceList.length - 1;
        } else {
          markIndex--;
        }

        // if the previous letter was doubled, Mark the tick long
        if (dominicalSeguenceList[markIndex].length === 1) {
          ctx.rotate(toRadians(markRotation));
          ctx.beginPath();
          ctx.moveTo(medallionRadius - 7, 0);
          ctx.lineTo(medallionRadius - 22, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-markRotation));
        } else {
          ctx.rotate(toRadians(markRotation));
          ctx.beginPath();
          ctx.moveTo(medallionRadius - 7, 0);
          ctx.lineTo(medallionRadius - 37, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-markRotation));
        }
      }

      ctx.rotate(toRadians(-rotation));
    }
  }

  private latitudeLabel(): string {
    const latDegrees = this.myAstrolabe.location.latDegrees;
    const latMinutes = this.myAstrolabe.location.latMinutes;
    const degreeString = latDegrees + '° '; //260 is degree symbol
    let minuteString: string;
    if (latMinutes < 10) {
      minuteString = '0' + latMinutes + '′';
    } else {
      minuteString = latMinutes + '′';
    }

    return degreeString + minuteString + 'N';
  }

  private getHeader(): void {
    const ctx = this.ctx;

    // setup
    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ctx);
    }
    ctx.translate(72, 162);
    ctx.lineWidth = this.lineWidth;
    ctx.save();
  }

  /**
   * Draws the quadrant front
   *
   * @return returns the svg code for drawing the quadrant
   */
  createQuadrantFront(): string {
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    //set up header
    this.getHeader();

    // draw cutting lines
    ctx.save();
    this.drawCutLines('right');
    ctx.restore();

    // Draw Outline
    ctx.save();
    this.drawOutline('right');
    ctx.restore();

    //draw scales
    ctx.save();
    this.drawScales();
    ctx.restore();

    //draw hour lines
    ctx.save();
    this.drawHourLines();
    ctx.restore();

    return ctx.toSVG();
  }

  /**
   * Draws the quadrant front
   *
   * @return returns the svg code for drawing the quadrant
   */
  createQuadrantBack(): string {
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    //set up header
    this.getHeader();

    // draw cutting lines
    ctx.save();
    this.drawCutLines('left');
    ctx.restore();

    // Draw Outline
    ctx.save();
    this.drawOutline('left');
    ctx.restore();

    // draw grid
    ctx.save();
    this.drawBackGrid();
    ctx.restore();

    // Label grid
    ctx.save();
    this.labelBackGrid();
    ctx.restore();

    // draw medallion
    ctx.save();
    this.drawMedallion();
    ctx.restore();

    return ctx.toSVG();
  }
}
