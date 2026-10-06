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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/FrontPrintEngine.java
 */

import { Astrolabe } from '../../../Astrolabe.ts';
import { InterSect } from '../../../math/InterSect.ts';
import { ThreePointCenter } from '../../../math/ThreePointCenter.ts';
import { toDegrees, toRadians } from '../../../math/AstroMath.ts';
import type { Font } from './util/Font.ts';
import { GraphicsContext } from './util/GraphicsContext.ts';
import * as SVGToolKit from './util/SVGToolKit.ts';

export class FrontPrintEngine {
  private myAstrolabe: Astrolabe = new Astrolabe();
  private font: Font;
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
  }

  /**
   * computes the circles for the tropics and equator
   * given the diameter of the plate
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeTropics(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    // draws the circles for the tropics and equator
    // ================ Draw Tropics =================
    ctx.arc(0, 0, myAstrolabe.capricornRadius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, myAstrolabe.equatorRadius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, myAstrolabe.cancerRadius, 0, 2 * Math.PI);
    ctx.stroke();
    // ================ End Tropics =================
  }

  /**
   * places the latitude label on the plate
   *
   * @param myAstrolabe The astrolabe object
   *
   */
  private labelPlate(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    const latDegrees = myAstrolabe.location.latDegrees;

    const latMinutes = myAstrolabe.location.latMinutes;
    const degreeString = latDegrees + '° '; //260 is degree symbol
    let minuteString: string;
    if (latMinutes < 10) {
      minuteString = '0' + latMinutes + '′';
    } else {
      minuteString = latMinutes + '′';
    }

    let label = degreeString + minuteString;
    if (myAstrolabe.location.latHemisphere === 'S') {
      label = ' ' + label + 'S';
    }

    const y = -((myAstrolabe.capricornRadius + myAstrolabe.equatorRadius) / 2.0);

    // ================ Draw Front Labels =================
    // Label latitude of plate
    ctx.font = '12px serif';
    SVGToolKit.centerText(ctx, label, 0, -y);
    // ================ End Front Labels =================
  }

  /**
   * Computes the almucantars
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeAlmucantars(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    const interval = myAstrolabe.almucanterInterval;
    let altitude = 0;
    let radius: number;
    let center: number;
    let label = '';

    if (myAstrolabe.location.latDegrees === 0) {
      altitude = interval; // fixes issue with equator
    }
    // ================ Draw Almucantars =================
    while (altitude <= 85) {
      //stop at 85 deg
      ctx.beginPath();

      //Compute center
      center =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(altitude))));
      //compute radius
      radius =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(altitude)) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(altitude))));

      if (
        (interval === 1 || interval === 2) &&
        (altitude === 10 || altitude === 30 || altitude === 50 || altitude === 70)
      ) {
        // if interval is every 1 or 2 degrees mark every tenth with heavier lines
        ctx.lineWidth = 0.4;
      } else if (altitude === 0 || altitude === 20 || altitude === 40 || altitude === 60 || altitude === 80) {
        // if interval is every 5 or 10 mark every 20 deg with heavier lines
        ctx.lineWidth = 0.4;
      } else {
        ctx.lineWidth = 0.1;
      }
      ctx.arc(0, -center, radius, 0, 2 * Math.PI);
      ctx.stroke();
      if (altitude === 20 || altitude === 40 || altitude === 60) {
        if (altitude === 20) {
          if (myAstrolabe.location.latitude < 0) {
            label = '−2 0 ';
          } else {
            label = '2 0';
          }
        }
        if (altitude === 40) {
          if (myAstrolabe.location.latitude < 0) {
            label = '−4 0 ';
          } else {
            label = '4 0';
          }
        }
        if (altitude === 60) {
          if (myAstrolabe.location.latitude < 0) {
            label = '−6 0 ';
          } else {
            label = '6 0';
          }
        }
        //mark altitude
        // Label Almucantar
        ctx.font = '6px serif';
        SVGToolKit.centerText(ctx, label, 0, -(center + radius + 1));
        SVGToolKit.centerText(ctx, label, 0, -(center - radius + 1));
      }
      altitude = altitude + interval;
    }

    // Twilight line
    if (myAstrolabe.showTwilightLines) {
      ctx.save();
      // Limit twilight lines to the region the Sun can reach between the tropics.
      ctx.beginPath();
      ctx.arc(0, 0, myAstrolabe.capricornRadius, 0, 2 * Math.PI);
      ctx.moveTo(myAstrolabe.cancerRadius, 0);
      ctx.arc(0, 0, myAstrolabe.cancerRadius, 0, 2 * Math.PI);
      ctx.clip('evenodd');
      ctx.beginPath();
      ctx.setLineDash([4, 4]); // set dashed line

      if (myAstrolabe.showAllTwilightLines) {
        for (let count = 1; count <= 3; count++) {
          this.drawTwilightLine(myAstrolabe, -6 * count);
        }
      } else {
        // compute and draw just the 18 degree twilight line
        this.drawTwilightLine(myAstrolabe, -18);
      }

      ctx.restore();
    }
    // ================ End Almucantars =================
  }

  // At altitude −latitude the almucantar passes through the projection pole and projects to a straight line. Nearby
  // circles are too large to draw but deviate from that line by less than 0.02 points across the plate. Both cross
  // the meridian at centre minus radius.
  private drawTwilightLine(myAstrolabe: Astrolabe, altitude: number): void {
    const ctx = this.ctx;
    const latitude = Math.abs(myAstrolabe.location.latitude);
    const denominator = Math.sin(toRadians(latitude)) + Math.sin(toRadians(altitude));
    //Compute center
    const center = myAstrolabe.equatorRadius * (Math.cos(toRadians(latitude)) / denominator);
    //compute radius
    const radius = myAstrolabe.equatorRadius * (Math.cos(toRadians(altitude)) / denominator);
    if (Math.abs(radius) < 1e6) {
      ctx.beginPath();
      ctx.arc(0, -center, Math.abs(radius), 0, 2 * Math.PI);
    } else {
      const y = -myAstrolabe.equatorRadius * Math.tan(toRadians((latitude - altitude) / 2));
      ctx.beginPath();
      ctx.moveTo(-myAstrolabe.capricornRadius, -y);
      ctx.lineTo(myAstrolabe.capricornRadius, -y);
    }
    ctx.stroke();
  }

  /**
   * Computes the horizon plate
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeHorizonPlate(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    let latitude = 10;
    const interval = 5;
    let radius: number;
    let center: number;
    let label = '';

    // ================ Draw Horizons =================
    while (latitude <= 70) {
      //10 to 70
      ctx.beginPath();
      //Compute center
      center =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(latitude)) / (Math.sin(toRadians(latitude)) + Math.sin(toRadians(0))));
      //compute radius
      radius =
        myAstrolabe.equatorRadius * (Math.cos(toRadians(0)) / (Math.sin(toRadians(latitude)) + Math.sin(toRadians(0))));
      //draw
      ctx.arc(0, -center, radius, 0, 2 * Math.PI);
      ctx.stroke();
      if (latitude === 20 || latitude === 40 || latitude === 60) {
        if (latitude === 20) {
          label = '2 0';
        }
        if (latitude === 40) {
          label = '4 0';
        }
        if (latitude === 60) {
          label = '6 0';
        }
        //mark altitude
        // Label Almucantar
        ctx.font = '6px serif';
        SVGToolKit.centerText(ctx, label, 0, -(center - radius - 2));
      }
      latitude = latitude + interval;
    }

    // ================ End Horizons =================
  }

  /**
   * Computes the unequal hour lines
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeUnequalHours(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;

    // ================ Draw Unequal Hours =================

    if (Math.abs(myAstrolabe.location.latitude) > 60.0) {
      // unequal hours do not draw properly above about 60 degrees
      return;
    } else if (Math.abs(myAstrolabe.location.latitude) < 0.5) {
      // at the equator the unequal hour lines are not arcs, but radial lines
      // Below a half degree latitude they don't draw properly, so substitute radial lines
      for (let i = 1; i < 12; i++) {
        ctx.rotate(toRadians(15));
        ctx.beginPath();
        ctx.moveTo(myAstrolabe.capricornRadius, 0);
        ctx.lineTo(myAstrolabe.cancerRadius, 0);
        ctx.stroke();
      }
      ctx.rotate(toRadians(-165));
    } else {
      let temp = Math.tan(toRadians(Math.abs(myAstrolabe.location.latitude))) * Math.tan(toRadians(23.44));
      if (temp > 1) {
        temp = temp - 1;
      }
      const cI = toDegrees(Math.acos(temp)) / 6.0;
      let radius: number;
      let x: number;
      let centerX: number;
      let centerY: number;
      for (let i = 1; i <= 6; i++) {
        x =
          (Math.pow(myAstrolabe.equatorRadius, 2) - Math.pow(myAstrolabe.cancerRadius, 2)) /
          (2 * myAstrolabe.cancerRadius * Math.sin(toRadians(15 * i - cI * i)));
        radius = Math.sqrt(Math.pow(myAstrolabe.equatorRadius, 2) + Math.pow(x, 2));
        centerX = x * Math.cos(toRadians(15.0 * i));
        centerY = x * Math.sin(toRadians(15.0 * i));
        //compute clipping
        const myInterSect = new InterSect(centerX, centerY, radius, 0, 0, myAstrolabe.cancerRadius);
        const myInterSect2 = new InterSect(-centerX, centerY, radius, 0, 0, myAstrolabe.cancerRadius);
        ctx.beginPath();
        ctx.arc(centerX, -centerY, radius, toRadians(-myInterSect.getAngle2()), -2 * Math.PI, true);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-centerX, -centerY, radius, toRadians(-90), toRadians(-myInterSect2.getAngle1()), true);
        ctx.stroke();
      }
    }
    // ================ End Unequal Hours =================
  }

  /**
   * Computes the azimuth lines
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeAzimuthLines(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx; // todo problem with azimuth intervals less than 5 at less the 1 degree

    //Compute Azimuths
    // ================ Draw Azimuth Lines =================
    if (Math.abs(myAstrolabe.location.latitude) === 90.0) {
      // at 90 degrees latitude the azimuths are not circles but radial lines
      // Horizon circle will be at the equator line
      for (let i = 0; i < 180; i = i + myAstrolabe.azimuthInterval) {
        ctx.beginPath();
        ctx.moveTo(-myAstrolabe.equatorRadius, 0);
        ctx.lineTo(myAstrolabe.equatorRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-myAstrolabe.azimuthInterval));
      }
    } else {
      // draw circles for azimuths
      const azLine = myAstrolabe.equatorRadius / Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude)));
      const centerY = -(
        azLine -
        myAstrolabe.equatorRadius * Math.tan(toRadians((90 - Math.abs(myAstrolabe.location.latitude)) / 2.0))
      );
      let centerX: number;
      let radius: number;

      //Compute center of Horizon Circle
      const hCenter =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));
      //Compute radius of Horizon Circle
      const hRadius =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(0)) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));

      // Azimuths of -90° and 90° lie on the meridian, which is drawn separately.
      let azimuth = -90 + myAstrolabe.azimuthInterval;

      while (azimuth <= 89) {
        //Compute center
        centerX = azLine * Math.tan(toRadians(azimuth));
        //compute radius
        radius = azLine / Math.cos(toRadians(azimuth));

        // mark 0, 45 and 90 with heavier lines
        if (azimuth === 0 || azimuth === 45 || azimuth === -45) {
          ctx.lineWidth = 0.4;
        } else {
          ctx.lineWidth = 0.1;
        }

        if (Math.abs(myAstrolabe.location.latitude) === 0.0) {
          // there is no horizon circle at 0 degrees, so intersecting will not work
          // use hardcoded 0-180 instead
          ctx.beginPath();
          ctx.arc(centerX, -centerY, radius, 0, toRadians(-180), true);
          ctx.stroke();
        } else {
          //compute intersection with horizon circle
          const myInterSect = new InterSect(centerX, centerY, radius, 0, hCenter, hRadius);
          ctx.beginPath();
          ctx.arc(
            centerX,
            -centerY,
            radius,
            toRadians(-myInterSect.getAngle1()),
            toRadians(-myInterSect.getAngle2()),
            true,
          );
          ctx.stroke();
        }
        azimuth = azimuth + myAstrolabe.azimuthInterval;
      }
    }
    // ================ End Azimuth Lines =================
  }

  /**
   * Overwrites the zenith with a 10 deg circle and places an X at zenith
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private clearZenith(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;

    const zenithCenter =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(80))));
    const zenithRadius =
      myAstrolabe.equatorRadius *
      (Math.cos(toRadians(80)) /
        (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(80))));

    //draw over zenith
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -zenithCenter, zenithRadius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, -zenithCenter, zenithRadius, 0, 2 * Math.PI);
    ctx.stroke();

    if (Math.abs(myAstrolabe.location.latitude) < 90.0) {
      // at 90 degrees the zenith is the center of the plate, so no mark is necessary
      //reprint 0 azimuth line
      ctx.lineWidth = 0.4;
      //Compute center of Horizon Circle
      const hCenter =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));
      //Compute radius of Horizon Circle
      const hRadius =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(0)) /
          (Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))) + Math.sin(toRadians(0))));

      const azLine = myAstrolabe.equatorRadius / Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude)));
      const centerY = -(
        azLine -
        myAstrolabe.equatorRadius * Math.tan(toRadians((90 - Math.abs(myAstrolabe.location.latitude)) / 2.0))
      );
      const centerX = azLine * Math.tan(toRadians(0));
      const radius = azLine / Math.cos(toRadians(0));

      if (Math.abs(myAstrolabe.location.latitude) === 0.0) {
        // there is no horizon circle at 0 degrees, so intersecting will not work
        // use hardcoded 0-180 instead
        ctx.beginPath();
        ctx.arc(centerX, -centerY, radius, 0, toRadians(-180), true);
        ctx.stroke();
      } else {
        //compute intersection with horizon circle
        const myInterSect = new InterSect(centerX, centerY, radius, 0, hCenter, hRadius);
        ctx.beginPath();
        ctx.arc(
          centerX,
          -centerY,
          radius,
          toRadians(-myInterSect.getAngle1()),
          toRadians(-myInterSect.getAngle2()),
          true,
        );
        ctx.stroke();
      }

      ctx.lineWidth = 0.1;
    }
  }

  /**
   * Draws the plate and its lines
   *
   */
  private buildPlate(): void {
    const ctx = this.ctx;
    // ==================== Build Plate ====================
    if (this.myAstrolabe.frontPrintOption === 1) {
      // if the plate alone is being drawn, draw line for edge (inner rim of limb)
      ctx.beginPath();
      ctx.strokeStyle = ctx.fillStyle = '#000000';
      ctx.arc(0, 0, this.myAstrolabe.innerLimbRadius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    // Set Clipping
    ctx.beginPath();
    ctx.arc(0, 0, this.myAstrolabe.capricornRadius, 0, 2 * Math.PI);
    ctx.clip();

    // Find center of page and mark it
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.stroke();

    // draw The Tropics
    ctx.beginPath();
    this.computeTropics(this.myAstrolabe);

    if (this.myAstrolabe.showHorizonPlate) {
      // if we want the horizon plate
      ctx.beginPath();
      this.computeHorizonPlate(this.myAstrolabe);
    } else {
      // otherwise...
      // Label the Plate
      ctx.beginPath();
      this.labelPlate(this.myAstrolabe);

      // draw The Almucantars
      ctx.beginPath();
      this.computeAlmucantars(this.myAstrolabe);

      if (this.myAstrolabe.showUnequalHoursLines) {
        // draw The Unequal Hour Lines
        ctx.beginPath();
        this.computeUnequalHours(this.myAstrolabe);
      }
      if (this.myAstrolabe.showAzimuthLines) {
        // draw The azimuth Lines
        ctx.beginPath();
        this.computeAzimuthLines(this.myAstrolabe);
      }
      if (this.myAstrolabe.showHousesofHeavenLines) {
        // draw The azimuth Lines
        ctx.beginPath();
        this.computeHousesofHeaven(this.myAstrolabe);
      }
      // Clear zenith circle
      this.clearZenith(this.myAstrolabe);
    }
    // draw compass points
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(-this.myAstrolabe.capricornRadius, 0);
    ctx.lineTo(this.myAstrolabe.capricornRadius, 0);
    ctx.moveTo(0, this.myAstrolabe.capricornRadius);
    ctx.lineTo(0, -this.myAstrolabe.capricornRadius);
    ctx.stroke();
    ctx.lineWidth = 0.1;

    // ==================== End Build Plate ====================
  }

  /**
   * Draws the limb of the Astrolabe and labels it
   *
   */
  private drawLimbScale(): void {
    const ctx = this.ctx;
    let count: number;
    let rotationIncrement: number;

    if (this.myAstrolabe.degreeScaleType === 1 || this.myAstrolabe.degreeScaleType === 2) {
      // If the scale is in degrees, not minutes
      if (this.myAstrolabe.hourMarkings === 2 || this.myAstrolabe.hourMarkings === 3) {
        // Symbol markings
        // show the front degree scale
        ctx.beginPath();
        ctx.arc(0, 0, this.myAstrolabe.materRadius - 4, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, this.myAstrolabe.innerLimbRadius + 10, 0, 2 * Math.PI);
        ctx.stroke();
        rotationIncrement = 1.0;
        // create degree marks
        for (count = 1; count <= 360; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius + 5, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius + 10, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-rotationIncrement));
        }
        // create 5 degree marks
        for (count = 1; count <= 72; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius + 10, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-5 * rotationIncrement));
        }
      } else {
        // anything else
        // show the front degree scale
        ctx.beginPath();
        ctx.arc(0, 0, this.myAstrolabe.innerLimbRadius + 20, 0, 2 * Math.PI);
        ctx.stroke();
        rotationIncrement = 1.0;
        // create degree marks
        for (count = 1; count <= 360; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius + 15, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius + 20, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-rotationIncrement));
        }
        // create 10 degree marks
        for (count = 1; count <= 36; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius + 20, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-10 * rotationIncrement));
        }
        // create 5 degree marks
        ctx.rotate(toRadians(-5));
        for (count = 1; count <= 36; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius + 10, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius + 20, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-10 * rotationIncrement));
        }
        ctx.rotate(toRadians(5));
        // create hour marks 15 degree
        for (count = 1; count <= 24; count++) {
          ctx.beginPath();
          ctx.moveTo(this.myAstrolabe.innerLimbRadius + 20, 0);
          ctx.lineTo(this.myAstrolabe.innerLimbRadius + 25, 0);
          ctx.stroke();
          ctx.rotate(toRadians(-15 * rotationIncrement));
        }
      }
    } else {
      // Scale is in minutes not degrees
      ctx.beginPath();
      ctx.arc(0, 0, this.myAstrolabe.innerLimbRadius + 5, 0, 2 * Math.PI);
      ctx.stroke();
      // create 5 minute marks
      rotationIncrement = 360 / 1440; //degrees per minute
      for (count = 1; count <= 288; count++) {
        ctx.beginPath();
        ctx.moveTo(this.myAstrolabe.innerLimbRadius + 5, 0);
        ctx.lineTo(this.myAstrolabe.innerLimbRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-5 * rotationIncrement));
      }
      // create 15 minute marks
      for (count = 1; count <= 96; count++) {
        ctx.beginPath();
        ctx.moveTo(this.myAstrolabe.innerLimbRadius + 10, 0);
        ctx.lineTo(this.myAstrolabe.innerLimbRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-15 * rotationIncrement));
      }
      // create hour marks
      for (count = 1; count <= 24; count++) {
        ctx.beginPath();
        ctx.moveTo(this.myAstrolabe.innerLimbRadius + 15, 0);
        ctx.lineTo(this.myAstrolabe.innerLimbRadius, 0);
        ctx.stroke();
        ctx.rotate(toRadians(-60 * rotationIncrement));
      }
    }
  }

  /**
   * Labels the limb of the Astrolabe
   *
   */
  private labelLimbScale(): void {
    const ctx = this.ctx;
    let count: number;
    let radiusOffset: number;
    let fontSizeText: number;
    let hourArray: readonly string[];

    // check for degree scale
    if (this.myAstrolabe.degreeScaleType !== 0) {
      //There is a Degree scale
      radiusOffset = 8;
      fontSizeText = 8;
    } else {
      // no degree scale
      radiusOffset = 18;
      fontSizeText = 12;
    }

    //Mark Hours
    if (this.myAstrolabe.hourMarkings === 0) {
      //Roman
      // check for southern hemisphere
      if (this.myAstrolabe.location.latHemisphere === 'S') {
        hourArray = Astrolabe.S_ROMANHOURS;
      } else {
        hourArray = Astrolabe.ROMANHOURS;
      }

      ctx.font = `${fontSizeText}px serif`;
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          hourArray[count],
          10,
          -(-90 + count * 15),
          this.myAstrolabe.materRadius - radiusOffset,
        );
      }
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          hourArray[count],
          10,
          -(-270 + count * 15),
          this.myAstrolabe.materRadius - radiusOffset,
        );
      }
    } else if (this.myAstrolabe.hourMarkings === 1) {
      //Arabic
      // check for southern hemisphere
      if (this.myAstrolabe.location.latHemisphere === 'S') {
        hourArray = Astrolabe.S_ARABICHOURS;
      } else {
        hourArray = Astrolabe.ARABICHOURS;
      }

      // mark hours
      ctx.font = `${fontSizeText}px serif`;
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          hourArray[count],
          10,
          -(-90 + count * 15),
          this.myAstrolabe.materRadius - radiusOffset,
        );
      }
      for (count = 0; count <= 11; count++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          hourArray[count],
          10,
          -(-270 + count * 15),
          this.myAstrolabe.materRadius - radiusOffset,
        );
      }
    } else if (this.myAstrolabe.hourMarkings === 2) {
      //symbol
      ctx.font = '12px serif';
      // draw cross at noon
      SVGToolKit.cross(ctx, 0, -(this.myAstrolabe.materRadius - 14));
      for (count = 0; count < 23; count++) {
        SVGToolKit.drawOutsideCircularText(
          ctx,
          Astrolabe.SYMBOLLETTERS[count],
          10,
          -90 + (count + 1) * 15,
          this.myAstrolabe.materRadius - 18,
        );
      }
      ctx.rotate(toRadians(-7.5));
      for (count = 0; count <= 23; count++) {
        SVGToolKit.diamond(ctx, this.myAstrolabe.materRadius - 14, 0);
        ctx.rotate(toRadians(-15));
      }
      ctx.rotate(toRadians(7.5));
    }

    // Label the degree scale, if any
    let labelRadius: number;
    let fontSize: number;

    if (this.myAstrolabe.hourMarkings !== 3) {
      //if there is a visible Hour Scale
      labelRadius = this.myAstrolabe.innerLimbRadius + 5;
      fontSize = 8.0;
      ctx.font = '8px serif';
    } else {
      labelRadius = this.myAstrolabe.materRadius - 18;
      fontSize = 10.0;
      ctx.font = '12px serif';
    }

    if (this.myAstrolabe.degreeScaleType === 1) {
      //0-90
      //Mark degrees
      for (count = 1; count <= 9; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), fontSize, -count * 10, labelRadius);
      }
      for (count = 1; count < 9; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), fontSize, -(180 - count * 10), labelRadius);
      }
      for (count = 1; count <= 9; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), fontSize, count * 10, labelRadius);
      }
      for (count = 1; count < 9; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), fontSize, 180 - count * 10, labelRadius);
      }
      //Mark 00
      SVGToolKit.drawOutsideCircularText(ctx, '00', fontSize, 0, labelRadius);
      SVGToolKit.drawOutsideCircularText(ctx, '00', fontSize, -180, labelRadius);
    } else if (this.myAstrolabe.degreeScaleType === 2) {
      //0-360
      // draw cross at noon
      for (count = 0; count < 36; count++) {
        SVGToolKit.drawOutsideCircularText(ctx, String(count * 10), fontSize, -90 + count * 10, labelRadius);
      }
    }
  }

  /**
   * Draws the limb of the Astrolabe and labels it
   *
   * since   0.1
   *
   */
  private buildMaterLimb(): void {
    const ctx = this.ctx;
    // ==================== Create Mater Limb ====================
    // Draw outer circle
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, this.myAstrolabe.materRadius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, this.myAstrolabe.materRadius, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, this.myAstrolabe.innerLimbRadius, 0, 2 * Math.PI);
    ctx.stroke();

    this.drawLimbScale();
    this.labelLimbScale();

    // ==================== End Create Mater Limb ====================
  }

  /**
   * Draws the Quadratum Nauticum of an astrolabe
   *
   */
  buildNauticum(): void {
    const ctx = this.ctx;
    //compute size of box
    const boxRadius = this.myAstrolabe.capricornRadius;
    const boxHalfSide = Math.sqrt((boxRadius * boxRadius) / 2.0); //from pythagorus
    let currentBoxHalfSide: number;
    let degreeInterval: number;
    let count: number;
    let count1: number;

    ctx.strokeStyle = ctx.fillStyle = '#000000';

    //draw box
    currentBoxHalfSide = boxHalfSide;
    // =============== Create Nauticum =================
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
    ctx.closePath();
    ctx.stroke();

    currentBoxHalfSide = currentBoxHalfSide - 4;
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
    ctx.closePath();
    ctx.stroke();

    currentBoxHalfSide = currentBoxHalfSide - 12;
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
    ctx.closePath();
    ctx.stroke();

    currentBoxHalfSide = currentBoxHalfSide - 4;
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, -currentBoxHalfSide);
    ctx.closePath();
    ctx.stroke();

    // draw degrees
    currentBoxHalfSide = boxHalfSide - 20;
    degreeInterval = currentBoxHalfSide / 90.0;

    for (count1 = 0; count1 < 4; count1++) {
      for (count = 0; count <= 90; count++) {
        ctx.beginPath(); // top
        ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
        ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 4));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
        ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 4));
        ctx.stroke();
      }
      ctx.rotate(toRadians(-90));
    }

    // draw 5 degree marks
    currentBoxHalfSide = boxHalfSide - 20;
    degreeInterval = currentBoxHalfSide / 18.0;

    for (count1 = 0; count1 < 4; count1++) {
      for (count = 0; count <= 18; count++) {
        ctx.beginPath(); // top
        ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
        ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 8));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
        ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 8));
        ctx.stroke();
      }
      ctx.rotate(toRadians(-90));
    }

    // draw 10 degree marks
    currentBoxHalfSide = boxHalfSide - 20;
    degreeInterval = currentBoxHalfSide / 9.0;

    for (count1 = 0; count1 < 4; count1++) {
      for (count = 0; count <= 9; count++) {
        ctx.beginPath(); // top
        ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
        ctx.lineTo(count * degreeInterval, -(currentBoxHalfSide + 16));
        ctx.stroke();
        if (count > 0) {
          // mark tens
          ctx.font = '5px serif';
          SVGToolKit.centerText(ctx, String(count * 10), count * degreeInterval, -(currentBoxHalfSide + 8));
        }

        if (count === 3 || count === 6) {
          //draw grid at 30 and 60
          ctx.beginPath();
          ctx.moveTo(count * degreeInterval, -currentBoxHalfSide);
          ctx.lineTo(count * degreeInterval, currentBoxHalfSide);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.moveTo(-(count * degreeInterval), -currentBoxHalfSide);
        ctx.lineTo(-(count * degreeInterval), -(currentBoxHalfSide + 16));
        ctx.stroke();
        if (count > 0) {
          // mark tens
          ctx.font = '5px serif';
          SVGToolKit.centerText(ctx, String(count * 10), -(count * degreeInterval), -(currentBoxHalfSide + 8));
        }
      }
      ctx.rotate(toRadians(-90));
    }

    // draw diagonal divisions
    ctx.beginPath();
    ctx.moveTo(0, -currentBoxHalfSide);
    ctx.lineTo(0, currentBoxHalfSide);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, 0);
    ctx.lineTo(-currentBoxHalfSide, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(-currentBoxHalfSide, currentBoxHalfSide);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-currentBoxHalfSide, -currentBoxHalfSide);
    ctx.lineTo(currentBoxHalfSide, currentBoxHalfSide);
    ctx.stroke();

    // draw wind rose
    const windRose = boxHalfSide / 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, windRose, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, windRose - 4, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, windRose - 16, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, windRose - 20, 0, 2 * Math.PI);
    ctx.stroke();

    for (count = 0; count < 32; count++) {
      ctx.beginPath();
      ctx.moveTo(0, -(windRose - 4));
      ctx.lineTo(0, -(windRose - 16));
      ctx.stroke();
      ctx.rotate(toRadians(-11.25));
    }

    for (count = 0; count < 16; count++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -(windRose - 16));
      ctx.stroke();
      ctx.rotate(toRadians(-22.5));
    }

    // Label
    ctx.font = '20px serif';
    SVGToolKit.centerText(ctx, 'SEPTENTRIO', 0, -(boxHalfSide + 10));
    ctx.font = '20px serif';
    SVGToolKit.centerText(ctx, 'MERIDIES', 0, boxHalfSide + 20);
    ctx.rotate(toRadians(-90));
    ctx.font = '20px serif';
    SVGToolKit.centerText(ctx, 'OCCIDENS', 0, -(boxHalfSide + 10));
    ctx.rotate(toRadians(-180));
    ctx.font = '20px serif';
    SVGToolKit.centerText(ctx, 'ORIENS', 0, -(boxHalfSide + 10));
    ctx.rotate(toRadians(-90));
  }

  /**
   * Draws the houses of heaven of an astrolabe
   *
   * @param   myAstrolabe    the astrolabe object
   *
   */
  private computeHousesofHeaven(myAstrolabe: Astrolabe): void {
    const ctx = this.ctx;
    if (Math.abs(myAstrolabe.location.latitude) > 60.0) {
      //todo remove multiple calls to myAstrolabe.getLocation()
      // Houses do not draw properly above about 60 degrees
      return;
    }

    // ================ Draw Houses of Heaven Lines =================
    ctx.setLineDash([2, 2]); // set dashed line

    if (Math.abs(myAstrolabe.location.latitude) < 1.0) {
      // at the equator the lines are not arcs, but radial lines
      // Below a half degree latitude they don't draw properly, so substitute radial lines
      for (let i = 0; i <= 5; i++) {
        ctx.rotate(toRadians(-30));
        ctx.beginPath();
        ctx.moveTo(-myAstrolabe.capricornRadius, 0);
        ctx.lineTo(myAstrolabe.capricornRadius, 0);
        ctx.stroke();
      }
      ctx.rotate(toRadians(180));
    } else {
      const northPoint = { x: 0, y: 0 };
      const southPoint = { x: 0, y: 0 };
      const equatorPoint = { x: 0, y: 0 };

      //Compute center of horizon
      const center =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(Math.abs(myAstrolabe.location.latitude))) /
          Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))));
      //compute radius of horizon
      const radius =
        myAstrolabe.equatorRadius *
        (Math.cos(toRadians(0)) / Math.sin(toRadians(Math.abs(myAstrolabe.location.latitude))));

      // Locate North point
      northPoint.y = center - radius;
      northPoint.x = 0.0;
      // locate South point - Note: where horizon crosses meridian
      southPoint.y = center + radius;
      southPoint.x = 0.0;

      let MyCircle: ThreePointCenter;

      for (let i = 0; i <= 2; i++) {
        equatorPoint.x = Math.cos(toRadians(30 * i)) * myAstrolabe.equatorRadius;
        equatorPoint.y = Math.sin(toRadians(30 * i)) * myAstrolabe.equatorRadius;

        MyCircle = new ThreePointCenter(northPoint, southPoint, equatorPoint);

        if (MyCircle.isCircle) {
          ctx.beginPath();
          ctx.arc(MyCircle.center.x, -MyCircle.center.y, MyCircle.radius, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-MyCircle.center.x, -MyCircle.center.y, MyCircle.radius, 0, 2 * Math.PI);
          ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]); // set solid line
    // ================ End Draw Houses of Heaven Lines =================
    // ================ Label Houses of Heaven =================
    ctx.font = '12px serif';
    ctx.strokeStyle = ctx.fillStyle = '#808080';

    // check for southern hemisphere
    let hourArray: readonly string[];
    if (myAstrolabe.location.latHemisphere === 'S') {
      hourArray = Astrolabe.S_ROMAN;
    } else {
      hourArray = Astrolabe.ROMAN;
    }

    for (let i = 0; i <= 11; i++) {
      SVGToolKit.drawOutsideCircularText(ctx, hourArray[i], 10, -(-165 + i * 30), myAstrolabe.equatorRadius - 5);
    }
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    // ================ End Label Houses of Heaven =================
  }

  /**
   * Draws the front of an astrolabe
   *
   *@param myAstrolabeIn the astrolabe object
   *@return  returns the svg code for drawing the front of the astrolabe
   *
   */
  createFront(myAstrolabeIn: Astrolabe): string {
    this.myAstrolabe = myAstrolabeIn;
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    // setup

    if (this.myAstrolabe.showRegistrationMarks) {
      SVGToolKit.registrationMarks(ctx);
    }

    ctx.translate(306, 396);
    ctx.lineWidth = 0.1;

    if (this.myAstrolabe.showThrone && this.myAstrolabe.frontPrintOption !== 1) {
      ctx.save();
      if (this.myAstrolabe.shapeOption === 1) {
        SVGToolKit.buildMaterThrone2(ctx, this.myAstrolabe);
      } else {
        SVGToolKit.buildMaterThrone(ctx, this.myAstrolabe);
      }
      ctx.restore();
    }
    if (this.myAstrolabe.frontPrintOption !== 1) {
      // not just the plate
      if (this.myAstrolabe.shapeOption === 1) {
        ctx.save();
        SVGToolKit.buildOctagon(ctx, this.myAstrolabe);
        ctx.restore();
      }
      ctx.save();
      this.buildMaterLimb();
      ctx.restore();
    }

    if (this.myAstrolabe.frontPrintOption === 3) {
      // if the mater and quad
      ctx.save();
      this.buildNauticum();
      ctx.restore();
    }
    if (this.myAstrolabe.frontPrintOption === 0 || this.myAstrolabe.frontPrintOption === 1) {
      // if not just the mater
      ctx.save();
      this.buildPlate();
      ctx.restore();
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
