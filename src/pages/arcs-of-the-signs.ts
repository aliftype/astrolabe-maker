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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/ArcsOfTheSigns.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { Location } from '../location.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toDegrees, toRadians } from '../math/astro-math.ts';
import type { FontSet } from '../graphics/font.ts';
import type { GraphicsContext } from '../graphics/graphics-context.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import * as ZodiacSigns from '../graphics/zodiac-signs.ts';

/**
 * Computes the great circle azimuth to Mecca(Qibla)for a given location
 * and then returns the angle of the sun when it is at that azimuth
 *
 * @param observer a Location defining the given location
 * @param zodiacAngle the location of the sum on the zodiac rel to Aries 0
 * @returns sun's altitude
 */
function sunsAltitudeAtQiblaAngle(observer: Location, zodiacAngle: number): number {
  const qibla = AstroMath.qiblaAngle(observer);

  //Compute Sun's altitude when it is at that azimuth
  // Too complicated to discuss here. See Morrison[141,142]
  // tan alt0 = cos qibla/tan observer.latitude	Morrison[142]
  const alt0 = AstroMath.normal(
    toDegrees(Math.atan(Math.cos(toRadians(qibla)) / Math.tan(toRadians(observer.latitude)))),
  );

  const declination = AstroMath.normal(
    toDegrees(Math.asin(Math.sin(toRadians(23.44)) * Math.sin(toRadians(zodiacAngle)))),
  );

  // sin alt1 = cos alt0 sin declination/sin observer.latitude   Morrison[142]
  const alt1 = AstroMath.normal(
    toDegrees(
      Math.asin(
        (Math.cos(toRadians(alt0)) * Math.sin(toRadians(declination))) / Math.sin(toRadians(observer.latitude)),
      ),
    ),
  );

  return alt0 - alt1;
}

/**
 * Returns city locations with names in the inscription language.
 * Todo: replace with call to config file
 *
 * @returns list of city locations
 */
function getCities(astrolabe: Astrolabe): Location[] {
  const [constantinople, isfahan, cairo, baghdad] = (['constantinople', 'isfahan', 'cairo', 'baghdad'] as const).map(
    (city) => inscriptionText(astrolabe.inscriptionLanguage, 'qibla-cities', city),
  );
  const cities: Location[] = [];
  cities[0] = new Location(constantinople, 41, 1, 0, 'N', 28, 58, 0, 'E');
  cities[1] = new Location(isfahan, 32, 40, 0, 'N', 51, 38, 0, 'E');
  cities[2] = new Location(cairo, 30, 3, 0, 'N', 31, 15, 0, 'E');
  cities[3] = new Location(baghdad, 33, 20, 0, 'N', 44, 26, 0, 'E');

  return cities;
}

/**
 * English names run outwards from 15 units inside the rim. Arabic names run inwards from 3 units inside it, on the
 * side with more room before the next qibla line.
 */
function labelQiblaLine(
  ctx: GraphicsContext,
  astrolabe: Astrolabe,
  cities: Location[],
  index: number,
  outerRadius: number,
): void {
  const ends = cities.map((city) => sunsAltitudeAtQiblaAngle(city, 90));
  const angle = ends[index];
  const name = cities[index].locationName;
  ctx.save();
  ctx.rotate(toRadians(-angle));
  ctx.lang = astrolabe.inscriptionLanguage;
  if (astrolabe.inscriptionLanguage === 'ar') {
    ctx.font = `${FONT_SIZES.xSmall}px arabic`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const above = Math.min(...ends.filter((end) => end > angle)) - angle;
    const below = angle - Math.max(...ends.filter((end) => end < angle));
    // Align the top of the ink with the radius on its clockwise side.
    ctx.fillText(name, outerRadius - 3, above < below ? ctx.measureText(name).actualBoundingBoxAscent : 0);
  } else {
    ctx.font = `${FONT_SIZES.xSmall}px serif`;
    ctx.fillText(name, outerRadius - 15, 0);
  }
  ctx.restore();
}

/**
 * Sample the Sun's zodiac angle from −90° to 90° in 5° steps. Join the polar points with cubic Béziers matching the
 * tangents at both ends (Hermite interpolation). Measure angles anticlockwise from the right.
 */
function strokeCurve(ctx: GraphicsContext, polarAt: (zodiacAngle: number) => [radius: number, angle: number]): void {
  const pointAt = (zodiacAngle: number): [number, number] => {
    const [radius, angle] = polarAt(zodiacAngle);
    return [radius * Math.cos(toRadians(angle)), -radius * Math.sin(toRadians(angle))];
  };
  /** Estimate the tangent by central differences and offset the control point by a third of the 5° step. */
  const controlAt = (zodiacAngle: number, direction: 1 | -1): [number, number] => {
    const [[x, y], [x0, y0], [x1, y1]] = [zodiacAngle, zodiacAngle - 0.01, zodiacAngle + 0.01].map(pointAt);
    const scale = (direction * 5) / 3 / 0.02;
    return [x + (x1 - x0) * scale, y + (y1 - y0) * scale];
  };
  ctx.beginPath();
  ctx.moveTo(...pointAt(-90));
  for (let zodiacAngle = -85; zodiacAngle <= 90; zodiacAngle += 5) {
    ctx.bezierCurveTo(...controlAt(zodiacAngle - 5, 1), ...controlAt(zodiacAngle, -1), ...pointAt(zodiacAngle));
  }
  ctx.stroke();
}

/**
 * computes and draws the Arcs of the Signs equally spaced
 * and then computes and adds the Noon Sun lines and the Qibla Lines
 */
export function buildArcsOfSignsEqual(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe): void {
  let count: number;
  let count1: number;

  // compute size of arc that contains the scale and draw it
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const outerRadius = astrolabe.backInnerRadius;
  const innerRadius = outerRadius - 108;
  let arcInterval: number;

  //draw 30 degree arcs
  arcInterval = 18.0;
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  for (count = 0; count < 7; count++) {
    ctx.beginPath();
    ctx.arc(0, 0, innerRadius + arcInterval * count, 0, toRadians(-90), true);
    ctx.stroke();
  }

  //draw end lines
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -innerRadius);
  ctx.lineTo(0, -outerRadius);
  ctx.stroke();

  //mark off space for labels (2x5 degrees)
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-70));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(85)); // rotate back

  //draw 10 degree arcs
  ctx.setLineDash([2, 2]); // set dashed line
  arcInterval = 6.0;
  ctx.strokeStyle = ctx.fillStyle = '#000000';
  for (count = 1; count < 18; count++) {
    if (count !== 3 && count !== 6 && count !== 9 && count !== 12 && count !== 15) {
      // ignore existing lines
      ctx.beginPath();
      ctx.arc(0, 0, innerRadius + arcInterval * count, toRadians(-10), toRadians(-80), true);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]); // set solid line

  // draw Noon altitude lines
  const latList = [35, 40, 45, 50]; //target latitudes
  let noonAlt: number;
  const interval = (outerRadius - innerRadius) / 180;
  const radiusAt = (zodiacAngle: number) => innerRadius + (zodiacAngle + 90) * interval;

  for (count1 = 0; count1 < latList.length; count1++) {
    strokeCurve(ctx, (zodiacAngle) => [
      radiusAt(zodiacAngle),
      AstroMath.sunsNoonAltitude(latList[count1], zodiacAngle),
    ]);
    noonAlt = AstroMath.sunsNoonAltitude(latList[count1], 90);
    // Label noon altitude lines
    ctx.rotate(toRadians(-(noonAlt - 90)));
    SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, latList[count1], (label) => {
      ctx.fillText(label, 0, -(outerRadius + 2));
    });
    ctx.rotate(toRadians(noonAlt - 90));
  }

  //Qibla lines
  const cities = getCities(astrolabe);
  for (count1 = 0; count1 < cities.length; count1++) {
    strokeCurve(ctx, (zodiacAngle) => [radiusAt(zodiacAngle), sunsAltitudeAtQiblaAngle(cities[count1], zodiacAngle)]);
    // Label Qibla arcs
    labelQiblaLine(ctx, astrolabe, cities, count1, outerRadius);
  }

  // label arcs with the correct Zodiac symbols
  // Label Vertical
  ctx.save();
  ctx.rotate(toRadians(2.5));

  const zodiacLabels = ['Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius'];
  const zodiacLabels2 = ['Gemini', 'Taurus', 'Aries', 'Pisces', 'Aquarius', 'Capricorn'];
  let y: number;
  let scale = 0.3;

  for (let i = 0; i < 6; i++) {
    y = outerRadius - 9 - i * 18;
    scale = scale - 0.02;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels[i], { x: 0, y: -y }, scale, scale);
  }
  ctx.rotate(toRadians(5));
  scale = 0.3;
  for (let i = 0; i < 6; i++) {
    y = outerRadius - 9 - i * 18;
    scale = scale - 0.02;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels2[i], { x: 0, y: -y }, scale, scale);
  }

  // End Label Vertical
  ctx.restore();

  // Label Horiz
  ctx.save();
  ctx.rotate(toRadians(-2.5));

  let x: number;
  scale = 0.3;

  for (let i = 0; i < 6; i++) {
    x = outerRadius - 9 - i * 18;
    scale = scale - 0.02;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels[5 - i], { x, y: 0 }, scale, scale);
  }
  ctx.rotate(toRadians(-5));
  scale = 0.3;
  for (let i = 0; i < 6; i++) {
    x = outerRadius - 9 - i * 18;
    scale = scale - 0.02;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels2[5 - i], { x, y: 0 }, scale, scale);
  }

  // End Label Horiz
  ctx.restore();
}

/**
 * computes and draws the Arcs of the Signs projected
 * and then computes and adds the Noon Sun lines and the Qibla Lines
 */
export function buildArcsOfSignsProjected(ctx: GraphicsContext, fonts: FontSet, astrolabe: Astrolabe): void {
  let count: number;
  let count1: number;

  // compute size of arc that contains the scale.
  // note eventually this will be done by looking at what rings are drawn and figuring
  // the remaining radius
  const outerRadius = astrolabe.backInnerRadius;

  // compute equator line radius - because the size and placement of the arcs scale
  // will vary, we can't depend on using the astrolabe.equator function
  const radEQ = outerRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
  const innerRadius = radEQ * Math.tan(toRadians((90 - 23.44) / 2.0));

  //draw arcs
  ctx.strokeStyle = ctx.fillStyle = '#000000';

  let zodiacPos: number;
  let decl: number;
  let radius: number;
  for (count = -9; count <= 9; count++) {
    zodiacPos = count * 10;
    decl = toDegrees(Math.asin(Math.sin(toRadians(23.44)) * Math.sin(toRadians(zodiacPos))));
    radius = radEQ * Math.tan(toRadians(90 - decl) / 2.0);
    if (count === -9 || count === -6 || count === -3 || count === 0 || count === 3 || count === 6 || count === 9) {
      ctx.setLineDash([]); // set solid line
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, toRadians(-90), true);
      ctx.stroke();
    } else {
      ctx.setLineDash([1, 1]); // set dashed line
      ctx.beginPath();
      ctx.arc(0, 0, radius, toRadians(-10), toRadians(-80), true);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]); // set solid line

  //draw end lines
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -innerRadius);
  ctx.lineTo(0, -outerRadius);
  ctx.stroke();

  //mark off space for labels (2x5 degrees)
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-70));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(-5));
  ctx.beginPath();
  ctx.moveTo(innerRadius, 0);
  ctx.lineTo(outerRadius, 0);
  ctx.stroke();
  ctx.rotate(toRadians(85)); // rotate back

  // draw Noon altitude lines for 35,40,45,50 deg lat
  const latList = [35, 40, 45, 50]; //target latitudes
  let noonAlt: number;
  const radiusAt = (zodiacAngle: number) => {
    const declination = toDegrees(Math.asin(Math.sin(toRadians(23.44)) * Math.sin(toRadians(-zodiacAngle))));
    return radEQ * Math.tan(toRadians(90 - declination) / 2.0);
  };

  for (count1 = 0; count1 < latList.length; count1++) {
    strokeCurve(ctx, (zodiacAngle) => [
      radiusAt(zodiacAngle),
      AstroMath.sunsNoonAltitude(latList[count1], zodiacAngle),
    ]);
    noonAlt = AstroMath.sunsNoonAltitude(latList[count1], 90);
    // Label Noon altitude lines
    ctx.rotate(toRadians(-(noonAlt - 90)));
    SVGToolKit.drawScaleNumber(ctx, fonts, astrolabe, FONT_SIZES.xSmall, latList[count1], (label) => {
      ctx.fillText(label, 0, -(outerRadius + 2));
    });
    ctx.rotate(toRadians(noonAlt - 90));
  }

  //Qibla lines
  const cities = getCities(astrolabe);
  for (count1 = 0; count1 < cities.length; count1++) {
    strokeCurve(ctx, (zodiacAngle) => [radiusAt(zodiacAngle), sunsAltitudeAtQiblaAngle(cities[count1], zodiacAngle)]);
    // Label Qibla lines
    labelQiblaLine(ctx, astrolabe, cities, count1, outerRadius);
  }

  // compute radial locations for zodiac symbols use variation of code to project lines
  // Note: each line dividing the symbols is a different distance from its neighbors, so
  // we need to get the radial position of each divider line and use the half-way point
  // between each pair.
  const dividerRadialPos: number[] = new Array(7);
  const zodiacRadialPos: number[] = new Array(7);
  let index = 0;
  for (count = -9; count <= 9; count++) {
    zodiacPos = count * 10;
    decl = toDegrees(Math.asin(Math.sin(toRadians(23.44)) * Math.sin(toRadians(zodiacPos))));
    radius = radEQ * Math.tan(toRadians(90 - decl) / 2.0);
    if (count === -9 || count === -6 || count === -3 || count === 0 || count === 3 || count === 6 || count === 9) {
      dividerRadialPos[index] = radius;
      index++;
    }
  }

  for (count = 0; count < dividerRadialPos.length - 1; count++) {
    zodiacRadialPos[count] = (dividerRadialPos[count + 1] + dividerRadialPos[count]) / 2.0;
  }

  // label arcs with the correct Zodiac symbols
  // Label Vertical
  ctx.save();
  ctx.rotate(toRadians(2.5));

  const zodiacLabels = ['Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius'];
  const zodiacLabels2 = ['Gemini', 'Taurus', 'Aries', 'Pisces', 'Aquarius', 'Capricorn'];
  let y: number;
  let scale = 0.3;

  for (let i = 0; i < 6; i++) {
    y = zodiacRadialPos[i];
    scale = scale - 0.025;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels[i], { x: 0, y: -y }, scale, scale);
  }
  ctx.rotate(toRadians(5));
  scale = 0.3;
  for (let i = 0; i < 6; i++) {
    y = zodiacRadialPos[i];
    scale = scale - 0.025;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels2[i], { x: 0, y: -y }, scale, scale);
  }

  // End Label Vertical
  ctx.restore();

  // Label Horiz
  ctx.save();
  ctx.rotate(toRadians(-2.5));

  let x: number;
  scale = 0.3;

  for (let i = 0; i < 6; i++) {
    x = zodiacRadialPos[i];
    scale = scale - 0.025;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels[5 - i], { x, y: 0 }, scale, scale);
  }
  ctx.rotate(toRadians(-5));
  scale = 0.3;
  for (let i = 0; i < 6; i++) {
    x = zodiacRadialPos[i];
    scale = scale - 0.025;
    ZodiacSigns.placeSignAt(ctx, zodiacLabels2[5 - i], { x, y: 0 }, scale, scale);
  }

  // End Label Horiz
  ctx.restore();
}
