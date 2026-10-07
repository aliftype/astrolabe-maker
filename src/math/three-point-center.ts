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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/math/ThreePointCenter.java
 */

/**
 * Given three points on a plain, this class will compute the common center and the radius
 * of the circle than is defined by those points
 *
 * Date:      1 October 2011
 * Author    Timothy J. Mitchell (wymarc@gmail.com)
 *
 * (Modified from other sources-see below)
 *
 * This is modification based loosely on the C example code circle3 routine by
 * James Morrison published in The Astrolabe
 *
 * Notes:
 *
 * There are two boundary conditions that must be dealt with:
 * 	1. If two of the points have the same y-axis co-ordinate (i.e. 12,7; 87,7)
 * this can cause a divide-by-zero error in the code
 *
 * 	2. If all three points lie on the same line, there is no circle that they define.
 */
export class ThreePointCenter {
  center: { x: number; y: number } = { x: 0, y: 0 };
  radius = 0;
  isCircle = true;

  constructor(point1: { x: number; y: number }, point2: { x: number; y: number }, point3: { x: number; y: number }) {
    let pointZ: { x: number; y: number };

    // first check to see if the three points are on the same line
    // Use two points to derive the equation of a line between those points
    // then see if the third point is on that line
    if ((point1.x === point2.x && point2.x === point3.x) || (point1.y === point2.y && point2.y === point3.y)) {
      //is a straight horz or vert line
      this.isCircle = false;
      return;
    }

    //Check to make sure point2.x does not equal point3.x. if equal swap out for point3
    if (point2.x === point1.x) {
      // swap
      if (point2.x !== point3.x) {
        // swap point2 and point3
        pointZ = point3;
        point3 = point2;
        point2 = pointZ;
      } else {
        // swap point1 and point3
        pointZ = point3;
        point3 = point1;
        point1 = pointZ;
      }
    }

    // now test to see if point3 is on the same line as point1 and point2
    const slope = (point2.y - point1.y) / (point2.x - point1.x);
    const intercept = point1.y - slope * point1.x;

    if (point3.y === slope * point3.x + intercept) {
      //y = mx+b
      //all three points on one line
      this.isCircle = false;
      return;
    }

    // next check to see if point2.y is the same as point1.y or if
    // point3.y is the same as point1.y if so there is a divide-by-zero
    // problem that can be solved by swapping points around.
    // we check above to see if the points were on a horz or vert line, so if
    // point2.y is the same as point1.y then point3.y can't be etc

    if (point2.y === point1.y) {
      // swap point1 and point3
      pointZ = point3;
      point3 = point1;
      point1 = pointZ;
    } else if (point3.y === point1.y) {
      // swap point1 and point2
      pointZ = point2;
      point2 = point1;
      point1 = pointZ;
    }

    // Find point equidistant from point1, point2 and point 3

    const deltaX1 = point2.x - point1.x;
    const deltaY1 = point2.y - point1.y;
    const temp1 = (point2.x * point2.x - point1.x * point1.x + point2.y * point2.y - point1.y * point1.y) / 2.0;
    const deltaX2 = point3.x - point1.x;
    const deltaY2 = point3.y - point1.y;
    const temp2 = (point3.x * point3.x - point1.x * point1.x + point3.y * point3.y - point1.y * point1.y) / 2.0;

    // solve for X
    this.center.x = (temp1 / deltaY1 - temp2 / deltaY2) / (deltaX1 / deltaY1 - deltaX2 / deltaY2);

    // solve for Y
    this.center.y = (temp1 - deltaX1 * this.center.x) / deltaY1;

    this.radius = Math.sqrt(
      (this.center.x - point1.x) * (this.center.x - point1.x) + (this.center.y - point1.y) * (this.center.y - point1.y),
    );
  }
}
