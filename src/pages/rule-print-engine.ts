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

import { intersect } from 'pathops';
import svgpath from 'svgpath';

import { Astrolabe, type MaterialLayer, type PartDrawing } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { toRadians } from '../math/astro-math.ts';
import type { FontFaceSet } from '../graphics/font.ts';
import { BRASS_FILL, GraphicsContext, MM, fmt, svgPage } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import {
  ALIDADE_LAYER,
  MATER_EDGE,
  RULE_LAYER,
  templateCircle,
  templateDrawing,
  templateLayer,
  templateRectangle,
} from './drawing.ts';

/** The bevel spans one fifth of the arm width along the fiducial edge, as on Kufic alidades. */
const BEVEL_WIDTH = 5;
/** The tab width and slot length are 30% of the arm width (Oxford 50934). */
const SIGHT_TAB_WIDTH = 7.5;
/** Pin length beyond the wedge slot. */
const PIN_END_LENGTH = 5 * MM;
/** Size the slot between the heights of the wedge tip and heel so the wedge tightens as it slides in. */
const PIN_SLOT_LENGTH = 3.5 * MM;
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
  slotWidth: number;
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
  /** Match the thickness of the alidade. */
  thickness: number;
  /** Extra slot length and width beyond the tab dimensions. */
  clearance: number;
}

function alidadeLength(astrolabe: Astrolabe): number {
  return astrolabe.materRadius - 5;
}

function ruleLength(astrolabe: Astrolabe): number {
  return astrolabe.innerLimbRadius + 8;
}

/**
 * On a counter-changed alidade, centre the sights on the fiducial line at 87.5% of the arm length and make them twice
 * the arm width (Oxford 47632 and 55331). Put the tab under the half over the arm (Oxford 50934), with the slot 0.25
 * points clear of the bevel.
 *
 * On a straight alidade, match the arm width and place the sights at 73% of the arm length, the median for straight
 * Kufic alidades. Centre the tab as in al-Ashraf's drawing.
 *
 * Beyond the reference scale, allow 5 points for the last number, half the slot length and 1 point of clearance.
 */
export function sightOf(astrolabe: Astrolabe, counterChange: boolean): Sight {
  const thickness = astrolabe.thicknessOf('alidade') / astrolabe.drawingScale;
  const clearance = astrolabe.clearancePoints / astrolabe.drawingScale;
  const [size, fraction, middle, tab] = counterChange
    ? [50, 0.875, 0, BEVEL_WIDTH + 0.25 + (SIGHT_TAB_WIDTH + clearance) / 2]
    : [25, 0.73, 12.5, 0];
  const slotHalf = (thickness + clearance) / 2;
  const distance = Math.max(fraction * alidadeLength(astrolabe), astrolabe.backInnerRadius + 6 + slotHalf);
  return { size, distance, middle, tab, thickness, clearance };
}

/** Sight hole radius in points. Direction −1 selects the left arm. */
function sightHoleRadius(astrolabe: Astrolabe, direction: number): number {
  const diameter = direction < 0 ? astrolabe.leftSightHoleDiameter : astrolabe.rightSightHoleDiameter;
  return (diameter * MM) / (2 * astrolabe.drawingScale);
}

/**
 * Use ISO 2341 clevis pin proportions. Allow for the alidade, base, one plate, rete and optional rule. Start the
 * wedge slot above the washer.
 */
function pinOf(astrolabe: Astrolabe): Pin {
  const diameter = astrolabe.pinDiameter * MM;
  const rule = astrolabe.hasRule ? astrolabe.thicknessOf('rule') : 0;
  const slotStart = astrolabe.thicknessOf('alidade') + astrolabe.frontDepth + rule + astrolabe.thicknessOf('washer');
  return {
    diameter,
    headWidth: (diameter * 5) / 3,
    headHeight: diameter / 3,
    length: slotStart + PIN_SLOT_LENGTH + PIN_END_LENGTH,
    slotStart,
    slotWidth: astrolabe.thicknessOf('wedge') + astrolabe.clearancePoints,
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
  ctx.fillPart(traceHoles ? 'evenodd' : 'nonzero');
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  traceOutline();
  ctx.stroke();
}

/** Opposite corners of the sight slot. */
function sightSlotCorners(sight: Sight, direction: 1 | -1, side: 1 | -1): [number, number, number, number] {
  const [length, width] = [sight.thickness + sight.clearance, SIGHT_TAB_WIDTH + sight.clearance];
  const [near, far] = [sight.distance - length / 2, sight.distance + length / 2];
  const centre = sight.middle + sight.tab;
  const [inner, outer] = [centre - width / 2, centre + width / 2];
  return [near * direction, inner * side, far * direction, outer * side];
}

function traceSightSlot(ctx: GraphicsContext, sight: Sight, direction: 1 | -1, side: 1 | -1): void {
  traceRectangle(ctx, ...sightSlotCorners(sight, direction, side));
}

/** The left arm lies below the axis. Only a counter-changed alidade has its right arm above the axis. */
function alidadeArms(counterChange: boolean): [direction: 1 | -1, side: 1 | -1][] {
  return [
    [-1, 1],
    [1, counterChange ? -1 : 1],
  ];
}

/** On a double rule the left arm lies below the axis and the right arm above it. */
function ruleArms(isSingle: boolean): [direction: 1 | -1, side: 1 | -1][] {
  return isSingle
    ? [[1, -1]]
    : [
        [-1, 1],
        [1, -1],
      ];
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
  ctx.fillPart(sight ? 'evenodd' : 'nonzero');
  ctx.beginPath();
  traceRectangle(ctx, 25 * direction, 0, length * direction, bevel);
  ctx.className = 'bevel';
  ctx.fillPart();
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
  ctx.fillPart('evenodd');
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

/** Start the closed contour with its straight segment on the x axis, if present. */
function startingOnAxis(contour: string): string | undefined {
  const pieces: { from: number[]; segment: (string | number)[] }[] = [];
  let start = [0, 0];
  svgpath(contour)
    .abs()
    .iterate((segment, _, x, y) => {
      if (segment[0] === 'M') start = [segment[1], segment[2]];
      else if (segment[0] !== 'Z') pieces.push({ from: [x, y], segment });
      else if (x !== start[0] || y !== start[1]) pieces.push({ from: [x, y], segment: ['L', ...start] });
    });
  const isOnAxis = (y: number) => Math.abs(y) < 0.01;
  const first = pieces.findIndex(
    ({ from, segment }) => segment[0] === 'L' && isOnAxis(from[1]) && isOnAxis(Number(segment[2])),
  );
  if (first < 0) return undefined;
  const pieceList = [...pieces.slice(first), ...pieces.slice(0, first)];
  return `M${pieceList[0].from.join(' ')}${pieceList.map(({ segment }) => segment.join(' ')).join('')}Z`;
}

/** Cache bevels for custom arms by direction and side. */
const DRAWN_BEVELS = new WeakMap<PartDrawing, Map<string, string[]>>();

/**
 * Extract the parts of a custom arm within the bevel width beyond the pivot. Start each strip on the fiducial line so
 * the 3D view can identify that edge.
 */
function drawnBevel(drawing: PartDrawing, direction: 1 | -1, side: 1 | -1): string[] {
  const cachedBevels = DRAWN_BEVELS.get(drawing) ?? new Map<string, string[]>();
  DRAWN_BEVELS.set(drawing, cachedBevels);
  const key = `${direction} ${side}`;
  const band = templateRectangle(25 * direction, 0, 1000 * direction, BEVEL_WIDTH * side);
  if (!cachedBevels.has(key)) {
    const strips = intersect(drawing.outline, false, band, false).match(/M[^M]*/g) ?? [];
    cachedBevels.set(
      key,
      strips.flatMap((strip) => startingOnAxis(strip) ?? []),
    );
  }
  return cachedBevels.get(key)!;
}

/**
 * For a custom alidade, check whether the outer half of the right arm lies entirely above the axis. Otherwise use the
 * selected style.
 */
export function isCounterChanged(astrolabe: Astrolabe): boolean {
  const drawing = astrolabe.alidadeDrawing;
  if (!drawing) return astrolabe.counterChanged;
  const length = alidadeLength(astrolabe);
  return !intersect(drawing.outline, false, templateRectangle(length / 2, 0, length, BEVEL_WIDTH), false);
}

/** Draw the custom outline and engravings. Leave the pin hole and slots open and fill each bevel separately. */
function buildDrawnArms(
  ctx: GraphicsContext,
  drawing: PartDrawing,
  arms: [direction: 1 | -1, side: 1 | -1][],
  traceSlots: () => void,
): void {
  const bevels = arms.flatMap(([direction, side]) => drawnBevel(drawing, direction, side));
  ctx.beginPath();
  SVGToolKit.tracePathData(ctx, drawing.outline);
  SVGToolKit.tracePinHole(ctx);
  traceSlots();
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.className = 'bevel';
  for (const bevel of bevels) {
    ctx.beginPath();
    SVGToolKit.tracePathData(ctx, bevel);
    ctx.fillPart();
  }
  ctx.className = null;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  SVGToolKit.tracePathData(ctx, drawing.outline);
  for (const bevel of bevels) SVGToolKit.tracePathData(ctx, bevel);
  traceSlots();
  ctx.stroke();
  SVGToolKit.drawEngravings(ctx, drawing);
}

/** Draw the square sight flat for cutting, with a central hole and a tab as long as the alidade is thick. */
function drawSight(
  ctx: GraphicsContext,
  x: number,
  y: number,
  { size, tab, thickness }: Sight,
  holeRadius: number,
): void {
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
        [tabRight, y + half + thickness],
        [tabLeft, y + half + thickness],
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
    const x = direction * (sight.size / 2 + 10);
    ctx.beginPart(direction < 0 ? 'LeftSight' : 'RightSight', x);
    drawSight(ctx, x, 0, sight, sightHoleRadius(astrolabe, direction));
  }
}

/**
 * Draw a full-size side view for marking the slot or cutting a flat pin. Align the outer face of the head with the
 * reference point. The 3D view replaces the side-view group with a round pin.
 */
function drawPin(ctx: GraphicsContext, x: number, y: number, pin: Pin): void {
  const { headWidth, headHeight, diameter, length, slotStart, slotWidth } = pin;
  const [neck, end, slot] = [x + headHeight, x + headHeight + length, x + headHeight + slotStart];
  const traceSlot = () => traceRectangle(ctx, slot, y - slotWidth / 2, slot + PIN_SLOT_LENGTH, y + slotWidth / 2);
  ctx.className = 'side-view';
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
  ctx.className = null;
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

/** Place the hardware above the alidade to avoid a gap when the rule is omitted. */
const PIN_ROW = 236;
const PIN_ROW_GAP = 20;

/** Horizontal offset of the pin head's outer face from the row centre. */
export function pinRowStart(pin: Pin): number {
  return -(pin.headHeight + pin.length + pin.headWidth + WEDGE_LENGTH + 2 * PIN_ROW_GAP) / 2;
}

/** The pin, washer and wedge share a row, even when cut from different sheets. */
function pinRows(astrolabe: Astrolabe): RulerRow[] {
  const pin = pinOf(astrolabe);
  const pinLength = pin.headHeight + pin.length;
  const left = pinRowStart(pin);
  const washer = left + pinLength + PIN_ROW_GAP + pin.headWidth / 2;
  const wedge = left + pinLength + pin.headWidth + 2 * PIN_ROW_GAP;
  const pinView = (ctx: GraphicsContext) => {
    ctx.beginPart('Pin', left + pin.headHeight / 2);
    drawPin(ctx, left, 0, pin);
  };
  const washerView = (ctx: GraphicsContext) => {
    ctx.beginPart('Washer', washer);
    drawWasher(ctx, washer, 0, pin);
  };
  const wedgeView = (ctx: GraphicsContext) => {
    ctx.beginPart('Wedge', wedge + WEDGE_LENGTH / 2);
    drawWedge(ctx, wedge, WEDGE_HEIGHT / 2);
  };
  return [
    ['pin', PIN_ROW, pinView, 'hardware'],
    ['washer', PIN_ROW, washerView, 'hardware'],
    ['wedge', PIN_ROW, wedgeView, 'hardware'],
  ];
}

/**
 * Mark each degree from 22° south to 50° north and label every 10°. Use negative numbers for southern declinations
 * with digits. Abjad has no sign or zero, so count from the equator and name each half, as on Oxford 40833.
 */
function markRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  // mark rule
  let r: number;
  let h: number;
  let label: boolean;
  let labelNum: number;
  const isSigned = !astrolabe.hasAbjadScales;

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
      ctx.font = `${FONT_SIZES.small}px numbers`;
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
 * Draws the alidade, from its drawing if the astrolabe has one.
 *
 * @param counterChange Is the alidade counter-changed?
 */
function buildAlidade(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, counterChange: boolean): void {
  ctx.beginPart('Alidade');
  const ruleLength = alidadeLength(astrolabe);
  const sight = sightOf(astrolabe, counterChange);
  const arms = alidadeArms(counterChange);

  // ==================== Create Alidade ====================

  if (astrolabe.alidadeDrawing) {
    buildDrawnArms(ctx, astrolabe.alidadeDrawing, arms, () => {
      for (const [direction, side] of arms) traceSightSlot(ctx, sight, direction, side);
    });
  } else {
    buildPivot(ctx, arms);
    for (const [direction, side] of arms) buildArm(ctx, ruleLength, direction, side, sight);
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
          ctx.font = `${FONT_SIZES.small}px numbers`;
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
          ctx.font = `${FONT_SIZES.small}px numbers`;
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
        ctx.font = `${FONT_SIZES.small}px numbers`;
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

/** Arms have a pivot at the row's origin. The pin, washer and wedge have their own sizes in millimetres. */
type SheetRow = [y: number, draw: (ctx: GraphicsContext) => void, kind?: 'arm' | 'sights' | 'hardware'];

/** Centre each row horizontally at its assigned height. */
function buildSheet(fonts: FontFaceSet, astrolabe: Astrolabe, rows: SheetRow[]): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.registrationMarks(ctx, astrolabe);

  // setup
  ctx.lineWidth = 0.1;
  for (const [y, draw, kind = 'arm'] of rows) {
    ctx.save();
    SVGToolKit.placePart(ctx, astrolabe, y, kind === 'hardware' ? 1 : astrolabe.drawingScale);
    ctx.save();
    if (kind === 'arm') SVGToolKit.clipPinHole(ctx);
    draw(ctx);
    ctx.restore();
    if (kind === 'arm') SVGToolKit.markPivot(ctx);
    ctx.restore();
  }

  return ctx;
}

/**
 * Draw the rule and declination scale. Use the double rule's bevels for custom arms, omitting the left arm on a
 * single rule.
 */
function buildRule(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  ctx.beginPart('Rule');
  if (astrolabe.ruleDrawing) {
    buildDrawnArms(ctx, astrolabe.ruleDrawing, ruleArms(false), () => {});
  } else {
    const arms = ruleArms(astrolabe.hasSingleRule);
    buildPivot(ctx, arms);
    for (const [direction, side] of arms) buildArm(ctx, ruleLength(astrolabe), direction, side);
  }
  markRule(ctx, fonts, astrolabe);
}

type RulerRow = [layer: MaterialLayer | 'pin', ...row: SheetRow];

function rulerRows(fonts: FontFaceSet, astrolabe: Astrolabe): RulerRow[] {
  const counterChanged = isCounterChanged(astrolabe);
  const rows: RulerRow[] = [
    ['alidade', 296, (ctx) => buildAlidade(ctx, fonts, astrolabe, counterChanged)],
    ['alidade', 368, (ctx) => buildSights(ctx, astrolabe, counterChanged), 'sights'],
  ];
  if (astrolabe.hasRule) rows.push(['rule', 496, (ctx) => buildRule(ctx, fonts, astrolabe)]);
  return rows.concat(pinRows(astrolabe));
}

export const createCombinedSheet = svgPage(drawCombinedSheetPage);

export function drawCombinedSheetPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildSheet(
    fonts,
    astrolabe,
    rulerRows(fonts, astrolabe).map(([, ...row]) => row),
  );
}

/** Extrude each group of equal thickness together. The model draws the pin separately. */
export function rulerSheetParts(fonts: FontFaceSet, astrolabe: Astrolabe) {
  const groups = new Map<number, SheetRow[]>();
  for (const [layer, ...row] of rulerRows(fonts, astrolabe)) {
    if (layer === 'pin') continue;
    const thickness = astrolabe.thicknessOf(layer);
    if (!groups.has(thickness)) groups.set(thickness, []);
    groups.get(thickness)!.push(row);
  }
  return Array.from(groups, ([thickness, rows]) => ({
    thickness,
    page: buildSheet(fonts, astrolabe, rows).toSVG(),
  }));
}

/** Front view of the rule aligned with the pivot. */
export const createRule = svgPage(drawRulePage);

export function drawRulePage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildSheet(fonts, astrolabe, [[396, (ctx) => buildRule(ctx, fonts, astrolabe)]]);
}

/** Back view of the alidade aligned with the pivot. */
export const createAlidade = svgPage(drawAlidadePage);

export function drawAlidadePage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildSheet(fonts, astrolabe, [
    [396, (ctx) => buildAlidade(ctx, fonts, astrolabe, isCounterChanged(astrolabe))],
  ]);
}

/**
 * Alidade template in points from the pivot. Frame includes the mater outline, fiducial line, pivot, pin hole, arm
 * tips, bevels and sight slots. Alidade contains the editable shapes.
 */
export function createAlidadeTemplate(astrolabe: Astrolabe): string {
  const sight = sightOf(astrolabe, astrolabe.counterChanged);
  const arms = alidadeArms(astrolabe.counterChanged);
  return armsTemplate(
    astrolabe,
    { name: 'alidade', layer: ALIDADE_LAYER, length: alidadeLength(astrolabe), arms },
    arms.map(([direction, side]) =>
      frameLine('Slot for a sight', templateRectangle(...sightSlotCorners(sight, direction, side))),
    ),
    'The app draws the scales along the fiducial line, the slots for the sights, the hole for the pin and the ' +
      'bevels. Keep the arms as wide as these shapes where the scales are, and keep the bands of the bevels and the ' +
      'slots inside the shapes.',
  );
}

/**
 * Rule template in points from the pivot. Frame includes the mater outline, fiducial line, pivot, pin hole, arm tips
 * and bevels. Rule contains the editable shapes.
 */
export function createRuleTemplate(astrolabe: Astrolabe): string {
  return armsTemplate(
    astrolabe,
    { name: 'rule', layer: RULE_LAYER, length: ruleLength(astrolabe), arms: ruleArms(astrolabe.hasSingleRule) },
    [],
    'The app draws the scale along the fiducial line, the hole for the pin and the bevels. Keep the arms as wide as ' +
      'these shapes where the scale is, and keep the bands of the bevels inside the shapes.',
  );
}

function frameLine(label: string, data: string): string {
  return `<path d="${data}"><title>${label}</title></path>`;
}

/** Build the common guides for rules and alidades. Keep the editable pivot and arms separate from the Frame group. */
function armsTemplate(
  astrolabe: Astrolabe,
  part: { name: string; layer: string; length: number; arms: [direction: 1 | -1, side: 1 | -1][] },
  lines: string[],
  drawn: string,
): string {
  const { name, layer, length, arms } = part;
  const shape = (data: string) => `<path style="fill:${BRASS_FILL};stroke:none" d="${data}"/>`;
  return templateDrawing(astrolabe, [
    ...templateLayer(
      'Frame',
      ' style="fill:none;stroke:#808080;stroke-width:0.25"',
      `The lines of the ${name}, in points from the pivot. The app takes the pivot and the scale of the drawing from ` +
        'the circle of the outer edge of the mater. The edges of the arms lie on the fiducial line.',
      [
        templateCircle(MATER_EDGE, 'Mater, outer edge', astrolabe.materRadius),
        frameLine('Fiducial line', `M${fmt(-length - 20)} 0H${fmt(length + 20)}`),
        templateCircle('frame-pivot', 'Pivot', 25),
        templateCircle('frame-pin-hole', 'Hole for the pin', astrolabe.pinHoleRadius / astrolabe.drawingScale),
        templateCircle('frame-arm-ends', 'Ends of the arms', length),
        ...arms.map(([direction, side]) =>
          frameLine('Band of a bevel', templateRectangle(25 * direction, 0, length * direction, BEVEL_WIDTH * side)),
        ),
        ...lines,
      ],
    ),
    ...templateLayer(
      layer,
      '',
      `The shapes of the ${name}, which start as the ${name} that the app draws. The app joins the fills and the ` +
        'strokes of the paths and the rectangles of this group into one outline. Black fills and strokes are engraved ' +
        `rather than added to the outline. A stroke must have butt ends and miter joins. ${drawn}`,
      [
        shape('M25 0A25 25 0 1 0 -25 0A25 25 0 1 0 25 0Z'),
        ...arms.map(([direction, side]) =>
          shape(
            `M0 0H${fmt(length * direction)}V${fmt(BEVEL_WIDTH * side)}` +
              `L${fmt((length - 30) * direction)} ${fmt(25 * side)}H0Z`,
          ),
        ),
      ],
    ),
  ]);
}

/** Seen from above, each sight spans its arm and shows only its thickness. */
function buildStandingSights(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const { size, distance, middle, thickness } = sightOf(astrolabe, isCounterChanged(astrolabe));
  for (const x of [-distance, distance]) {
    fillAndOutline(ctx, () =>
      traceRectangle(ctx, x - thickness / 2, middle - size / 2, x + thickness / 2, middle + size / 2),
    );
  }
}

/** Centre the page on the pivot without marking a hole. */
function buildOnPivot(
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  kind: 'sights' | 'hardware',
  draw: (ctx: GraphicsContext) => void,
): GraphicsContext {
  return buildSheet(fonts, astrolabe, [[396, draw, kind]]);
}

function drawDisc(ctx: GraphicsContext, radius: number): void {
  fillAndOutline(ctx, () => SVGToolKit.traceHole(ctx, 0, 0, radius));
}

/** Seen from above, the wedge lies along the noon line with its thick end upwards. Its midpoint fits the slot. */
function drawWedgeInPlace(ctx: GraphicsContext, { diameter }: Pin, thickness: number): void {
  const back = -(WEDGE_LENGTH + diameter) / 2;
  fillAndOutline(ctx, () => traceRectangle(ctx, -thickness / 2, back, thickness / 2, back + WEDGE_LENGTH));
}

/** Top view of the mounted sights relative to the pivot. */
export const createAssembledSights = svgPage(drawAssembledSightsPage);

export function drawAssembledSightsPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildOnPivot(fonts, astrolabe, 'sights', (ctx) => buildStandingSights(ctx, astrolabe));
}

/** Top view of the washer, wedge and pin on the rule. */
export const createAssembledPinFront = svgPage(drawAssembledPinFrontPage);

export function drawAssembledPinFrontPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const pin = pinOf(astrolabe);
  return buildOnPivot(fonts, astrolabe, 'hardware', (ctx) => {
    drawDisc(ctx, pin.headWidth / 2);
    drawWedgeInPlace(ctx, pin, astrolabe.thicknessOf('wedge'));
    drawDisc(ctx, pin.diameter / 2);
  });
}

/** Top view of the pin head on the alidade. */
export const createAssembledPinBack = svgPage(drawAssembledPinBackPage);

export function drawAssembledPinBackPage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  return buildOnPivot(fonts, astrolabe, 'hardware', (ctx) => drawDisc(ctx, pinOf(astrolabe).headWidth / 2));
}

/** Show the shaft on both sides of the slot along the noon line. */
function drawSlottedShaft(ctx: GraphicsContext, { diameter, slotWidth }: Pin): void {
  const radius = diameter / 2;
  // A slot as wide as the pin splits it in two.
  const side = Math.acos(Math.min(1, slotWidth / diameter));
  fillAndOutline(ctx, () => {
    for (const middle of [0, Math.PI]) {
      ctx.moveTo(radius * Math.cos(middle - side), radius * Math.sin(middle - side));
      ctx.arc(0, 0, radius, middle - side, middle + side);
      ctx.closePath();
    }
  });
}

/**
 * Model the head, shaft and slotted section separately. Approximate the wedge height at its midpoint. Centre the pin
 * on the pivot or, for the cutting sheet, on its row. Rotate the slot a quarter turn to show it from above when the
 * pin lies flat.
 */
export function createPinParts(fonts: FontFaceSet, astrolabe: Astrolabe, isOnSheet = false) {
  const pin = pinOf(astrolabe);
  const build = (draw: (ctx: GraphicsContext) => void) =>
    buildSheet(fonts, astrolabe, [[isOnSheet ? PIN_ROW : 396, draw, 'hardware']]).toSVG();
  return {
    pin,
    head: build((ctx) => drawDisc(ctx, pin.headWidth / 2)),
    shaft: build((ctx) => drawDisc(ctx, pin.diameter / 2)),
    slottedShaft: build((ctx) => {
      if (isOnSheet) ctx.rotate(Math.PI / 2);
      drawSlottedShaft(ctx, pin);
    }),
    slotLength: PIN_SLOT_LENGTH,
    washer: build((ctx) => drawWasher(ctx, 0, 0, pin)),
    wedge: build((ctx) => drawWedgeInPlace(ctx, pin, astrolabe.thicknessOf('wedge'))),
    wedgeHeight: PIN_SLOT_LENGTH,
  };
}

/**
 * Returns the alidade's left and right sights for the model. Each has an SVG page and the x coordinate of the line
 * across the arm on which it stands. The sight is drawn flat on the pivot's side of the line, with its tab extending
 * past the line over the arm's slot.
 */
export function createSightParts(fonts: FontFaceSet, astrolabe: Astrolabe): { page: string; standsAt: number }[] {
  const sight = sightOf(astrolabe, isCounterChanged(astrolabe));
  return [-1, 1].map((direction) => {
    const line = direction * (sight.distance - sight.thickness / 2);
    const page = buildOnPivot(fonts, astrolabe, 'sights', (ctx) => {
      ctx.translate(line, sight.middle);
      ctx.rotate((-direction * Math.PI) / 2);
      drawSight(ctx, 0, -sight.size / 2, sight, sightHoleRadius(astrolabe, direction));
    });
    return { page: page.toSVG(), standsAt: 306 + line * astrolabe.drawingScale };
  });
}
