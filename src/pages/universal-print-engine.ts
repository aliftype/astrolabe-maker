/**
 * The Astrolabe Maker is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Maker is distributed in the hope that it will be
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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/extras/universal/UniversalPrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { toRadians } from '../math/astro-math.ts';
import { ThreePointCenter } from '../math/three-point-center.ts';
import type { FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/**
 * Draws the plate and its lines
 */
function buildPlate(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // ==================== Build Plate ====================
  ctx.beginPath();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.arc(0, 0, astrolabe.universalLimbRadius, 0, 2 * Math.PI);
  ctx.stroke();

  // Find center of page and mark it
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();
  // draw compass points
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-astrolabe.universalLimbRadius, 0);
  ctx.lineTo(astrolabe.universalLimbRadius, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, astrolabe.universalLimbRadius);
  ctx.lineTo(0, -astrolabe.universalLimbRadius);
  ctx.stroke();

  // ==================== End Build Plate ====================
}

function buildSaphea(ctx: GraphicsContext, astrolabe: Astrolabe, isRete: boolean): void {
  // ==================== Build Saphea ====================
  // Set Clipping
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.universalLimbRadius, 0, 2 * Math.PI);
  ctx.clip();

  // Draw Polar arcs
  // Equation is:
  //  x = R * tan(a/2)
  // Where x is the intersection of the arc on the x axis, R is the radius of the plate and a is the longitude
  // Use the poles and x to find the center and radius
  const northPoint = { x: 0, y: astrolabe.universalLimbRadius };
  const southPoint = { x: 0, y: -astrolabe.universalLimbRadius };
  const equatorPoint = { x: 0, y: 0 };
  let circle: ThreePointCenter;
  for (let count = 1; count < 36; count++) {
    equatorPoint.x = astrolabe.universalLimbRadius * Math.tan(toRadians((count * 5) / 2.0));
    circle = new ThreePointCenter(northPoint, southPoint, equatorPoint);
    if (circle.isCircle) {
      if (count % 2 === 0) {
        if (!isRete) {
          ctx.beginPath();
          ctx.arc(circle.center.x, -circle.center.y, circle.radius, toRadians(-90), toRadians(-270), true);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-circle.center.x, -circle.center.y, circle.radius, toRadians(-270), toRadians(-90), true);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(circle.center.x, -circle.center.y, circle.radius, toRadians(-90), toRadians(-180), true);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-circle.center.x, -circle.center.y, circle.radius, 0, toRadians(-90), true);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = ctx.fillStyle = '#808080';
        if (!isRete) {
          ctx.beginPath();
          ctx.arc(circle.center.x, -circle.center.y, circle.radius, toRadians(-90), toRadians(-270), true);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-circle.center.x, -circle.center.y, circle.radius, toRadians(-270), toRadians(-90), true);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(circle.center.x, -circle.center.y, circle.radius, toRadians(-90), toRadians(-180), true);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-circle.center.x, -circle.center.y, circle.radius, 0, toRadians(-90), true);
          ctx.stroke();
        }
        ctx.strokeStyle = ctx.fillStyle = '#000000';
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
  let y = astrolabe.universalLimbRadius / Math.sin(toRadians(86));
  let r = astrolabe.universalLimbRadius / Math.tan(toRadians(86));
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -y, r, 0, 2 * Math.PI);
  ctx.fill();
  if (!isRete) {
    ctx.beginPath();
    ctx.arc(0, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.strokeStyle = ctx.fillStyle = '#000000';

  for (let count = 1; count <= 44; count++) {
    y = astrolabe.universalLimbRadius / Math.sin(toRadians(count * 2));
    r = astrolabe.universalLimbRadius / Math.tan(toRadians(count * 2));
    if (count % 5 === 0) {
      ctx.beginPath();
      ctx.arc(0, -y, r, 0, 2 * Math.PI);
      ctx.stroke();
      if (!isRete) {
        ctx.beginPath();
        ctx.arc(0, y, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#808080';
      ctx.beginPath();
      ctx.arc(0, -y, r, 0, 2 * Math.PI);
      ctx.stroke();
      if (!isRete) {
        ctx.beginPath();
        ctx.arc(0, y, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.strokeStyle = ctx.fillStyle = '#000000';
    }
  }

  if (!isRete) {
    // Label hours = Note I'm kludging this, no need for mathematical exactness
    // First define the parallel that we will use for the arc of hours (30.5)
    y = astrolabe.universalLimbRadius / Math.sin(toRadians(30.5));
    r = astrolabe.universalLimbRadius / Math.tan(toRadians(30.5));
    const fontSize = FONT_SIZES.medium;
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.medium}px serif`;
    // define angles kludge
    const angles = [3.7, 8.0, 12.4, 17.2, 23.0];
    const anglesLeft = [4.4, 8.7, 13.2, 18.2, 23.9];
    ctx.translate(0, -y);
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(6), fontSize, -269.5, r);
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(i + 7), fontSize, -(270.0 + angles[i]), r);
    }
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(5 - i), fontSize, -(270.0 - anglesLeft[i]), r);
    }
    ctx.translate(0, y);

    ctx.rotate(toRadians(-180));
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.medium}px serif`;
    // define angles kludge
    ctx.translate(0, -y);
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(6), fontSize, -270.5, r);
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(i + 7), fontSize, -(270.0 + angles[i]), r);
    }
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(5 - i), fontSize, -(270.0 - anglesLeft[i]), r);
    }
    ctx.translate(0, y);
    ctx.rotate(toRadians(180));
  }

  // Draw tropics
  if (!isRete) {
    y = astrolabe.universalLimbRadius / Math.sin(toRadians(23.44));
    r = astrolabe.universalLimbRadius / Math.tan(toRadians(23.44));
    ctx.beginPath();
    ctx.setLineDash([4, 4]); // set dashed line
    ctx.strokeStyle = ctx.fillStyle = '#ff0000';
    ctx.arc(0, -y, r, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, y, r, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.setLineDash([]); // set solid line
  }

  // Draw Ecliptic
  // todo: Divide by degrees and calendar options
  if (!isRete) {
    ctx.rotate(toRadians(-23.44));
    ctx.strokeStyle = ctx.fillStyle = '#ff0000';
    //draw line
    ctx.beginPath();
    ctx.moveTo(-astrolabe.universalLimbRadius, 0);
    ctx.lineTo(astrolabe.universalLimbRadius, 0);
    ctx.stroke();
    //draw ticks
    let x: number;
    for (let i = 1; i < 90; i++) {
      x = astrolabe.universalLimbRadius * Math.tan(toRadians(i / 2.0));
      if (i % 10 === 0) {
        ctx.beginPath();
        ctx.moveTo(x, -5);
        ctx.lineTo(x, 5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-x, -5);
        ctx.lineTo(-x, 5);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x, -2);
        ctx.lineTo(x, 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-x, -2);
        ctx.lineTo(-x, 2);
        ctx.stroke();
      }
    }

    //label signs
    ctx.font = `${FONT_SIZES.large}px serif`;
    // The universal astrolabe has English inscriptions only.
    const signNames = Astrolabe.SIGNS.map((sign) => inscriptionText('english', 'signs', sign));
    for (let i = 0; i < 3; i++) {
      const loc = [15, 45, 75];
      x = astrolabe.universalLimbRadius * Math.tan(toRadians(loc[i] / 2.0));
      SVGToolKit.centerText(ctx, signNames[i], x, -5);
      SVGToolKit.centerText(ctx, signNames[11 - i], -x, -5);
    }
    ctx.rotate(toRadians(-180)); // flip
    for (let i = 0; i < 3; i++) {
      const loc = [15, 45, 75];
      x = astrolabe.universalLimbRadius * Math.tan(toRadians(loc[i] / 2.0));
      SVGToolKit.centerText(ctx, signNames[i + 6], x, -5);
      SVGToolKit.centerText(ctx, signNames[5 - i], -x, -5);
    }

    ctx.strokeStyle = ctx.fillStyle = '#000000';
  }

  // ==================== End Build Saphea ====================
}

/**
 * Draws the limb of the Astrolabe and labels it
 */
function drawLimbScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  let count: number;

  // show the front degree scale
  const rotationIncrement = 1.0;
  // create degree marks
  for (count = 1; count <= 360; count++) {
    ctx.beginPath();
    ctx.moveTo(astrolabe.universalLimbRadius, 0);
    ctx.lineTo(astrolabe.universalLimbRadius + 5, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-rotationIncrement));
  }
  // create 10 degree marks
  for (count = 1; count <= 36; count++) {
    ctx.beginPath();
    ctx.moveTo(astrolabe.universalLimbRadius, 0);
    ctx.lineTo(astrolabe.universalLimbRadius + 10, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-10 * rotationIncrement));
  }
  // create 5 degree marks
  ctx.rotate(toRadians(-5));
  for (count = 1; count <= 36; count++) {
    ctx.beginPath();
    ctx.moveTo(astrolabe.universalLimbRadius, 0);
    ctx.lineTo(astrolabe.universalLimbRadius + 7, 0);
    ctx.stroke();
    ctx.rotate(toRadians(-10 * rotationIncrement));
  }
  ctx.rotate(toRadians(5));
}

/**
 * Labels the limb of the Astrolabe
 */
function labelLimbScale(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  let count: number;

  // Label the degree scale
  const labelRadius = astrolabe.universalLimbRadius + 10;
  const fontSize = FONT_SIZES.medium;
  ctx.font = `${FONT_SIZES.medium}px serif`;

  //Mark degrees
  for (let i = 0; i < 4; i++) {
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleDigits(count * 10), fontSize, -count * 10, labelRadius);
    }
    ctx.rotate(toRadians(-90));
  }
}

/**
 * Draws the limb of the Astrolabe and labels it
 *
 * since   0.1
 */
function buildMaterLimb(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  // ==================== Create Mater Limb ====================
  // Draw outer circle
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.universalLimbRadius, 0, 2 * Math.PI);
  ctx.stroke();

  drawLimbScale(ctx, astrolabe);
  labelLimbScale(ctx, astrolabe);

  // ==================== End Create Mater Limb ====================
}

/**
 * Draws the front of an astrolabe
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the front of the astrolabe
 */
export function createRete(fonts: FontSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe.paperSize);

  // setup

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.4;

  // Draw the Saphea
  ctx.save();
  buildSaphea(ctx, astrolabe, true);
  ctx.restore();

  // Draw edge and diameters
  buildPlate(ctx, astrolabe);

  return ctx.toSVG();
}

export function createRegula(fonts: FontSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe.paperSize);

  // setup
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.translate(306, 542);
  ctx.lineWidth = 0.4;

  // Draw the Regula
  ctx.save();
  const regulaLength = astrolabe.universalLimbRadius;

  // ==================== Create Regula ====================

  // draw rule
  ctx.beginPath();
  ctx.moveTo(0, 20);
  ctx.lineTo(-regulaLength, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-regulaLength, 0, 20, toRadians(-180), toRadians(-270), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-(regulaLength + 20), 0);
  ctx.lineTo(regulaLength + 20, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(regulaLength, 0, 20, toRadians(-270), -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(regulaLength, 20);
  ctx.lineTo(0, 20);
  ctx.stroke();

  // draw rule pivot
  // Mark pivot
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, toRadians(-180), true);
  ctx.stroke();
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

  //mark
  ctx.beginPath();
  ctx.moveTo(-astrolabe.universalLimbRadius, 4);
  ctx.lineTo(astrolabe.universalLimbRadius, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-astrolabe.universalLimbRadius, 0);
  ctx.lineTo(-astrolabe.universalLimbRadius, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(astrolabe.universalLimbRadius, 0);
  ctx.lineTo(astrolabe.universalLimbRadius, 20);
  ctx.stroke();
  //draw ticks
  let x: number;
  for (let i = 1; i < 90; i++) {
    x = astrolabe.universalLimbRadius * Math.tan(toRadians(i / 2.0));
    if (i % 10 === 0) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-x, 0);
      ctx.lineTo(-x, 20);
      ctx.stroke();
    } else if (i % 5 === 0) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-x, 0);
      ctx.lineTo(-x, 8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-x, 0);
      ctx.lineTo(-x, 4);
      ctx.stroke();
    }
  }

  //label ticks
  for (let i = 1; i <= 9; i++) {
    x = astrolabe.universalLimbRadius * Math.tan(toRadians((i * 10) / 2.0));
    ctx.font = `${FONT_SIZES.medium}px serif`;
    SVGToolKit.rightJustifyText(ctx, astrolabe.scaleDigits(i * 10), x - 1, 10);
    if (i < 9) {
      // We will do 270 later
      SVGToolKit.rightJustifyText(ctx, astrolabe.scaleDigits(360 - i * 10), -(x + 1), 10);
    }
  }
  for (let i = 0; i <= 9; i++) {
    x = astrolabe.universalLimbRadius * Math.tan(toRadians((i * 10) / 2.0));
    ctx.font = `${FONT_SIZES.medium}px serif`;
    if (i < 9) {
      // don't need 90
      ctx.fillText(' ' + astrolabe.scaleDigits(180 - i * 10), x, 18);
    }
    if (i > 0) {
      // We only need one 0
      ctx.fillText(' ' + astrolabe.scaleDigits(180 + i * 10), -x, 18);
    }
  }

  // Draw the Brachiolus
  const sectionLength = astrolabe.universalLimbRadius / 2;
  ctx.translate(0, -150);

  //right pivot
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

  //left pivot
  ctx.beginPath();
  ctx.arc(-sectionLength, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-(sectionLength + 5), 0);
  ctx.lineTo(-(sectionLength - 5), 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-sectionLength, -5);
  ctx.lineTo(-sectionLength, 5);
  ctx.stroke();

  //outline
  ctx.beginPath();
  ctx.arc(0, 0, 15, toRadians(-270), toRadians(-90), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(-5, -15);
  ctx.lineTo(-25, -5);
  const bar = sectionLength - 50;
  ctx.lineTo(-(bar + 25), -5);
  ctx.lineTo(-(bar + 45), -15);
  ctx.lineTo(-(bar + 50), -15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-sectionLength, 0, 15, toRadians(-90), toRadians(-270), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-(bar + 50), 15);
  ctx.lineTo(-(bar + 45), 15);
  ctx.lineTo(-(bar + 25), 5);
  ctx.lineTo(-25, 5);
  ctx.lineTo(-5, 15);
  ctx.lineTo(0, 15);
  ctx.stroke();

  //second section
  ctx.translate(0, -75);

  //pivot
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

  //outline
  ctx.beginPath();
  ctx.arc(0, 0, 15, toRadians(-90), toRadians(-270), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(5, -15);
  ctx.lineTo(20, -5);
  ctx.lineTo(sectionLength - 17, -8);
  ctx.lineTo(sectionLength - 10, -3);
  ctx.lineTo(sectionLength, 0);
  ctx.lineTo(sectionLength - 10, 3);
  ctx.lineTo(sectionLength - 17, 8);
  ctx.lineTo(20, 5);
  ctx.lineTo(5, 15);
  ctx.lineTo(0, 15);
  ctx.stroke();

  return ctx.toSVG();
}

/**
 * Draws the front of an astrolabe
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the front of the astrolabe
 */
export function createPlate(fonts: FontSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe.paperSize);

  // setup

  SVGToolKit.registrationMarks(ctx, astrolabe);

  ctx.translate(306, 396);
  ctx.lineWidth = 0.4;

  if (astrolabe.showThrone) {
    ctx.save();
    if (astrolabe.shapeOption === 'octagonal') {
      SVGToolKit.buildMaterThrone2(ctx, astrolabe);
    } else {
      SVGToolKit.buildMaterThrone(ctx, astrolabe);
    }
    ctx.restore();
  }

  if (astrolabe.shapeOption === 'octagonal') {
    ctx.save();
    SVGToolKit.buildOctagon(ctx, astrolabe);
    ctx.restore();
  }

  // Build the limb
  ctx.save();
  buildMaterLimb(ctx, astrolabe);
  ctx.restore();

  // Draw the Saphea
  ctx.save();
  buildSaphea(ctx, astrolabe, false);
  ctx.restore();

  // Build the plate
  ctx.save();
  buildPlate(ctx, astrolabe);
  ctx.restore();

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
