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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/horary/BasicHoraryQuadrant.java
 */

import { toRadians } from '../../../../../math/AstroMath.ts';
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
export class BasicHoraryQuadrant {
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
  private buildShadowSquare(): void {
    const ps = this.ps;
    //compute size of box
    // note eventually this will be done by looking at what rings are drawn and figuring
    // the remaining radius
    const shadowSide = 191;
    let count: number;
    const div = 12.0;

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

    // mark 6 line
    ps.show('6');
    ps.moveTo(shadowSide - 10, -(shadowSide / 2.0));
    ps.show('6');
    ps.newPath();
    ps.moveTo(0, 0);
    ps.lineTo(shadowSide - 12, 0);
    ps.lineTo(shadowSide - 12, -(shadowSide - 12));
    ps.lineTo(0, -(shadowSide - 12));
    ps.lineTo(0, 0);
    ps.stroke();
    ps.moveTo(0, 0);

    // mark 45 line
    ps.lineTo(shadowSide, -shadowSide); // 45 line
    ps.stroke();
    ps.moveTo(shadowSide - 16, -(shadowSide - 7));
    ps.setFont(5);
    ps.show('12');

    // =============== End Right Shadow Square =================
  }

  printQuadrant(): string {
    this.ps = new PostScript(this.font);
    const ps = this.ps;

    let count: number;
    let Ri: number;

    // setup
    SVGToolKit.fillBackground(ps);
    ps.translate(108, 630);
    ps.setLineWidth(0.4);

    ps.gSave();

    // draw limbs
    // draw Limb
    ps.newPath();
    ps.moveTo(0, 0);
    ps.rLineTo(0, -432);
    ps.rLineTo(36, 0);
    ps.rLineTo(0, 396);
    ps.rLineTo(396, 0);
    ps.rLineTo(0, 36);
    ps.rLineTo(-432, 0);
    ps.stroke();

    // draw quadrants
    // quadrants
    ps.translate(36, -36);
    ps.arc(0, 0, 5, 0, 360);
    ps.stroke();
    ps.arc(0, 0, 396, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 386, 270, 360);
    ps.stroke();
    ps.arc(0, 0, 382, 270, 360);
    ps.stroke();

    // create 1 degree marks
    for (count = 1; count <= 90; count++) {
      ps.moveTo(382, 0);
      ps.lineTo(386, 0);
      ps.stroke();
      ps.rotate(-1);
    }
    ps.rotate(90);

    // create 5 degree marks
    for (count = 1; count <= 18; count++) {
      ps.moveTo(382, 0);
      ps.lineTo(390, 0);
      ps.stroke();
      ps.rotate(-5);
    }
    ps.rotate(90);

    // create 10 degree marks
    for (count = 1; count <= 9; count++) {
      ps.moveTo(382, 0);
      ps.lineTo(396, 0);
      ps.stroke();
      ps.rotate(-10);
    }
    ps.rotate(90);

    //Mark degrees
    ps.setFont(5, 'StandardEncoding');
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawInsideCircularText(ps, String(count * 10), 5, -90 + count * 10 - 0.5, 392);
    }

    //Shadow Square
    this.buildShadowSquare();

    // mark unequal hour lines
    ps.newPath();
    ps.moveTo(382, 0);
    ps.lineTo(0, 0);
    ps.lineTo(0, -382);
    ps.arc(0, 0, 382, 270, 360);
    ps.clip();
    for (count = 1; count <= 6; count++) {
      Ri = 382 / (2 * Math.sin(toRadians(15 * count)));
      ps.arc(Ri, 0, Ri, 180, 360);
      ps.stroke();
    }

    //Mark unequal hours
    ps.setFont(5, 'StandardEncoding');
    for (count = 1; count <= 5; count++) {
      SVGToolKit.drawInsideCircularText(ps, String(count), 5, -90 + count * 15 + 0.5, 380);
    }

    return ps.toSVG();
  }
}
