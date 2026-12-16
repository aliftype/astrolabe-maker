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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/util/EPSToolKit.java
 */

import svgpath from 'svgpath';

import type { Astrolabe, PartDrawing } from '../astrolabe.ts';
import { toRadians } from '../math/astro-math.ts';
import { type FontFaceSet, type FontFamily, fontFor } from './font.ts';
import { shapeText, type TextContext } from './text-layout.ts';
import { bentGlyphPoints, fillBentGlyphs, type TextGuide } from './text-on-path.ts';
import { type GraphicsContext, PAGE_HEIGHT, PAGE_WIDTH } from './graphics-context.ts';

/**
 * Fills the page (8.5" x 11") with white.
 */
export function fillBackground(ctx: GraphicsContext): void {
  // Fills the page (8.5" x 11") with white.
  // Fill Background
  ctx.beginPath();
  ctx.moveTo(0, 792);
  ctx.lineTo(0, 0);
  ctx.lineTo(612, 0);
  ctx.lineTo(612, 792);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = '#000000';
}

/** Add a circular hole for an even–odd fill. */
export function traceHole(ctx: GraphicsContext, x: number, y: number, radius: number): void {
  ctx.moveTo(x + radius, y);
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
}

/** Add a pin hole at the specified point or at the pivot. */
export function tracePinHole(ctx: GraphicsContext, x = 0, y = 0): void {
  traceHole(ctx, x, y, ctx.pinHoleRadius);
}

/** Exclude the traced shapes from the clip until restore(). */
export function clipOutside(ctx: GraphicsContext, trace: () => void): void {
  ctx.beginPath();
  trace();
  ctx.moveTo(-PAGE_WIDTH, -PAGE_HEIGHT);
  ctx.lineTo(PAGE_WIDTH, -PAGE_HEIGHT);
  ctx.lineTo(PAGE_WIDTH, PAGE_HEIGHT);
  ctx.lineTo(-PAGE_WIDTH, PAGE_HEIGHT);
  ctx.closePath();
  ctx.clip('evenodd');
}

/** Clip out the pin hole until restore(). */
export function clipPinHole(ctx: GraphicsContext, x = 0, y = 0): void {
  clipOutside(ctx, () => tracePinHole(ctx, x, y));
}

/** Mask the parts below the outline but leave the holes open for marking. */
export function fillAndOutline(ctx: GraphicsContext, traceOutline: () => void, traceHoles?: () => void): void {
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

/**
 * Draw the quadrant below and to the right of the origin. Leave margins along the straight edges and cut a hole at
 * the apex for a positive hole radius.
 */
export function fillQuadrant(ctx: GraphicsContext, radius: number, margin: number, holeRadius = 0): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-margin, -margin);
  ctx.lineTo(radius, -margin);
  ctx.arc(0, 0, radius, 0, Math.PI / 2);
  ctx.lineTo(-margin, radius);
  ctx.closePath();
  if (holeRadius > 0) traceHole(ctx, 0, 0, holeRadius);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.restore();
}

/** Limit the centre cross to half the hole diameter. */
export function markHole(ctx: GraphicsContext, x: number, y: number, radius = ctx.pinHoleRadius): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.stroke();
  markCentre(ctx, x, y, Math.min(6, radius));
}

/** Mark the pin hole at the origin. */
export function markPivot(ctx: GraphicsContext): void {
  markHole(ctx, 0, 0);
}

/** Place a part at its pivot. The pin hole keeps its physical size at every scale. */
export function placePart(ctx: GraphicsContext, astrolabe: Astrolabe, y = 396, scale = astrolabe.drawingScale): void {
  ctx.translate(306, 396 + (y - 396) * Math.max(1, astrolabe.drawingScale));
  ctx.scale(scale, scale);
  ctx.pinHoleRadius = astrolabe.pinHoleRadius / scale;
}

/** Keep the four registration marks in the corners as the sheet grows. */
export function registrationMarks(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  if (!astrolabe.showRegistrationMarks) return;
  ctx.onPaper(() => {
    ctx.save();
    const scale = astrolabe.pageScale;
    ctx.translate(306 * (1 - scale), 396 * (1 - scale));
    ctx.scale(scale, scale);
    ctx.className = 'registration-marks';
    fillBackground(ctx);

    ctx.lineWidth = 0.1;
    for (const [x, y] of [
      [36, 756],
      [576, 756],
      [576, 36],
      [36, 36],
    ] as const) {
      const [inX, inY] = [Math.sign(306 - x), Math.sign(396 - y)];
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 6 * inX, y);
      ctx.lineTo(x + 14 * inX, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - 6 * inY);
      ctx.lineTo(x, y + 14 * inY);
      ctx.stroke();
    }
    ctx.restore();
  });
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

/**
 * text rotation function
 * x y fontsize rotation (text) outputtext
 * ex: 20 300 12 80 (text1) outputtext
 */
export function outputText(
  ctx: GraphicsContext,
  x1: number,
  y1: number,
  xfont: number,
  rot: number,
  data: string,
): void {
  ctx.font = `${xfont}px serif`;
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(toRadians(rot));
  ctx.fillText(data, 0, 0);
  ctx.restore();
}

/** Label sizes in points. */
export const FONT_SIZES = { xLarge: 20, large: 12, medium: 8, small: 6, xSmall: 5 } as const;

/** Label font sizes in descending order. */
export const LABEL_SIZES: number[] = Object.values(FONT_SIZES);

/** Returns the largest label size that does not exceed size, or the smallest if none fits. */
export function labelSizeAtMost(size: number): number {
  return LABEL_SIZES.find((labelSize) => labelSize <= size) ?? LABEL_SIZES.at(-1)!;
}

/** Centre labels using their combined ink above and below the baseline, excluding marks such as dots. */
export function inkMiddleWithoutMarks(face: FontFamily, labels: string[], size: number): number {
  const boxes = labels.map((label) => shapeText(face, label, size).inkBoxWithoutMarks());
  return (Math.max(...boxes.map(({ top }) => top)) + Math.min(...boxes.map(({ bottom }) => bottom))) / 2;
}

/**
 * Find the largest size up to maxSize that fits the widest label in the padded cell. Centre the unmarked ink in the
 * padded band and keep marks within the band. Measure the cell angle in radians. Side 1 faces outwards and −1
 * inwards.
 */
export function fitLabelsInBand(
  face: FontFamily,
  labels: string[],
  innerRadius: number,
  outerRadius: number,
  cellAngle: number,
  padding: number,
  maxSize: number,
  side: 1 | -1,
): { size: number; baselineRadius: number } {
  const shaped = labels.map((label) => shapeText(face, label, 12));
  const boxes = shaped.map((label) => label.inkBox());
  const top = Math.max(...boxes.map((box) => box.top));
  const bottom = Math.min(...boxes.map((box) => box.bottom));
  const boxesWithoutMarks = shaped.map((label) => label.inkBoxWithoutMarks());
  const topWithoutMarks = Math.max(...boxesWithoutMarks.map((box) => box.top));
  const bottomWithoutMarks = Math.min(...boxesWithoutMarks.map((box) => box.bottom));
  const middle = (topWithoutMarks + bottomWithoutMarks) / 2;
  const maxWidth = Math.max(...boxes.map((box) => box.right - box.left));
  const cellWidth = (cellAngle * (innerRadius + outerRadius)) / 2;
  const size = labelSizeAtMost(
    Math.min(
      maxSize,
      (12 * (outerRadius - innerRadius - 2 * padding)) / (topWithoutMarks - bottomWithoutMarks),
      (12 * (outerRadius - innerRadius)) / (2 * Math.max(top - middle, middle - bottom)),
      (12 * (cellWidth - 2 * padding)) / maxWidth,
    ),
  );
  // Place the baseline opposite the letter tops.
  const baselineRadius = (innerRadius + outerRadius) / 2 - side * middle * (size / 12);
  return { size, baselineRadius };
}

function circleGuide(angle: number, radius: number, side: 1 | -1): [number, TextGuide] {
  // Keep the chord within 0.01 units of the arc.
  const guide: TextGuide = (place) => {
    const phi = angle + (side * place) / radius;
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    return { at: [radius * cos, radius * sin], along: [-side * sin, side * cos] };
  };
  return [Math.sqrt(8 * radius * 0.01), guide];
}

export function bentTextPoints(
  ctx: TextContext,
  face: FontFamily,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
) {
  return bentGlyphPoints(shapeText(face, text, size, ctx).glyphs(), size, ...circleGuide(angle, radius, side));
}

/** Centre the text at the given angle in radians around the origin. Side 1 faces outwards and −1 inwards. */
export function fillBentText(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  if (!(radius > 0) || !Number.isFinite(radius)) return;
  const glyphs = shapeText(face, text, size, ctx).glyphs();
  fillBentGlyphs(ctx, text, glyphs, size, 0, ...circleGuide(angle, radius, side));
}

/**
 * Centre the text at distance zero with its baseline offset above the curve. Letter tops face left along the
 * direction of travel.
 */
export function fillTextAlong(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  rise: number,
  curveAt: TextGuide,
): void {
  const glyphs = shapeText(face, text, size, ctx).glyphs();
  // A one-unit chord stays within 0.01 units of an arc of radius 12 or greater.
  fillBentGlyphs(ctx, text, glyphs, size, rise, 1, (place) => {
    const { at, along } = curveAt(place);
    const [x0, y0] = curveAt(place - 0.1).at;
    const [x1, y1] = curveAt(place + 0.1).at;
    const length = Math.hypot(x1 - x0, y1 - y0);
    return { at, along: length ? [(x1 - x0) / length, (y1 - y0) / length] : along };
  });
}

/**
 * Fills text in the current font outside a circle centred at the origin, the tops of its letters pointing away from it.
 *
 * @param textIn String to be printed
 * @param angle Angle the text is to be centered on
 * @param radius Radius of the circle
 */
export function drawOutsideCircularText(ctx: GraphicsContext, textIn: string, angle: number, radius: number): void {
  fillBentText(ctx, ctx.currentFont(), ctx.fontSize, textIn, toRadians(angle), radius, 1);
}

/**
 * Fills text in the current font inside a circle centred at the origin, the tops of its letters pointing toward it.
 *
 * @param textIn String to be printed
 * @param angle Angle the text is to be centered on
 * @param radius Radius of the circle
 */
export function drawInsideCircularText(ctx: GraphicsContext, textIn: string, angle: number, radius: number): void {
  fillBentText(ctx, ctx.currentFont(), ctx.fontSize, textIn, toRadians(angle), radius, -1);
}

/**
 * Draws a scale number in the numbers font. Abjad labels run right to left in the Arabic font
 * and keep the same left alignment as decimal labels.
 */
export function drawScaleNumber(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  size: number,
  n: number,
  draw: (label: string) => void,
): void {
  ctx.save();
  if (astrolabe.hasAbjadScales) {
    ctx.lang = 'ar';
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
  }
  ctx.font = `${size}px numbers`;
  draw(astrolabe.scaleNumber(n));
  ctx.restore();
}

/** Centre the scale number at the given angle in degrees, facing outwards (1) or inwards (−1). */
export function drawCircularScaleNumber(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  size: number,
  n: number,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  const face = scaleNumberFace(fonts, astrolabe);
  fillBentText(ctx, face, size, astrolabe.scaleNumber(n), toRadians(angle), radius, side);
}

/** Abjad scales always use the Arabic numbers font. */
export function scaleNumberFace(fonts: FontFaceSet, astrolabe: Astrolabe): FontFamily {
  return fontFor(fonts, 'numbers', astrolabe.hasAbjadScales ? 'ar' : astrolabe.inscriptionLanguage)!;
}

/** call as "x y drawSmallX" */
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

/** call as "x y cross" */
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

/** call as "x y diamond" */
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
  ctx.arc(x, y, 2, 0, 2 * Math.PI);
  ctx.fillPart();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

/** Marks a centre with a small cross, six points across by default. */
export function markCentre(ctx: GraphicsContext, x: number, y: number, width = 6): void {
  const half = width / 2;
  ctx.save();
  ctx.strokeStyle = 'currentColor';
  ctx.beginPath();
  ctx.moveTo(x, y + half);
  ctx.lineTo(x, y - half);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x + half, y);
  ctx.stroke();
  ctx.restore();
}

/** Draw the perimeter and the shackle hole, leaving the base open where it meets the mater. */
function drawThrone(ctx: GraphicsContext, traceOutline: () => void, shackleY: number, holeRadius: number): void {
  ctx.beginPath();
  traceOutline();
  ctx.closePath();
  traceHole(ctx, 0, shackleY, holeRadius);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.fillStyle = '#000000';

  ctx.beginPath();
  ctx.arc(0, shackleY, holeRadius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  traceOutline();
  ctx.stroke();
  ctx.lineWidth = 0.1;
  markCentre(ctx, 0, shackleY);
}

/** Scale the throne and its shackle hole together, using the mater radius in the original drawing. */
function classicThrone(ctx: GraphicsContext, { materRadius }: Astrolabe) {
  const scale = materRadius / 2409.45;
  const shackleY = -2752.11 * scale;
  const trace = () => {
    ctx.save();
    ctx.translate(0, shackleY);
    ctx.scale(scale, scale);
    // From the left foot, up the shoulder, around the dome and down the right side.
    ctx.moveTo(-818.6, 486);
    ctx.lineTo(-828.24, 454.22);
    ctx.bezierCurveTo(-645.26, 384.52, -515.26, 207.44, -515.26, 0);
    ctx.arc(0, 0, 485.88, Math.PI, 2 * Math.PI);
    ctx.lineTo(515.26, 0);
    ctx.bezierCurveTo(515.26, 207.44, 645.26, 384.52, 828.24, 454.22);
    ctx.lineTo(818.6, 486);
    ctx.restore();
  };
  return { trace, shackleY, holeRadius: 88.06 * scale };
}

/** Trace the octagonal mater's throne without its base. */
function traceOctagonalThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const { materRadius } = astrolabe;
  ctx.moveTo(-60, -materRadius);
  ctx.lineTo(-30, -(materRadius + 40));
  ctx.lineTo(30, -(materRadius + 40));
  ctx.lineTo(60, -materRadius);
}

/** Append the SVG segments to the current path. */
export function tracePathData(ctx: GraphicsContext, data: string): void {
  svgpath(data)
    .abs()
    .iterate((segment) => {
      if (segment[0] === 'M') ctx.moveTo(segment[1], segment[2]);
      else if (segment[0] === 'L') ctx.lineTo(segment[1], segment[2]);
      else if (segment[0] === 'Q') ctx.quadraticCurveTo(segment[1], segment[2], segment[3], segment[4]);
      else if (segment[0] === 'C') {
        ctx.bezierCurveTo(segment[1], segment[2], segment[3], segment[4], segment[5], segment[6]);
      } else if (segment[0] === 'Z') ctx.closePath();
    });
}

/** Fills engraved areas black and draws engraved lines at the page's line width. */
export function drawEngravings(ctx: GraphicsContext, { engravedAreas, engravedLines }: PartDrawing): void {
  ctx.save();
  if (engravedAreas) {
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    tracePathData(ctx, engravedAreas);
    ctx.fill();
  }
  for (const data of engravedLines) {
    ctx.beginPath();
    tracePathData(ctx, data);
    ctx.stroke();
  }
  ctx.restore();
}

/** Leave the throne holes open. Include engravings only when a face is specified and mirror the back view. */
function buildCustomThrone(ctx: GraphicsContext, drawing: PartDrawing, face?: 'front' | 'back'): void {
  if (face === 'back') ctx.scale(-1, 1);
  ctx.beginPath();
  tracePathData(ctx, drawing.outline);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart();
  ctx.fillStyle = '#000000';
  ctx.stroke();
  if (face) drawEngravings(ctx, drawing);
}

/** Omit the face for interior layers of the mater. */
export function buildThrone(ctx: GraphicsContext, astrolabe: Astrolabe, face?: 'front' | 'back'): void {
  if (!astrolabe.showThrone) return;
  ctx.save();
  const { throneForm, throneDrawing } = astrolabe;
  if (throneForm === 'octagonal') {
    drawThrone(ctx, () => traceOctagonalThrone(ctx, astrolabe), -(astrolabe.materRadius + 20), 7);
  } else if (throneForm === 'classic') {
    const { trace, shackleY, holeRadius } = classicThrone(ctx, astrolabe);
    drawThrone(ctx, trace, shackleY, holeRadius);
  } else buildCustomThrone(ctx, throneDrawing!, face);
  ctx.restore();
}

/** Clip out the throne until restore(). */
export function clipThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  if (!astrolabe.showThrone) return;
  clipOutside(ctx, () => {
    if (astrolabe.throneForm === 'octagonal') traceOctagonalThrone(ctx, astrolabe);
    else if (astrolabe.throneForm === 'classic') classicThrone(ctx, astrolabe).trace();
    else tracePathData(ctx, astrolabe.throneDrawing!.outline);
    ctx.closePath();
  });
}

/**
 * Adds an octagon with its vertices on the circle of the given radius.
 */
function traceOctagon(ctx: GraphicsContext, radius: number): void {
  ctx.moveTo(radius, 0);
  for (let i = 1; i < 8; i++) {
    ctx.lineTo(radius * Math.cos(toRadians(45 * i)), -radius * Math.sin(toRadians(45 * i)));
  }
  ctx.closePath();
}

/** The flats touch the circular limb, so the same plates and rete fit both styles. */
export function traceOctagonOutline(ctx: GraphicsContext, astrolabe: Astrolabe, inset = 0): void {
  const halfAngle = toRadians(22.5);
  ctx.save();
  ctx.rotate(halfAngle);
  traceOctagon(ctx, astrolabe.materRadius / Math.cos(halfAngle) - inset);
  ctx.restore();
}

/** Draw the mater with its pin hole. On the base, omit the line where the throne attaches. */
export function drawMaterOutline(ctx: GraphicsContext, astrolabe: Astrolabe, stopsAtThrone = false): void {
  const trace = () => {
    ctx.beginPath();
    if (astrolabe.shapeOption === 'octagonal') traceOctagonOutline(ctx, astrolabe);
    else ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  };
  trace();
  tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.save();
  if (stopsAtThrone) clipThrone(ctx, astrolabe);
  trace();
  ctx.stroke();
  ctx.restore();
}

/** On the octagon, engrave the circle and the corner decorations inside a single cut outline. */
export function drawLimbOutline(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  drawMaterOutline(ctx, astrolabe);
  if (astrolabe.shapeOption !== 'octagonal') return;
  const circle = () => ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  ctx.save();
  clipOutside(ctx, circle);
  ctx.beginPath();
  traceOctagonOutline(ctx, astrolabe, 3);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  circle();
  ctx.stroke();
}
