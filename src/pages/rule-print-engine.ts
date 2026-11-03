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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RulePrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import type { InscriptionMessages } from '../inscription-messages.ts';
import { inscriptionText } from '../inscriptions.ts';
import { toRadians } from '../math/astro-math.ts';
import { Font, type FontSet } from '../graphics/font.ts';
import { GraphicsContext, PAGE_HEIGHT } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

/**
 * Writes the name of a part on the sheet below it, in the inscription language. It is not engraved on the instrument,
 * so it has none of the inscriptions' font, features or digits: it is in the page's own font, which Nimbus Roman, with
 * no features, leaves to the SVG renderer.
 */
function labelPart(
  ctx: GraphicsContext,
  fonts: FontSet,
  astrolabe: Astrolabe,
  part: InscriptionMessages['parts'],
): void {
  const face = fonts.get('Nimbus Roman')!;
  fonts.add(new Font('Nimbus Roman', face.data));
  ctx.save();
  ctx.beginPath();
  ctx.font = `${FONT_SIZES.xLarge}px Nimbus Roman`;
  ctx.lang = astrolabe.inscriptionLanguage;
  if (astrolabe.inscriptionLanguage === 'ar') ctx.direction = 'rtl';
  ctx.fillText(inscriptionText(astrolabe.inscriptionLanguage, 'parts', part), 0, 55);
  ctx.restore();
  fonts.add(face);
}

/**
 * Draws a rule or alidade arm extending length from the centre, filled white to cover what is beneath it. Its
 * edge runs along the x axis to the right when direction is 1 and to the left when it is -1. The arm lies below the
 * axis when side is 1 and above it when side is -1. The fill ends inside the pivot, clear of the hole for the pin.
 */
function buildArm(ctx: GraphicsContext, length: number, direction: 1 | -1, side: 1 | -1): void {
  ctx.beginPath();
  ctx.moveTo(0, 25 * side);
  ctx.lineTo((length - 30) * direction, 25 * side);
  ctx.lineTo(length * direction, 5 * side);
  ctx.lineTo(length * direction, 0);
  ctx.lineTo(25 * direction, 0);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, 25 * side);
  ctx.lineTo((length - 30) * direction, 25 * side);
  ctx.lineTo(length * direction, 5 * side);
  ctx.lineTo(length * direction, 0);
  ctx.lineTo(25 * direction, 0);
  ctx.lineTo(25 * direction, 5 * side);
  ctx.lineTo(length * direction, 5 * side);
  ctx.stroke();
}

/** Draws the pivot of a rule or of the alidade, filled white, but for the hole for the pin, to cover what is under it. */
function buildPivot(ctx: GraphicsContext): void {
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  ctx.stroke();
}

/**
 * Draws a single Rule
 */
function buildSingleRule(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe, showLabel: boolean): void {
  const ruleLength = astrolabe.innerLimbRadius + 8;

  // ==================== Create Single Rule ====================

  // draw right rule
  // Draw rule
  buildArm(ctx, ruleLength, 1, -1);

  // draw rule pivot
  // Mark pivot
  buildPivot(ctx);

  // Mark rule
  markRule(ctx, fonts, astrolabe);

  if (showLabel) {
    // label rule
    labelPart(ctx, fonts, astrolabe, 'single-rule');
  }

  // ==================== End Create Single Rule ====================
}

/**
 * Draws a double Rule
 */
function buildDoubleRule(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe, showLabel: boolean): void {
  const ruleLength = astrolabe.innerLimbRadius + 8;

  // ==================== Create Double Rule ====================

  // draw left rule
  buildArm(ctx, ruleLength, -1, 1);

  // draw right rule
  // Draw rule
  buildArm(ctx, ruleLength, 1, -1);

  // draw rule pivot
  // Mark pivot
  buildPivot(ctx);

  // mark rule
  markRule(ctx, fonts, astrolabe);

  if (showLabel) {
    // label rule
    labelPart(ctx, fonts, astrolabe, 'double-rule');
  }

  // ==================== End Create Double Rule ====================
}

/**
 * Marks the declination scale of a rule every degree from 22° south to 50° north, numbered every 10. As on the rules of
 * Oxford 40833 and of the Latin astrolabes, each half is numbered from the equator in the scale numerals and named
 * under its numbers, unless the declinations are signed, which they can be only in digits, with the southern ones
 * negative.
 */
function markRule(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe): void {
  // mark rule
  let r: number;
  let h: number;
  let label: boolean;
  let labelNum: number;
  const isSigned = astrolabe.hasSignedDeclinations && !astrolabe.hasAbjadScales;

  for (let i = -22; i <= 50; i++) {
    r = astrolabe.equatorRadius * Math.tan(toRadians((90 - i) / 2.0));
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
    if (label && isSigned) {
      ctx.beginPath();
      ctx.font = `${FONT_SIZES.small}px serif`;
      if (astrolabe.location.latHemisphere === 'S') {
        labelNum = -i; //invert scale if southern Hemisphere
      } else {
        labelNum = i;
      }
      ctx.fillText(' ' + astrolabe.scaleDigits(labelNum), r - 5, -10);
    } else if (label && i !== 0) {
      SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.small, Math.abs(i), (number) =>
        SVGToolKit.centerText(ctx, number, r, -10),
      );
    }
  }
  if (isSigned) return;

  // Centre each name below its numbers. The inner half corresponds to the instrument's hemisphere.
  const radius = (declination: number) => astrolabe.equatorRadius * Math.tan(toRadians((90 - declination) / 2));
  const isArabic = astrolabe.inscriptionLanguage === 'ar';
  const names = (['north', 'south'] as const).map((half) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'declinations', half),
  );
  const [inner, outer] = astrolabe.location.latHemisphere === 'S' ? [names[1], names[0]] : names;
  ctx.save();
  ctx.font = `${FONT_SIZES.small}px ${isArabic ? 'arabic' : 'serif'}`;
  ctx.lang = astrolabe.inscriptionLanguage;
  if (isArabic) ctx.direction = 'rtl';
  SVGToolKit.centerText(ctx, inner, (radius(0) + radius(50)) / 2, -19);
  SVGToolKit.centerText(ctx, outer, (radius(0) + radius(-22)) / 2, -19);
  ctx.restore();
}

/**
 * Draws the alidade
 *
 * @param counterChange Is the alidade counter-changed?
 */
function buildAlidade(
  ctx: GraphicsContext,
  fonts: FontSet,
  astrolabe: Astrolabe,
  counterChange: boolean,
  showLabel: boolean,
): void {
  const ruleLength = astrolabe.materRadius - 5;

  // ==================== Create Alidade ====================

  // draw left Alidade
  buildArm(ctx, ruleLength, -1, 1);

  if (counterChange) {
    // draw right Alidade arm counterchanged
    // Draw rule
    buildArm(ctx, ruleLength, 1, -1);
  } else {
    // do not counterchange the Alidade
    // Draw rule
    buildArm(ctx, ruleLength, 1, 1);
  }

  // draw Alidade pivot
  // Mark pivot
  buildPivot(ctx);

  // Equation of time scale
  if (astrolabe.showEquationOfTime) {
    const outerlimit = astrolabe.backInnerRadius - 13;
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
          ctx.fillText(' ' + astrolabe.scaleDigits(i), r - 5, -10);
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
          ctx.fillText(' ' + astrolabe.scaleDigits(i), r - 5, 10);
        }
      }
    }
  }

  // reference scale for Sine Quadrant and unequal hours
  if (astrolabe.topLeft !== 'blank') {
    // mark the left arm with an arbitrary scale for reference
    const radius = astrolabe.backInnerRadius;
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

      if (label && !astrolabe.hasAbjadScales) {
        ctx.beginPath();
        ctx.font = `${FONT_SIZES.small}px serif`;
        ctx.fillText(' ' + astrolabe.scaleDigits(i), -(r + 5), 15);
      } else if (label && i > 0) {
        // Start at one in abjad, as on Oxford 37148.
        SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.small, i, (number) =>
          SVGToolKit.centerText(ctx, number, -r, 15),
        );
      }
    }
  }

  if (showLabel) {
    // label on the sheet
    labelPart(ctx, fonts, astrolabe, 'alidade');
  }

  // ==================== End Create Alidade ====================
}

/** Centre each row horizontally at its assigned height. */
function buildSheet(
  fonts: FontSet,
  astrolabe: Astrolabe,
  rows: [y: number, draw: (ctx: GraphicsContext) => void][],
): string {
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.registrationMarks(ctx, astrolabe);

  // setup
  ctx.lineWidth = 0.1;
  for (const [y, draw] of rows) {
    ctx.save();
    ctx.translate(306, y);
    ctx.save();
    SVGToolKit.clipPinHole(ctx);
    draw(ctx);
    ctx.restore();
    SVGToolKit.markPivot(ctx);
    ctx.restore();
  }

  return ctx.toSVG();
}

/** Returns the rows of a sheet of ten, 72 points apart from the top, each drawn with the given function. */
function tenRows(draw: (ctx: GraphicsContext) => void): [y: number, draw: (ctx: GraphicsContext) => void][] {
  return Array.from({ length: 10 }, (_, i) => [PAGE_HEIGHT - (i + 1) * 72, draw]);
}

function buildRule(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe, showLabel: boolean): void {
  if (astrolabe.hasSingleRule) buildSingleRule(ctx, fonts, astrolabe, showLabel);
  else buildDoubleRule(ctx, fonts, astrolabe, showLabel);
}

/**
 * Draws the alidade and the rule
 *
 * @param astrolabe the astrolabe object
 * @param showLabel is the sheet labeled
 * @returns SVG for the rule and alidade
 */
export function createCombinedSheet(fonts: FontSet, astrolabe: Astrolabe, showLabel: boolean): string {
  return buildSheet(fonts, astrolabe, [
    [296, (ctx) => buildAlidade(ctx, fonts, astrolabe, astrolabe.counterChanged, showLabel)],
    [496, (ctx) => buildRule(ctx, fonts, astrolabe, showLabel)],
  ]);
}

/** Front view of the rule aligned with the pivot. */
export function createRule(fonts: FontSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [[396, (ctx) => buildRule(ctx, fonts, astrolabe, false)]]);
}

/** Back view of the alidade aligned with the pivot. */
export function createAlidade(fonts: FontSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [
    [396, (ctx) => buildAlidade(ctx, fonts, astrolabe, astrolabe.counterChanged, false)],
  ]);
}

/**
 * Draws a sheet of ten alidades
 *
 * @param astrolabe the astrolabe object
 * @param counterChange flag indicating whether or not to counterchange
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildAlidadeSheet(fonts: FontSet, astrolabe: Astrolabe, counterChange: boolean): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildAlidade(ctx, fonts, astrolabe, counterChange, false)),
  );
}

/**
 * Draws a sheet of 10 rules
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildRulesSheet(fonts: FontSet, astrolabe: Astrolabe): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildRule(ctx, fonts, astrolabe, false)),
  );
}
