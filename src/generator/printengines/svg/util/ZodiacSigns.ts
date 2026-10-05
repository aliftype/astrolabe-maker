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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/util/ZodiacSigns.java
 */

import type { PostScript } from './PostScript.ts';

const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

// Scale the tallest sign to fit the original 28-unit bitmap height.
const SIZE = 30;

/**
 * Retrieves the requested glyph by number and passes the data to the print function
 * @param sign sign number
 * @param x x location
 * @param y y location
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignNumAt(ps: PostScript, sign: number, x: number, y: number, scaleX: number, scaleY: number): void;
/**
 * Retrieves the requested glyph by number and passes the data to the print function
 * @param sign Sign number
 * @param location Location to print sign
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignNumAt(ps: PostScript, sign: number, location: { x: number; y: number }, scaleX: number, scaleY: number): void;
export function placeSignNumAt(
  ps: PostScript,
  sign: number,
  ...args: [x: number, y: number, scaleX: number, scaleY: number] | [location: { x: number; y: number }, scaleX: number, scaleY: number]
): void {
  if (args.length === 4) {
    const [x, y, scaleX, scaleY] = args;
    const loc = { x, y };
    placeSignNumAt(ps, sign, loc, scaleX, scaleY);
    return;
  }

  const [location, scaleX, scaleY] = args;
  place(ps, sign, location, scaleX, scaleY);
}

/**
 * Retrieves the requested glyph by name and passes the data to the print function
 * @param sign Name of sign
 * @param location Location to print sign
 * @param scaleX Size scaling for X
 * @param scaleY Size scaling for Y
 */
export function placeSignAt(ps: PostScript, sign: string, location: { x: number; y: number }, scaleX: number, scaleY: number): void {
  place(ps, SIGNS.indexOf(sign) + 1, location, scaleX, scaleY);
}

/**
 * Draws the requested sign centered on given location at given scale
 */
function place(ps: PostScript, sign: number, location: { x: number; y: number }, scaleX: number, scaleY: number): void {
  ps.gSave();
  ps.newPath();
  ps.translate(location.x, location.y);
  ps.scale(scaleX, scaleY);
  if (sign >= 1 && sign <= 12) {
    // U+2648 is Aries. U+FE0E selects the text glyph.
    const text = String.fromCodePoint(0x2647 + sign) + '\uFE0E';
    ps.setGray(0);
    ps.setSymbolFont(SIZE);
    const { bottom, top } = ps.inkBox(text);
    ps.moveTo(0, -(bottom + top) / 2);
    ps.show(text, 'middle');
  }
  ps.gRestore();
}
