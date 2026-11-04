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

import type { Astrolabe } from '../astrolabe.ts';
import { toRadians } from '../math/astro-math.ts';
import type { FontFace, FontFaceSet } from './font.ts';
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
  // The paper stays white when the shapes of the parts are filled grey.
  const { fillsShapes } = ctx;
  ctx.fillsShapes = false;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.fillsShapes = fillsShapes;
}

/** Pin hole radius. */
export const PIN_HOLE_RADIUS = 5;

/** Add a circular hole for an even–odd fill. */
function traceHole(ctx: GraphicsContext, x: number, y: number, radius: number): void {
  ctx.moveTo(x + radius, y);
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
}

/** Add a pin hole at the specified point or at the pivot. */
export function tracePinHole(ctx: GraphicsContext, x = 0, y = 0): void {
  traceHole(ctx, x, y, PIN_HOLE_RADIUS);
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

/** Marks a hole for a pin: a circle with a small cross at its centre. */
export function markHole(ctx: GraphicsContext, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, PIN_HOLE_RADIUS, 0, 2 * Math.PI);
  ctx.stroke();
  markCentre(ctx, x, y);
}

/** Mark the pin hole at the origin. */
export function markPivot(ctx: GraphicsContext): void {
  markHole(ctx, 0, 0);
}

/**
 * Draws four registration marks to ease assembly and fills background, in a group of the class registration-marks
 */
export function registrationMarks(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  if (!astrolabe.showRegistrationMarks) return;
  ctx.className = 'registration-marks';
  // ================ Draw Registration Marks =================
  // Fills the page (8.5" x 11") with white.
  fillBackground(ctx);

  // Marks the page (8.5" x 11") with corner Reg marks
  // Registration Marks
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
  //612 x 792
  // ================ End Registration Marks =================
  ctx.className = null;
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

type Point = [x: number, y: number];

/** Splits a Bézier curve, given by its control points, at t with de Casteljau's algorithm. */
function splitBezier(points: Point[], t: number): [Point[], Point[]] {
  const lerp = ([x0, y0]: Point, [x1, y1]: Point): Point => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  const [left, right] = [[points[0]], [points[points.length - 1]]];
  let level = points;
  while (level.length > 1) {
    const previous = level;
    level = previous.slice(1).map((point, k) => lerp(previous[k], point));
    left.push(level[0]);
    right.unshift(level[level.length - 1]);
  }
  return [left, right];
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
export function inkMiddleWithoutMarks(face: FontFace, labels: string[], size: number): number {
  const boxes = labels.map((label) => face.inkBoxWithoutMarks(label, size));
  return (Math.max(...boxes.map(({ top }) => top)) + Math.min(...boxes.map(({ bottom }) => bottom))) / 2;
}

/**
 * Find the largest size up to maxSize that fits the widest label in the padded cell. Centre the unmarked ink in the
 * padded band and keep marks within the band. Measure the cell angle in radians. Side 1 faces outwards and −1
 * inwards.
 */
export function fitLabelsInBand(
  face: FontFace,
  labels: string[],
  innerRadius: number,
  outerRadius: number,
  cellAngle: number,
  padding: number,
  maxSize: number,
  side: 1 | -1,
): { size: number; baselineRadius: number } {
  const boxes = labels.map((label) => face.inkBox(label, 12));
  const top = Math.max(...boxes.map((box) => box.top));
  const bottom = Math.min(...boxes.map((box) => box.bottom));
  const boxesWithoutMarks = labels.map((label) => face.inkBoxWithoutMarks(label, 12));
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

/**
 * Centre the text at the given angle in radians. Bend each glyph around its advance midpoint. Move vertical strips as
 * rigid units to preserve stem widths and Arabic joins. Side 1 faces outwards and −1 inwards.
 */
export function fillBentText(
  ctx: GraphicsContext,
  face: FontFace,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  const glyphs = face.glyphs(text, size, ctx);
  const width = glyphs.reduce((sum, glyph) => sum + glyph.advance, 0);
  // Outline segments are bent in pieces of at most 0.04 em, each drawn as one curve.
  const pieceLength = 0.04 * size;
  ctx.beginPath();
  glyphs.forEach((glyph) => {
    // Bend each mark with the glyph in its cluster that has a nonzero advance.
    const baseGlyph = glyphs.find(({ cluster, advance }) => cluster === glyph.cluster && advance) ?? glyph;
    const middle = baseGlyph.x + baseGlyph.advance / 2;
    const phi = angle + (side * (middle - width / 2)) / radius;
    const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
    // Unit vectors along the baseline and toward the tops of the letters.
    const tangent = side > 0 ? [-sin, cos] : [sin, -cos];
    const up = [side * cos, side * sin];
    const bend = ([x, y]: Point): Point => {
      const u = glyph.x + glyph.dx + x - middle;
      const along = radius * Math.sin(u / radius);
      const above = glyph.dy + y - side * radius * (1 - Math.cos(u / radius));
      return [radius * cos + along * tangent[0] + above * up[0], radius * sin + along * tangent[1] + above * up[1]];
    };
    let current: Point = [0, 0];
    for (const { type, values } of glyph.outline) {
      const points: Point[] = [current];
      for (let k = 0; k < values.length; k += 2) points.push([values[k], values[k + 1]]);
      if (type === 'M') ctx.moveTo(...bend(points[1]));
      if (type === 'Z') ctx.closePath();
      if (type === 'L' || type === 'Q' || type === 'C') {
        const distances = points.slice(1).map(([x, y], k) => Math.hypot(x - points[k][0], y - points[k][1]));
        const length = distances.reduce((sum, distance) => sum + distance, 0);
        let remainingPoints = points;
        for (let pieces = Math.max(1, Math.ceil(length / pieceLength)); pieces > 0; pieces--) {
          const [part, remainder] =
            pieces > 1 ? splitBezier(remainingPoints, 1 / pieces) : [remainingPoints, remainingPoints];
          const [a, b, c, d] = part.map(bend);
          if (type === 'L') {
            // A straight piece bends into an arc, drawn as a quadratic curve through its bent midpoint.
            const m = bend([(part[0][0] + part[1][0]) / 2, (part[0][1] + part[1][1]) / 2]);
            ctx.quadraticCurveTo(2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2, ...b);
          } else if (type === 'Q') {
            ctx.quadraticCurveTo(...b, ...c);
          } else {
            ctx.bezierCurveTo(...b, ...c, ...d);
          }
          remainingPoints = remainder;
        }
      }
      if (type !== 'Z') current = points[points.length - 1];
    }
  });
  ctx.fill();
}

/**
 * Calls PS routine to print circular text: outsidecircletext
 *
 * @param textIn String to be printed
 * @param pointSize Pointsize the string was set to
 * @param angle Angle the text is to be centered on
 * @param radius Radius of the circle
 */
export function drawOutsideCircularText(
  ctx: GraphicsContext,
  textIn: string,
  pointSize: number,
  angle: number,
  radius: number,
): void {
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
 * @param textIn String to be printed
 * @param pointSize Pointsize the string was set to
 * @param angle Angle the text is to be centered on
 * @param radius Radius of the circle
 */
export function drawInsideCircularText(
  ctx: GraphicsContext,
  textIn: string,
  pointSize: number,
  angle: number,
  radius: number,
): void {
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

/**
 * Writes a scale number at the given size with the given function, which draws its label. In abjad, the label runs
 * right to left in the Arabic font with its number features, aligned on the left like digits. Otherwise it is in digits
 * in the serif font.
 */
export function drawScaleNumber(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  size: number,
  n: number,
  draw: (label: string) => void,
): void {
  if (!astrolabe.hasAbjadScales) {
    ctx.font = `${size}px serif`;
    draw(astrolabe.scaleNumber(n));
    return;
  }
  const face = fonts.get('arabic')!;
  ctx.save();
  ctx.setFont(face.forNumbers());
  ctx.font = `${size}px arabic`;
  ctx.direction = 'rtl';
  ctx.lang = 'ar';
  ctx.textAlign = 'left';
  draw(astrolabe.scaleNumber(n));
  ctx.restore();
  ctx.setFont(face);
}

/**
 * Writes a scale number along a circle, centred at the given angle in degrees on the given radius, as outside text
 * (side 1) or inside text (side -1). In abjad, the label is bent in the Arabic font with its number features. Otherwise
 * it is in digits in the serif font.
 */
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
  if (astrolabe.hasAbjadScales) {
    const face = fonts.get('arabic')!.forNumbers();
    fillBentText(ctx, face, size, astrolabe.scaleNumber(n), toRadians(angle), radius, side);
  } else {
    ctx.font = `${size}px serif`;
    if (side === 1) drawOutsideCircularText(ctx, astrolabe.scaleNumber(n), size, angle, radius);
    else drawInsideCircularText(ctx, astrolabe.scaleNumber(n), size, angle, radius);
  }
}

/** Returns the face the scale numbers are drawn in: the Arabic font's number face in abjad, or else the serif font. */
export function scaleNumberFace(fonts: FontFaceSet, astrolabe: Astrolabe): FontFace {
  return astrolabe.hasAbjadScales ? fonts.get('arabic')!.forNumbers() : fonts.get('serif')!;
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
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

/** The radius of the hole in the throne for the shackle. */
const SHACKLE_RADIUS = 7;

/** Marks a centre with a small cross, six points across. */
export function markCentre(ctx: GraphicsContext, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 3);
  ctx.lineTo(x, y - 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 3, y);
  ctx.stroke();
}

/** Fills a throne white, but for the hole for the shackle at the given height, to cover what is drawn under it. */
function fillThrone(ctx: GraphicsContext, traceOutline: () => void, shackleY: number): void {
  ctx.beginPath();
  traceOutline();
  ctx.closePath();
  traceHole(ctx, 0, shackleY, SHACKLE_RADIUS);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.fillStyle = '#000000';
}

/**
 * Draws the astrolabe throne
 *
 * since   0.1
 */
export function buildMaterThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const innerRadius = (72 * astrolabe.plateDiameter) / 2;
  const limb = 72 * astrolabe.limbWidth;
  const outerRadius = innerRadius + limb;
  // The top of the throne and its two sides
  const arcs = [
    () => ctx.arc(0, -(outerRadius + 28), 38, 0, toRadians(-180), true),
    () => ctx.arc(-38, -(outerRadius - 10), 38, toRadians(-90), toRadians(-270), true),
    () => ctx.arc(38, -(outerRadius - 10), 38, toRadians(90), toRadians(-90), true),
  ];

  // The fill ends on the line that touches the top of the womb, cutting the sides where they cross it.
  const cut = Math.asin(Math.min(1, (outerRadius - 10 - innerRadius) / 38));

  // ================ Draw Throne =================
  fillThrone(
    ctx,
    () => {
      arcs[0]();
      ctx.arc(-38, -(outerRadius - 10), 38, toRadians(-90), -Math.PI - cut, true);
      ctx.arc(38, -(outerRadius - 10), 38, cut, toRadians(-90), true);
    },
    -(outerRadius + 28),
  );
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 28), SHACKLE_RADIUS, 0, 2 * Math.PI);
  ctx.stroke();
  for (const arc of arcs) {
    ctx.beginPath();
    arc();
    ctx.stroke();
  }
  ctx.lineWidth = 0.1;
  markCentre(ctx, 0, -(outerRadius + 28));
  // ================ Draw Throne =================
}

/**
 * Draws alternatee astrolabe throne
 *
 * since   2.0
 */
export function buildMaterThrone2(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const innerRadius = (72 * astrolabe.plateDiameter) / 2;
  const limb = 72 * astrolabe.limbWidth;
  const outerRadius = innerRadius + limb;
  // The sides and the top of the throne
  const traceSides = () => {
    ctx.moveTo(-60, -outerRadius);
    ctx.lineTo(-30, -(outerRadius + 40));
    ctx.lineTo(30, -(outerRadius + 40));
    ctx.lineTo(60, -outerRadius);
  };

  // ================ Draw Throne =================
  fillThrone(ctx, traceSides, -(outerRadius + 20));
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 20), SHACKLE_RADIUS, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  traceSides();
  ctx.stroke();

  ctx.lineWidth = 0.1;
  markCentre(ctx, 0, -(outerRadius + 20));
  // ================ Draw Throne =================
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

/** Draw the mater with its pin hole. */
export function drawMaterOutline(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const trace = () => {
    ctx.beginPath();
    if (astrolabe.shapeOption === 'octagonal') traceOctagonOutline(ctx, astrolabe);
    else ctx.arc(0, 0, astrolabe.materRadius, 0, 2 * Math.PI);
  };
  trace();
  tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.save();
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
