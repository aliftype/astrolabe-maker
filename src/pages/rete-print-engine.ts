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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/generator/printengines/postscript/RetePrintEngine.java
 */

import { Astrolabe } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { insertKashida, stretch } from '../kashida.ts';
import { Star } from '../star.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toDegrees, toRadians } from '../math/astro-math.ts';
import { type FontFaceSet, type FontFamily, fontFor } from '../graphics/font.ts';
import { type Box, shapeText } from '../graphics/text-layout.ts';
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

/** Returns the index mark at the top of the classic rete's rim, from the rete's centre with y up. */
function indexMark(plateEdge: number): Point[] {
  return [
    { x: -8, y: plateEdge - 30 },
    { x: -8, y: plateEdge - 4 },
    { x: -4, y: plateEdge },
    { x: 4, y: plateEdge },
    { x: 8, y: plateEdge - 4 },
    { x: 8, y: plateEdge - 30 },
  ];
}

/**
 * Draws the Rete outlines, the classic rete's with the outlines of its star pointers, which are filled afterwards
 */
function buildRete(ctx: GraphicsContext, astrolabe: Astrolabe, pointers: Point[][] = []): void {
  const plateEdge = astrolabe.innerLimbRadius;
  const reteType = astrolabe.reteType;

  // ==================== Create Rete ====================

  if (reteType === 'classic' || reteType === 'classic-with-zodiac') {
    const parts = indicatorLineFrame(astrolabe);
    // Double the stroke width because the fill covers the inner half. This leaves the same border as on the other
    // parts.
    ctx.save();
    ctx.lineWidth = 0.2;
    tracePolygons(ctx, [...parts.flatMap(({ polygons }) => polygons), indexMark(plateEdge), ...pointers]);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    for (const part of parts) {
      if (part.kind === 'ring' && part.band) fillEclipticRing(ctx, astrolabe, part.band);
      else fillPolygons(ctx, part.polygons);
    }

    // mark index
    // Mark index
    fillPolygons(ctx, [indexMark(plateEdge)]);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(0, -(plateEdge - 7));
    ctx.lineTo(0, -plateEdge);
    ctx.stroke();
  }

  //mark rim of rete
  // Only the modern rete needs a cutting line at the plate edge.
  if (reteType === 'modern') {
    ctx.strokeStyle = ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, plateEdge, 0, 2 * Math.PI);
    ctx.stroke();
  }

  // ==================== End Create Rete ====================
}

/** Coordinates relative to the rete centre, with y up. */
type Point = { x: number; y: number };

/**
 * Base frame dimensions on Oxford 47632 and 48470, in fractions of the plate radius. Measure rimEnd clockwise from
 * the top and arcEnd either side of the bottom. Match the horizontal bar and stub to the rim width.
 */
const INDICATOR_LINE = {
  hub: 0.195,
  rim: 0.93,
  rimEnd: 53.5,
  strut: 0.054,
  arc: 0.103,
  arcEnd: 62,
  connector: 11,
} as const;

/** Trace an annular sector clockwise from the top, in degrees. An inner radius of zero gives a circular sector. */
function band(centre: Point, inner: number, outer: number, from: number, to: number): Point[] {
  const steps = Math.ceil(to - from);
  const at = (radius: number, i: number) => {
    const bearing = toRadians(from + ((to - from) * i) / steps);
    return { x: centre.x + radius * Math.sin(bearing), y: centre.y + radius * Math.cos(bearing) };
  };
  return [
    ...Array.from({ length: steps + 1 }, (_, i) => at(outer, i)),
    ...(inner > 0 ? Array.from({ length: steps + 1 }, (_, i) => at(inner, steps - i)) : []),
  ];
}

function strip(from: Point, to: Point, width: number): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const nx = (-(to.y - from.y) / length) * (width / 2);
  const ny = ((to.x - from.x) / length) * (width / 2);
  return [
    { x: from.x + nx, y: from.y + ny },
    { x: to.x + nx, y: to.y + ny },
    { x: to.x - nx, y: to.y - ny },
    { x: from.x - nx, y: from.y - ny },
  ];
}

/** How far every star stays from the classic rete's frame, room for the tip of its pointer. */
const STAR_CLEARANCE = 5;

/** The size of the names of the stars on the classic rete. */
const STAR_NAME_SIZE = FONT_SIZES.medium;

/**
 * Frame contours and label bounds. Wind holes opposite the enclosing outline. Place names and flags along the
 * circular band, disc edge or straight segment. Either end can point to a star.
 */
interface Part {
  kind: 'hub' | 'ring' | 'rim' | 'arc' | 'bar' | 'stub' | 'strut' | 'connector';
  polygons: Point[][];
  band?: { centre: Point; inner: number; outer: number; from: number; to: number };
  line?: { from: Point; to: Point };
  tips?: Point[];
}

/** Measure the bearing from the start of a full ring or by the shortest route from the midpoint of a partial arc. */
function bearingOnBand(bearing: number, { from, to }: { from: number; to: number }): number {
  if (to - from >= 360) return ((bearing - from + 360) % 360) + from;
  const middle = (from + to) / 2;
  return ((((bearing - middle) % 360) + 540) % 360) - 180 + middle;
}

/**
 * Returns the stars of the classic rete with their places on it at the astrolabe's epoch. A star on the ecliptic
 * ring less than 1° from the ecliptic is placed on the ring's outer edge, the ecliptic, as on the retes that point at
 * Regulus there, and one further in is left out.
 */
function placedStars(astrolabe: Astrolabe): { star: Star; at: Point }[] {
  const t = AstroMath.getT(astrolabe.epochYear);
  const obliquity = toRadians(AstroMath.obliquity(t));
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const centre = { x: 0, y: astrolabe.capricornRadius - zodiacRadius };
  return Star.getStarsList(astrolabe.location.latHemisphere).flatMap((star) => {
    const { precessedRA, precessedDec } = AstroMath.precess(star.ra, star.dec, t);
    const at = locateStar(astrolabe, precessedRA, precessedDec);
    const distance = Math.hypot(at.x - centre.x, at.y - centre.y);
    if (distance <= zodiacRadius - ECLIPTIC_RING.width || distance >= zodiacRadius) return [{ star, at }];
    const [ra, dec] = [toRadians(15 * precessedRA), toRadians(precessedDec)];
    const latitude = Math.asin(
      Math.sin(dec) * Math.cos(obliquity) - Math.cos(dec) * Math.sin(obliquity) * Math.sin(ra),
    );
    if (Math.abs(toDegrees(latitude)) > 1) return [];
    const scale = zodiacRadius / distance;
    return [{ star, at: { x: centre.x + (at.x - centre.x) * scale, y: centre.y + (at.y - centre.y) * scale } }];
  });
}

/** Bearing in degrees clockwise from the top. */
function bearingOf({ x, y }: Point): number {
  return (toDegrees(Math.atan2(x, y)) + 360) % 360;
}

/**
 * Adjust the frame to clear the stars, following Oxford 47632 and 48470. Mirror each star across the vertical
 * diameter to keep the frame symmetrical. Aim the rim tips only at actual stars.
 */
function indicatorLineFrame(astrolabe: Astrolabe): Part[] {
  const edge = astrolabe.innerLimbRadius;
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const deltaY = astrolabe.capricornRadius - zodiacRadius;
  const ringInner = zodiacRadius - ECLIPTIC_RING.width;
  const clearance = STAR_CLEARANCE;
  const placed = placedStars(astrolabe).map(({ at }) => ({ ...at, isMirror: false }));
  const stars = [...placed, ...placed.map(({ x, y }) => ({ x: -x, y, isMirror: true }))].map((star) => ({
    ...star,
    r: Math.hypot(star.x, star.y),
    bearing: bearingOf(star),
  }));
  // Angular clearance at the star's radius.
  const spread = (r: number) => toDegrees(clearance / r);
  const hub = Math.min(INDICATOR_LINE.hub * edge, ...stars.map(({ r }) => r - clearance));
  // Distance to the ecliptic along this bearing.
  const ecliptic = (bearing: number) => {
    const c = Math.cos(toRadians(bearing));
    return deltaY * c + Math.sqrt(deltaY ** 2 * c ** 2 - deltaY ** 2 + zodiacRadius ** 2);
  };
  let [arcInner, arcOuter] = [astrolabe.equatorRadius, astrolabe.equatorRadius + INDICATOR_LINE.arc * edge];
  let [arcFrom, arcTo] = [180 - INDICATOR_LINE.arcEnd, 180 + INDICATOR_LINE.arcEnd];
  let rimInner = INDICATOR_LINE.rim * edge;
  let [rightStrut, leftStrut]: number[] = [INDICATOR_LINE.rimEnd, 360 - INDICATOR_LINE.rimEnd];
  // Stars at the rim tips.
  let [rightTip, leftTip]: (Point | undefined)[] = [];
  const strutHalf = (INDICATOR_LINE.strut * edge) / 2;
  // Angular width of a strut at the star's radius.
  const strutWidth = (r: number) => toDegrees((2 * strutHalf) / r);
  for (const { x, y, r, bearing, isMirror } of stars) {
    if (bearing > arcFrom && bearing < arcTo && r > arcInner - clearance && r < arcOuter + clearance) {
      if (arcOuter - r < r - arcInner) arcOuter = r - clearance;
      else arcInner = r + clearance;
    }
    // Within 20° of an end, taper the rim to the star and move the strut to the start of the taper, as at Antares on
    // Oxford 47632. Elsewhere, narrow the rim.
    if (bearing > rightStrut && bearing < leftStrut && r > rimInner - clearance) {
      const pointLength = toDegrees((edge - rimInner) / r);
      if (bearing - rightStrut < 20) {
        rightStrut = bearing + pointLength;
        if (!isMirror) rightTip = { x, y };
      } else if (leftStrut - bearing < 20) {
        leftStrut = bearing - pointLength;
        if (!isMirror) leftTip = { x, y };
      } else {
        rimInner = r + clearance;
      }
    }
  }
  let [rightConnector, leftConnector] = [arcFrom + INDICATOR_LINE.connector, arcTo - INDICATOR_LINE.connector];
  for (const { r, bearing } of stars) {
    if (r > arcOuter - clearance && r < rimInner + clearance) {
      const margin = spread(r);
      // Shorten the arc or taper the connector to clear the star.
      if (bearing > arcFrom - margin && bearing < rightConnector + margin) {
        if (bearing - arcFrom < rightConnector - bearing) arcFrom = bearing + margin;
        else rightConnector = bearing - margin;
      }
      if (bearing > leftConnector - margin && bearing < arcTo + margin) {
        if (arcTo - bearing < bearing - leftConnector) arcTo = bearing - margin;
        else leftConnector = bearing + margin;
      }
    }
    // Shift the strut and rim end together to clear the star.
    if (r > ecliptic(bearing) - clearance && r < rimInner) {
      const [near, far] = [spread(r), strutWidth(r) + spread(r)];
      if (bearing > rightStrut - near && bearing < rightStrut + far) rightStrut = bearing + near;
      if (bearing < leftStrut + near && bearing > leftStrut - far) leftStrut = bearing - near;
    }
  }
  // Align the outer edge of the strut with the first fine division of the ecliptic scale that clears the stars.
  const step = astrolabe.eclipticDivision;
  const marks = Array.from({ length: 360 / step }, (_, i) =>
    bearingOf(divisionPoint(astrolabe, i * step, zodiacRadius)),
  );
  rightStrut = Math.min(...marks.filter((mark) => mark >= rightStrut));
  leftStrut = Math.max(...marks.filter((mark) => mark <= leftStrut));
  const radial = (bearing: number, radius: number) => ({
    x: radius * Math.sin(toRadians(bearing)),
    y: radius * Math.cos(toRadians(bearing)),
  });
  const centre = { x: 0, y: 0 };
  const ringCentre = { x: 0, y: deltaY };
  // Align the outer edge of each strut with the end of the rim.
  const strut = (bearing: number, sign: number): Part => {
    const shift = {
      x: sign * strutHalf * Math.cos(toRadians(bearing)),
      y: -sign * strutHalf * Math.sin(toRadians(bearing)),
    };
    const alongEnd = (radius: number) => {
      const { x, y } = radial(bearing, radius);
      return { x: x + shift.x, y: y + shift.y };
    };
    // Start both edges inside the ring beyond the bevel. Put labels between the ring and the rim.
    const rings = [ecliptic(bearing), ecliptic(bearing + sign * strutWidth(ecliptic(bearing)))];
    return {
      kind: 'strut',
      polygons: [
        strip(alongEnd(Math.min(...rings) - bevelDepth(astrolabe) - 2), alongEnd(rimInner + 1), 2 * strutHalf),
      ],
      line: { from: alongEnd(Math.max(...rings)), to: alongEnd(rimInner) },
    };
  };
  // Keep labels and flags between the struts.
  const rim = band(centre, rimInner, edge, rightStrut, leftStrut);
  if (leftTip) rim.splice(Math.ceil(leftStrut - rightStrut) + 1, 0, leftTip);
  if (rightTip) rim.push(rightTip);
  const connector = (from: number, to: number): Part => ({
    kind: 'connector',
    polygons: [band(centre, arcOuter - 1, rimInner + 1, from, to)],
    line: { from: radial((from + to) / 2, arcOuter), to: radial((from + to) / 2, rimInner) },
  });
  // Start with the rim width and narrow the bar and stub only where needed to clear stars.
  const rimHalf = (edge - rimInner) / 2;
  const halfOff = (offsets: number[]) =>
    Math.min(rimHalf, ...offsets.filter((offset) => offset < rimHalf).map((offset) => offset - clearance));
  const barHalf = halfOff(stars.filter(({ r }) => r > hub).map(({ y }) => Math.abs(y)));
  const stubHalf = halfOff(stars.filter(({ y }) => y < -hub && y > deltaY - ringInner).map(({ x }) => Math.abs(x)));
  // Split the bar at the hub and ecliptic ring. Overlap each joint but keep the labels clear.
  const ringCrossing = Math.sqrt(ringInner ** 2 - deltaY ** 2);
  const underRing = (ringCrossing + astrolabe.equatorRadius) / 2;
  const bar = [-1, 1].flatMap((sign) =>
    [
      { from: hub - 2, to: underRing, names: [hub, ringCrossing] },
      { from: underRing, to: rimInner + 1, names: [astrolabe.equatorRadius, rimInner] },
    ].map(({ from, to, names }): Part => ({
      kind: 'bar',
      polygons: [strip({ x: sign * from, y: 0 }, { x: sign * to, y: 0 }, 2 * barHalf)],
      line: { from: { x: sign * names[0], y: 0 }, to: { x: sign * names[1], y: 0 } },
    })),
  );
  // Extend the stub into both the ring and hub, leaving the label between them.
  const stub = { from: { x: 0, y: deltaY - ringInner }, to: { x: 0, y: -hub } };
  // Start both circles at the bottom where they meet the stub.
  return [
    {
      kind: 'hub',
      polygons: [band(centre, 0, hub, 180, 540), band(centre, 0, astrolabe.pinHoleRadius, 180, 540).reverse()],
      band: { centre, inner: 0, outer: hub, from: 180, to: 540 },
    },
    {
      kind: 'ring',
      polygons: [band(ringCentre, 0, zodiacRadius, 180, 540), band(ringCentre, 0, ringInner, 180, 540).reverse()],
      band: { centre: ringCentre, inner: ringInner, outer: zodiacRadius, from: 180, to: 540 },
    },
    {
      kind: 'rim',
      polygons: [rim],
      band: {
        centre,
        inner: rimInner,
        outer: edge,
        from: rightStrut + strutWidth(rimInner),
        to: leftStrut - strutWidth(rimInner),
      },
      tips: [rightTip, leftTip].filter((tip) => tip !== undefined),
    },
    strut(rightStrut, 1),
    strut(leftStrut, -1),
    ...bar,
    {
      kind: 'stub',
      polygons: [strip({ x: 0, y: stub.from.y - 2 }, { x: 0, y: stub.to.y + 2 }, 2 * stubHalf)],
      line: stub,
    },
    {
      kind: 'arc',
      polygons: [band(centre, arcInner, arcOuter, arcFrom, arcTo)],
      band: { centre, inner: arcInner, outer: arcOuter, from: arcFrom, to: arcTo },
    },
    connector(arcFrom, rightConnector),
    connector(leftConnector, arcTo),
  ];
}

/** Opposite winding cuts holes in the enclosing polygon. */
function fillPolygons(ctx: GraphicsContext, polygons: Point[][]): void {
  tracePolygons(ctx, polygons);
  ctx.fill();
}

/** Trace polygons in coordinates relative to the rete centre with y up. */
function tracePolygons(ctx: GraphicsContext, polygons: Point[][]): void {
  ctx.beginPath();
  for (const polygon of polygons) {
    polygon.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y)));
    ctx.closePath();
  }
}

/** The bevel extends to the ends of the shortest ticks or the inner edge of the 3° divisions. */
function bevelDepth(astrolabe: Astrolabe): number {
  return astrolabe.eclipticDivision === 3 ? ECLIPTIC_RING.divisions : astrolabe.SHORT;
}

/**
 * Bevel the finest divisions down to the ecliptic. Al-Farghānī explains why in chapter 5 (Lorch 2005, p. 301). “Then
 * we file the edge of the zodiac circle between the greatest and the middle [circles], so that the zodiac circle
 * touches with its lower edge the plate in which the almucantars are drawn”.
 */
function fillEclipticRing(
  ctx: GraphicsContext,
  astrolabe: Astrolabe,
  { centre, inner, outer }: NonNullable<Part['band']>,
): void {
  const bevel = outer - bevelDepth(astrolabe);
  // Overlap the fills by 0.1 point to hide the seam.
  fillPolygons(ctx, [band(centre, 0, bevel + 0.1, 180, 540), band(centre, 0, inner, 180, 540).reverse()]);
  ctx.className = 'bevel';
  fillPolygons(ctx, [band(centre, 0, outer, 180, 540), band(centre, 0, bevel, 180, 540).reverse()]);
  ctx.className = null;
}

/** Nearest point on a frame edge, its direction, side and distance. */
interface Edge {
  part: Part;
  segment: [Point, Point];
  at: Point;
  along: Point;
  distance: number;
  isInside: boolean;
}

/** Returns whether a point is inside polygons, by the even-odd rule. */
function isInsidePolygons(polygons: Point[][], { x, y }: Point): boolean {
  let crossings = 0;
  for (const polygon of polygons) {
    polygon.forEach((from, i) => {
      const to = polygon[(i + 1) % polygon.length];
      if (from.y > y !== to.y > y && from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x) > x) crossings++;
    });
  }
  return crossings % 2 === 1;
}

/** Find the closest edge of each part and flag parts containing the point. Sort by distance. */
function nearestEdges(parts: Part[], point: Point): Edge[] {
  return parts
    .map((part) => {
      let nearest: Omit<Edge, 'isInside'> = {
        part,
        segment: [point, point],
        at: point,
        along: { x: 1, y: 0 },
        distance: Infinity,
      };
      for (const polygon of part.polygons) {
        polygon.forEach((from, i) => {
          const to = polygon[(i + 1) % polygon.length];
          const [dx, dy] = [to.x - from.x, to.y - from.y];
          const length = Math.hypot(dx, dy);
          if (length === 0) return;
          const t = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length ** 2));
          const at = { x: from.x + t * dx, y: from.y + t * dy };
          const distance = Math.hypot(point.x - at.x, point.y - at.y);
          if (distance < nearest.distance) {
            nearest = { part, segment: [from, to], at, along: { x: dx / length, y: dy / length }, distance };
          }
        });
      }
      return { ...nearest, isInside: isInsidePolygons(part.polygons, point) };
    })
    .sort((a, b) => a.distance - b.distance);
}

/** Padding around the name, minimum corner projection and gap between flags. */
const FLAG = { margin: 2, drop: 2, gap: 6 } as const;

/** Minimum length for a flag. Shorter pointers carry their names on the frame. */
const FLAG_LENGTH = 24;

/**
 * Keep labels within the line and maintain the minimum gap. Centre each group of colliding labels on the weighted
 * mean of their target positions.
 */
function spreadLabels(
  targetPositions: number[],
  widths: number[],
  gap: number,
  start: number,
  end: number,
  weights = targetPositions.map(() => 1),
): number[] {
  const clusters: { members: number[]; start: number; width: number }[] = [];
  for (const i of targetPositions.map((_, i) => i).sort((a, b) => targetPositions[a] - targetPositions[b])) {
    let cluster = { members: [i], start: targetPositions[i] - widths[i] / 2, width: widths[i] };
    while (clusters.length && clusters.at(-1)!.start + clusters.at(-1)!.width + gap > cluster.start) {
      const members = [...clusters.pop()!.members, ...cluster.members];
      const offsets = members.map((_, k) => members.slice(0, k).reduce((sum, m) => sum + widths[m] + gap, 0));
      const width = offsets.at(-1)! + widths[members.at(-1)!];
      const weight = members.reduce((sum, m) => sum + weights[m], 0);
      const clusterStart =
        members.reduce((sum, m, k) => sum + weights[m] * (targetPositions[m] - widths[m] / 2 - offsets[k]), 0) / weight;
      cluster = { members, start: clusterStart, width };
    }
    clusters.push(cluster);
  }
  const places: number[] = [];
  for (const cluster of clusters) {
    let place = Math.max(start + gap, Math.min(cluster.start, end - gap - cluster.width));
    for (const m of cluster.members) {
      places[m] = place + widths[m] / 2;
      place += widths[m] + gap;
    }
  }
  return places;
}

/** Centre the ink at the given point and keep the label upright. */
function fillInkCentredText(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  at: Point,
  along: Point,
): void {
  const shaped = shapeText(face, text, size);
  const { left, right, top, bottom } = shaped.inkBox();
  // Upright: the tops of the letters point up, or left along a vertical line.
  const isFlipped = along.x < -1e-9 || (Math.abs(along.x) <= 1e-9 && along.y < 0);
  ctx.save();
  ctx.translate(at.x, -at.y);
  ctx.rotate(-Math.atan2(isFlipped ? -along.y : along.y, isFlipped ? -along.x : along.x));
  SVGToolKit.centerText(ctx, text, shaped.width / 2 - (left + right) / 2, (top + bottom) / 2);
  ctx.restore();
}

/** Spread flags along the edge nearest the star. Use a circular arc for a band and a straight segment otherwise. */
function lineAlong(edge: Edge): {
  key: string;
  place: number;
  start: number;
  end: number;
  pointAt: (place: number) => { at: Point; along: Point };
  circle?: { centre: Point; radius: number };
} {
  const { part, segment, at } = edge;
  if (part.band) {
    const { centre, inner, outer, from, to } = part.band;
    const offset = { x: at.x - centre.x, y: at.y - centre.y };
    const radius = [outer, inner].find((r) => r > 0 && Math.abs(Math.hypot(offset.x, offset.y) - r) < 0.5);
    if (radius !== undefined) {
      return {
        key: `${radius}`,
        place: toRadians(bearingOnBand(bearingOf(offset), part.band)) * radius,
        start: toRadians(from) * radius,
        end: toRadians(to) * radius,
        circle: { centre, radius },
        pointAt: (place) => {
          const angle = place / radius;
          return {
            at: { x: centre.x + radius * Math.sin(angle), y: centre.y + radius * Math.cos(angle) },
            along: { x: Math.cos(angle), y: -Math.sin(angle) },
          };
        },
      };
    }
  }
  const [from, to] = segment;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  return {
    key: `${from.x} ${from.y} ${to.x} ${to.y}`,
    place: (at.x - from.x) * along.x + (at.y - from.y) * along.y,
    start: 0,
    end: length,
    pointAt: (place) => ({ at: { x: from.x + place * along.x, y: from.y + place * along.y }, along }),
  };
}

/**
 * Writes a name bent around a centre at a bearing in degrees, centred between two radii, upright: the tops of the
 * letters point away from the centre in the upper half and toward it in the lower half. An Arabic name is bent as the
 * names on the ecliptic ring are.
 */
function writeBentName(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  name: string,
  centre: Point,
  inner: number,
  outer: number,
  bearing: number,
  isArabic: boolean,
): void {
  const side = bearing < 90 || bearing > 270 ? 1 : -1;
  const { baselineRadius } = SVGToolKit.fitLabelsInBand(face, [name], inner, outer, 2 * Math.PI, 1, size, side);
  writeBentNameAtRadius(ctx, face, size, name, centre, baselineRadius, bearing, side, isArabic);
}

/** Centre the name at the given bearing in degrees on a circular baseline. Side 1 faces outwards and −1 inwards. */
function writeBentNameAtRadius(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  name: string,
  centre: Point,
  radius: number,
  bearing: number,
  side: 1 | -1,
  isArabic: boolean,
): void {
  ctx.save();
  ctx.translate(centre.x, -centre.y);
  if (isArabic) fillInkCentredBentText(ctx, face, size, name, toRadians(bearing - 90), radius, side);
  else if (side > 0) SVGToolKit.drawOutsideCircularText(ctx, name, bearing - 90, radius);
  else SVGToolKit.drawInsideCircularText(ctx, name, bearing - 90, radius);
  ctx.restore();
}

/**
 * Returns an outline in a frame along an edge and away from it with its sides cut into pieces of at most 2, so that it
 * follows a circle when bent round it, but for the two sides that meet at the given point, which stay straight.
 */
function subdivideOutline(outline: [number, number][], straightAt: [number, number]): [number, number][] {
  return outline.flatMap((from, i) => {
    const to = outline[(i + 1) % outline.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const pieces = from === straightAt || to === straightAt ? 1 : Math.max(1, Math.ceil(length / 2));
    return Array.from({ length: pieces }, (_, k): [number, number] => [
      from[0] + ((to[0] - from[0]) * k) / pieces,
      from[1] + ((to[1] - from[1]) * k) / pieces,
    ]);
  });
}

/** The smallest detail of the outline of the classic rete, half a millimetre on the page. */
const SMALLEST_DETAIL = 1.5;

/**
 * The spike has one long central point flanked by two shorter ones, as on Oxford 47632. Start the base inside the
 * frame.
 */
function spikeOutline(half: number, base: number, tip: [number, number]): [number, number][] {
  const side = Math.min(0.38 * tip[1], 1.1 * half);
  const hasSmallPoints = Math.min(0.35 * side, 0.45 * half) >= SMALLEST_DETAIL;
  const smallPoint = (sign: number): [number, number][] =>
    hasSmallPoints
      ? [
          [sign * 0.85 * half, side],
          [sign * 0.4 * half, 0.65 * side],
        ]
      : [];
  return [[-half, base], [half, base], [half, 0], ...smallPoint(1), tip, ...smallPoint(-1).reverse(), [-half, 0]];
}

/**
 * Returns the outline of a flag in a frame along the edge it hangs from and away from it, as on 47632: its body of the
 * given half-width and depth, from the given base below the edge, with a point at each far corner, from which the edge
 * slants up to a blade a little over half as wide as the body that runs to the tip.
 */
function flagOutline(half: number, depth: number, base: number, tip: [number, number]): [number, number][] {
  const [blade, drop] = [0.55 * half, cornerDrop(half)];
  return [
    [-half, base],
    [half, base],
    [half, depth + drop],
    [blade, depth],
    tip,
    [-blade, depth],
    [-half, depth + drop],
  ];
}

/** Projection of the flag's corner points beyond its body. */
function cornerDrop(half: number): number {
  return Math.max(FLAG.drop, 0.18 * half);
}

/**
 * Attach spikes and flags to the nearest suitable frame edge (Oxford 47632 and 48470). Keep short names on the frame.
 * Slide flags apart and aim their blades at their stars. Stroke the outlines with the frame before drawing fills and
 * labels.
 */
function placeStarPointers(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
): { outlines: Point[][]; draw: () => void } {
  const frame = indicatorLineFrame(astrolabe);
  const ring = frame.find(({ kind }) => kind === 'ring')!;
  const isArabic = astrolabe.hasArabicScript;
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const size = STAR_NAME_SIZE;
  const stars = placedStars(astrolabe).map(({ star, at }) => {
    const name = inscriptionText(astrolabe.inscriptionLanguage, 'stars', star.key);
    const ink = shapeText(face, name, size).inkBox();
    return { name, at, width: ink.right - ink.left + 2 * FLAG.margin, depth: ink.top - ink.bottom + 2 * FLAG.margin };
  });
  const outlines: Point[][] = [];
  const namesOnParts = new Map<Part, { name: string; at: Point }[]>();
  const flagNameWriters: (() => void)[] = [];
  const flagsOnLines = new Map<
    string,
    { star: (typeof stars)[number]; edge: Edge; line: ReturnType<typeof lineAlong> }[]
  >();
  // Point at a given distance along and across the edge.
  const frameAt = (at: Point, along: Point, across: Point) => (u: number, v: number) => ({
    x: at.x + u * along.x + v * across.x,
    y: at.y + u * along.y + v * across.y,
  });
  // Extend the base into the frame far enough for both corners to meet a curved edge.
  const baseOverlap = (part: Part, point: (u: number, v: number) => Point, from: number, to: number) =>
    -1 -
    Math.max(
      ...[from, to].map((u) => {
        const corner = nearestEdges([part], point(u, 0))[0];
        return corner.isInside ? 0 : corner.distance;
      }),
    );
  // A flag points inwards if its star lies inside the circle.
  const isInsideCircle = ({ at }: (typeof stars)[number], { centre, radius }: { centre: Point; radius: number }) =>
    Math.hypot(at.x - centre.x, at.y - centre.y) < radius;
  // Measure a curved flag at mid-depth, where the name sets its width.
  const flagHalf = (star: (typeof stars)[number], { circle }: ReturnType<typeof lineAlong>) => {
    if (!circle) return star.width / 2;
    const middle = circle.radius + ((isInsideCircle(star, circle) ? -1 : 1) * star.depth) / 2;
    return (star.width / 2) * (circle.radius / middle);
  };
  // Build the flag and its label along the same straight or circular edge.
  const flagFrom = (star: (typeof stars)[number], edge: Edge, line: ReturnType<typeof lineAlong>, place: number) => {
    const { name, at: tip, depth } = star;
    const half = flagHalf(star, line);
    if (line.circle) {
      const { centre, radius } = line.circle;
      const inward = isInsideCircle(star, line.circle) ? 1 : -1;
      // Measure the offset from the circle towards the star.
      const point = (u: number, v: number) => {
        const [angle, r] = [(place + u) / radius, radius - inward * v];
        return { x: centre.x + r * Math.sin(angle), y: centre.y + r * Math.cos(angle) };
      };
      // Use the shorter arc from the flag centre to the star's bearing.
      const offset = { x: tip.x - centre.x, y: tip.y - centre.y };
      const turn = (toRadians(bearingOf(offset)) - place / radius) % (2 * Math.PI);
      const tipInFrame: [number, number] = [
        (((turn + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * radius,
        inward * (radius - Math.hypot(offset.x, offset.y)),
      ];
      // The blade runs straight to the star.
      const outline = subdivideOutline(flagOutline(half, depth, -1, tipInFrame), tipInFrame).map(([u, v]) =>
        point(u, v),
      );
      const [inner, outer] = inward > 0 ? [radius - depth, radius] : [radius, radius + depth];
      const bearing = (toDegrees(place / radius) + 360) % 360;
      return {
        outline,
        writeName: () => writeBentName(ctx, face, size, name, centre, inner, outer, bearing, isArabic),
      };
    }
    const { at, along } = line.pointAt(place);
    // Perpendicular to the edge, towards the star.
    const nearest = line.pointAt(line.place);
    const side = Math.sign(nearest.along.x * (tip.y - nearest.at.y) - nearest.along.y * (tip.x - nearest.at.x));
    const across = { x: -side * along.y, y: side * along.x };
    const point = frameAt(at, along, across);
    const tipInFrame: [number, number] = [
      (tip.x - at.x) * along.x + (tip.y - at.y) * along.y,
      (tip.x - at.x) * across.x + (tip.y - at.y) * across.y,
    ];
    const outline = flagOutline(half, depth, baseOverlap(edge.part, point, -half, half), tipInFrame).map(([u, v]) =>
      point(u, v),
    );
    return { outline, writeName: () => fillInkCentredText(ctx, face, size, name, point(0, depth / 2), along) };
  };
  const spikeHalf = (length: number) => Math.min(9, Math.max(3, 0.45 * length));
  // Attach the spike perpendicular to the edge.
  const spikeFrom = ({ at: tip }: (typeof stars)[number], { part, at, along, distance }: Edge) => {
    const point = frameAt(at, along, { x: (tip.x - at.x) / distance, y: (tip.y - at.y) / distance });
    const half = spikeHalf(distance);
    return spikeOutline(half, baseOverlap(part, point, -half, half), [0, distance]).map(([u, v]) => point(u, v));
  };
  const spikesOnLines = new Map<string, { place: number; width: number }[]>();
  for (const star of stars) {
    // At a frame tip, the part itself points to the star and carries its name.
    const pointingPart = frame.find(({ tips }) => tips?.some(({ x, y }) => x === star.at.x && y === star.at.y));
    if (pointingPart) {
      namesOnParts.set(pointingPart, [...(namesOnParts.get(pointingPart) ?? []), { name: star.name, at: star.at }]);
      continue;
    }
    const hasFlagRoom = ({ distance }: Edge) => distance >= star.depth + cornerDrop(star.width / 2) + 4;
    const isFlag = (edge: Edge) => hasFlagRoom(edge) && (edge.part === ring || edge.distance >= FLAG_LENGTH);
    const outlineFrom = (edge: Edge) => {
      if (!isFlag(edge)) return spikeFrom(star, edge);
      const line = lineAlong(edge);
      return flagFrom(star, edge, line, line.place).outline;
    };
    const covers = (outline: Point[]) => stars.some((other) => other !== star && isInsidePolygons([outline], other.at));
    // Check the available length between the endpoints. Limit labels on a band to a third of a turn.
    const fitsWidth = ({ band, line }: Part, width: number) => {
      if (band) {
        const radius = band.inner > 0 ? (band.inner + band.outer) / 2 : band.outer - size;
        return width <= Math.min((2 * Math.PI) / 3, toRadians(band.to - band.from)) * radius;
      }
      return line !== undefined && width <= Math.hypot(line.to.x - line.from.x, line.to.y - line.from.y) - 2;
    };
    // Try the next nearest part if the pointer covers another star or its flag or name cannot fit at full size.
    const candidates = nearestEdges(frame, star.at).filter(
      (candidate) => candidate.part !== ring || hasFlagRoom(candidate),
    );
    const edge =
      candidates.find(
        (candidate) =>
          fitsWidth(candidate.part, isFlag(candidate) ? star.width : star.width - 2 * FLAG.margin) &&
          !covers(outlineFrom(candidate)),
      ) ?? candidates[0];
    const line = lineAlong(edge);
    const key = `${frame.indexOf(edge.part)} ${line.key}`;
    if (isFlag(edge)) {
      flagsOnLines.set(key, [...(flagsOnLines.get(key) ?? []), { star, edge, line }]);
    } else {
      outlines.push(spikeFrom(star, edge));
      namesOnParts.set(edge.part, [...(namesOnParts.get(edge.part) ?? []), { name: star.name, at: edge.at }]);
      const spike = { place: line.place, width: 2 * spikeHalf(edge.distance) };
      spikesOnLines.set(key, [...(spikesOnLines.get(key) ?? []), spike]);
    }
  }
  for (const [key, flags] of flagsOnLines) {
    const { start, end } = flags[0].line;
    // Move flags around fixed spikes.
    const spikes = spikesOnLines.get(key) ?? [];
    const places = spreadLabels(
      [...flags.map(({ line }) => line.place), ...spikes.map(({ place }) => place)],
      [...flags.map(({ star, line }) => 2 * flagHalf(star, line)), ...spikes.map(({ width }) => width)],
      FLAG.gap,
      start,
      end,
      [...flags.map(() => 1), ...spikes.map(() => 1e6)],
    );
    flags.forEach(({ star, edge, line }, i) => {
      const { outline, writeName } = flagFrom(star, edge, line, places[i]);
      outlines.push(outline);
      flagNameWriters.push(writeName);
    });
  }
  const draw = () => {
    ctx.save();
    ctx.font = `${size}px serif`;
    if (isArabic) ctx.direction = 'rtl';
    ctx.fillStyle = '#ffffff';
    for (const outline of outlines) fillPolygons(ctx, [outline]);
    ctx.fillStyle = '#000000';
    for (const writeName of flagNameWriters) writeName();
    for (const [part, names] of namesOnParts) {
      const inkWidth = (name: string, nameSize: number) => {
        const { left, right } = shapeText(face, name, nameSize).inkBox();
        return right - left;
      };
      // Each name takes at most a third of the way round a band, or the length of a line, at a smaller size if need
      // be.
      const fit = (room: number) =>
        SVGToolKit.labelSizeAtMost(Math.min(size, ...names.map(({ name }) => (size * room) / inkWidth(name, size))));
      if (part.band) {
        // Put labels around the disc edge.
        const { centre, from, to } = part.band;
        const [inner, outer] =
          part.band.inner > 0 ? [part.band.inner, part.band.outer] : [part.band.outer - 2 * size, part.band.outer];
        const radius = (inner + outer) / 2;
        const nameSize = fit((2 * Math.PI * radius) / 3);
        ctx.font = `${nameSize}px serif`;
        const targetPositions = names.map(
          ({ at }) =>
            toRadians(bearingOnBand(bearingOf({ x: at.x - centre.x, y: at.y - centre.y }), part.band!)) * radius,
        );
        const widths = names.map(({ name }) => inkWidth(name, nameSize));
        const places = spreadLabels(targetPositions, widths, 2, toRadians(from) * radius, toRadians(to) * radius);
        names.forEach(({ name }, i) => {
          const bearing = toDegrees(places[i] / radius) % 360;
          writeBentName(ctx, face, nameSize, name, centre, inner, outer, bearing, isArabic);
        });
      } else if (part.line) {
        const { from, to } = part.line;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
        const nameSize = fit(length - 2);
        ctx.font = `${nameSize}px serif`;
        const targetPositions = names.map(({ at }) => (at.x - from.x) * along.x + (at.y - from.y) * along.y);
        const widths = names.map(({ name }) => inkWidth(name, nameSize));
        const places = spreadLabels(targetPositions, widths, 2, 0, length);
        names.forEach(({ name }, i) => {
          const at = { x: from.x + places[i] * along.x, y: from.y + places[i] * along.y };
          fillInkCentredText(ctx, face, nameSize, name, at, along);
        });
      }
    }
    ctx.restore();
  };
  return { outlines, draw };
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
function zodiac(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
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
    ctx.setFont(SVGToolKit.scaleNumberFace(fonts, astrolabe), FONT_SIZES.xSmall);
    //mark ten degree lines
    marking = isSouthern ? 20 : 10;
    for (i = 0; i < 24; i++) {
      SVGToolKit.drawOutsideCircularText(ctx, astrolabe.scaleNumber(marking), -label[i].angle, zodiacRadius - 12);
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
  } else if (astrolabe.hasArabicScript) {
    labelArabicSigns(ctx, fonts, astrolabe, zodiacRadius);
  } else {
    // place sign names
    ctx.font = `${FONT_SIZES.medium}px serif`;
    const signNames = astrolabe.signNames;
    for (i = 0; i < 12; i++) {
      SVGToolKit.drawOutsideCircularText(ctx, signNames[isSouthern ? 11 - i : i], -name[i].angle, zodiacRadius - 20);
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
  face: FontFamily,
  size: number,
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
): void {
  const shaped = shapeText(face, text, size);
  const { left, right } = shaped.inkBox();
  const offset = (left + right) / 2 - shaped.width / 2;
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
function numberEclipticCells(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  zodiacRadius: number,
): void {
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
function labelArabicSigns(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe, zodiacRadius: number): void {
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const signNames = astrolabe.signNames;
  const names = signNames.map((name) => insertKashida(name));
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
    const name = signNames[isSouthern ? 11 - sign : sign];
    const { middle, width } = divisionArc(astrolabe, 30 * sign, 30 * sign + 30, baselineRadius);
    const stretched = stretch(face, name, size, width * baselineRadius - 6);
    fillInkCentredBentText(ctx, stretched.face, size, stretched.text, middle, baselineRadius, 1);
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

/** Project right ascension in hours and declination onto the rete, with y up. */
function locateStar(astrolabe: Astrolabe, ra: number, dec: number): { x: number; y: number } {
  // compute angle and radius
  let angle: number;
  let radius: number;
  if (astrolabe.location.latHemisphere === 'S') {
    //southern hemisphere
    angle = -ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - -dec) / 2.0);
  } else {
    angle = ra * 15 + 180;
    radius = astrolabe.equatorRadius * Math.tan(toRadians(90 - dec) / 2.0);
  }
  return { x: radius * Math.cos(toRadians(angle)), y: radius * Math.sin(toRadians(angle)) };
}

/** Clearance between each star and the ink of its label. */
const STAR_NAME_GAP = 1.5;

/**
 * Project stars and select their names and fonts. For curved Arabic names, insert one kashida per joined run and
 * stretch to 1.5 times the widest name.
 */
function modernReteStars(fonts: FontFaceSet, astrolabe: Astrolabe): { at: Point; name: string; face: FontFamily }[] {
  const isArabic = astrolabe.hasArabicScript;
  const isElongated = isArabic && astrolabe.hasCurvedStarNames;
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const t = AstroMath.getT(astrolabe.epochYear);
  const stars = Star.getStarsList(astrolabe.location.latHemisphere).map((star) => {
    const { precessedRA, precessedDec } = AstroMath.precess(star.ra, star.dec, t);
    const name = inscriptionText(astrolabe.inscriptionLanguage, 'stars', star.key);
    return {
      at: locateStar(astrolabe, precessedRA, precessedDec),
      name: isElongated ? insertKashida(name) : name,
      face,
    };
  });
  if (!isElongated) return stars;
  const size = FONT_SIZES.small;
  const widest = Math.max(
    ...stars.map(({ name }) => {
      const { left, right } = shapeText(face, name, size).inkBox();
      return right - left;
    }),
  );
  return stars.map((star) => {
    const { text, face: elongated } = stretch(face, star.name, size, 1.5 * widest);
    return { ...star, name: text, face: elongated };
  });
}

/** Start to the right of the star. Try the left if another star or label blocks the way. */
function drawStars(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const isArabic = astrolabe.hasArabicScript;
  const size = FONT_SIZES.small;
  const gap = STAR_NAME_GAP;
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const ringCentre = { x: 0, y: astrolabe.capricornRadius - zodiacRadius };
  const stars = modernReteStars(fonts, astrolabe).map((star) => ({
    ...star,
    ink: shapeText(star.face, star.name, size).inkBox(),
  }));
  // Bounds of stars and labels already placed, with y up.
  const taken: Box[] = stars.map(({ at }) => ({ left: at.x - 1, right: at.x + 1, bottom: at.y - 1, top: at.y + 1 }));
  // Returns whether a box comes within a line across, or the gap up or down, of another star's dot or a name.
  const isCrowded = (box: Box, own: number) =>
    taken.some(
      (other, i) =>
        i !== own &&
        other.left < box.right + size &&
        other.right > box.left - size &&
        other.bottom < box.top + gap &&
        other.top > box.bottom - gap,
    );
  // Check the minimum and maximum distances from the ring centre against the required clearance.
  const isOnRing = ({ left, right, bottom, top }: Box) => {
    const [x0, x1, y0, y1] = [left - ringCentre.x, right - ringCentre.x, bottom - ringCentre.y, top - ringCentre.y];
    const nearest = Math.hypot(Math.max(x0, 0, -x1), Math.max(y0, 0, -y1));
    const farthest = Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1));
    return nearest < zodiacRadius + gap && farthest > zodiacRadius - ECLIPTIC_RING.width - gap;
  };
  ctx.save();
  ctx.font = `${size}px serif`;
  if (isArabic) ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  stars.forEach(({ at, name, ink }, i) => {
    // Leave the same gap on either side of the star.
    const width = ink.right - ink.left;
    const sides = [at.x + gap, at.x - gap - width].map((left): Box => ({
      left,
      right: left + width,
      bottom: at.y + ink.bottom,
      top: at.y + ink.top,
    }));
    // Move the box along the radius through the star.
    const distance = Math.hypot(at.x - ringCentre.x, at.y - ringCentre.y);
    const moved = (box: Box, shift: number): Box => {
      const [dx, dy] = [(shift * (at.x - ringCentre.x)) / distance, (shift * (at.y - ringCentre.y)) / distance];
      return { left: box.left + dx, right: box.right + dx, bottom: box.bottom + dy, top: box.top + dy };
    };
    // Move the box clear of the ring by the shorter route.
    const offRing = (box: Box) => {
      let shift = 0;
      while (isOnRing(moved(box, shift)) && isOnRing(moved(box, -shift))) shift += 0.5;
      return isOnRing(moved(box, shift)) ? moved(box, -shift) : moved(box, shift);
    };
    const places = [...sides, ...sides.map(offRing)];
    const box = places.find((place) => !isOnRing(place) && !isCrowded(place, i)) ?? places[2];
    taken.push(box);
    ctx.beginPath();
    ctx.arc(at.x, -at.y, 1, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillText(name, box.left - ink.left, -(box.bottom - ink.bottom));
  });
  ctx.restore();
}

/**
 * Keep each name upright on a circle through its star. Inside the ecliptic ring, use concentric circles. Outside it,
 * shift the centre towards the pole as the radius increases. Prefer the right side of the star unless another star or
 * label is in the way.
 */
function drawStarsWithCurvedNames(ctx: GraphicsContext, fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const isArabic = astrolabe.hasArabicScript;
  const size = FONT_SIZES.small;
  const gap = STAR_NAME_GAP;
  const edge = astrolabe.innerLimbRadius;
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const ringInner = zodiacRadius - ECLIPTIC_RING.width;
  const ringCentre = { x: 0, y: astrolabe.capricornRadius - zodiacRadius };
  type Circle = { centre: Point; radius: number };
  // Interpolate from the ecliptic (0) to the plate edge (1).
  const crescentCircle = (step: number): Circle => ({
    centre: { x: 0, y: ringCentre.y * (1 - step) },
    radius: zodiacRadius + step * (edge - zodiacRadius),
  });
  // Solve for the circle through the point. Only the quadratic root between 0 and 1 lies in the crescent.
  const crescentStep = ({ x, y }: Point) => {
    const grow = edge - zodiacRadius;
    const a = ringCentre.y ** 2 - grow ** 2;
    const b = 2 * (y - ringCentre.y) * ringCentre.y - 2 * zodiacRadius * grow;
    const c = (y - ringCentre.y) ** 2 + x ** 2 - zodiacRadius ** 2;
    return (-b - Math.sqrt(b ** 2 - 4 * a * c)) / (2 * a);
  };
  // Bearing in radians and distance from the centre.
  const polar = (point: Point, centre: Point) => {
    const from = { x: point.x - centre.x, y: point.y - centre.y };
    return { bearing: toRadians(bearingOf(from)), distance: Math.hypot(from.x, from.y) };
  };
  // Candidate label arc with centre bearing and angular half-width in radians, inner and outer ink radii and text
  // orientation.
  type LabelArc = Circle & { middle: number; half: number; inner: number; outer: number; side: 1 | -1 };
  // Sample the label boundary at roughly one-unit intervals.
  const outlineOf = ({ centre, middle, half, inner, outer }: LabelArc): Point[] => {
    const at = (bearing: number, radius: number) => ({
      x: centre.x + radius * Math.sin(bearing),
      y: centre.y + radius * Math.cos(bearing),
    });
    const [along, across] = [Math.ceil(2 * half * outer), Math.ceil(outer - inner)];
    return [
      ...Array.from({ length: along + 1 }, (_, i) => middle - half + (2 * half * i) / along).flatMap((bearing) => [
        at(bearing, inner),
        at(bearing, outer),
      ]),
      ...Array.from({ length: across + 1 }, (_, i) => inner + ((outer - inner) * i) / across).flatMap((radius) => [
        at(middle - half, radius),
        at(middle + half, radius),
      ]),
    ];
  };
  // Test the point against the label with separate tangential and radial margins.
  const pointInLabel = (point: Point, place: LabelArc, along: number, across: number) => {
    const { bearing, distance } = polar(point, place.centre);
    const angleFromCentre = bearing - place.middle - 2 * Math.PI * Math.round((bearing - place.middle) / (2 * Math.PI));
    return (
      Math.abs(angleFromCentre) < place.half + along / distance &&
      distance > place.inner - across &&
      distance < place.outer + across
    );
  };
  // Check the label's clearance from the ring.
  const isOnRing = (place: LabelArc) => {
    const distances = outlineOf(place).map((point) => polar(point, ringCentre).distance);
    return Math.min(...distances) < zodiacRadius + gap && Math.max(...distances) > ringInner - gap;
  };
  const stars = modernReteStars(fonts, astrolabe).map((star) => ({
    ...star,
    ink: shapeText(star.face, star.name, size).inkBox(),
  }));
  const placed: { place: LabelArc; outline: Point[] }[] = [];
  // Allow a line's width along the arc and the specified gap across it when checking for nearby stars and names.
  const isCrowded = (place: LabelArc, own: number) => {
    const outline = outlineOf(place);
    return (
      stars.some(({ at }, i) => i !== own && pointInLabel(at, place, size + 1, gap + 1)) ||
      placed.some(
        (other) =>
          other.outline.some((point) => pointInLabel(point, place, size, gap)) ||
          outline.some((point) => pointInLabel(point, other.place, 0, 0)),
      )
    );
  };
  ctx.save();
  ctx.font = `${size}px serif`;
  stars.forEach(({ at, name, face, ink }, i) => {
    const width = ink.right - ink.left;
    // Place the name on the right or, for −1, on the left. Keep it upright by reading clockwise above the circle
    // centre and anticlockwise below it.
    const nameOn = ({ centre, radius }: Circle, toRight: number): LabelArc => {
      const { bearing } = polar(at, centre);
      const side = Math.cos(bearing) > 0 ? 1 : -1;
      return {
        centre,
        radius,
        middle: bearing + (toRight * side * (gap + width / 2)) / radius,
        half: width / 2 / radius,
        inner: radius + (side > 0 ? ink.bottom : -ink.top),
        outer: radius + (side > 0 ? ink.top : -ink.bottom),
        side,
      };
    };
    // Use the nearer clear circle inside or outside the ring.
    const { distance } = polar(at, ringCentre);
    const offRing = (toRight: number) => {
      let radius = Math.min(distance, ringInner);
      while (isOnRing(nameOn({ centre: ringCentre, radius }, toRight))) radius -= 0.25;
      let step = distance > zodiacRadius ? crescentStep(at) : 0;
      while (isOnRing(nameOn(crescentCircle(step), toRight))) step += 0.002;
      const outside = crescentCircle(step);
      const outward = Math.abs(outside.radius - polar(at, outside.centre).distance);
      return nameOn(distance - radius < outward ? { centre: ringCentre, radius } : outside, toRight);
    };
    const circle =
      distance <= ringInner
        ? { centre: ringCentre, radius: distance }
        : distance >= zodiacRadius
          ? crescentCircle(crescentStep(at))
          : undefined;
    const sides = circle ? [nameOn(circle, 1), nameOn(circle, -1)] : [];
    const moved = sides.length && !sides.some(isOnRing) ? sides : [offRing(1), offRing(-1)];
    const place =
      [...sides, ...moved].find((candidate) => !isOnRing(candidate) && !isCrowded(candidate, i)) ?? moved[0];
    placed.push({ place, outline: outlineOf(place) });
    ctx.beginPath();
    ctx.arc(at.x, -at.y, 1, 0, 2 * Math.PI);
    ctx.fill();
    const { centre, radius, middle, side } = place;
    writeBentNameAtRadius(ctx, face, size, name, centre, radius, toDegrees(middle), side, isArabic);
  });
  ctx.restore();
}

/**
 * Draws the rete and rules
 * @param astrolabe Astrolabe containing settings
 * @returns returns String containing SVG code for Rete printing
 */
export function createRete(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe);

  // setup
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.restore();
  ctx.save();
  ctx.translate(306, 396);

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  const isClassic = astrolabe.reteType === 'classic' || astrolabe.reteType === 'classic-with-zodiac';
  const pointers = isClassic ? placeStarPointers(ctx, fonts, astrolabe) : undefined;
  buildRete(ctx, astrolabe, pointers?.outlines);

  if (pointers) {
    pointers.draw();
  } else if (astrolabe.hasCurvedStarNames) {
    drawStarsWithCurvedNames(ctx, fonts, astrolabe);
  } else {
    drawStars(ctx, fonts, astrolabe);
  }

  zodiac(ctx, fonts, astrolabe);
  ctx.restore();

  // mark pivot point
  // Mark pivot
  SVGToolKit.markPivot(ctx);

  ctx.restore();

  return ctx.toSVG();
}

/** Use a disc with a pin hole for the film in the 3D view. */
export function createFilmShape(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const ctx = new GraphicsContext(fonts, astrolabe);
  ctx.translate(306, 396);
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.innerLimbRadius, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fill('evenodd');
  return ctx.toSVG();
}
