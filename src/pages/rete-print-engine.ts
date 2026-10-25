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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RetePrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { elongate, insertKashida } from '../kashida.ts';
import { Star } from '../star.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toDegrees, toRadians } from '../math/astro-math.ts';
import type { Font, FontSet } from '../graphics/font.ts';
import { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import * as ZodiacSigns from '../graphics/zodiac-signs.ts';

/**
 * Class object to define a line on the ecliptic
 */
class EclipticLine {
  start: { x: number; y: number };
  end: { x: number; y: number };

  /**
   * Constructor for the EclipticLine object
   *
   * @param start Beginning point
   * @param end Beginning point
   */
  constructor(start: { x: number; y: number }, end: { x: number; y: number }) {
    this.start = { x: start.x, y: start.y };
    this.end = { x: end.x, y: end.y };
  }
}

/**
 * Draws the Rete outlines
 */
function buildRete(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  const plateEdge = astrolabe.innerLimbRadius;
  const capricorn = astrolabe.capricornRadius;
  const cancer = astrolabe.cancerRadius;
  const equator = astrolabe.equatorRadius;
  const reteType = astrolabe.reteType;

  // ==================== Create Rete ====================

  if (reteType === 'classic' || reteType === 'classic-with-zodiac') {
    // draw outer circle at radius of Tropic of Capricorn
    // Draw outer circle
    ctx.strokeStyle = ctx.fillStyle = '#b3b3b3';
    ctx.beginPath();
    ctx.arc(0, 0, plateEdge, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, plateEdge - 15, 0, 2 * Math.PI);
    ctx.fill();

    // compute locaton of zodiac ring and draw it
    // Draw Zodiac

    const zodiacRadius = (capricorn + cancer) / 2.0;
    const deltaY = capricorn - zodiacRadius;

    // move center to zodiac center
    ctx.translate(0, -deltaY);
    // draw whitespace around zodiac
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, zodiacRadius + 20, 0, 2 * Math.PI);
    ctx.fill();
    // draw zodiac ring and remove center
    ctx.strokeStyle = ctx.fillStyle = '#b3b3b3';
    ctx.beginPath();
    ctx.arc(0, 0, zodiacRadius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, zodiacRadius - 25, 0, 2 * Math.PI);
    ctx.fill();
    // re-center
    ctx.translate(0, deltaY);

    // Mark center pivot
    ctx.strokeStyle = ctx.fillStyle = '#b3b3b3';
    // Mark rule pivot
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, 2 * Math.PI);
    ctx.fill();

    // mark index
    // Mark index
    ctx.beginPath();
    ctx.moveTo(-8, -(plateEdge - 30));
    ctx.lineTo(-8, -(plateEdge - 4));
    ctx.lineTo(-4, -plateEdge);
    ctx.lineTo(4, -plateEdge);
    ctx.lineTo(8, -(plateEdge - 4));
    ctx.lineTo(8, -(plateEdge - 30));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(0, -(plateEdge - 7));
    ctx.lineTo(0, -plateEdge);
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = '#b3b3b3';

    // mark vertical support
    ctx.lineWidth = 10;
    // Mark vertical
    ctx.beginPath();
    ctx.moveTo(5, -equator);
    ctx.lineTo(5, -55);
    ctx.lineTo(-5, -55);
    ctx.lineTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.lineTo(5, 75);
    ctx.lineTo(-5, 75);
    ctx.lineTo(-5, equator);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, equator);
    ctx.lineTo(5, capricorn);
    ctx.stroke();

    // mark horizonal support
    // Mark Horizonal
    ctx.beginPath();
    ctx.moveTo(-capricorn, 5);
    ctx.lineTo(-120, 5);
    ctx.lineTo(-120, -5);
    ctx.lineTo(-60, -5);
    ctx.lineTo(-60, 5);
    ctx.lineTo(60, 5);
    ctx.lineTo(60, -5);
    ctx.lineTo(120, -5);
    ctx.lineTo(120, 5);
    ctx.lineTo(capricorn, 5);
    ctx.stroke();

    // draw top arc
    ctx.beginPath();
    ctx.moveTo(105, -140);
    ctx.arc(0, 0, equator + 5, toRadians(-60), toRadians(-120), true);
    ctx.lineTo(-105, -140);
    ctx.stroke();

    // draw bottom arc
    ctx.beginPath();
    ctx.moveTo(-180, 110);
    ctx.arc(0, 0, equator + 5, toRadians(-210), toRadians(-330), true);
    ctx.lineTo(180, 110);
    ctx.stroke();

    // draw top supports
    ctx.beginPath();
    ctx.moveTo(-170, -120);
    ctx.lineTo(-125, -100);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(170, -120);
    ctx.lineTo(125, -100);
    ctx.stroke();

    ctx.lineWidth = 0.1;
  }
  // mark pivot point
  // Mark pivot
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, 5);
  ctx.stroke();

  //mark rim of rete
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(0, 0, plateEdge, 0, 2 * Math.PI);
  ctx.stroke();

  // ==================== End Create Rete ====================
}

/**
 * Draws the Zodiac on the rete
 *
 *  Calculates the end points for the lines that represent each degree of solar
 *  longitude around the ecliptic and stores the coordinates in the
 *  ArrayList<EclipticLine> eclipticTic.
 *  The coordinates of the inner end of the lines at 10 and 20 deg are stored in
 *  the array "label" to define the position of the labels. The ecliptic divisions
 *  are the same for north and south latitudes.
 */
function zodiac(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe): void {
  let lin: number;
  let gl: number;
  let xro: number;
  let yro: number;
  let i: number;
  let j: number; //counter for ten degree lines
  let k: number; // counter for fifteen degree lines (zodiac names)
  let tenLine: boolean;
  let fifteenLine: boolean;

  let lonLine: { b: number; xb: number; yb: number; rr: number };

  const label: { angle: number; x: number; y: number }[] = [];
  const name: { angle: number; x: number; y: number }[] = [];

  const eclipticTic: EclipticLine[] = [];

  // Sidereal time pointer
  let ticStart = { x: -astrolabe.innerLimbRadius, y: 0.0 };
  let ticEnd = { x: -astrolabe.equatorRadius + astrolabe.LONGL, y: 0.0 };
  let tic = new EclipticLine(ticStart, ticEnd);
  eclipticTic.push(tic);

  //Count ecliptic lines
  j = 0;
  k = 0;

  // Calculate geocentric longitude for each degree from Aries 0
  for (i = 1; i <= 360; i++) {
    gl = (i + 180) % 360;
    lonLine = ecliptic(astrolabe, gl); //Get line for longitude

    // Calculate line ends and tic length
    tenLine = false;
    fifteenLine = false;
    if (i % 30 === 0) {
      lin = astrolabe.LONGL;
    } else {
      if (i % 10 === 0) {
        lin = astrolabe.TENL;
        tenLine = true;
      } else if (i % 5 === 0) {
        lin = astrolabe.MED;
        if (i % 15 === 0) {
          // if 15 degree mark place note for Names
          fifteenLine = true;
        }
      } else {
        lin = astrolabe.SHORT;
      }
    }
    ticStart = { x: lonLine.xb, y: lonLine.yb };
    xro = (lonLine.rr - lin) * Math.cos(lonLine.b);
    yro = (lonLine.rr - lin) * Math.sin(lonLine.b);
    ticEnd = { x: xro, y: yro };
    tic = new EclipticLine(ticStart, ticEnd);
    eclipticTic.push(tic);

    if (tenLine) {
      //Save 10 deg positions for labels
      label[j] = { angle: toDegrees(lonLine.b), x: xro, y: yro };
      j++;
    }

    if (fifteenLine) {
      //Save 15 deg positions for Names
      name[k] = { angle: toDegrees(lonLine.b), x: xro, y: yro };
      k++;
    }
  }

  //draw ecliptic
  // ================ Draw Ecliptic Zodiac =================

  // compute locaton of zodiac ring and draw it
  ctx.beginPath();
  // Draw Zodiac
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2.0;
  const deltaY = astrolabe.capricornRadius - zodiacRadius;
  // move center to zodiac center
  ctx.translate(0, -deltaY);
  // draw zodiac ring
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  ctx.arc(0, 0, zodiacRadius, 0, 2 * Math.PI);
  ctx.stroke();
  // re-center
  ctx.translate(0, deltaY);

  // The 3° scale has cells. Only the sidereal time pointer is common to both scales.
  const useCells = astrolabe.eclipticDivision === 3;
  for (const thisTic of useCells ? eclipticTic.slice(0, 1) : eclipticTic) {
    ctx.beginPath();
    ctx.moveTo(thisTic.start.x, -thisTic.start.y);
    ctx.lineTo(thisTic.end.x, -thisTic.end.y);
    ctx.stroke();
  }
  if (useCells) divideEclipticRing(ctx, astrolabe, zodiacRadius);

  // translate positions saved in label[] and names[] from centered on rete to
  // centered on ecliptic, then compute angle for each
  //
  // Note that deltaY contains the y coord diffence and the x coord diff is 0

  // translate
  for (i = 0; i < 24; i++) {
    label[i].y = label[i].y - deltaY;
  }
  for (i = 0; i < 12; i++) {
    name[i].y = name[i].y - deltaY;
  }

  //compute angle from 0,0 to x,y , with angle measured from left horizontal anticlockwise
  // var angle = Math.atan2(y2 - y1,x2 - x1);
  for (i = 0; i < 24; i++) {
    label[i].angle = toDegrees(Math.atan2(label[i].y - 0, label[i].x - 0));
  }
  for (i = 0; i < 12; i++) {
    name[i].angle = toDegrees(Math.atan2(name[i].y - 0, name[i].x - 0));
  }

  // Reverse both the signs and their degree scales in the southern hemisphere.
  const isSouthern = astrolabe.location.latHemisphere === 'S';
  let marking: number;
  // center on ecliptic
  ctx.translate(0, -deltaY);
  if (useCells) {
    numberEclipticCells(ctx, fonts, astrolabe, zodiacRadius);
  } else {
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    //mark ten degree lines
    marking = isSouthern ? 20 : 10;
    for (i = 0; i < 24; i++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        astrolabe.scaleNumber(marking),
        FONT_SIZES.xSmall,
        -label[i].angle,
        zodiacRadius - 12,
      );
      marking = marking === 10 ? 20 : 10;
    }
  }
  if (astrolabe.reteType === 'classic-with-zodiac') {
    //Mark Zodiac Symbols
    ctx.save();
    ctx.rotate(toRadians(90));
    for (i = 0; i <= 11; i++) {
      ctx.save();
      ctx.rotate(toRadians(-name[i].angle));
      ZodiacSigns.placeSignNumAt(ctx, isSouthern ? 12 - i : i + 1, 0.0, -(zodiacRadius - 17), 0.4, 0.4);
      ctx.restore();
    }
    ctx.restore();
  } else if (astrolabe.inscriptionLanguage === 'arabic') {
    labelArabicSigns(ctx, fonts, astrolabe, zodiacRadius);
  } else {
    // place sign names
    ctx.font = `${FONT_SIZES.medium}px serif`;
    for (i = 0; i < 12; i++) {
      SVGToolKit.drawOutsideCircularText(
        ctx,
        Astrolabe.ZODIAC[isSouthern ? 11 - i : i],
        FONT_SIZES.medium,
        -name[i].angle,
        zodiacRadius - 20,
      );
    }
  }

  // recenter back
  ctx.translate(0, deltaY);
  // ================ END Ecliptic Zodiac =================
}

/**
 * How far in from the ecliptic circle the ring is divided on the 3° scale, as on Oxford 51459: a strip
 * divided every 3°, a strip of 6° cells for the numbers, and a double circle, inside which the names go, to the inner
 * edge of the ring.
 */
const ECLIPTIC_RING = { divisions: 4.5, numbers: 11, names: 12.5, width: 25 } as const;

/**
 * Intersect the radius through the given longitude with a circle centred on the ecliptic. Coordinates are relative to
 * the rete centre, with y up.
 */
function divisionPoint(astrolabe: Astrolabe, longitude: number, radius: number): { x: number; y: number } {
  const centre = (astrolabe.capricornRadius - astrolabe.cancerRadius) / 2;
  const { xb, yb, rr } = ecliptic(astrolabe, (longitude + 180) % 360);
  const [ux, uy] = [-xb / rr, -yb / rr];
  const along = xb * ux + (yb - centre) * uy;
  const t = -along - Math.sqrt(along ** 2 - xb ** 2 - (yb - centre) ** 2 + radius ** 2);
  return { x: xb + t * ux, y: yb + t * uy };
}

/** Midpoint and angular width in radians of the arc between two longitude divisions. */
function divisionArc(
  astrolabe: Astrolabe,
  from: number,
  to: number,
  radius: number,
): { middle: number; width: number } {
  const centre = (astrolabe.capricornRadius - astrolabe.cancerRadius) / 2;
  const [start, end] = [from, to].map((longitude) => {
    const { x, y } = divisionPoint(astrolabe, longitude, radius);
    return Math.atan2(centre - y, x);
  });
  const difference = end - start - 2 * Math.PI * Math.round((end - start) / (2 * Math.PI));
  return { middle: start + difference / 2, width: Math.abs(difference) };
}

/** Centre the ink at the given angle around the origin. */
function fillInkCentredBentText(
  ctx: GraphicsContext,
  face: Font,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  const { left, right } = face.inkBox(text, size);
  const offset = (left + right) / 2 - face.stringWidth(text, size) / 2;
  SVGToolKit.fillBentText(ctx, face, size, text, angle - (side * offset) / radius, radius, side);
}

/**
 * Draw 3° ticks on the outer band. Extend 6° ticks across the number band and sign boundaries across the full ring.
 */
function divideEclipticRing(ctx: GraphicsContext, astrolabe: Astrolabe, zodiacRadius: number): void {
  const centre = astrolabe.capricornRadius - zodiacRadius;
  for (const depth of [ECLIPTIC_RING.divisions, ECLIPTIC_RING.numbers, ECLIPTIC_RING.names]) {
    ctx.beginPath();
    ctx.arc(0, -centre, zodiacRadius - depth, 0, 2 * Math.PI);
    ctx.stroke();
  }
  for (let longitude = 0; longitude < 360; longitude += 3) {
    let depth: number = ECLIPTIC_RING.divisions;
    if (longitude % 6 === 0) depth = ECLIPTIC_RING.numbers;
    if (longitude % 30 === 0) depth = ECLIPTIC_RING.width;
    const start = divisionPoint(astrolabe, longitude, zodiacRadius);
    const end = divisionPoint(astrolabe, longitude, zodiacRadius - depth);
    ctx.beginPath();
    ctx.moveTo(start.x, -start.y);
    ctx.lineTo(end.x, -end.y);
    ctx.stroke();
  }
}

/**
 * Centre the numbers in their 6° cells facing outwards. Count from 6 to 30 in each sign, reversing the order in the
 * southern hemisphere.
 */
function numberEclipticCells(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe, zodiacRadius: number): void {
  const face = SVGToolKit.scaleNumberFace(fonts, astrolabe);
  const [inner, outer] = [zodiacRadius - ECLIPTIC_RING.numbers, zodiacRadius - ECLIPTIC_RING.divisions];
  const cells = Array.from({ length: 60 }, (_, cell) => 6 * cell);
  const cellAngle = Math.min(
    ...cells.map((longitude) => divisionArc(astrolabe, longitude, longitude + 6, (inner + outer) / 2).width),
  );
  const numbers = [6, 12, 18, 24, 30].map((n) => astrolabe.scaleNumber(n));
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    numbers,
    inner,
    outer,
    cellAngle,
    1,
    FONT_SIZES.medium,
    1,
  );
  const isSouthern = astrolabe.location.latHemisphere === 'S';
  for (const longitude of cells) {
    const step = (longitude % 30) / 6;
    const number = numbers[isSouthern ? 4 - step : step];
    const { middle } = divisionArc(astrolabe, longitude, longitude + 6, baselineRadius);
    fillInkCentredBentText(ctx, face, size, number, middle, baselineRadius, 1);
  }
}

/** Centre the Arabic sign names facing outwards. Use kashidas to fill each arc with 3 units clear at either end. */
function labelArabicSigns(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe, zodiacRadius: number): void {
  const face = fonts.get('arabic')!;
  const names = Astrolabe.ARABIC_ZODIAC.map((name) => insertKashida(name));
  const [inner, outer] = [zodiacRadius - ECLIPTIC_RING.width, zodiacRadius - ECLIPTIC_RING.names];
  const signAngle = Math.min(
    ...names.map((_, sign) => divisionArc(astrolabe, 30 * sign, 30 * sign + 30, (inner + outer) / 2).width),
  );
  const { size, baselineRadius } = SVGToolKit.fitLabelsInBand(
    face,
    names,
    inner,
    outer,
    signAngle,
    1,
    FONT_SIZES.large,
    1,
  );
  const isSouthern = astrolabe.location.latHemisphere === 'S';
  names.forEach((_, sign) => {
    const name = names[isSouthern ? 11 - sign : sign];
    const { middle, width } = divisionArc(astrolabe, 30 * sign, 30 * sign + 30, baselineRadius);
    const elongated = elongate(face, name, size, width * baselineRadius - 6);
    fillInkCentredBentText(ctx, elongated, size, name, middle, baselineRadius, 1);
  });
}

function ecliptic(astrolabe: Astrolabe, gl: number): { b: number; xb: number; yb: number; rr: number } {
  let a: number;
  let m1: number;
  let qa: number;
  let qb: number;
  let qc: number;
  let ac: number;
  let f1: number;
  let f2: number;
  let f3: number;
  let x1: number;
  let x2: number;
  let y1: number;
  let y2: number;
  let b1: number;
  let b2: number;

  const t = AstroMath.getT(astrolabe.epochYear); //Time in Julian centuries from J2000.0

  const rec = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2.0;
  const yec = astrolabe.capricornRadius - rec;
  const obr = toRadians(AstroMath.obliquity(t));
  const yep = astrolabe.equatorRadius * Math.tan(obr / 2.0);

  const result = { b: 0, xb: 0, yb: 0, rr: 0 };

  if (gl % 90 === 0) {
    //Points at quadrants
    result.b = toRadians(gl);
    result.xb = astrolabe.equatorRadius * Math.sign(90 - gl) + astrolabe.equatorRadius * (gl === 270 ? 1 : 0);

    if (gl === 180 || gl === 0) {
      result.yb = 0.0;
    } else if (gl === 90) {
      result.yb = astrolabe.capricornRadius;
    } else if (gl === 270) {
      result.yb = -astrolabe.cancerRadius;
    }
  } else {
    //Points not at quadrants
    a = toRadians(gl);
    m1 = (astrolabe.equatorRadius * Math.sin(a) - yep) / (astrolabe.equatorRadius * Math.cos(a)); //Slope from ecl pole to equ
    qa = 1.0 + m1 * m1; //Quadratic Terms
    qb = -2.0 * (yep + yec * m1 * m1);
    qc = yep * yep + m1 * m1 * (yec * yec - rec * rec);
    ac = 4.0 * qa * qc; //4AC Part of Discriminanat
    b2 = qb * qb; //B^2 Part of Discriminant
    f1 = -qb;
    f2 = Math.sqrt(b2 - ac);
    f3 = 2.0 * qa; //Parts of Quadratic Solution
    y1 = (f1 + f2) / f3;
    y2 = (f1 - f2) / f3; //Roots are Y-Coordinates of Intersection
    x1 = (y1 - yep) / m1; //X-Coordinates are Where Int. Line Meets Y
    x2 = (y2 - yep) / m1;
    b1 = AstroMath.polar(y1, x1); //Angles
    b2 = AstroMath.polar(y2, x2);

    //Determine correct roots
    if (gl <= 180.0) {
      if (b1 < b2) {
        result.b = b1;
        result.xb = x1;
        result.yb = y1;
      } else {
        result.b = b2;
        result.xb = x2;
        result.yb = y2;
      }
    } else {
      if (b1 > b2) {
        result.b = b1;
        result.xb = x1;
        result.yb = y1;
      } else {
        result.b = b2;
        result.xb = x2;
        result.yb = y2;
      }
    }
    if (gl > 90.0 && result.b < Math.PI / 2.0) {
      if (b1 > b2) {
        result.b = b1;
        result.xb = x1;
        result.yb = y1;
      } else {
        result.b = b2;
        result.xb = x2;
        result.yb = y2;
      }
    }
  }

  // Calculate radius vector
  const rr = Math.sqrt(result.xb * result.xb + result.yb * result.yb);
  result.rr = rr;

  return result;
}

function placeStar(ctx: GraphicsContext, astrolabe: Astrolabe, star: Star): void {
  // compute angle and radius
  let angle: number;
  let radius: number;
  if (astrolabe.location.latHemisphere === 'S') {
    //southern hemisphere
    angle = -star.ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - -star.dec) / 2.0);
  } else {
    angle = star.ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - star.dec) / 2.0);
  }
  const starLocation = { x: radius * Math.cos(toRadians(angle)), y: radius * Math.sin(toRadians(angle)) };

  ctx.beginPath();
  ctx.arc(starLocation.x, -starLocation.y, 1, 0, 2 * Math.PI);
  ctx.fill();
  ctx.beginPath();
  // Label Star
  ctx.font = `${FONT_SIZES.small}px serif`;
  ctx.fillText(' ' + star.name, starLocation.x, -starLocation.y);
}

function drawStars(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  //get star position
  // ================ Draw Stars =================
  const stars = Star.getStarsList(astrolabe.location.latHemisphere);
  for (const star of stars) {
    const star1 = AstroMath.precess(star.ra, star.dec, AstroMath.getT(astrolabe.epochYear));
    star.ra = star1.precessedRA;
    star.dec = star1.precessedDec;
    placeStar(ctx, astrolabe, star);
  }
  // ================ END Stars =================
}

/**
 * Locates pointer to star properly
 * @param starPointer Star containing settings for the pointer
 */
function placeStarPointer(ctx: GraphicsContext, astrolabe: Astrolabe, starPointer: Star): void {
  // compute angle and radius
  let angle: number;
  let radius: number;
  if (astrolabe.location.latHemisphere === 'S') {
    //southern hemisphere
    angle = -starPointer.ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - -starPointer.dec) / 2.0);
  } else {
    angle = starPointer.ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - starPointer.dec) / 2.0);
  }
  const starLocation = { x: radius * Math.cos(toRadians(angle)), y: radius * Math.sin(toRadians(angle)) };

  // draw pointer
  if (
    starPointer.base1.x === 0 &&
    starPointer.base1.y === 0 &&
    starPointer.base2.x === 0 &&
    starPointer.base2.y === 0
  ) {
    // if the star position is over an arm of the rete we need a hole not a pointer
    ctx.strokeStyle = ctx.fillStyle = '#ffffff'; //white
    ctx.beginPath();
    ctx.arc(starLocation.x, -starLocation.y, 3, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000'; //black
    ctx.beginPath();
    ctx.arc(starLocation.x, -starLocation.y, 1, 0, 2 * Math.PI);
    ctx.fill();
  } else {
    ctx.strokeStyle = ctx.fillStyle = '#b3b3b3'; //grey
    ctx.beginPath();
    ctx.moveTo(starPointer.base1.x, -starPointer.base1.y);
    ctx.lineTo(starPointer.base2.x, -starPointer.base2.y);
    ctx.lineTo(starLocation.x, -starLocation.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#000000'; //black
  }
}

/**
 * Labels a given starpointer
 * @param starLabel Star containing settings for the pointer
 */
function labelStarPointer(ctx: GraphicsContext, starLabel: Star): void {
  // label star
  //20 300 12 80 (text1) outputtext
  ctx.beginPath();
  // Label Star
  SVGToolKit.outputText(
    ctx,
    starLabel.labelPos.x,
    -starLabel.labelPos.y,
    FONT_SIZES.small,
    -starLabel.labelOrient,
    starLabel.name,
  );
}

/**
 * Draws the pointers for the Rete
 */
function drawStarPointers(ctx: GraphicsContext, astrolabe: Astrolabe): void {
  //get star position
  // ================ Draw Star pointers =================
  const stars = Star.getStarsList(astrolabe.location.latHemisphere);
  // ================ Draw pointers =================
  for (const star of stars) {
    //get precessed star position
    const starPointer = new Star();
    const star1 = AstroMath.precess(star.ra, star.dec, AstroMath.getT(astrolabe.epochYear));
    starPointer.ra = star1.precessedRA;
    starPointer.dec = star1.precessedDec;
    starPointer.base1 = { x: star.base1.x, y: star.base1.y };
    starPointer.base2 = { x: star.base2.x, y: star.base2.y };

    // draw star pointer
    placeStarPointer(ctx, astrolabe, starPointer);
  }
  // ================ Label pointers =================
  for (const star of stars) {
    const starLabel = new Star();
    starLabel.name = star.name;
    starLabel.labelPos = { x: star.labelPos.x, y: star.labelPos.y };
    starLabel.labelOrient = star.labelOrient;

    // Label star pointer
    labelStarPointer(ctx, starLabel);
  }
  // ================ END pointers =================
}

/**
 * Draws the rete and rules
 * @param astrolabe Astrolabe containing settings
 * @returns returns String containing SVG code for Rete printing
 */
export function createRete(fonts: FontSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts);

  // setup
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.restore();
  ctx.save();
  ctx.translate(306, 396);

  buildRete(ctx, astrolabe);

  if (astrolabe.reteType === 'classic' || astrolabe.reteType === 'classic-with-zodiac') {
    drawStarPointers(ctx, astrolabe);
  } else {
    drawStars(ctx, astrolabe);
  }

  zodiac(ctx, fonts, astrolabe);

  ctx.restore();

  return ctx.toSVG();
}
