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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/util/EPSToolKit.java
 */

import type { Astrolabe } from '../../../../Astrolabe.ts';
import { toRadians } from '../../../../math/AstroMath.ts';
import type { GraphicsContext } from './GraphicsContext.ts';

/**
 * Fills the page (8.5" x 11") with white.
 */
export function fillBackground(ctx: GraphicsContext): void {
  // Fills the page (8.5" x 11") with white.
  // Fill Background
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, 792);
  ctx.lineTo(0, 0);
  ctx.lineTo(612, 0);
  ctx.lineTo(612, 792);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
}

/**
 * Draws four registration marks to ease assembly and fills background
 */
export function registrationMarks(ctx: GraphicsContext): void {
  // ================ Draw Registration Marks =================
  // Fills the page (8.5" x 11") with white.
  fillBackground(ctx);

  // Marks the page (8.5" x 11") with corner Reg marks
  // Registration Marks
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.arc(36, 756, 5, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(30, 756);
  ctx.lineTo(50, 756);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, 762);
  ctx.lineTo(36, 742);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(576, 756, 5, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(582, 756);
  ctx.lineTo(562, 756);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(576, 762);
  ctx.lineTo(576, 742);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(576, 36, 5, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(582, 36);
  ctx.lineTo(562, 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(576, 30);
  ctx.lineTo(576, 50);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(36, 36, 5, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(30, 36);
  ctx.lineTo(50, 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, 30);
  ctx.lineTo(36, 50);
  ctx.stroke();
  //612 x 792
  // ================ End Registration Marks =================
}

/** Use the mathematical minus sign (U+2212) for negative numbers. */
export function formatNumber(value: number): string {
  return value < 0 ? '\u2212' + -value : String(value);
}

/**
 * Centers a given text string on a point
 *
 * @param textString String to be centered
 */
export function centerText(ctx: GraphicsContext, textString: string, x: number, y: number): void {
  const align = ctx.textAlign;
  ctx.textAlign = 'center';
  ctx.fillText(textString, x, y);
  ctx.textAlign = align;
}

/**
 * Right justifies given text string at a point
 *
 * @param textString String to be printed
 */
export function rightJustifyText(ctx: GraphicsContext, textString: string, x: number, y: number): void {
  const align = ctx.textAlign;
  ctx.textAlign = 'right';
  ctx.fillText(textString, x, y);
  ctx.textAlign = align;
}

// text rotation function
// x y fontsize rotation (text) outputtext
// ex: 20 300 12 80 (text1) outputtext
export function outputText(ctx: GraphicsContext, x1: number, y1: number, xfont: number, rot: number, data: string): void {
  ctx.font = `${xfont}px serif`;
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(toRadians(rot));
  ctx.fillText(data, 0, 0);
  ctx.restore();
}

/**
 * Sets up a set of PS routines to print circular text
 *
 * Postscript routine gleefully stolen and modified from the "Blue Book":
 * PostScript Language Tutorial and Cookbook, Adobe Systems Inc.
 */
const pi = 3.1415923;

function findHalfAngle(width: number, xradius: number): number {
  return (width / 2 / (2 * xradius * pi)) * 360;
}

/**
 * Calls PS routine to print circular text: outsidecircletext
 *
 * @param   textIn    	String to be printed
 * @param   pointSize   Pointsize the string was set to
 * @param   angle    	Angle the text is to be centered on
 * @param   radius    	Radius of the circle
 */
export function drawOutsideCircularText(ctx: GraphicsContext, textIn: string, pointSize: number, angle: number, radius: number): void {
  const xradius = radius + pointSize / 4;
  const chars = ctx.shape(textIn);
  const width = chars.reduce((sum, char) => sum + char.advance, 0);

  ctx.save();
  ctx.rotate(toRadians(angle - findHalfAngle(width, xradius)));

  for (const char of chars) {
    const halfangle = findHalfAngle(char.advance, xradius);
    ctx.save();
    ctx.rotate(toRadians(halfangle));
    ctx.translate(radius, 0);
    ctx.rotate(toRadians(90));
    centerText(ctx, char.text, 0, 0);
    ctx.restore();
    ctx.rotate(toRadians(2 * halfangle));
  }
  ctx.restore();
}

/**
 * Calls PS routine to print circular text: Center Above
 *
 * @param   textIn    	String to be printed
 * @param   pointSize   Pointsize the string was set to
 * @param   angle    	Angle the text is to be centered on
 * @param   radius    	Radius of the circle
 */
export function drawInsideCircularText(ctx: GraphicsContext, textIn: string, pointSize: number, angle: number, radius: number): void {
  const xradius = radius - pointSize / 3;
  const chars = ctx.shape(textIn);
  const width = chars.reduce((sum, char) => sum + char.advance, 0);

  ctx.save();
  ctx.rotate(toRadians(angle + findHalfAngle(width, xradius)));

  for (const char of chars) {
    const halfangle = findHalfAngle(char.advance, xradius);
    ctx.save();
    ctx.rotate(toRadians(-halfangle));
    ctx.translate(radius, 0);
    ctx.rotate(toRadians(-90));
    centerText(ctx, char.text, 0, 0);
    ctx.restore();
    ctx.rotate(toRadians(-2 * halfangle));
  }
  ctx.restore();
}

// call as "x y drawSmallX"
export function drawSmallX(ctx: GraphicsContext, x: number, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 1, y + 1);
  ctx.lineTo(x + 1, y - 1);
  ctx.moveTo(x - 1, y - 1);
  ctx.lineTo(x + 1, y + 1);
  ctx.stroke();
  ctx.restore();
}

// call as "x y cross"
export function cross(ctx: GraphicsContext, x: number, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 4, y - 6);
  ctx.lineTo(x + 4, y - 6);
  ctx.lineTo(x, y);
  ctx.lineTo(x + 6, y - 4);
  ctx.lineTo(x + 6, y + 4);
  ctx.lineTo(x, y);
  ctx.lineTo(x + 4, y + 6);
  ctx.lineTo(x - 4, y + 6);
  ctx.lineTo(x, y);
  ctx.lineTo(x - 6, y + 4);
  ctx.lineTo(x - 6, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// call as "x y diamond"
export function diamond(ctx: GraphicsContext, x: number, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + 6, y);
  ctx.lineTo(x, y + 6);
  ctx.lineTo(x - 6, y);
  ctx.closePath();
  ctx.moveTo(x - 3, y - 3);
  ctx.lineTo(x + 3, y + 3);
  ctx.moveTo(x + 3, y - 3);
  ctx.lineTo(x - 3, y + 3);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.arc(x, y, 2, 0, -2 * Math.PI, true);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the astrolabe throne
 *
 * since   0.1
 *
 */
export function buildMaterThrone(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  const innerRadius = (72 * myAstrolabe.plateDiameter) / 2;
  const limb = 72 * myAstrolabe.limbWidth;
  const outerRadius = innerRadius + limb;

  // ================ Draw Throne =================
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 28), 7, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 28), 38, 0, toRadians(-180), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-38, -(outerRadius - 10), 38, toRadians(-90), toRadians(-270), true);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(38, -(outerRadius - 10), 38, toRadians(90), toRadians(-90), true);
  ctx.stroke();
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(0, -(outerRadius + 25));
  ctx.lineTo(0, -(outerRadius + 31));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, -(outerRadius + 28));
  ctx.lineTo(3, -(outerRadius + 28));
  ctx.stroke();
  // ================ Draw Throne =================
}

/**
 * Draws alternatee astrolabe throne
 *
 * since   2.0
 *
 */
export function buildMaterThrone2(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  const innerRadius = (72 * myAstrolabe.plateDiameter) / 2;
  const limb = 72 * myAstrolabe.limbWidth;
  const outerRadius = innerRadius + limb;

  // ================ Draw Throne =================
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 20), 7, 0, -2 * Math.PI, true);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-60, -outerRadius);
  ctx.lineTo(-30, -(outerRadius + 40));
  ctx.lineTo(30, -(outerRadius + 40));
  ctx.lineTo(60, -outerRadius);
  ctx.stroke();

  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.moveTo(0, -(outerRadius + 17));
  ctx.lineTo(0, -(outerRadius + 23));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, -(outerRadius + 20));
  ctx.lineTo(3, -(outerRadius + 20));
  ctx.stroke();
  // ================ Draw Throne =================
}

/**
 * Draws an decorative octagonal frame around the limb
 *
 * Since 2.0
 *
 */
export function buildOctagon(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  /**
   * The equation for the vertexes of an octagon is
   * (r*cos(a), r*sin(a)) where r is the radius of the
   * inscribed circle and a is the angle of the vertex
   *
   */
  let radius = myAstrolabe.materRadius + 25;
  const degreeInterval = 45.0;
  // ==================== Create Octagon Limb ====================
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.rotate(toRadians(degreeInterval / 2.0));
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  for (let i = 1; i < 8; i++) {
    ctx.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), -radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(radius, 0);

  for (let i = 1; i < 8; i++) {
    ctx.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), -radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ctx.closePath();
  ctx.stroke();

  radius = radius - 3;

  ctx.beginPath();
  ctx.moveTo(radius, 0);

  for (let i = 1; i < 8; i++) {
    ctx.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), -radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ctx.closePath();
  ctx.stroke();
  ctx.rotate(toRadians(-degreeInterval / 2.0));

  // ==================== End Create Octagon Limb ====================
}
