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
import { inscriptionText } from '../inscriptions.ts';
import { toRadians } from '../math/astro-math.ts';
import type { FontFaceSet } from '../graphics/font.ts';
import { GraphicsContext, MM, PAGE_HEIGHT } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';

export const ALIDADE_THICKNESS = 2 * MM;
/** Match the sight thickness to the plates. */
export const SIGHT_THICKNESS = 1.5 * MM;
/**
 * The sight hole has a diameter of 2 mm, the only measured size: a Spanish alidade in King, In Synchrony with the
 * Heavens 2, p. 858. The treatises call it narrow, «ضيقة», and small, «صغير», without giving a size.
 */
const SIGHT_HOLE_RADIUS = MM;
/** The tab width and slot length are 30% of the arm width (Oxford 50934). */
const SIGHT_TAB_WIDTH = 7.5;

/** Sight dimensions and positions in points. */
interface Sight {
  /** Side length of the square sight. */
  size: number;
  /** Distance from the pivot. */
  distance: number;
  /** Offset of the sight centre from the fiducial line. */
  middle: number;
  /** Tab offset from the sight centre. */
  tab: number;
}

function alidadeLength(astrolabe: Astrolabe): number {
  return astrolabe.materRadius - 5;
}

/**
 * On a counter-changed alidade, centre sights twice the arm width at 87.5% of the fiducial line (Oxford 47632 and
 * 55331). Place the tab over the arm (Oxford 50934). On straight alidades, use the arm width at 73% of the arm length
 * and centre the tab as in al-Ashraf's drawing. Leave 8 points beyond the scale.
 */
export function sightOf(astrolabe: Astrolabe, counterChange: boolean): Sight {
  const [size, fraction, middle, tab] = counterChange ? [50, 0.875, 0, 9] : [25, 0.73, 12.5, 0];
  const distance = Math.max(fraction * alidadeLength(astrolabe), astrolabe.backInnerRadius + 8);
  return { size, distance, middle, tab };
}

function traceRectangle(ctx: GraphicsContext, x0: number, y0: number, x1: number, y1: number): void {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
}

function traceSightSlot(ctx: GraphicsContext, sight: Sight, direction: 1 | -1, side: 1 | -1): void {
  const [near, far] = [sight.distance - SIGHT_THICKNESS / 2, sight.distance + SIGHT_THICKNESS / 2];
  const centre = sight.middle + sight.tab;
  const [inner, outer] = [centre - SIGHT_TAB_WIDTH / 2, centre + SIGHT_TAB_WIDTH / 2];
  traceRectangle(ctx, near * direction, inner * side, far * direction, outer * side);
}

/**
 * Draw the arm to the right for direction 1 and left for −1. Side 1 puts it below the axis and −1 above. Keep the
 * pivot hole clear and cut a sight slot on alidade arms.
 */
function buildArm(ctx: GraphicsContext, length: number, direction: 1 | -1, side: 1 | -1, sight?: Sight): void {
  ctx.beginPath();
  ctx.moveTo(0, 25 * side);
  ctx.lineTo((length - 30) * direction, 25 * side);
  ctx.lineTo(length * direction, 5 * side);
  ctx.lineTo(length * direction, 0);
  ctx.lineTo(25 * direction, 0);
  ctx.closePath();
  if (sight) traceSightSlot(ctx, sight, direction, side);
  ctx.fillStyle = '#ffffff';
  ctx.fill(sight ? 'evenodd' : 'nonzero');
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
  if (sight) {
    ctx.beginPath();
    traceSightSlot(ctx, sight, direction, side);
    ctx.stroke();
  }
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
 * Draws a sight as it is cut, a square around a point with a tab on its foot as long as the alidade is thick, filled
 * white but for the hole at its centre.
 */
function drawSight(ctx: GraphicsContext, x: number, y: number, { size, tab }: Sight): void {
  const half = size / 2;
  const [tabLeft, tabRight] = [x + tab - SIGHT_TAB_WIDTH / 2, x + tab + SIGHT_TAB_WIDTH / 2];
  const traceOutline = () => {
    ctx.moveTo(x - half, y - half);
    ctx.lineTo(x + half, y - half);
    ctx.lineTo(x + half, y + half);
    ctx.lineTo(tabRight, y + half);
    ctx.lineTo(tabRight, y + half + ALIDADE_THICKNESS);
    ctx.lineTo(tabLeft, y + half + ALIDADE_THICKNESS);
    ctx.lineTo(tabLeft, y + half);
    ctx.lineTo(x - half, y + half);
    ctx.closePath();
  };
  ctx.beginPath();
  traceOutline();
  SVGToolKit.traceHole(ctx, x, y, SIGHT_HOLE_RADIUS);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  traceOutline();
  ctx.stroke();
  SVGToolKit.markHole(ctx, x, y, SIGHT_HOLE_RADIUS);
}

/** Draws an alidade's two sights side by side, as they are cut. */
function buildSights(ctx: GraphicsContext, astrolabe: Astrolabe, counterChange: boolean): void {
  const sight = sightOf(astrolabe, counterChange);
  for (const direction of [-1, 1]) drawSight(ctx, direction * (sight.size / 2 + 10), 0, sight);
}

/**
 * Draws a single Rule
 */
function buildSingleRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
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

  // ==================== End Create Single Rule ====================
}

/**
 * Draws a double Rule
 */
function buildDoubleRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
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

  // ==================== End Create Double Rule ====================
}

/**
 * Marks the declination scale of a rule every degree from 22° south to 50° north, numbered every 10. As on the rules of
 * Oxford 40833 and of the Latin astrolabes, each half is numbered from the equator in the scale numerals and named
 * under its numbers, unless the declinations are signed, which they can be only in digits, with the southern ones
 * negative.
 */
function markRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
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
  const isArabic = astrolabe.hasArabicScript;
  const names = (['north', 'south'] as const).map((half) =>
    inscriptionText(astrolabe.inscriptionLanguage, 'declinations', half),
  );
  const [inner, outer] = astrolabe.location.latHemisphere === 'S' ? [names[1], names[0]] : names;
  ctx.save();
  ctx.font = `${FONT_SIZES.small}px serif`;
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
function buildAlidade(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, counterChange: boolean): void {
  const ruleLength = alidadeLength(astrolabe);
  const sight = sightOf(astrolabe, counterChange);

  // ==================== Create Alidade ====================

  // draw left Alidade
  buildArm(ctx, ruleLength, -1, 1, sight);

  if (counterChange) {
    // draw right Alidade arm counterchanged
    // Draw rule
    buildArm(ctx, ruleLength, 1, -1, sight);
  } else {
    // do not counterchange the Alidade
    // Draw rule
    buildArm(ctx, ruleLength, 1, 1, sight);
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

  // ==================== End Create Alidade ====================
}

/** A row of a sheet: its height, drawing function, and whether the drawing has a pivot at the row's origin. */
type SheetRow = [y: number, draw: (ctx: GraphicsContext) => void, hasPivot?: boolean];

/** Returns a sheet's SVG, drawing each row from the sheet's horizontal centre at that row's height. */
function buildSheet(fonts: FontFaceSet, astrolabe: Astrolabe, rows: SheetRow[]): string {
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.registrationMarks(ctx, astrolabe);

  // setup
  ctx.lineWidth = 0.1;
  for (const [y, draw, hasPivot = true] of rows) {
    ctx.save();
    ctx.translate(306, y);
    ctx.save();
    if (hasPivot) SVGToolKit.clipPinHole(ctx);
    draw(ctx);
    ctx.restore();
    if (hasPivot) SVGToolKit.markPivot(ctx);
    ctx.restore();
  }

  return ctx.toSVG();
}

/** Returns the rows of a sheet of ten, 72 points apart from the top, each drawn with the given function. */
function tenRows(draw: (ctx: GraphicsContext) => void, hasPivot = true): SheetRow[] {
  return Array.from({ length: 10 }, (_, i) => [PAGE_HEIGHT - (i + 1) * 72, draw, hasPivot]);
}

function buildRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  if (astrolabe.hasSingleRule) buildSingleRule(ctx, fonts, astrolabe);
  else buildDoubleRule(ctx, fonts, astrolabe);
}

/**
 * Draws the alidade and the rule
 *
 * @param astrolabe the astrolabe object
 * @returns SVG for the rule and alidade
 */
export function createCombinedSheet(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [
    [296, (ctx) => buildAlidade(ctx, fonts, astrolabe, astrolabe.counterChanged)],
    [368, (ctx) => buildSights(ctx, astrolabe, astrolabe.counterChanged), false],
    [496, (ctx) => buildRule(ctx, fonts, astrolabe)],
  ]);
}

/** Front view of the rule aligned with the pivot. */
export function createRule(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [[396, (ctx) => buildRule(ctx, fonts, astrolabe)]]);
}

/** Back view of the alidade aligned with the pivot. */
export function createAlidade(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [[396, (ctx) => buildAlidade(ctx, fonts, astrolabe, astrolabe.counterChanged)]]);
}

/** Seen from above, each sight spans its arm and shows only its thickness. */
function buildStandingSights(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const { size, distance, middle } = sightOf(astrolabe, astrolabe.counterChanged);
  for (const x of [-distance, distance]) {
    const traceStrip = () =>
      traceRectangle(ctx, x - SIGHT_THICKNESS / 2, middle - size / 2, x + SIGHT_THICKNESS / 2, middle + size / 2);
    ctx.beginPath();
    traceStrip();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    traceStrip();
    ctx.stroke();
  }
}

/** Top view of the mounted sights relative to the pivot. */
export function createAssembledSights(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(fonts, astrolabe, [[396, (ctx) => buildStandingSights(ctx, astrolabe), false]]);
}

/**
 * Returns the alidade's left and right sights for the model. Each has an SVG page and the x coordinate of the line
 * across the arm on which it stands. The sight is drawn flat on the pivot's side of the line, with its tab extending
 * past the line over the arm's slot.
 */
export function createSightParts(fonts: FontFaceSet, astrolabe: Astrolabe): { page: string; standsAt: number }[] {
  const sight = sightOf(astrolabe, astrolabe.counterChanged);
  return [-1, 1].map((direction) => {
    const line = direction * (sight.distance - SIGHT_THICKNESS / 2);
    const page = buildSheet(fonts, astrolabe, [
      [
        396,
        (ctx) => {
          ctx.translate(line, sight.middle);
          ctx.rotate((-direction * Math.PI) / 2);
          drawSight(ctx, 0, -sight.size / 2, sight);
        },
        false,
      ],
    ]);
    return { page, standsAt: 306 + line };
  });
}

/**
 * Draws a sheet of ten alidades
 *
 * @param astrolabe the astrolabe object
 * @param counterChange flag indicating whether or not to counterchange
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildAlidadeSheet(fonts: FontFaceSet, astrolabe: Astrolabe, counterChange: boolean): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildAlidade(ctx, fonts, astrolabe, counterChange)),
  );
}

/** Lay out the sights for ten alidades on one sheet. */
export function buildSightsSheet(fonts: FontFaceSet, astrolabe: Astrolabe, counterChange: boolean): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildSights(ctx, astrolabe, counterChange), false),
  );
}

/**
 * Draws a sheet of 10 rules
 *
 * @param astrolabe the astrolabe object
 * @returns returns the svg code for drawing the rules and pointers
 */
export function buildRulesSheet(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildRule(ctx, fonts, astrolabe)),
  );
}
