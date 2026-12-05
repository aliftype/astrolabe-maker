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
import { type Glyph, shapeText } from './text-layout.ts';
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
  ctx.fill('evenodd');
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

/**
 * Centre the text at the given angle in radians. Bend each glyph around its advance midpoint. Move vertical strips as
 * rigid units to preserve stem widths and Arabic joins. Side 1 faces outwards and −1 inwards.
 */
export function fillBentText(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  // Map points above the baseline to concentric circles offset by their height.
  const lineAt = (place: number, height: number): Point => {
    const phi = angle + (side * place) / radius;
    return [(radius + side * height) * Math.cos(phi), (radius + side * height) * Math.sin(phi)];
  };
  // Keep the chord within 0.01 units of the arc.
  fillBentGlyphs(ctx, face, size, text, Math.sqrt(8 * radius * 0.01), lineAt, (middle, width) => {
    const phi = angle + (side * (middle - width / 2)) / radius;
    const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
    // Unit vectors along the baseline and toward the tops of the letters.
    const tangent = side > 0 ? [-sin, cos] : [sin, -cos];
    const up = [side * cos, side * sin];
    return (u, v) => {
      const along = radius * Math.sin(u / radius);
      const above = v - side * radius * (1 - Math.cos(u / radius));
      return [radius * cos + along * tangent[0] + above * up[0], radius * sin + along * tangent[1] + above * up[1]];
    };
  });
}

/**
 * Fills text along a curve, with the middle of the text at the place 0 of the curve and its baseline a height above
 * the curve. The curve gives its point and its direction at a place along it. Each glyph is bent as in fillBentText, so
 * its baseline follows the curve, and the tops of its letters point to the left of the curve's direction.
 */
export function fillTextAlong(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  rise: number,
  curveAt: (place: number) => { at: Point; along: Point },
): void {
  // Offset the curve by the rise plus the height above the baseline. The offset is perpendicular to the chord between
  // points 0.1 units before and after the position, so its direction changes smoothly at corners.
  const lineAt = (place: number, height: number): Point => {
    const [[x0, y0], [x1, y1]] = [curveAt(place - 0.1).at, curveAt(place + 0.1).at];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const [x, y] = curveAt(place).at;
    return [x + ((rise + height) * (y1 - y0)) / length, y - ((rise + height) * (x1 - x0)) / length];
  };
  // A one-unit chord stays within 0.01 units of an arc of radius 12 or greater.
  fillBentGlyphs(ctx, face, size, text, 1, lineAt, (middle, width) => {
    const place = middle - width / 2;
    const [tx, ty] = curveAt(place).along;
    return (u, v) => {
      const [x, y] = curveAt(place + u).at;
      return [x + (v + rise) * ty, y - (v + rise) * tx];
    };
  });
}

/**
 * Bend each glyph about the midpoint of its advance. Use bendAt to move vertical strips rigidly and keep stems
 * parallel. For single-line fonts, use lineAt at the tatweel height to keep joining strokes connected.
 */
function fillBentGlyphs(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  pieceLength: number,
  lineAt: (place: number, height: number) => Point,
  bendAt: (middle: number, width: number) => (u: number, v: number) => Point,
): void {
  const glyphs = shapeText(face, text, size, ctx).glyphs();
  const width = glyphs.reduce((sum, glyph) => sum + glyph.advance, 0);
  const [tatweel] = face.primary.isSingleLine ? shapeText(face, '\u{640}', size).glyphs() : [];
  const joinHeight = tatweel?.isSingleLine ? (tatweel.outline[0]?.values[1] ?? 0) : 0;
  const traceGlyph = (glyph: Glyph) => {
    // Bend each mark with the glyph in its cluster that has a nonzero advance.
    const baseGlyph = glyphs.find(({ cluster, advance }) => cluster === glyph.cluster && advance) ?? glyph;
    const middle = baseGlyph.x + baseGlyph.advance / 2;
    const move = bendAt(middle, width);
    const bend = ([x, y]: Point): Point => {
      const [u, v] = [glyph.x + glyph.dx + x - middle, glyph.dy + y];
      if (!glyph.isSingleLine) return move(u, v);
      const [joinX, joinY] = lineAt(glyph.x + glyph.dx + x - width / 2, joinHeight);
      const [[x0, y0], [x1, y1]] = [move(u, joinHeight), move(u, v)];
      return [joinX + x1 - x0, joinY + y1 - y0];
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
  };
  // Stroke single-line glyphs using the page's line settings and the text colour. Fill other glyphs;
  // text with no glyphs fills an empty path.
  const lines = glyphs.filter((glyph) => glyph.isSingleLine);
  if (lines.length < glyphs.length || !glyphs.length) {
    ctx.beginPath();
    glyphs.filter((glyph) => !glyph.isSingleLine).forEach(traceGlyph);
    ctx.fill('nonzero', text);
  }
  if (lines.length) {
    ctx.beginPath();
    lines.forEach(traceGlyph);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke(text);
    ctx.restore();
  }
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
 * Writes a scale number at the given size with the given function, which draws its label. In abjad, the label runs
 * right to left in the Arabic numbers font, aligned on the left like digits. Otherwise it is in digits in the serif
 * font.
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
  ctx.save();
  ctx.lang = 'ar';
  ctx.font = `${size}px numbers`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  draw(astrolabe.scaleNumber(n));
  ctx.restore();
}

/**
 * Writes a scale number along a circle, centred at the given angle in degrees on the given radius, as outside text
 * (side 1) or inside text (side -1). In abjad, the label is bent in the Arabic numbers font. Otherwise it is in digits
 * in the serif font.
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
  const face = scaleNumberFace(fonts, astrolabe);
  fillBentText(ctx, face, size, astrolabe.scaleNumber(n), toRadians(angle), radius, side);
}

/** Use the Arabic number font for abjad and the serif font otherwise. */
export function scaleNumberFace(fonts: FontFaceSet, astrolabe: Astrolabe): FontFamily {
  return astrolabe.hasAbjadScales
    ? fontFor(fonts, 'numbers', 'ar')!
    : fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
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

/** Marks a centre with a small cross, six points across by default. */
export function markCentre(ctx: GraphicsContext, x: number, y: number, width = 6): void {
  const half = width / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + half);
  ctx.lineTo(x, y - half);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - half, y);
  ctx.lineTo(x + half, y);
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
 * Adds the outline of the classic throne to the path: its top, and its sides down to the line that touches the top of
 * the womb, cut where they cross it.
 */
function traceClassicThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const { innerLimbRadius, materRadius } = astrolabe;
  const cut = Math.asin(Math.min(1, (materRadius - 10 - innerLimbRadius) / 38));
  ctx.arc(0, -(materRadius + 28), 38, 0, toRadians(-180), true);
  ctx.arc(-38, -(materRadius - 10), 38, toRadians(-90), -Math.PI - cut, true);
  ctx.arc(38, -(materRadius - 10), 38, cut, toRadians(-90), true);
}

/**
 * Draws the astrolabe throne
 *
 * since   0.1
 */
export function buildMaterThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const outerRadius = astrolabe.materRadius;
  // The top of the throne and its two sides
  const arcs = [
    () => ctx.arc(0, -(outerRadius + 28), 38, 0, toRadians(-180), true),
    () => ctx.arc(-38, -(outerRadius - 10), 38, toRadians(-90), toRadians(-270), true),
    () => ctx.arc(38, -(outerRadius - 10), 38, toRadians(90), toRadians(-90), true),
  ];

  // ================ Draw Throne =================
  fillThrone(ctx, () => traceClassicThrone(ctx, astrolabe), -(outerRadius + 28));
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

/** Trace the octagonal mater's throne without its base. */
function traceOctagonalThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const { materRadius } = astrolabe;
  ctx.moveTo(-60, -materRadius);
  ctx.lineTo(-30, -(materRadius + 40));
  ctx.lineTo(30, -(materRadius + 40));
  ctx.lineTo(60, -materRadius);
}

/**
 * Draws alternatee astrolabe throne
 *
 * since   2.0
 */
export function buildMaterThrone2(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const outerRadius = astrolabe.materRadius;

  // ================ Draw Throne =================
  fillThrone(ctx, () => traceOctagonalThrone(ctx, astrolabe), -(outerRadius + 20));
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + 20), SHACKLE_RADIUS, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  traceOctagonalThrone(ctx, astrolabe);
  ctx.stroke();

  ctx.lineWidth = 0.1;
  markCentre(ctx, 0, -(outerRadius + 20));
  // ================ Draw Throne =================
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

/** Fill engraved areas black and use the page stroke width for engraved lines. */
export function drawEngravings(ctx: GraphicsContext, { engravedAreas, engravedLines }: PartDrawing): void {
  ctx.save();
  if (engravedAreas) {
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    tracePathData(ctx, engravedAreas);
    ctx.fill();
  }
  for (const { data, width } of engravedLines) {
    ctx.lineWidth = width;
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
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.stroke();
  if (face) drawEngravings(ctx, drawing);
}

/** Omit the face for interior layers of the mater. */
export function buildThrone(ctx: GraphicsContext, astrolabe: Astrolabe, face?: 'front' | 'back'): void {
  if (!astrolabe.showThrone) return;
  ctx.save();
  const { throneForm, throneDrawing } = astrolabe;
  if (throneForm === 'octagonal') buildMaterThrone2(ctx, astrolabe);
  else if (throneForm === 'classic') buildMaterThrone(ctx, astrolabe);
  else buildCustomThrone(ctx, throneDrawing!, face);
  ctx.restore();
}

/** Clip out the throne until restore(). */
export function clipThrone(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  if (!astrolabe.showThrone) return;
  clipOutside(ctx, () => {
    if (astrolabe.throneForm === 'octagonal') traceOctagonalThrone(ctx, astrolabe);
    else if (astrolabe.throneForm === 'classic') traceClassicThrone(ctx, astrolabe);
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
  ctx.fill('evenodd');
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
