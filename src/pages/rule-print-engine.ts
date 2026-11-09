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
import { plateSides } from './front-print-engine.ts';

/** Shared thickness of the rule and alidade. */
export const ALIDADE_THICKNESS = 2 * MM;
/** Shared thickness of the plates, sights, washer and wedge. */
export const PLATE_THICKNESS = 1.5 * MM;
/** The bevel spans one fifth of the arm width along the fiducial edge, as on Kufic alidades. */
const BEVEL_WIDTH = 5;
/** The tab width and slot length are 30% of the arm width (Oxford 50934). */
const SIGHT_TAB_WIDTH = 7.5;
/** Allow for the washer, wedge slot and 5 mm of pin beyond the slot. */
const PIN_FRONT_LENGTH = 10 * MM;
/** Size the slot between the heights of the wedge tip and heel so the wedge tightens as it slides in. */
const PIN_SLOT_LENGTH = 3.5 * MM;
/** Match the wedge slot to the cross-hole of a 6 mm ISO 2341 clevis pin. */
const PIN_SLOT_WIDTH = 1.6 * MM;
/** The wedge length is 32% of the radius, as on the Guadalajara astrolabe of 1081/2 (Oxford 52473). */
const WEDGE_LENGTH = 28 * MM;
/** Height at the thick end of the wedge. */
const WEDGE_HEIGHT = 4 * MM;
/**
 * The outline of the wedge, from the corner of its back: a plain tapered strip, the blade of the wedge kept with the
 * astrolabe of 1350/1, Oxford 41106, without its upright. Its flat edge runs to its tip, which is 3 mm high.
 */
const WEDGE_OUTLINE = [
  [0, 0],
  [WEDGE_LENGTH, 0],
  [WEDGE_LENGTH, 3 * MM],
  [0, WEDGE_HEIGHT],
];

/** Pin dimensions in points. */
interface Pin {
  diameter: number;
  headWidth: number;
  headHeight: number;
  /** Length below the head. */
  length: number;
  /** Distance from the underside of the head to the start of the slot. */
  slotStart: number;
}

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

/** Sight hole radius in points. Direction −1 selects the left arm. */
function sightHoleRadius(astrolabe: Astrolabe, direction: number): number {
  return ((direction < 0 ? astrolabe.leftSightHoleDiameter : astrolabe.rightSightHoleDiameter) / 2) * MM;
}

/**
 * Use ISO 2341 clevis pin proportions. The head is about 5/3 of the shaft diameter across and 1/3 high. Allow for the
 * full stack and start the wedge slot just beyond the washer.
 */
function pinOf(astrolabe: Astrolabe): Pin {
  const diameter = astrolabe.pinDiameter * MM;
  const plates = Math.ceil(plateSides(astrolabe).length / 2) + Number(astrolabe.showHorizonPlate);
  const stack = 2 * ALIDADE_THICKNESS + (plates + 2) * PLATE_THICKNESS;
  return {
    diameter,
    headWidth: (diameter * 5) / 3,
    headHeight: diameter / 3,
    length: stack + PIN_FRONT_LENGTH,
    slotStart: stack + PLATE_THICKNESS,
  };
}

function traceRectangle(ctx: GraphicsContext, x0: number, y0: number, x1: number, y1: number): void {
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
}

function tracePolygon(ctx: GraphicsContext, points: number[][]): void {
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Mask the parts below the outline but leave the holes open for marking. */
function fillAndOutline(ctx: GraphicsContext, traceOutline: () => void, traceHoles?: () => void): void {
  ctx.beginPath();
  traceOutline();
  traceHoles?.();
  ctx.fillStyle = '#ffffff';
  ctx.fill(traceHoles ? 'evenodd' : 'nonzero');
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  traceOutline();
  ctx.stroke();
}

function traceSightSlot(ctx: GraphicsContext, sight: Sight, direction: 1 | -1, side: 1 | -1): void {
  const [near, far] = [sight.distance - PLATE_THICKNESS / 2, sight.distance + PLATE_THICKNESS / 2];
  const centre = sight.middle + sight.tab;
  const [inner, outer] = [centre - SIGHT_TAB_WIDTH / 2, centre + SIGHT_TAB_WIDTH / 2];
  traceRectangle(ctx, near * direction, inner * side, far * direction, outer * side);
}

/**
 * Direction 1 extends the arm to the right and −1 to the left. Side 1 puts it below the axis and −1 above. Stop the
 * fill inside the pivot before the pin hole.
 *
 * Draw the bevel separately, starting its outline along the fiducial edge. The 3D view slopes the bevel down to this
 * edge.
 */
function buildArm(ctx: GraphicsContext, length: number, direction: 1 | -1, side: 1 | -1, sight?: Sight): void {
  const bevel = BEVEL_WIDTH * side;
  ctx.beginPath();
  ctx.moveTo(0, 25 * side);
  ctx.lineTo((length - 30) * direction, 25 * side);
  ctx.lineTo(length * direction, bevel);
  ctx.lineTo(25 * direction, bevel);
  ctx.lineTo(25 * direction, 0);
  ctx.closePath();
  if (sight) traceSightSlot(ctx, sight, direction, side);
  ctx.fillStyle = '#ffffff';
  ctx.fill(sight ? 'evenodd' : 'nonzero');
  ctx.beginPath();
  traceRectangle(ctx, 25 * direction, 0, length * direction, bevel);
  ctx.className = 'bevel';
  ctx.fill();
  ctx.className = null;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, 25 * side);
  ctx.lineTo((length - 30) * direction, 25 * side);
  ctx.lineTo(length * direction, bevel);
  ctx.lineTo(length * direction, 0);
  ctx.lineTo(25 * direction, 0);
  ctx.lineTo(25 * direction, bevel);
  ctx.lineTo(length * direction, bevel);
  ctx.stroke();
  if (sight) {
    ctx.beginPath();
    traceSightSlot(ctx, sight, direction, side);
    ctx.stroke();
  }
}

/** Outline only the quadrants that the arms leave exposed. Fill the pivot first to avoid covering the arm outlines. */
function buildPivot(ctx: GraphicsContext, arms: [direction: 1 | -1, side: 1 | -1][]): void {
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.fillStyle = '#000000';
  for (const direction of [1, -1] as const) {
    for (const side of [1, -1] as const) {
      if (arms.some((arm) => arm[0] === direction && arm[1] === side)) continue;
      // Follow the exposed quadrant from the axis to the outer edge of the arm.
      ctx.beginPath();
      ctx.arc(0, 0, 25, direction === 1 ? 0 : Math.PI, (side * Math.PI) / 2, direction !== side);
      ctx.stroke();
    }
  }
}

/** Draw the square sight flat for cutting, with a central hole and a tab as long as the alidade is thick. */
function drawSight(ctx: GraphicsContext, x: number, y: number, { size, tab }: Sight, holeRadius: number): void {
  const half = size / 2;
  const [tabLeft, tabRight] = [x + tab - SIGHT_TAB_WIDTH / 2, x + tab + SIGHT_TAB_WIDTH / 2];
  fillAndOutline(
    ctx,
    () =>
      tracePolygon(ctx, [
        [x - half, y - half],
        [x + half, y - half],
        [x + half, y + half],
        [tabRight, y + half],
        [tabRight, y + half + ALIDADE_THICKNESS],
        [tabLeft, y + half + ALIDADE_THICKNESS],
        [tabLeft, y + half],
        [x - half, y + half],
      ]),
    () => SVGToolKit.traceHole(ctx, x, y, holeRadius),
  );
  SVGToolKit.markHole(ctx, x, y, holeRadius);
}

/** Keep the left sight on the left of the cutting sheet. */
function buildSights(ctx: GraphicsContext, astrolabe: Astrolabe, counterChange: boolean): void {
  const sight = sightOf(astrolabe, counterChange);
  for (const direction of [-1, 1]) {
    drawSight(ctx, direction * (sight.size / 2 + 10), 0, sight, sightHoleRadius(astrolabe, direction));
  }
}

/** Draw a full-size side view to mark the slot or cut a flat pin. */
function drawPin(ctx: GraphicsContext, x: number, y: number, pin: Pin): void {
  const { headWidth, headHeight, diameter, length, slotStart } = pin;
  const [neck, end, slot] = [x + headHeight, x + headHeight + length, x + headHeight + slotStart];
  const traceSlot = () =>
    traceRectangle(ctx, slot, y - PIN_SLOT_WIDTH / 2, slot + PIN_SLOT_LENGTH, y + PIN_SLOT_WIDTH / 2);
  fillAndOutline(
    ctx,
    () =>
      tracePolygon(ctx, [
        [x, y - headWidth / 2],
        [neck, y - headWidth / 2],
        [neck, y - diameter / 2],
        [end, y - diameter / 2],
        [end, y + diameter / 2],
        [neck, y + diameter / 2],
        [neck, y + headWidth / 2],
        [x, y + headWidth / 2],
      ]),
    traceSlot,
  );
  ctx.beginPath();
  traceSlot();
  ctx.stroke();
}

/** Match the washer diameter to the pin head. */
function drawWasher(ctx: GraphicsContext, x: number, y: number, { headWidth }: Pin): void {
  fillAndOutline(
    ctx,
    () => SVGToolKit.traceHole(ctx, x, y, headWidth / 2),
    () => SVGToolKit.tracePinHole(ctx, x, y),
  );
  SVGToolKit.markHole(ctx, x, y);
}

/** Draws the wedge as it is cut, with the lower corner of its back at a point and its tip to the right. */
function drawWedge(ctx: GraphicsContext, x: number, y: number): void {
  fillAndOutline(ctx, () =>
    tracePolygon(
      ctx,
      WEDGE_OUTLINE.map(([along, up]) => [x + along, y - up]),
    ),
  );
}

/** Lay out the pin, washer and wedge side by side for cutting. */
function buildPinParts(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const pin = pinOf(astrolabe);
  const gap = 20;
  const pinLength = pin.headHeight + pin.length;
  const left = -(pinLength + pin.headWidth + WEDGE_LENGTH + 2 * gap) / 2;
  drawPin(ctx, left, 0, pin);
  drawWasher(ctx, left + pinLength + gap + pin.headWidth / 2, 0, pin);
  drawWedge(ctx, left + pinLength + pin.headWidth + 2 * gap, WEDGE_HEIGHT / 2);
}

/**
 * Draws a single Rule
 */
function buildSingleRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const ruleLength = astrolabe.innerLimbRadius + 8;

  // ==================== Create Single Rule ====================

  // draw rule pivot
  // Mark pivot
  buildPivot(ctx, [[1, -1]]);

  // draw right rule
  // Draw rule
  buildArm(ctx, ruleLength, 1, -1);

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

  // draw rule pivot
  // Mark pivot
  buildPivot(ctx, [
    [-1, 1],
    [1, -1],
  ]);

  // draw left rule
  buildArm(ctx, ruleLength, -1, 1);

  // draw right rule
  // Draw rule
  buildArm(ctx, ruleLength, 1, -1);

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

  // draw Alidade pivot
  // Mark pivot
  buildPivot(ctx, [
    [-1, 1],
    [1, counterChange ? -1 : 1],
  ]);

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
    [568, (ctx) => buildPinParts(ctx, astrolabe), false],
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
    fillAndOutline(ctx, () =>
      traceRectangle(ctx, x - PLATE_THICKNESS / 2, middle - size / 2, x + PLATE_THICKNESS / 2, middle + size / 2),
    );
  }
}

/** Centre the drawing on the pivot. */
function buildOnPivot(fonts: FontFaceSet, astrolabe: Astrolabe, draw: (ctx: GraphicsContext) => void): string {
  return buildSheet(fonts, astrolabe, [[396, draw, false]]);
}

function drawDisc(ctx: GraphicsContext, radius: number): void {
  fillAndOutline(ctx, () => SVGToolKit.traceHole(ctx, 0, 0, radius));
}

/** Seen from above, the wedge lies along the noon line with its thick end upwards. Its midpoint fits the slot. */
function drawWedgeInPlace(ctx: GraphicsContext, { diameter }: Pin): void {
  const back = -(WEDGE_LENGTH + diameter) / 2;
  fillAndOutline(ctx, () => traceRectangle(ctx, -PLATE_THICKNESS / 2, back, PLATE_THICKNESS / 2, back + WEDGE_LENGTH));
}

/** Top view of the mounted sights relative to the pivot. */
export function createAssembledSights(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildOnPivot(fonts, astrolabe, (ctx) => buildStandingSights(ctx, astrolabe));
}

/** Top view of the washer, wedge and pin on the rule. */
export function createAssembledPinFront(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const pin = pinOf(astrolabe);
  return buildOnPivot(fonts, astrolabe, (ctx) => {
    drawDisc(ctx, pin.headWidth / 2);
    drawWedgeInPlace(ctx, pin);
    drawDisc(ctx, pin.diameter / 2);
  });
}

/** Top view of the pin head on the alidade. */
export function createAssembledPinBack(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildOnPivot(fonts, astrolabe, (ctx) => drawDisc(ctx, pinOf(astrolabe).headWidth / 2));
}

/** Show the shaft on both sides of the slot along the noon line. */
function drawSlottedShaft(ctx: GraphicsContext, { diameter }: Pin): void {
  const radius = diameter / 2;
  const side = Math.acos(PIN_SLOT_WIDTH / diameter);
  fillAndOutline(ctx, () => {
    for (const middle of [0, Math.PI]) {
      ctx.moveTo(radius * Math.cos(middle - side), radius * Math.sin(middle - side));
      ctx.arc(0, 0, radius, middle - side, middle + side);
      ctx.closePath();
    }
  });
}

/**
 * Returns the pin's sizes and the svg code of its parts for a model, seen from above: its head, its shaft, and its
 * shaft across the slot, which is as long as the slot. It also returns how high the wedge stands in a model: as high
 * as its middle, leaving out its slight taper.
 */
export function createPinParts(fonts: FontFaceSet, astrolabe: Astrolabe) {
  const pin = pinOf(astrolabe);
  return {
    pin,
    head: buildOnPivot(fonts, astrolabe, (ctx) => drawDisc(ctx, pin.headWidth / 2)),
    shaft: buildOnPivot(fonts, astrolabe, (ctx) => drawDisc(ctx, pin.diameter / 2)),
    slottedShaft: buildOnPivot(fonts, astrolabe, (ctx) => drawSlottedShaft(ctx, pin)),
    slotLength: PIN_SLOT_LENGTH,
    washer: buildOnPivot(fonts, astrolabe, (ctx) => drawWasher(ctx, 0, 0, pin)),
    wedge: buildOnPivot(fonts, astrolabe, (ctx) => drawWedgeInPlace(ctx, pin)),
    wedgeHeight: PIN_SLOT_LENGTH,
  };
}

/**
 * Returns the alidade's left and right sights for the model. Each has an SVG page and the x coordinate of the line
 * across the arm on which it stands. The sight is drawn flat on the pivot's side of the line, with its tab extending
 * past the line over the arm's slot.
 */
export function createSightParts(fonts: FontFaceSet, astrolabe: Astrolabe): { page: string; standsAt: number }[] {
  const sight = sightOf(astrolabe, astrolabe.counterChanged);
  return [-1, 1].map((direction) => {
    const line = direction * (sight.distance - PLATE_THICKNESS / 2);
    const page = buildOnPivot(fonts, astrolabe, (ctx) => {
      ctx.translate(line, sight.middle);
      ctx.rotate((-direction * Math.PI) / 2);
      drawSight(ctx, 0, -sight.size / 2, sight, sightHoleRadius(astrolabe, direction));
    });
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

/** Arrange the pin hardware for ten instruments on one sheet. */
export function buildPinsSheet(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  return buildSheet(
    fonts,
    astrolabe,
    tenRows((ctx) => buildPinParts(ctx, astrolabe), false),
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
