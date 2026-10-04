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
import type { PostScript } from './PostScript.ts';

/**
 * Fills the page (8.5" x 11") with white.
 */
export function fillBackground(ps: PostScript): void {
  // Fills the page (8.5" x 11") with white.
  // Fill Background
  ps.setGray(1);
  ps.newPath();
  ps.moveTo(0, 0);
  ps.lineTo(0, 792);
  ps.lineTo(612, 792);
  ps.lineTo(612, 0);
  ps.lineTo(0, 0);
  ps.fill();
  ps.setGray(0);
}

/**
 * Draws four registration marks to ease assembly and fills background
 */
export function registrationMarks(ps: PostScript): void {
  // ================ Draw Registration Marks =================
  // Fills the page (8.5" x 11") with white.
  fillBackground(ps);

  // Marks the page (8.5" x 11") with corner Reg marks
  // Registration Marks
  ps.setLineWidth(0.1);
  ps.arc(36, 36, 5, 0, 360);
  ps.stroke();
  ps.moveTo(30, 36);
  ps.lineTo(50, 36);
  ps.stroke();
  ps.moveTo(36, 30);
  ps.lineTo(36, 50);
  ps.stroke();
  ps.arc(576, 36, 5, 0, 360);
  ps.stroke();
  ps.moveTo(582, 36);
  ps.lineTo(562, 36);
  ps.stroke();
  ps.moveTo(576, 30);
  ps.lineTo(576, 50);
  ps.stroke();
  ps.arc(576, 756, 5, 0, 360);
  ps.stroke();
  ps.moveTo(582, 756);
  ps.lineTo(562, 756);
  ps.stroke();
  ps.moveTo(576, 762);
  ps.lineTo(576, 742);
  ps.stroke();
  ps.arc(36, 756, 5, 0, 360);
  ps.stroke();
  ps.moveTo(30, 756);
  ps.lineTo(50, 756);
  ps.stroke();
  ps.moveTo(36, 762);
  ps.lineTo(36, 742);
  ps.stroke();
  //612 x 792
  // ================ End Registration Marks =================
}

/**
 * Centers a given text string at the current point
 *
 * @param textString String to be centered
 */
export function centerText(ps: PostScript, textString: string): void {
  ps.show(textString, 'middle');
}

/**
 * Right justifies given text string at the current point
 *
 * @param textString String to be printed
 */
export function rightJustifyText(ps: PostScript, textString: string): void {
  ps.show(textString, 'end');
}

// text rotation function
// x y fontsize rotation (text) outputtext
// ex: 20 300 12 80 (text1) outputtext
export function outputText(ps: PostScript, x1: number, y1: number, xfont: number, rot: number, data: string): void {
  ps.setFont(xfont, 'StandardEncoding');
  ps.moveTo(x1, y1);
  ps.rotate(rot);
  ps.show(data);
  ps.rotate(-rot);
}

/**
 * A set of PS routines to print circular text
 *
 * Postscript routine gleefully stolen and modified from the "Blue Book":
 * PostScript Language Tutorial and Cookbook, Adobe Systems Inc.
 */
const pi = 3.1415923;

function findHalfAngle(width: number, xradius: number): number {
  return (width / 2 / (2 * xradius * pi)) * 360;
}

/**
 * Prints circular text: outsidecircletext
 *
 * @param   textIn    	String to be printed
 * @param   pointSize   Pointsize the string was set to
 * @param   angle    	Angle the text is to be centered on
 * @param   radius    	Radius of the circle
 */
export function drawOutsideCircularText(ps: PostScript, textIn: string, pointSize: number, angle: number, radius: number): void {
  const xradius = radius + pointSize / 4;
  const chars = ps.shape(textIn);
  const width = chars.reduce((sum, char) => sum + char.advance, 0);

  ps.gSave();
  ps.rotate(angle + findHalfAngle(width, xradius));

  for (const char of chars) {
    const halfangle = findHalfAngle(char.advance, xradius);
    ps.gSave();
    ps.rotate(-halfangle);
    ps.translate(radius, 0);
    ps.rotate(-90);
    ps.moveTo(0, 0);
    centerText(ps, char.text);
    ps.gRestore();
    ps.rotate(-2 * halfangle);
  }
  ps.gRestore();
}

/**
 * Prints circular text: Center Above
 *
 * @param   textIn    	String to be printed
 * @param   pointSize   Pointsize the string was set to
 * @param   angle    	Angle the text is to be centered on
 * @param   radius    	Radius of the circle
 */
export function drawInsideCircularText(ps: PostScript, textIn: string, pointSize: number, angle: number, radius: number): void {
  const xradius = radius - pointSize / 3;
  const chars = ps.shape(textIn);
  const width = chars.reduce((sum, char) => sum + char.advance, 0);

  ps.gSave();
  ps.rotate(angle - findHalfAngle(width, xradius));

  for (const char of chars) {
    const halfangle = findHalfAngle(char.advance, xradius);
    ps.gSave();
    ps.rotate(halfangle);
    ps.translate(radius, 0);
    ps.rotate(90);
    ps.moveTo(0, 0);
    centerText(ps, char.text);
    ps.gRestore();
    ps.rotate(2 * halfangle);
  }
  ps.gRestore();
}

// call as "x y drawX"
export function drawX(ps: PostScript, x: number, y: number): void {
  ps.gSave();
  ps.newPath();
  ps.moveTo(x, y);
  ps.rMoveTo(-1.5, -1.5);
  ps.rLineTo(3, 3);
  ps.rMoveTo(-3, 0);
  ps.rLineTo(3, -3);
  ps.stroke();
  ps.gRestore();
}

// call as "x y drawSmallX"
export function drawSmallX(ps: PostScript, x: number, y: number): void {
  ps.gSave();
  ps.newPath();
  ps.moveTo(x, y);
  ps.rMoveTo(-1, -1);
  ps.rLineTo(2, 2);
  ps.rMoveTo(-2, 0);
  ps.rLineTo(2, -2);
  ps.stroke();
  ps.gRestore();
}

// call as "x y cross"
export function cross(ps: PostScript, x: number, y: number): void {
  ps.gSave();
  ps.newPath();
  ps.moveTo(x, y);
  ps.rLineTo(-4, 6);
  ps.rLineTo(8, 0);
  ps.rLineTo(-4, -6);
  ps.rLineTo(6, 4);
  ps.rLineTo(0, -8);
  ps.rLineTo(-6, 4);
  ps.rLineTo(4, -6);
  ps.rLineTo(-8, 0);
  ps.rLineTo(4, 6);
  ps.rLineTo(-6, -4);
  ps.rLineTo(0, 8);
  ps.rLineTo(+6, -4);
  ps.fill();
  ps.gRestore();
}

// call as "x y diamond"
export function diamond(ps: PostScript, x: number, y: number): void {
  ps.gSave();
  ps.newPath();
  ps.moveTo(x, y);
  ps.rMoveTo(0, 6);
  ps.rLineTo(6, -6);
  ps.rLineTo(-6, -6);
  ps.rLineTo(-6, 6);
  ps.rLineTo(6, 6);
  ps.rMoveTo(-3, -3);
  ps.rLineTo(6, -6);
  ps.rMoveTo(0, 6);
  ps.rLineTo(-6, -6);
  ps.stroke();
  ps.gRestore();
  ps.gSave();
  ps.newPath();
  ps.setGray(1);
  ps.arc(x, y, 2, 0, 360);
  ps.fill();
  ps.setGray(0);
  ps.arc(x, y, 2, 0, 360);
  ps.stroke();
  ps.gRestore();
}

/**
 * Draws the astrolabe throne
 *
 * since   0.1
 *
 */
export function buildMaterThrone(ps: PostScript, myAstrolabe: Astrolabe): void {
  const innerRadius = (72 * myAstrolabe.plateDiameter) / 2;
  const limb = 72 * myAstrolabe.limbWidth;
  const outerRadius = innerRadius + limb;

  // ================ Draw Throne =================
  ps.arc(0, outerRadius + 28, 7, 0, 360);
  ps.stroke();
  ps.arc(0, outerRadius + 28, 38, 0, 180);
  ps.stroke();
  ps.arc(-38, outerRadius - 10, 38, 90, 270);
  ps.stroke();
  ps.arc(38, outerRadius - 10, 38, -90, 90);
  ps.stroke();
  ps.setLineWidth(0.1);
  ps.moveTo(0, outerRadius + 25);
  ps.lineTo(0, outerRadius + 31);
  ps.stroke();
  ps.moveTo(-3, outerRadius + 28);
  ps.lineTo(3, outerRadius + 28);
  ps.stroke();
  // ================ Draw Throne =================
}

/**
 * Draws alternatee astrolabe throne
 *
 * since   2.0
 *
 */
export function buildMaterThrone2(ps: PostScript, myAstrolabe: Astrolabe): void {
  const innerRadius = (72 * myAstrolabe.plateDiameter) / 2;
  const limb = 72 * myAstrolabe.limbWidth;
  const outerRadius = innerRadius + limb;

  // ================ Draw Throne =================
  ps.arc(0, outerRadius + 20, 7, 0, 360);
  ps.stroke();
  ps.moveTo(-60, outerRadius);
  ps.lineTo(-30, outerRadius + 40);
  ps.lineTo(30, outerRadius + 40);
  ps.lineTo(60, outerRadius);
  ps.stroke();

  ps.setLineWidth(0.1);
  ps.moveTo(0, outerRadius + 17);
  ps.lineTo(0, outerRadius + 23);
  ps.stroke();
  ps.moveTo(-3, outerRadius + 20);
  ps.lineTo(3, outerRadius + 20);
  ps.stroke();
  // ================ Draw Throne =================
}

/**
 * Draws an decorative octagonal frame around the limb
 *
 * Since 2.0
 *
 */
export function buildOctagon(ps: PostScript, myAstrolabe: Astrolabe): void {
  /**
   * The equation for the vertexes of an octagon is
   * (r*cos(a), r*sin(a)) where r is the radius of the
   * inscribed circle and a is the angle of the vertex
   *
   */
  let radius = myAstrolabe.materRadius + 25;
  const degreeInterval = 45.0;
  // ==================== Create Octagon Limb ====================
  ps.setGray(1);
  ps.rotate(-degreeInterval / 2.0);
  ps.newPath();
  ps.moveTo(radius, 0);
  for (let i = 1; i <= 8; i++) {
    ps.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ps.fill();
  ps.setGray(0);
  ps.newPath();
  ps.moveTo(radius, 0);

  for (let i = 1; i <= 8; i++) {
    ps.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ps.stroke();

  radius = radius - 3;

  ps.newPath();
  ps.moveTo(radius, 0);

  for (let i = 1; i <= 8; i++) {
    ps.lineTo(radius * Math.cos(toRadians(degreeInterval * i)), radius * Math.sin(toRadians(degreeInterval * i)));
  }
  ps.stroke();
  ps.rotate(degreeInterval / 2.0);

  // ==================== End Create Octagon Limb ====================
}
