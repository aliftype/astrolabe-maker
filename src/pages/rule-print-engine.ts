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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RulePrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { toRadians } from '../math/astro-math.ts';
import type { FontSet } from '../graphics/font.ts';
import { GraphicsContext, PAGE_HEIGHT } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/**
 * Draws a single Rule
 *
 * @param scale Is the scale wanted?
 */
function buildSingleRule(ctx: GraphicsContext, myAstrolabe: Astrolabe, scale: boolean, showLabel: boolean): void {
  const ruleLength = myAstrolabe.innerLimbRadius + 8;

  // ==================== Create Single Rule ====================

  // draw right rule
  // Draw rule
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(ruleLength - 30, -25);
  ctx.lineTo(ruleLength, -5);
  ctx.lineTo(ruleLength, 0);
  ctx.lineTo(25, 0);
  ctx.lineTo(25, -5);
  ctx.lineTo(ruleLength, -5);
  ctx.stroke();

  // draw rule pivot
  // Mark pivot
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  ctx.stroke();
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

  if (scale) {
    // Mark rule
    markRule(ctx, myAstrolabe);
  }

  if (showLabel) {
    // label rule
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.xLarge}px serif`;
    ctx.fillText('Single Rule', 0, 55);
  }

  // ==================== End Create Single Rule ====================
}

/**
 * Draws a double Rule
 *
 * @param scale Is the scale wanted?
 */
function buildDoubleRule(ctx: GraphicsContext, myAstrolabe: Astrolabe, scale: boolean, showLabel: boolean): void {
  const ruleLength = myAstrolabe.innerLimbRadius + 8;

  // ==================== Create Double Rule ====================

  // draw left rule
  ctx.beginPath();
  ctx.moveTo(0, 25);
  ctx.lineTo(-(ruleLength - 30), 25);
  ctx.lineTo(-ruleLength, 5);
  ctx.lineTo(-ruleLength, 0);
  ctx.lineTo(-25, 0);
  ctx.lineTo(-25, 5);
  ctx.lineTo(-ruleLength, 5);
  ctx.stroke();

  // draw right rule
  // Draw rule
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(ruleLength - 30, -25);
  ctx.lineTo(ruleLength, -5);
  ctx.lineTo(ruleLength, 0);
  ctx.lineTo(25, 0);
  ctx.lineTo(25, -5);
  ctx.lineTo(ruleLength, -5);
  ctx.stroke();

  // draw rule pivot
  // Mark pivot
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  ctx.stroke();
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

  if (scale) {
    // mark rule
    markRule(ctx, myAstrolabe);
  }

  if (showLabel) {
    // label rule
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.xLarge}px serif`;
    ctx.fillText('Double Rule', 0, 55);
  }

  // ==================== End Create Double Rule ====================
}

function markRule(ctx: GraphicsContext, myAstrolabe: Astrolabe): void {
  // mark rule
  let r: number;
  let h: number;
  let label: boolean;
  let labelNum: number;

  for (let i = -22; i <= 50; i++) {
    r = myAstrolabe.equatorRadius * Math.tan(toRadians((90 - i) / 2.0));
    if (i === 0 || i % 10 === 0) {
      h = 10;
      label = true;
    } else {
      h = 5;
      label = false;
    }
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(r, -h);
    ctx.stroke();
    if (label) {
      ctx.beginPath();
      ctx.font = `${FONT_SIZES.small}px serif`;
      if (myAstrolabe.location.latHemisphere === 'S') {
        labelNum = -i; //invert scale if southern Hemisphere
      } else {
        labelNum = i;
      }
      ctx.fillText(' ' + myAstrolabe.scaleDigits(labelNum), r - 5, -10);
    }
  }
}

/**
 * Draws the alidade
 *
 * @param counterChange Is the alidade counter-changed?
 */
function buildAlidade(ctx: GraphicsContext, myAstrolabe: Astrolabe, counterChange: boolean, showLabel: boolean): void {
  const ruleLength = myAstrolabe.materRadius - 5;

  // ==================== Create Alidade ====================

  // draw left Alidade
  ctx.beginPath();
  ctx.moveTo(0, 25);
  ctx.lineTo(-(ruleLength - 30), 25);
  ctx.lineTo(-ruleLength, 5);
  ctx.lineTo(-ruleLength, 0);
  ctx.lineTo(-25, 0);
  ctx.lineTo(-25, 5);
  ctx.lineTo(-ruleLength, 5);
  ctx.stroke();

  if (counterChange) {
    // draw right Alidade arm counterchanged
    // Draw rule
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(ruleLength - 30, -25);
    ctx.lineTo(ruleLength, -5);
    ctx.lineTo(ruleLength, 0);
    ctx.lineTo(25, 0);
    ctx.lineTo(25, -5);
    ctx.lineTo(ruleLength, -5);
    ctx.stroke();
  } else {
    // do not counterchange the Alidade
    // Draw rule
    ctx.beginPath();
    ctx.moveTo(0, 25);
    ctx.lineTo(ruleLength - 30, 25);
    ctx.lineTo(ruleLength, 5);
    ctx.lineTo(ruleLength, 0);
    ctx.lineTo(25, 0);
    ctx.lineTo(25, 5);
    ctx.lineTo(ruleLength, 5);
    ctx.stroke();
  }

  // draw Alidade pivot
  // Mark pivot
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  ctx.stroke();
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

  // Equation of time scale
  if (myAstrolabe.showEquationOfTime) {
    const outerlimit = myAstrolabe.backInnerRadius - 13;
    const innerLimit = outerlimit / 4.0;
    let h: number;
    let label: boolean;
    const scaling = (outerlimit - innerLimit) / 34.0;
    for (let i = -17; i < 17; i++) {
      if (i === 0 || i % 10 === 0) {
        h = 10;
        label = true;
      } else if (i % 5 === 0) {
        h = 7;
        label = true;
      } else {
        h = 5;
        label = false;
      }
      const r = (outerlimit + innerLimit) / 2.0 - i * scaling;
      if (counterChange) {
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(r, -h);
        ctx.stroke();

        if (label) {
          //todo, southern herishere?
          ctx.beginPath();
          ctx.font = `${FONT_SIZES.small}px serif`;
          ctx.fillText(' ' + myAstrolabe.scaleDigits(i), r - 5, -10);
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(r, h);
        ctx.stroke();

        if (label) {
          //todo, southern herishere?
          ctx.beginPath();
          ctx.font = `${FONT_SIZES.small}px serif`;
          ctx.fillText(' ' + myAstrolabe.scaleDigits(i), r - 5, 10);
        }
      }
    }
  }

  // reference scale for Sine Quadrant and unequal hours
  if (myAstrolabe.topLeft !== 'blank') {
    // mark the left arm with an arbitrary scale for reference
    const radius = myAstrolabe.backInnerRadius;
    const pivotRadius = 25;
    const scaleLength = radius - pivotRadius;
    const step = scaleLength / 60.0; // 60 divisions

    let h: number;
    let label: boolean;

    for (let i = 0; i < 61; i++) {
      if (i === 0 || i % 5 === 0) {
        h = 10;
        label = true;
      } else {
        h = 5;
        label = false;
      }
      const r = pivotRadius + step * i;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r, h);
      ctx.stroke();

      if (label) {
        ctx.beginPath();
        ctx.font = `${FONT_SIZES.small}px serif`;
        ctx.fillText(' ' + myAstrolabe.scaleDigits(i), -(r + 5), 15);
      }
    }
  }

  if (showLabel) {
    // label on the sheet
    ctx.beginPath();
    ctx.font = `${FONT_SIZES.xLarge}px serif`;
    ctx.fillText('Alidade', 0, 55);
  }

  // ==================== End Create Alidade ====================
}

/** Returns a sheet's SVG, drawing each row from the sheet's horizontal centre at that row's height. */
function buildSheet(
  fonts: FontSet,
  astrolabe: Astrolabe,
  rows: [y: number, draw: (ctx: GraphicsContext) => void][],
): string {
  const ctx = new GraphicsContext(fonts);
  SVGToolKit.registrationMarks(ctx, astrolabe);

  // setup
  ctx.lineWidth = 0.1;
  for (const [y, draw] of rows) {
    ctx.save();
    ctx.translate(306, y);
    draw(ctx);
    ctx.restore();
  }

  return ctx.toSVG();
}

/** Returns the rows of a sheet of ten, 72 points apart from the top, each drawn with the given function. */
function tenRows(draw: (ctx: GraphicsContext) => void): [y: number, draw: (ctx: GraphicsContext) => void][] {
  return Array.from({ length: 10 }, (_, i) => [PAGE_HEIGHT - (i + 1) * 72, draw]);
}

/**
 * Draws the alidade and rules
 *
 * @param myAstrolabe the astrolabe object
 * @param showLabel is the sheet labeled
 * @returns returns the svg code for drawing the rules and pointers
 */
export function createCombinedSheet(fonts: FontSet, myAstrolabe: Astrolabe, showLabel: boolean): string {
  return buildSheet(fonts, myAstrolabe, [
    [682, (ctx) => buildSingleRule(ctx, myAstrolabe, true, false)],
    [572, (ctx) => buildSingleRule(ctx, myAstrolabe, false, showLabel)],
    [462, (ctx) => buildDoubleRule(ctx, myAstrolabe, true, false)],
    [352, (ctx) => buildDoubleRule(ctx, myAstrolabe, false, showLabel)],
    [242, (ctx) => buildAlidade(ctx, myAstrolabe, true, false)],
    [132, (ctx) => buildAlidade(ctx, myAstrolabe, false, showLabel)],
  ]);
}

/**
 * Draws a sheet of ten alidades
 *
 * @param myAstrolabe the astrolabe object
 * @param counterChange flag indicating whether or not to counterchange
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildAlidadeSheet(fonts: FontSet, myAstrolabe: Astrolabe, counterChange: boolean): string {
  return buildSheet(
    fonts,
    myAstrolabe,
    tenRows((ctx) => buildAlidade(ctx, myAstrolabe, counterChange, false)),
  );
}

/**
 * Draws a sheet of 10 rules
 *
 * @param myAstrolabe the astrolabe object
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildRulesSheet(fonts: FontSet, myAstrolabe: Astrolabe): string {
  return buildSheet(
    fonts,
    myAstrolabe,
    tenRows((ctx) => buildDoubleRule(ctx, myAstrolabe, true, false)),
  );
}
