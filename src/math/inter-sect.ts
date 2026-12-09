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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/math/InterSect.java
 */

import { toDegrees } from './astro-math.ts';

/**
 * Given two circles defined by center and radius, this class will return the intersection
 * points and intersection angles
 *
 * @author    Timothy J. Mitchell (wymarc@hotmail.com) (Modified from other sources-see below)
 *
 * link      https://www.astrolabeproject.com
 * link      https://web.archive.org/web/20170315132439/http://www.astrolabes.org/
 *
 *
 * version   3.0
 *
 * This is a mashup of the following two routines with some of my own additions:
 *   Some code ported from C xsect routine by James Morrison published in The Astrolabe: page 378-380
 *   Most code ported from C circle_circle_intersection routine by Tim Voght
 *   And then the lot ported back to Java.
 */
export class InterSect {
  xi = 0;
  yi = 0;
  xiPrime = 0;
  yiPrime = 0;
  private angle1 = 0;
  private angle2 = 0;
  intersection = false;

  getAngle1(): number {
    return toDegrees(this.angle1);
  }

  getAngle2(): number {
    return toDegrees(this.angle2);
  }

  private polar(num: number, den: number): number {
    // Polar Arctangent
    let ang = Math.atan2(num, den);
    if (ang < 0.0) {
      ang = ang + 2.0 * Math.PI;
    }

    return ang;
  }

  /**
   * Computes Intersection of two circles
   *
   * @param x0 drawing circle center X
   * @param y0 drawing circle center Y
   * @param r0 drawing circle radius
   *
   * @param x1 clipping circle center X
   * @param y1 clipping circle center Y
   * @param r1 clipping circle radius
   */
  constructor(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
    /* dx and dy are the vertical and horizontal distances between
     * the circle centers.
     */
    const dx = x1 - x0;
    const dy = y1 - y0;

    /* Determine the straight-line distance between the centers. */
    const d = Math.sqrt(dy * dy + dx * dx);

    /* Check for solvability. */
    // Concentric circles have no isolated intersections.
    if (d === 0) return;
    if (d > r0 + r1) {
      /* no solution. circles do not intersect. */
      this.intersection = false;
      return;
    }
    if (d < Math.abs(r0 - r1)) {
      /* no solution. one circle is contained in the other */
      this.intersection = false;
      return;
    }

    /* 'point 2' is the point where the line through the circle
     * intersection points crosses the line between the circle
     * centers.
     */

    /* Determine the distance from point 0 to point 2. */
    const a = (r0 * r0 - r1 * r1 + d * d) / (2.0 * d);

    /* Determine the coordinates of point 2. */
    const x2 = x0 + (dx * a) / d;
    const y2 = y0 + (dy * a) / d;

    /* Determine the distance from point 2 to either of the
     * intersection points.
     */
    const h = Math.sqrt(r0 * r0 - a * a);

    /* Now determine the offsets of the intersection points from
     * point 2.
     */
    const rx = -dy * (h / d);
    const ry = dx * (h / d);

    /* Determine the absolute intersection points. */
    this.xi = x2 + rx;
    this.xiPrime = x2 - rx;
    this.yi = y2 + ry;
    this.yiPrime = y2 - ry;

    // Calculate intersection angles
    // first determine the intersections from the center of the circle to be drawn
    const xi1 = this.xi - x0;
    const xiPrime1 = this.xiPrime - x0;
    const yi1 = this.yi - y0;
    const yiPrime1 = this.yiPrime - y0;

    let A1: number;
    if (xi1 !== 0.0) {
      //Calculate first angle
      A1 = this.polar(yi1, xi1);
    } else {
      if (yi1 > 0.0) {
        A1 = Math.PI / 2.0; //x1 = 0 => a = 90 or 270
      } else {
        A1 = (3.0 * Math.PI) / 2.0;
      }
    }

    let A2: number;
    if (xiPrime1 !== 0.0) {
      //Calculate second angle
      A2 = this.polar(yiPrime1, xiPrime1);
    } else {
      if (yiPrime1 > 0.0) A2 = Math.PI / 2.0;
      else A2 = (3.0 * Math.PI) / 2.0;
    }

    // Store returned values
    this.angle1 = A1;
    this.angle2 = A2;

    // Sort returned values
    if (this.angle1 > this.angle2) {
      //swap (angle1,angle2) ;
      const hold = this.angle1;
      this.angle1 = this.angle2;
      this.angle2 = hold;
    }
    this.intersection = true; //Return shows there is an intersection
  }
}
