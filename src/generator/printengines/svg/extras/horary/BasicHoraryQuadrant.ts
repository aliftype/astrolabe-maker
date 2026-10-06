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
import { GraphicsContext } from '../../util/GraphicsContext.ts';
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
  private ctx: GraphicsContext;

  constructor(font: Font) {
    this.font = font;
    this.ctx = new GraphicsContext(font);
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
    const shadowSide = 191;
    let count: number;
    const div = 12.0;

    //Draw bottom right
    // =============== Create Right Shadow Square =================
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide, 0);
    ctx.lineTo(shadowSide, -shadowSide);
    ctx.lineTo(0, -shadowSide);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);

    for (count = 1; count < div; count++) {
      // print division lines
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shadowSide, -((shadowSide / div) * count));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((shadowSide / div) * count, -shadowSide);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 6, 0);
    ctx.lineTo(shadowSide - 6, -(shadowSide - 6));
    ctx.lineTo(0, -(shadowSide - 6));
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 6, 0);
    ctx.lineTo(shadowSide - 6, -(shadowSide - 6));
    ctx.lineTo(0, -(shadowSide - 6));
    ctx.lineTo(0, 0);
    ctx.stroke();

    //draw 1/2 way mark
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide, -shadowSide / 2.0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide / 2.0, -shadowSide);
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 12, 0);
    ctx.lineTo(shadowSide - 12, -(shadowSide - 12));
    ctx.lineTo(0, -(shadowSide - 12));
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.font = '5px serif';

    // mark 6 line
    ctx.fillText('6', shadowSide / 2.0 - 8, -(shadowSide - 7));
    ctx.fillText('6', shadowSide - 10, -(shadowSide / 2.0));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shadowSide - 12, 0);
    ctx.lineTo(shadowSide - 12, -(shadowSide - 12));
    ctx.lineTo(0, -(shadowSide - 12));
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);

    // mark 45 line
    ctx.lineTo(shadowSide, -shadowSide); // 45 line
    ctx.stroke();
    ctx.font = '5px serif';
    ctx.fillText('12', shadowSide - 16, -(shadowSide - 7));

    // =============== End Right Shadow Square =================
  }

  printQuadrant(): string {
    this.ctx = new GraphicsContext(this.font);
    const ctx = this.ctx;

    let count: number;
    let Ri: number;

    // setup
    SVGToolKit.fillBackground(ctx);
    ctx.translate(108, 630);
    ctx.lineWidth = 0.4;

    ctx.save();

    // draw limbs
    // draw Limb
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.rLineTo(0, -432);
    ctx.rLineTo(36, 0);
    ctx.rLineTo(0, 396);
    ctx.rLineTo(396, 0);
    ctx.rLineTo(0, 36);
    ctx.rLineTo(-432, 0);
    ctx.stroke();

    // draw quadrants
    // quadrants
    ctx.translate(36, -36);
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 396, toRadians(270), 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 386, toRadians(270), 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 382, toRadians(270), 2 * Math.PI);
    ctx.stroke();

    // create 1 degree marks
    for (count = 1; count <= 90; count++) {
      ctx.beginPath();
      ctx.moveTo(382, 0);
      ctx.lineTo(386, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-1));
    }
    ctx.rotate(toRadians(90));

    // create 5 degree marks
    for (count = 1; count <= 18; count++) {
      ctx.beginPath();
      ctx.moveTo(382, 0);
      ctx.lineTo(390, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-5));
    }
    ctx.rotate(toRadians(90));

    // create 10 degree marks
    for (count = 1; count <= 9; count++) {
      ctx.beginPath();
      ctx.moveTo(382, 0);
      ctx.lineTo(396, 0);
      ctx.stroke();
      ctx.rotate(toRadians(-10));
    }
    ctx.rotate(toRadians(90));

    //Mark degrees
    ctx.font = '5px serif';
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawInsideCircularText(ctx, String(count * 10), 5, -90 + count * 10 - 0.5, 392);
    }

    //Shadow Square
    this.buildShadowSquare();

    // mark unequal hour lines
    ctx.beginPath();
    ctx.moveTo(382, 0);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, -382);
    ctx.arc(0, 0, 382, toRadians(270), 2 * Math.PI);
    ctx.clip();
    for (count = 1; count <= 6; count++) {
      Ri = 382 / (2 * Math.sin(toRadians(15 * count)));
      ctx.beginPath();
      ctx.arc(Ri, 0, Ri, toRadians(180), 2 * Math.PI);
      ctx.stroke();
    }

    //Mark unequal hours
    ctx.font = '5px serif';
    for (count = 1; count <= 5; count++) {
      SVGToolKit.drawInsideCircularText(ctx, String(count), 5, -90 + count * 15 + 0.5, 380);
    }

    return ctx.toSVG();
  }
}
