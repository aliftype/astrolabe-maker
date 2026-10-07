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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/util/ZodiacSigns.java
 */

import type { GraphicsContext } from './graphics-context.ts';

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

/** Scale the tallest sign to fit the original 28-unit bitmap height. */
const SIZE = 30;

/**
 * Retrieves the requested glyph by number and passes the data to the print function
 * @param sign sign number
 * @param x x location
 * @param y y location
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignNumAt(
  ctx: GraphicsContext,
  sign: number,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
): void;
/**
 * Retrieves the requested glyph by number and passes the data to the print function
 * @param sign Sign number
 * @param location Location to print sign
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignNumAt(
  ctx: GraphicsContext,
  sign: number,
  location: { x: number; y: number },
  scaleX: number,
  scaleY: number,
): void;
export function placeSignNumAt(
  ctx: GraphicsContext,
  sign: number,
  ...args:
    | [x: number, y: number, scaleX: number, scaleY: number]
    | [location: { x: number; y: number }, scaleX: number, scaleY: number]
): void {
  if (args.length === 4) {
    const [x, y, scaleX, scaleY] = args;
    const loc = { x, y };
    placeSignNumAt(ctx, sign, loc, scaleX, scaleY);
    return;
  }

  const [location, scaleX, scaleY] = args;
  place(ctx, sign, location, scaleX, scaleY);
}

/**
 * Retrieves the requested glyph by name and passes the data to the print function
 * @param sign Name of sign
 * @param location Location to print sign
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignAt(
  ctx: GraphicsContext,
  sign: string,
  location: { x: number; y: number },
  scaleX: number,
  scaleY: number,
): void {
  place(ctx, SIGNS.indexOf(sign) + 1, location, scaleX, scaleY);
}

/**
 * Draws the requested sign centered on given location at given scale
 */
function place(
  ctx: GraphicsContext,
  sign: number,
  location: { x: number; y: number },
  scaleX: number,
  scaleY: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.translate(location.x, location.y);
  ctx.scale(scaleX, scaleY);
  if (sign >= 1 && sign <= 12) {
    // U+2648 is Aries. U+FE0E selects the text glyph.
    const text = String.fromCodePoint(0x2647 + sign) + '\uFE0E';
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.font = `${SIZE}px Noto Sans Symbols`;
    ctx.textAlign = 'center';
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(text);
    ctx.fillText(text, 0, (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2);
  }
  ctx.restore();
}
