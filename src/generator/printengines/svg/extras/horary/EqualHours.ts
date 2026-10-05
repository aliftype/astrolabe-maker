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
import { PostScript } from '../../util/PostScript.ts';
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
  // Note: limit is 25N to 65N
  static NORTH_LIMIT = 65.0;
  static SOUTH_LIMIT = 25.0;

  //todo add colors, add latitude

  private myAstrolabe: Astrolabe = new Astrolabe();
  private isColor = false; // color version toggle
  private forCAD = false; // Each layer a separate color for using with CAD/cutting software
  private lineWidth = 0.4;
  private workingRadius = 435.0;
  private font: Font;
  private ps: PostScript;

  constructor(font: Font, myAstrolabe: Astrolabe, isColor: boolean, forCAD: boolean) {
    this.font = font;
    this.ps = new PostScript(font);
    this.myAstrolabe = myAstrolabe;
    this.isColor = isColor;
    this.forCAD = forCAD;
  }

  private drawCutLines(orientation: string): void {
    const ps = this.ps;
    if (this.forCAD) {
      ps.setRGBColor(1, 0, 0); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    if (orientation === 'right') {
      // draw outlines
      ps.newPath();
      ps.moveTo(508, 0);
      ps.lineTo(508, 40);
      ps.lineTo(-40, 40);
      ps.lineTo(-40, -508);
      ps.lineTo(0, -508);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 508, 270, 360);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 3, 0, 360);
      ps.stroke();
    } else if (orientation === 'left') {
      // draw outlines
      ps.translate(468, 0);
      ps.newPath();
      ps.moveTo(-508, 0);
      ps.lineTo(-508, 40);
      ps.lineTo(40, 40);
      ps.lineTo(40, -508);
      ps.lineTo(0, -508);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 508, 180, 270);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 3, 0, 360);
      ps.stroke();
    }
  }

  private drawOutline(orientation: string): void {
    const ps = this.ps;
    if (this.forCAD) {
      ps.setRGBColor(1, 0, 0); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    if (orientation === 'right') {
      // draw outlines
      ps.newPath();
      ps.moveTo(504, 0);
      ps.lineTo(504, 36);
      ps.lineTo(-36, 36);
      ps.lineTo(-36, -504);
      ps.lineTo(0, -504);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 504, 270, 360);
      ps.stroke();
    } else if (orientation === 'left') {
      // draw outlines
      ps.translate(468, 0);
      ps.newPath();
      ps.moveTo(-504, 0);
      ps.lineTo(-504, 36);
      ps.lineTo(36, 36);
      ps.lineTo(36, -504);
      ps.lineTo(0, -504);
      ps.stroke();
      ps.newPath();
      ps.arc(0, 0, 504, 180, 270);
      ps.stroke();
    }
  }

  private drawScales(): void {
    const ps = this.ps;
    let count: number;

    if (this.forCAD) {
      ps.setRGBColor(1, 0, 0); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    // draw arms
    // draw arms
    ps.newPath();
    ps.moveTo(504, 0);
    ps.lineTo(-36, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 36);
    ps.lineTo(0, -504);
    ps.stroke();

    // draw scales
    ps.newPath();
    ps.arc(0, 0, 504, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, 494, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, 484, 270, 360);
    ps.stroke();

    ps.newPath();
    ps.arc(0, 0, 469, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, 467, 270, 360);
    ps.stroke();

    ps.newPath();
    ps.arc(0, 0, 452, 270, 360);
    ps.stroke();

    ps.newPath();
    ps.arc(0, 0, 437, 270, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, 435, 270, 360);
    ps.stroke();

    // create 1 degree marks
    for (count = 0; count < 90; count++) {
      if (count % 5 === 0) {
        // longer mark at each 5 degrees
        if (count === 45) {
          //unless it is 45
          const start = Math.sqrt((this.workingRadius / 2.0) * (this.workingRadius / 2.0) * 2);
          ps.moveTo(start, 0);
        } else {
          ps.moveTo(484, 0);
        }
      } else {
        ps.moveTo(494, 0);
      }
      ps.lineTo(504, 0);
      ps.stroke();
      ps.rotate(-1);
    }
    ps.rotate(90);

    //Mark degrees
    ps.setFont(10, 'StandardEncoding');
    for (count = 1; count <= 9; count++) {
      if (count === 9) {
        // 90 is offset
        SVGToolKit.drawInsideCircularText(ps, '+' + count * 10 + '', 5, -90 + count * 10 - 1.2, 482);
      } else {
        SVGToolKit.drawInsideCircularText(ps, '+' + count * 10 + '+', 5, -90 + count * 10, 482);
      }
    }
  }

  private drawHourLines(): void {
    const ps = this.ps;
    const noonRadius = this.workingRadius / 2.0;

    if (this.forCAD) {
      ps.setRGBColor(1, 0, 0); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    // draw hour lines
    // draw noon line
    ps.newPath();
    ps.arc(noonRadius, 0, noonRadius, 180, 360);
    ps.stroke();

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

    ps.newPath();
    ps.arc(0, 0, summerRadius, 270, interSectSS.getAngle2());
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, equinoxRadius, 270, interSectEq.getAngle2());
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, winterRadius, 270, interSectWS.getAngle2());
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, winterRadius2, 270, interSectWS2.getAngle2());
    ps.stroke();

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
      const solarAltitude1 = toDegrees(Math.acos(Math.cos(toRadians(i * 15)) *
        Math.cos(toRadians(obl)) * Math.cos(toRadians(lat)) +
        Math.sin(toRadians(obl)) * Math.sin(toRadians(lat))));

      const solarAltitude2 = toDegrees(Math.acos(Math.cos(toRadians(i * 15)) *
        Math.cos(toRadians(0)) * Math.cos(toRadians(lat)) +
        Math.sin(toRadians(0)) * Math.sin(toRadians(lat))));

      const solarAltitude3 = toDegrees(Math.acos(Math.cos(toRadians(i * 15)) *
        Math.cos(toRadians(-obl)) * Math.cos(toRadians(lat)) +
        Math.sin(toRadians(-obl)) * Math.sin(toRadians(lat))));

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
        const interSect1 = new InterSect(MyCircle.center.x, MyCircle.center.y,
          MyCircle.radius, 0, 0, winterRadius);
        const interSect2 = new InterSect(MyCircle.center.x, MyCircle.center.y,
          MyCircle.radius, 0, 0, this.workingRadius);

        const interSect3 = new InterSect(0, 0, this.workingRadius, MyCircle.center.x, MyCircle.center.y,
          MyCircle.radius);

        const angle1 = interSect1.getAngle2();
        const angle2 = interSect2.getAngle2();
        const labelAngle1 = interSect3.getAngle1();
        const labelAngle2 = interSect3.getAngle2();

        // label
        ps.setFont(10, 'StandardEncoding');
        if (labelAngle1 > 270) {
          SVGToolKit.drawInsideCircularText(ps, String(12 - i), 5, labelAngle1, this.workingRadius + 13);
          SVGToolKit.drawInsideCircularText(ps, String(i), 5, labelAngle1, this.workingRadius + 28);
        } else {
          SVGToolKit.drawInsideCircularText(ps, String(12 - i), 5, labelAngle2, this.workingRadius + 13);
          SVGToolKit.drawInsideCircularText(ps, String(i), 5, labelAngle2, this.workingRadius + 28);
        }
        SVGToolKit.drawInsideCircularText(ps, '12', 5, 359, this.workingRadius + 13);

        //set clipping
        ps.newPath();
        ps.moveTo(0, 0);
        ps.clipSave();
        ps.arc(0, 0, this.workingRadius, 270, 360);
        ps.clip();

        ps.newPath();
        ps.arc(MyCircle.center.x, MyCircle.center.y, MyCircle.radius, angle1, angle2);
        ps.stroke();

        //remove clipping
        ps.clipRestore();
      }
    }
  }

  private drawBackGrid(): void {
    const ps = this.ps;
    if (this.forCAD) {
      ps.setRGBColor(1, 0, 1); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    // draw back arms
    ps.translate(468, 0);

    // draw arms
    // draw arms
    ps.newPath();
    ps.moveTo(-504, 0);
    ps.lineTo(36, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(0, 36);
    ps.lineTo(0, -504);
    ps.stroke();

    // draw 31 radials
    for (let i = 1; i < 31; i++) {
      const rotation = (90.0 / 31.0) * i;
      ps.rotate(-rotation);
      ps.newPath();
      ps.moveTo(0, -316.8);
      ps.lineTo(0, -504);
      ps.stroke();
      ps.rotate(rotation);
    }

    // draw arcs
    for (let i = 1; i < 14; i++) {
      const x = 504 - i * 14.4;
      ps.newPath();
      ps.moveTo(-x, 0);
      ps.lineTo(-x, 36);
      ps.stroke();

      ps.arc(0, 0, x, 180, 270);
      ps.stroke();
    }
  }

  private labelBackGrid(): void {
    const ps = this.ps;
    if (this.forCAD) {
      ps.setRGBColor(0, 1, 0); //set red
    } else if (this.isColor) {
      ps.setGray(0);
    } else {
      ps.setGray(0);
    }

    // label back arcs

    ps.translate(468, 0);
    // Add months
    ps.setFont(10);
    ps.rotate(-90);
    for (let i = 0; i < 12; i++) {
      const x = 489.6 - i * 14.4 - 3;
      ps.moveTo(-30, -x);
      ps.show(Astrolabe.MONTHS[11 - i].substring(0, 3).toUpperCase());
    }
    ps.rotate(90);

    // add days
    const interval = 90.0 / 31.0;
    for (let count = 1; count <= 31; count++) {
      SVGToolKit.drawInsideCircularText(ps, String(count), 5, -180 + count * interval - interval / 2.0, 500);
    }

    // compute and add data
    const altitudeList: string[] = []; //todo test for accuracy
    let currentAltitude = 0;
    let newAltitude = 0.0;
    const year = this.myAstrolabe.epochYear;
    // TODO Handle leap years. The loop reads 366 dates from a table of 365 altitudes.
    for (let i = 1; i < 366; i++) {
      //we need 1-365 for this, see Calendar class
      newAltitude = AstroMath.solarNoonAltitude(i, year, this.myAstrolabe.location.latitude);
      if (Math.trunc(newAltitude) !== currentAltitude) {
        altitudeList.push('' + Math.trunc(newAltitude));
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
          if (index >= altitudeList.length) {
            throw new RangeError(`Index ${index} out of bounds for length ${altitudeList.length}`);
          }
          SVGToolKit.drawInsideCircularText(ps, altitudeList[index], 5, -180 + j * interval + interval / 2.0, 316.8 + i * 14.4 + 10);
          index++;
        } else {
          SVGToolKit.drawInsideCircularText(ps, 'o', 5, -180 + j * interval + interval / 2.0, 316.8 + i * 14.4 + 10);
        }
      }
    }
  }

  private drawMedallion(): void {
    const ps = this.ps;

    const medallionRadius = 316.8 / (Math.sqrt(2.0) + 1);

    // draw medallion
    // move center to center of medallion
    ps.translate(468 - medallionRadius, -medallionRadius);

    //set initial rotation
    ps.rotate(-45);

    //draw circles
    ps.newPath();
    ps.arc(0, 0, medallionRadius - 5, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, medallionRadius - 7, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, medallionRadius - 22, 0, 360);
    ps.stroke();
    ps.newPath();
    ps.arc(0, 0, medallionRadius - 37, 0, 360);
    ps.stroke();

    // label segments
    const dominicalSeguenceList: string[] = [];
    const year = this.myAstrolabe.epochYear;
    for (let i = 0; i < 28; i++) {
      dominicalSeguenceList.push(AstroMath.getDominicalLetter(year + i));
    }

    // label medallion as "Tabula Bisexti"
    // Label Tabula Bisexti
    ps.setFont(20);
    ps.newPath();
    ps.moveTo(0, -5);
    SVGToolKit.centerText(ps, 'Tabula Bisexti');

    // draw box for ribbon
    ps.newPath();
    const length = medallionRadius - 65;
    ps.moveTo(-length, 15);
    ps.rLineTo(2 * length, 0);
    ps.rLineTo(0, -30);
    ps.rLineTo(-2 * length, 0);
    ps.rLineTo(0, 30);
    ps.stroke();

    //left ribbon
    ps.newPath();
    ps.moveTo(-(length - 15), 15);
    ps.rLineTo(0, 10);
    ps.rLineTo(-30, 0);
    ps.rLineTo(5, -10);
    ps.rLineTo(-10, 5);
    ps.rLineTo(0, -20);
    ps.rLineTo(10, 5);
    ps.rLineTo(-5, -10);
    ps.rLineTo(15, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-length, 15);
    ps.rLineTo(15, 10);
    ps.stroke();

    //right ribbon
    ps.newPath();
    ps.moveTo(length - 15, -15);
    ps.rLineTo(0, -10);
    ps.rLineTo(30, 0);
    ps.rLineTo(-5, 10);
    ps.rLineTo(10, -5);
    ps.rLineTo(0, 20);
    ps.rLineTo(-10, -5);
    ps.rLineTo(5, 10);
    ps.rLineTo(-15, 0);
    ps.stroke();
    ps.newPath();
    ps.moveTo(length, -15);
    ps.rLineTo(-15, -10);
    ps.stroke();

    // Label location, Latitude, time correction
    // Label location and latitude
    ps.setFont(12);
    ps.newPath();
    ps.moveTo(0, 40);
    SVGToolKit.centerText(ps, this.latitudeLabel());
    ps.newPath();
    ps.moveTo(0, -60);
    SVGToolKit.centerText(ps, this.myAstrolabe.location.locationName);
    ps.setFont(10);
    ps.newPath();
    ps.moveTo(0, -40);
    SVGToolKit.centerText(ps, AstroMath.getTimeCorrection(this.myAstrolabe.location.lonDegrees, this.myAstrolabe.location.lonMinutes,
      this.myAstrolabe.location.lonSeconds, this.myAstrolabe.location.lonHemisphere));

    // label year
    // Label year
    ps.rotate(-90);
    ps.setFont(18);
    ps.moveTo(-170, -6);
    ps.show(String(year));
    ps.newPath();
    ps.moveTo(-175, -10);
    ps.lineTo(-128, -10);
    ps.stroke();
    ps.newPath();
    ps.moveTo(-175, +10);
    ps.lineTo(-128, +10);
    ps.stroke();
    ps.rotate(90);

    // mark segments
    const markRotation = 360.0 / 28.0 / 2.0;
    for (let i = 0; i < 28; i++) {
      const rotation = (360.0 / 28.0) * i;
      ps.rotate(-rotation);
      ps.newPath();
      ps.setFont(12);
      if (dominicalSeguenceList[i].length > 1) {
        ps.newPath();
        ps.moveTo(0, medallionRadius - 33);
        SVGToolKit.centerText(ps, dominicalSeguenceList[i].substring(0, 1));
        ps.newPath();
        ps.moveTo(0, medallionRadius - 18);
        SVGToolKit.centerText(ps, dominicalSeguenceList[i].substring(1));

        ps.rotate(-markRotation);
        ps.newPath();
        ps.moveTo(medallionRadius - 7, 0);
        ps.lineTo(medallionRadius - 37, 0);
        ps.stroke();
        ps.rotate(markRotation);
      } else {
        ps.moveTo(0, medallionRadius - 18);
        SVGToolKit.centerText(ps, dominicalSeguenceList[i]);

        let markIndex = i;
        if (markIndex === 0) {
          markIndex = dominicalSeguenceList.length - 1;
        } else {
          markIndex--;
        }

        // if the previous letter was doubled, Mark the tick long
        if (dominicalSeguenceList[markIndex].length === 1) {
          ps.rotate(-markRotation);
          ps.newPath();
          ps.moveTo(medallionRadius - 7, 0);
          ps.lineTo(medallionRadius - 22, 0);
          ps.stroke();
          ps.rotate(markRotation);
        } else {
          ps.rotate(-markRotation);
          ps.newPath();
          ps.moveTo(medallionRadius - 7, 0);
          ps.lineTo(medallionRadius - 37, 0);
          ps.stroke();
          ps.rotate(markRotation);
        }
      }

      ps.rotate(rotation);
    }
  }

  private latitudeLabel(): string {
    const latDegrees = this.myAstrolabe.location.latDegrees;
    const latMinutes = this.myAstrolabe.location.latMinutes;
    const degreeString = latDegrees + '° '; //260 is degree symbol
    let minuteString: string;
    if (latMinutes < 10) {
      minuteString = '0' + latMinutes + "'";
    } else {
      minuteString = latMinutes + "'";
    }

    return degreeString + minuteString + 'N';
  }

  private getHeader(): void {
    const ps = this.ps;

    // setup
    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ps);
    }
    ps.translate(72, 630);
    ps.setLineWidth(this.lineWidth);
    ps.gSave();
  }

  /**
   * Draws the quadrant front
   *
   * @return returns the svg code for drawing the quadrant
   */
  createQuadrantFront(): string {
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    //set up header
    this.getHeader();

    // draw cutting lines
    ps.gSave();
    this.drawCutLines('right');
    ps.gRestore();

    // Draw Outline
    ps.gSave();
    this.drawOutline('right');
    ps.gRestore();

    //draw scales
    ps.gSave();
    this.drawScales();
    ps.gRestore();

    //draw hour lines
    ps.gSave();
    this.drawHourLines();
    ps.gRestore();

    return ps.toSVG();
  }

  /**
   * Draws the quadrant front
   *
   * @return returns the svg code for drawing the quadrant
   */
  createQuadrantBack(): string {
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    //set up header
    this.getHeader();

    // draw cutting lines
    ps.gSave();
    this.drawCutLines('left');
    ps.gRestore();

    // Draw Outline
    ps.gSave();
    this.drawOutline('left');
    ps.gRestore();

    // draw grid
    ps.gSave();
    this.drawBackGrid();
    ps.gRestore();

    // Label grid
    ps.gSave();
    this.labelBackGrid();
    ps.gRestore();

    // draw medallion
    ps.gSave();
    this.drawMedallion();
    ps.gRestore();

    return ps.toSVG();
  }
}
