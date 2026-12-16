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
import type { FontFaceSet } from '../graphics/font.ts';
import { GraphicsContext, svgPage } from '../graphics/graphics-context.ts';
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
  ctx.arc(0, 0, ctx.pinHoleRadius, 0, 2 * Math.PI);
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

const MERIDIAN_STEP = 5;
const PARALLEL_STEP = 2;
const POLAR_LIMIT = 86;

function buildSaphea(ctx: GraphicsContext, astrolabe: Astrolabe, isRete: boolean): void {
  // ==================== Build Saphea ====================
  // Set Clipping
  // The 86° parallels meet the rim at right angles, 4° from each pole.
  const radius = astrolabe.universalLimbRadius;
  const limit = toRadians(POLAR_LIMIT);
  const gap = Math.PI / 2 - limit;
  const poleY = radius / Math.sin(limit);
  const poleRadius = radius / Math.tan(limit);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius, -limit, isRete ? Math.PI + limit : limit);
  if (!isRete) {
    ctx.arc(0, poleY, poleRadius, -gap, gap - Math.PI, true);
    ctx.arc(0, 0, radius, Math.PI - limit, Math.PI + limit);
  }
  ctx.arc(0, -poleY, poleRadius, Math.PI - gap, gap, true);
  ctx.closePath();
  SVGToolKit.tracePinHole(ctx);
  ctx.clip('evenodd');

  // Draw Polar arcs
  // Equation is:
  //  x = R * tan(a/2)
  // Where x is the intersection of the arc on the x axis, R is the radius of the plate and a is the longitude
  // Use the poles and x to find the center and radius
  const northPoint = { x: 0, y: astrolabe.universalLimbRadius };
  const southPoint = { x: 0, y: -astrolabe.universalLimbRadius };
  const equatorPoint = { x: 0, y: 0 };
  let circle: ThreePointCenter;
  for (let count = 1; count * MERIDIAN_STEP < 180; count++) {
    equatorPoint.x = radius * Math.tan(toRadians((count * MERIDIAN_STEP) / 2));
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
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.clip('evenodd');

  // Draw Parallels
  // Equation is:
  //  y = R/sin a
  //  r = R/tan a
  // Where y is the y-axis position of the center, r is the radius of the circle,
  // R is the radius of the plate and a is the latitude angle

  for (let count = 1; count * PARALLEL_STEP < 90; count++) {
    const latitude = toRadians(count * PARALLEL_STEP);
    const y = radius / Math.sin(latitude);
    const r = radius / Math.tan(latitude);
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
    const y = astrolabe.universalLimbRadius / Math.sin(toRadians(30.5));
    const r = astrolabe.universalLimbRadius / Math.tan(toRadians(30.5));
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.medium}px numbers`;
    // define angles kludge
    const angles = [3.7, 8.0, 12.4, 17.2, 23.0];
    const anglesLeft = [4.4, 8.7, 13.2, 18.2, 23.9];
    ctx.translate(0, -y);
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(6), -269.5, r);
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(i + 7), -(270.0 + angles[i]), r);
    }
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(5 - i), -(270.0 - anglesLeft[i]), r);
    }
    ctx.translate(0, y);

    ctx.rotate(toRadians(-180));
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.medium}px numbers`;
    // define angles kludge
    ctx.translate(0, -y);
    SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(6), -270.5, r);
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(i + 7), -(270.0 + angles[i]), r);
    }
    for (let i = 0; i < 5; i++) {
      SVGToolKit.drawInsideCircularText(ctx, astrolabe.scaleDigits(5 - i), -(270.0 - anglesLeft[i]), r);
    }
    ctx.translate(0, y);
    ctx.rotate(toRadians(180));
  }

  // Draw tropics
  if (!isRete) {
    const y = astrolabe.universalLimbRadius / Math.sin(toRadians(23.44));
    const r = astrolabe.universalLimbRadius / Math.tan(toRadians(23.44));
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
    const signNames = Astrolabe.SIGNS.map((sign) => inscriptionText('en', 'signs', sign));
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
  ctx.font = `${FONT_SIZES.medium}px numbers`;

  //Mark degrees
  for (let i = 0; i < 4; i++) {
    for (count = 1; count <= 9; count++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleDigits(count * 10), -count * 10, labelRadius);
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
  SVGToolKit.drawLimbOutline(ctx, astrolabe);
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
export const createRete = svgPage(drawRetePage);

/** Leave the grid, the two diameters, the outer rim and the hub around the pin. */
function traceReteOpenings(ctx: GraphicsContext, radius: number): void {
  // Half-widths in points, measured from the engraved lines.
  const bar = 1.5;
  const rib = 0.625;
  const rim = radius - 2;
  const hub = ctx.pinHoleRadius + 3;
  if (hub >= rim) return;

  // The projection preserves right angles. Move each corner into its cell along the two grid tangents.
  function corner(longitude: number, latitude: number, dx: number, dy: number) {
    const lon = toRadians(longitude);
    const lat = toRadians(latitude);
    const scale = 1 / (1 + Math.cos(lat) * Math.cos(lon));
    const x = radius * scale * Math.cos(lat) * Math.sin(lon);
    const y = -radius * scale * Math.sin(lat);
    const u = scale * (Math.cos(lon) + Math.cos(lat));
    const v = -scale * Math.sin(lon) * Math.sin(lat);
    return { x: x + dx * u + dy * v, y: y + dx * v - dy * u };
  }

  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(side, 1);
    for (let lat = 0; lat < 90; lat += PARALLEL_STEP) {
      // Only the central meridian continues beyond the 86° parallel.
      const step = lat < POLAR_LIMIT ? MERIDIAN_STEP : 90;
      const next = lat + PARALLEL_STEP;
      const cosLat = Math.cos(toRadians(next));
      const bottom = lat === 0 ? bar : rib;
      for (let lon = 0; lon < 90; lon += step) {
        const left = lon === 0 ? bar : rib;
        const right = lon + step === 90 ? radius - rim : rib;
        const first = corner(lon, lat, left, bottom);
        if (Math.hypot(first.x, first.y) < hub) continue;
        // Near the pole the meridians converge. Skip cells where the bars meet.
        const width = (radius * cosLat * toRadians(step)) / (1 + cosLat * Math.cos(toRadians(lon)));
        if (lat < POLAR_LIMIT && width <= left + right) continue;

        ctx.moveTo(first.x, first.y);
        // Follow each parallel in short chords, including the longer arcs around the pole.
        const divisions = step / 2.5;
        const edge = (i: number, latitude: number, inset: number) => {
          const t = i / divisions;
          const p = corner(lon + step * t, latitude, left - t * (left + right), inset);
          ctx.lineTo(p.x, p.y);
        };
        for (let i = 1; i <= divisions; i++) edge(i, lat, bottom);
        if (next === 90) {
          ctx.lineTo(bar, -Math.sqrt(rim * rim - bar * bar));
        } else {
          for (let i = divisions; i >= 0; i--) edge(i, next, -rib);
        }
        ctx.closePath();
      }
    }

    // Below the equator each opening runs from the hub to the rim.
    const outer = Math.asin(bar / rim);
    const inner = Math.asin(bar / hub);
    ctx.moveTo(rim * Math.cos(outer), bar);
    ctx.arc(0, 0, rim, outer, Math.PI / 2 - outer);
    ctx.arc(0, 0, hub, Math.PI / 2 - inner, inner, true);
    ctx.closePath();
    ctx.restore();
  }
}

export function drawRetePage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup

  SVGToolKit.registrationMarks(ctx, astrolabe);

  SVGToolKit.placePart(ctx, astrolabe);
  ctx.lineWidth = 0.4;

  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.universalLimbRadius, 0, 2 * Math.PI);
  traceReteOpenings(ctx, astrolabe.universalLimbRadius);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  // Draw the Saphea
  ctx.save();
  buildSaphea(ctx, astrolabe, true);
  ctx.restore();

  // Draw edge and diameters
  buildPlate(ctx, astrolabe);
  ctx.restore();

  // Mark pivot
  SVGToolKit.markPivot(ctx);

  return ctx;
}

export const createRegula = svgPage(drawRegulaPage);

export function drawRegulaPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup
  SVGToolKit.registrationMarks(ctx, astrolabe);
  SVGToolKit.placePart(ctx, astrolabe, 542);
  ctx.beginPart('Regula');
  ctx.lineWidth = 0.4;

  // Draw the Regula
  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  const regulaLength = astrolabe.universalLimbRadius;

  // ==================== Create Regula ====================

  // Round both ends of the regula and leave a semicircle above the pivot for the pin hole.
  ctx.beginPath();
  ctx.moveTo(regulaLength + 20, 0);
  ctx.arc(0, 0, 15, 0, toRadians(-180), true);
  ctx.arc(-regulaLength, 0, 20, toRadians(-180), toRadians(-270), true);
  ctx.arc(regulaLength, 0, 20, toRadians(-270), -2 * Math.PI, true);
  ctx.closePath();
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';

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
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, toRadians(-180), true);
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
    ctx.font = `${FONT_SIZES.medium}px numbers`;
    SVGToolKit.rightJustifyText(ctx, astrolabe.scaleDigits(i * 10), x - 1, 10);
    if (i < 9) {
      // We will do 270 later
      SVGToolKit.rightJustifyText(ctx, astrolabe.scaleDigits(360 - i * 10), -(x + 1), 10);
    }
  }
  for (let i = 0; i <= 9; i++) {
    x = astrolabe.universalLimbRadius * Math.tan(toRadians((i * 10) / 2.0));
    ctx.font = `${FONT_SIZES.medium}px numbers`;
    if (i < 9) {
      // don't need 90
      ctx.fillText(' ' + astrolabe.scaleDigits(180 - i * 10), x, 18);
    }
    if (i > 0) {
      // We only need one 0
      ctx.fillText(' ' + astrolabe.scaleDigits(180 + i * 10), -x, 18);
    }
  }
  ctx.restore();

  // Mark pivot
  SVGToolKit.markPivot(ctx);

  // Draw the Brachiolus
  const sectionLength = astrolabe.universalLimbRadius / 2;
  ctx.translate(0, -150);
  ctx.beginPart('BrachiolusArm');
  SVGToolKit.fillAndOutline(
    ctx,
    () => {
      ctx.arc(0, 0, 15, Math.PI / 2, -Math.PI / 2, true);
      ctx.lineTo(-5, -15);
      ctx.lineTo(-25, -5);
      ctx.lineTo(25 - sectionLength, -5);
      ctx.lineTo(5 - sectionLength, -15);
      ctx.arc(-sectionLength, 0, 15, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(5 - sectionLength, 15);
      ctx.lineTo(25 - sectionLength, 5);
      ctx.lineTo(-25, 5);
      ctx.lineTo(-5, 15);
      ctx.closePath();
    },
    () => {
      SVGToolKit.tracePinHole(ctx);
      SVGToolKit.tracePinHole(ctx, -sectionLength, 0);
    },
  );

  //right pivot
  SVGToolKit.markPivot(ctx);

  //left pivot
  SVGToolKit.markHole(ctx, -sectionLength, 0);

  //second section
  ctx.translate(0, -75);
  ctx.beginPart('BrachiolusPointer');
  SVGToolKit.fillAndOutline(
    ctx,
    () => {
      ctx.arc(0, 0, 15, Math.PI / 2, -Math.PI / 2);
      ctx.lineTo(5, -15);
      ctx.lineTo(20, -5);
      ctx.lineTo(sectionLength - 17, -8);
      ctx.lineTo(sectionLength - 10, -3);
      ctx.lineTo(sectionLength, 0);
      ctx.lineTo(sectionLength - 10, 3);
      ctx.lineTo(sectionLength - 17, 8);
      ctx.lineTo(20, 5);
      ctx.lineTo(5, 15);
      ctx.closePath();
    },
    () => SVGToolKit.tracePinHole(ctx),
  );

  //pivot
  SVGToolKit.markPivot(ctx);

  return ctx;
}

/**
 * Draws the front of an astrolabe
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the front of the astrolabe
 */
export const createPlate = svgPage(drawPlatePage);

export function drawPlatePage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup

  SVGToolKit.registrationMarks(ctx, astrolabe);

  SVGToolKit.placePart(ctx, astrolabe);
  ctx.lineWidth = 0.4;

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  SVGToolKit.buildThrone(ctx, astrolabe, 'front');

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
  ctx.restore();

  // mark pivot point
  // Mark pivot
  SVGToolKit.markPivot(ctx);

  return ctx;
}
