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

import { intersect, linesIn, subtract, unite } from 'pathops';
import svgpath from 'svgpath';
import sky from '../../assets/data/sky.json';
import longBulb from '../../assets/rete/hook-bulb-large.svg?raw';
import roundBulb from '../../assets/rete/hook-bulb-round.svg?raw';
import shortBulb from '../../assets/rete/hook-bulb-small.svg?raw';
import { Astrolabe, type ReteDrawing } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { insertKashida, stretch } from '../kashida.ts';
import { Star } from '../star.ts';
import * as AstroMath from '../math/astro-math.ts';
import { toDegrees, toRadians } from '../math/astro-math.ts';
import { type FontFaceSet, type FontFamily, fontFor } from '../graphics/font.ts';
import { BRASS_FILL, GraphicsContext, MM, fmt, svgPage } from '../graphics/graphics-context.ts';
import { cutOutline } from '../graphics/laser.ts';
import { NAMES_LAYER, PLATE_EDGE, RETE_LAYER, templateCircle, templateDrawing, templateLayer } from './drawing.ts';
import * as SVGToolKit from '../graphics/svg-tool-kit.ts';
import { FONT_SIZES } from '../graphics/svg-tool-kit.ts';
import { type Box, shapeText } from '../graphics/text-layout.ts';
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

/** Index mark at the top of the traditional rim, relative to the rete centre with y up. */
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
 * Custom rete geometry in points from the centre, with y down. Subdivide outline curves into 8 segments and label
 * curves into 64. Index label paths by English star name and keep the cumulative distance at each vertex.
 */
interface DrawnRete {
  outline: string;
  hasHub: boolean;
  contours: Point[][];
  nameLines: Map<string, { points: [number, number][]; places: number[] }>;
}

/** Cached geometry for custom rete drawings. */
const DRAWN_RETES = new WeakMap<ReteDrawing, DrawnRete>();

/** Cached bevels for custom rete drawings, keyed by the ring centre and strip radii. */
const DRAWN_BEVELS = new WeakMap<ReteDrawing, Map<string, { strip: string; rest: string }>>();

/**
 * Record the centreline of each star label for the template, keyed by page context and label text. Coordinates are in
 * points from the rete centre, with y down.
 */
const NAME_LINES = new WeakMap<GraphicsContext, Map<string, string>>();

function drawnRete(astrolabe: Astrolabe): DrawnRete {
  const drawing = astrolabe.reteDrawing!;
  const known = DRAWN_RETES.get(drawing);
  if (known) return known;
  const contours: Point[][] = [];
  svgpath(drawing.outline)
    .abs()
    .iterate((segment, _, x, y) => {
      if (segment[0] === 'M') contours.push([{ x: segment[1], y: segment[2] }]);
      else if (segment[0] === 'L') contours.at(-1)!.push({ x: segment[1], y: segment[2] });
      else if (segment[0] === 'C') {
        const controls: [number, number][] = [
          [x, y],
          [segment[1], segment[2]],
          [segment[3], segment[4]],
          [segment[5], segment[6]],
        ];
        for (let i = 1; i <= 8; i++) {
          const [px, py] = bezierAt(controls, i / 8).at;
          contours.at(-1)!.push({ x: px, y: py });
        }
      }
    });
  const nameLines = new Map(
    [...drawing.nameLines].map(([star, data]) => {
      const points: [number, number][] = [];
      svgpath(data)
        .abs()
        .unshort()
        .iterate((segment, _, x, y) => {
          if (segment[0] === 'M' || segment[0] === 'L') points.push([segment[1], segment[2]]);
          else if (segment[0] === 'H') points.push([segment[1], y]);
          else if (segment[0] === 'V') points.push([x, segment[1]]);
          else if (segment[0] === 'C') {
            const controls: [number, number][] = [
              [x, y],
              [segment[1], segment[2]],
              [segment[3], segment[4]],
              [segment[5], segment[6]],
            ];
            for (let i = 1; i <= 64; i++) points.push(bezierAt(controls, i / 64).at);
          }
        });
      let length = 0;
      const places = points.map(
        ([x, y], i) => (length += i ? Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0),
      );
      return [star, { points, places }];
    }),
  );
  // A template can already have a circular pin hole. Remove that contour so the pin and clearance
  // determine the hole size when the artwork is scaled. Leave other openings in the hub alone.
  const hole = contours.findIndex((points) => {
    const radius = Math.hypot(points[0].x, points[0].y);
    return (
      radius < INDICATOR_LINE.hub * astrolabe.plateRadius &&
      points.length >= 16 &&
      points.every(({ x, y }) => Math.abs(Math.hypot(x, y) - radius) < 0.02) &&
      signedArea(points) < 0
    );
  });
  const outline =
    hole < 0
      ? drawing.outline
      : drawing.outline
          .split(/(?=M)/)
          .filter((_, i) => i !== hole)
          .join('');
  const hasHub = hole >= 0 || isInsidePolygons(contours, { x: 0, y: 0 });
  const drawn = { outline, hasHub, contours, nameLines };
  DRAWN_RETES.set(drawing, drawn);
  return drawn;
}

/**
 * Draws the Rete outlines, the frame's with the outlines of its star pointers, which are filled afterwards
 */
function buildRete(ctx: GraphicsContext, astrolabe: Astrolabe, pointers: Point[][] = []): void {
  const plateEdge = astrolabe.plateRadius;
  const { reteForm } = astrolabe;

  // ==================== Create Rete ====================

  if (reteForm === 'custom') {
    // Fill the bevel of the custom ecliptic ring separately.
    const { outline, hasHub } = drawnRete(astrolabe);
    const { strip, rest } = drawnEclipticBevel(astrolabe, astrolabe.reteDrawing!);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    SVGToolKit.tracePathData(ctx, rest);
    if (hasHub) SVGToolKit.tracePinHole(ctx);
    ctx.fillPart('evenodd');
    ctx.className = 'bevel';
    ctx.beginPath();
    SVGToolKit.tracePathData(ctx, strip);
    ctx.fillPart();
    ctx.className = null;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    SVGToolKit.tracePathData(ctx, outline);
    ctx.stroke();
    SVGToolKit.drawEngravings(ctx, astrolabe.reteDrawing!);
  } else if (reteForm !== 'modern') {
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
  if (reteForm === 'modern') {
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
 * Traditional frame proportions follow Oxford 47632 and 48470. Dimensions are fractions of the plate radius. The
 * inner rim radius is the median for the Oxford retes.
 *
 * Measure rimEnd clockwise from the top and arcEnd either side of the bottom. Struts join the rim ends to the
 * ecliptic ring. The inner arc turns towards the rim over connector degrees. The bar and stub match the rim width.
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

/** Clearance between each star and the frame for the pointer tip. */
const STAR_CLEARANCE = 5;

const STAR_NAME_SIZE = FONT_SIZES.medium;

/** Frame outline and label geometry. Reverse the winding for holes. */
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
 * Place the pointers and template guides at the astrolabe's epoch. If a star falls on the ring within 1° of the
 * ecliptic, put it on the outer edge, as on retes that point at Regulus there. Omit stars farther inside the ring.
 */
function placedStars(astrolabe: Astrolabe): { star: Star; at: Point }[] {
  const t = AstroMath.getT(astrolabe.epochYear);
  const obliquity = toRadians(AstroMath.obliquity(t));
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const centre = { x: 0, y: astrolabe.capricornRadius - zodiacRadius };
  return Star.getStarsList(astrolabe.location.latHemisphere).flatMap((star) => {
    const [raHours, decDegrees] =
      astrolabe.reteForm === 'modern' ? sky.points[sky.names[star.key]] : [star.ra, star.dec];
    const { precessedRA, precessedDec } = AstroMath.precess(raHours, decDegrees, t);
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

/** Band centred on the vertical diameter, with y increasing upwards. */
interface FrameBand {
  y: number;
  outer: number;
  inner: number;
}

/** The template uses the traditional rim width and the ecliptic ring. */
function templateFrame(astrolabe: Astrolabe): [rim: FrameBand, ring: FrameBand] {
  const edge = astrolabe.plateRadius;
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  return [
    { y: 0, outer: edge, inner: INDICATOR_LINE.rim * edge },
    { y: astrolabe.capricornRadius - zodiacRadius, outer: zodiacRadius, inner: zodiacRadius - ECLIPTIC_RING.width },
  ];
}

/**
 * Custom rete template in points from the centre. Frame contains the guide circles, pin hole and centreline. Stars
 * marks each named star with a cross. Rete and Names contain the editable outlines and label paths.
 */
export function createReteTemplate(fonts: FontFaceSet, astrolabe: Astrolabe): string {
  const edge = astrolabe.plateRadius;
  const [rim, ring] = templateFrame(astrolabe);
  const written = new Map<string, string>();
  const page = drawRetePage(fonts, astrolabe, written);
  // The modern rete represents clear film.
  const film = astrolabe.reteForm === 'modern' ? drawFilmShapePage(fonts, astrolabe) : page;
  const shapes = svgpath(cutOutline(film.toLaserPage()))
    .translate(-306, -396)
    .scale(1 / astrolabe.drawingScale)
    .round(3)
    .toString();
  const language = astrolabe.inscriptionLanguage;
  const stars = placedStars(astrolabe).map(({ star, at }) => {
    const name = inscriptionText(language, 'stars', star.key);
    // Match both forms of the star name, ignoring inserted kashidas.
    const texts = [name, inscriptionText(language, 'short-stars', star.key)];
    const line = [...written].find(([text]) => texts.includes(text.replaceAll('\u{640}', '')))?.[1];
    return { key: star.key, label: inscriptionText('en', 'stars', star.key), name, x: at.x, y: -at.y, line };
  });
  const hemisphere = astrolabe.location.latHemisphere === 'S' ? 'southern' : 'northern';
  return templateDrawing(astrolabe, [
    ...templateLayer(
      'Frame',
      ' style="fill:none;stroke:#808080;stroke-width:0.25"',
      'The circles and the middle line of the frame of the rete, in points from the pole of the rete. The app takes ' +
        'the pole of the rete and the scale of the drawing from the circle of the outer edge of the rim.',
      [
        templateCircle(PLATE_EDGE, 'Rim, outer edge', rim.outer, -rim.y),
        templateCircle('frame-rim-inner', 'Rim, inner edge', rim.inner, -rim.y),
        templateCircle('frame-ring-outer', 'Ecliptic ring, outer edge', ring.outer, -ring.y),
        templateCircle('frame-ring-inner', 'Ecliptic ring, inner edge', ring.inner, -ring.y),
        templateCircle('frame-pin-hole', 'Hole for the pin', astrolabe.pinHoleRadius / astrolabe.drawingScale),
        `<path id="frame-middle-line" d="M${fmt(-edge)} 0H${fmt(edge)}"><title>Middle line</title></path>`,
      ],
    ),
    ...templateLayer(
      'Stars',
      '',
      `The stars of the ${hemisphere} rete at the epoch ${astrolabe.epochYear}. The node in the middle of each cross ` +
        'is the star.',
      [
        ...templateLayer(
          'Star points',
          ' style="fill:none;stroke:#00a0ff;stroke-width:0.25"',
          '',
          stars.map(
            ({ key, label, x, y }) =>
              `<path id="star-${key}" transform="translate(${fmt(x)} ${fmt(y)})" d="M-4 0H0 4M0-4V0 4"><title>${label}</title></path>`,
          ),
        ),
        ...templateLayer(
          'Star names',
          ' style="font-size:6px;font-family:serif;fill:#00a0ff;stroke:none"',
          '',
          stars.map(({ name, x, y }) => `<text x="${fmt(x + 5)}" y="${fmt(y - 2)}">${name}</text>`),
        ),
      ],
    ),
    ...templateLayer(
      RETE_LAYER,
      '',
      'The shapes of the rete. The app joins the fills and the strokes of the paths and the rectangles of this ' +
        'group into one outline. Black fills and strokes are engraved rather than added to the outline. A stroke ' +
        'must have butt ends and miter joins.',
      [`<path style="fill:${BRASS_FILL};fill-rule:evenodd;stroke:none" d="${shapes}"/>`],
    ),
    ...templateLayer(
      NAMES_LAYER,
      ' style="fill:none;stroke:#ff00ff;stroke-width:0.25"',
      "One path for each star with a name: the line that the name of the star follows on the rete. Keep each path's " +
        'ID: for example, name-line-altair matches star-altair in the Star points group. The name reads toward the end of the ' +
        'path that is nearer to the star, with the middle of its ink on the path. It is as large as the path and the ' +
        `rete allow, up to ${STAR_NAME_SIZE} points, and it is centred on the path, or as near to that as all of it ` +
        `is on the rete. A name that does not fit at ${STAR_NAME_SIZE} points takes its short form, if it has one, ` +
        'and only a short form that does not fit is smaller. A star with no path has no name.',
      stars.flatMap(({ key, label, line }) =>
        line ? [`<path id="name-line-${key}" d="${line}"><title>${label}</title></path>`] : [],
      ),
    ),
  ]);
}

/** Bearing in degrees clockwise from the top. */
function bearingOf({ x, y }: Point): number {
  return (toDegrees(Math.atan2(x, y)) + 360) % 360;
}

/**
 * Fit the frame around the stars as on Oxford 47632 and 48470. Narrow the hub, arc and rim and shift the struts and
 * connectors to maintain STAR_CLEARANCE. The bar and stub only need to clear the stars.
 *
 * Mirror the stars across the vertical diameter to keep the frame symmetric. Use only the actual stars when shaping
 * the rim tips.
 */
function indicatorLineFrame(astrolabe: Astrolabe): Part[] {
  const edge = astrolabe.plateRadius;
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
      polygons: [
        band(centre, 0, hub, 180, 540),
        band(centre, 0, astrolabe.pinHoleRadius / astrolabe.drawingScale, 180, 540).reverse(),
      ],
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

function signedArea(polygon: Point[]): number {
  return (
    polygon.reduce((sum, { x, y }, i) => {
      const next = polygon[(i + 1) % polygon.length];
      return sum + x * next.y - next.x * y;
    }, 0) / 2
  );
}

/** Wind outlines clockwise and holes anticlockwise with y up. */
function oriented(polygon: Point[], isHole = false): Point[] {
  return signedArea(polygon) < 0 !== isHole ? polygon : polygon.toReversed();
}

/** Opposite winding cuts holes in the enclosing polygon. */
function fillPolygons(ctx: GraphicsContext, polygons: Point[][]): void {
  tracePolygons(ctx, polygons);
  ctx.fillPart();
}

/** Trace polygons and open polylines relative to the rete centre, with y up. */
function tracePolygons(ctx: GraphicsContext, polygons: Point[][], isClosed = true): void {
  ctx.beginPath();
  for (const polygon of polygons) {
    polygon.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, -y) : ctx.moveTo(x, -y)));
    if (isClosed) ctx.closePath();
  }
}

/**
 * Each contour starts with one point, followed by two controls and an endpoint per cubic. Coordinates are relative to
 * the rete centre, with y up.
 */
function traceCurves(ctx: GraphicsContext, contours: Point[][], isClosed = true): void {
  ctx.beginPath();
  for (const contour of contours) {
    ctx.moveTo(contour[0].x, -contour[0].y);
    for (let i = 1; i < contour.length; i += 3) {
      const [first, second, end] = contour.slice(i, i + 3);
      ctx.bezierCurveTo(first.x, -first.y, second.x, -second.y, end.x, -end.y);
    }
    if (isClosed) ctx.closePath();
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

/**
 * Split the bevel from the rest of a custom rete. Identify the ring by paths covering at least half the ecliptic or
 * the bevel centreline. Stop the bevel where other parts extend beyond the ring.
 *
 * Return both paths in points from the rete centre with y down. Put the outer bevel contour first.
 */
function drawnEclipticBevel(astrolabe: Astrolabe, drawing: ReteDrawing): { strip: string; rest: string } {
  const [, ring] = templateFrame(astrolabe);
  const [cy, inner] = [-ring.y, ring.outer - bevelDepth(astrolabe)];
  const known = DRAWN_BEVELS.get(drawing) ?? new Map<string, { strip: string; rest: string }>();
  DRAWN_BEVELS.set(drawing, known);
  const key = `${cy} ${inner} ${ring.outer}`;
  const cached = known.get(key);
  if (cached) return cached;
  const { shapes } = drawing;
  const { outline } = drawnRete(astrolabe);
  // Allow one point beyond the ecliptic for the ring stroke.
  const reach = ring.outer + 1;
  // Polar coordinates about the ring centre, in degrees.
  const at = (radius: number, degrees: number) =>
    `${radius * Math.cos(toRadians(degrees))} ${cy + radius * Math.sin(toRadians(degrees))}`;
  // Reverse the winding for a hole.
  const circle = (radius: number, isReversed = false) =>
    `M${Array.from({ length: 360 }, (_, k) => at(radius, isReversed ? -k : k)).join('L')}Z`;
  // Angles are in degrees.
  const sector = (from: number, to: number, near: number, far: number) => {
    const steps = Math.max(1, Math.ceil(to - from));
    const angles = Array.from({ length: steps + 1 }, (_, k) => from + ((to - from) * k) / steps);
    const outward = angles.map((angle) => at(far, angle));
    const inward = angles.toReversed().map((angle) => at(near, angle));
    return `M${[...outward, ...inward].join('L')}Z`;
  };
  // Total length of the line segments inside the shape.
  const lengthIn = (lines: string, shape: string) => {
    let length = 0;
    svgpath(linesIn(lines, shape, true, false, true)).iterate((segment, _, x, y) => {
      if (segment[0] === 'L') length += Math.hypot((segment[1] as number) - x, (segment[2] as number) - y);
    });
    return length;
  };
  // A shape smaller than the strip in both dimensions cannot contain a semicircle.
  const belongsToRing = (shape: string) => {
    const [xs, ys]: number[][] = [[], []];
    svgpath(shape).iterate((_, __, x, y) => {
      xs.push(x);
      ys.push(y);
    });
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const radii = [ring.outer, (inner + ring.outer) / 2];
    return size >= inner && radii.some((radius) => lengthIn(circle(radius), shape) >= Math.PI * radius);
  };
  const [rings, others] = [shapes.filter(belongsToRing), shapes.filter((shape) => !belongsToRing(shape))].map((list) =>
    unite(list.join(' '), false, '', false),
  );
  // Find where the drawing crosses a circle one point outside the ecliptic.
  const crossings: number[][] = [];
  svgpath(intersect(outline, false, circle(reach + 0.5) + circle(reach, true), false))
    .abs()
    .iterate((segment) => {
      if (segment[0] === 'M') crossings.push([]);
      const [x, y] = segment.slice(-2) as number[];
      if (segment[0] !== 'Z') crossings.at(-1)!.push(toDegrees(Math.atan2(y - cy, x)));
    });
  const joints = crossings.map((angles) => {
    const unwrapped = angles.map((angle) => angle + 360 * Math.round((angles[0] - angle) / 360));
    return [Math.min(...unwrapped), Math.max(...unwrapped)];
  });
  // Where a bar crosses the bevel, clip along its edges. For a projection that starts at the rim, clip along radii
  // through its endpoints.
  const isCrossed = ([from, to]: number[]) =>
    lengthIn(`M${at(inner, (from + to) / 2)}L${at(ring.outer, (from + to) / 2)}`, others) >= 0.9 * (ring.outer - inner);
  const covers = joints.filter((joint) => !isCrossed(joint)).map(([from, to]) => sector(from, to, inner, reach));
  // Extend the bevel 0.1 point inwards to hide the seam and past the outer edge to cover the stroke.
  const stripBand = circle(reach) + circle(inner + 0.1, true);
  const exposedStrip = subtract(subtract(stripBand, false, others, false), false, covers.join(''), false);
  // Sort contours by maximum radius, outermost first. Drop segments shorter than 0.01 point to avoid spurious
  // corners in the 3D view.
  const outerFirst = (data: string) => {
    const contours: { commands: string[]; reach: number }[] = [];
    svgpath(data)
      .abs()
      .iterate((segment, _, x, y) => {
        const isShort = segment.slice(1).every((value, i) => Math.abs((value as number) - (i % 2 ? y : x)) < 0.01);
        if (segment[0] === 'M') contours.push({ commands: [], reach: 0 });
        if (segment[0] === 'M' || segment[0] === 'Z' || !isShort) contours.at(-1)!.commands.push(segment.join(' '));
        // A move starts a new contour.
        if (segment[0] !== 'M') contours.at(-1)!.reach = Math.max(contours.at(-1)!.reach, Math.hypot(x, y - cy));
      });
    return contours
      .toSorted((a, b) => b.reach - a.reach)
      .map(({ commands }) => commands.join(''))
      .join('');
  };
  const strip = intersect(rings, false, circle(reach) + circle(inner, true), false);
  const bevel = { strip: outerFirst(strip), rest: subtract(outline, false, exposedStrip, false) };
  known.set(key, bevel);
  return bevel;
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

/** Does the ray going right from the point cross this edge? */
function crossesRay(from: Point, to: Point, { x, y }: Point): boolean {
  return from.y > y !== to.y > y && from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x) > x;
}

/** Returns whether a point is inside polygons, by the even-odd rule. */
function isInsidePolygons(polygons: Point[][], point: Point): boolean {
  let crossings = 0;
  for (const polygon of polygons) {
    polygon.forEach((from, i) => {
      const to = polygon[(i + 1) % polygon.length];
      if (crossesRay(from, to, point)) crossings++;
    });
  }
  return crossings % 2 === 1;
}

/**
 * Hook placement tests many points against the same frame. Group its edges by height so a horizontal
 * ray only has to check the few edges crossing its row. Count crossings separately for overlapping parts.
 */
function frameHitTest(frame: Part[]) {
  const rows = new Map<number, Map<Part, [Point, Point][]>>();
  for (const part of frame) {
    for (const polygon of part.polygons) {
      polygon.forEach((from, i) => {
        const to = polygon[(i + 1) % polygon.length];
        const bottom = Math.floor(Math.min(from.y, to.y));
        const top = Math.max(from.y, to.y);
        for (let y = bottom; y < top; y++) {
          if (!rows.has(y)) rows.set(y, new Map());
          const row = rows.get(y)!;
          if (!row.has(part)) row.set(part, []);
          row.get(part)!.push([from, to]);
        }
      });
    }
  }
  return (point: Point, except?: Part) => {
    const row = rows.get(Math.floor(point.y));
    if (!row) return false;
    for (const [part, edges] of row) {
      if (part === except) continue;
      let inside = false;
      for (const [from, to] of edges) if (crossesRay(from, to, point)) inside = !inside;
      if (inside) return true;
    }
    return false;
  };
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

/** Centre the ink on the point and orient the text along the line. Keep it upright unless a side is specified. */
function fillInkCentredText(
  ctx: GraphicsContext,
  face: FontFamily,
  size: number,
  text: string,
  at: Point,
  along: Point,
  up?: Point,
): void {
  const shaped = shapeText(face, text, size);
  const { left, right, top, bottom } = shaped.inkBox();
  // For vertical text, upright means the tops of the letters face left.
  const isFlipped = up
    ? along.x * up.y - along.y * up.x < 0
    : along.x < -1e-9 || (Math.abs(along.x) <= 1e-9 && along.y < 0);
  ctx.save();
  ctx.translate(at.x, -at.y);
  ctx.rotate(-Math.atan2(isFlipped ? -along.y : along.y, isFlipped ? -along.x : along.x));
  SVGToolKit.centerText(ctx, text, shaped.width / 2 - (left + right) / 2, (top + bottom) / 2);
  ctx.restore();
  const half = (right - left) / 2;
  const [x0, y0, x1, y1] = [at.x - half * along.x, at.y - half * along.y, at.x + half * along.x, at.y + half * along.y];
  NAME_LINES.get(ctx)?.set(text, `M${fmt(x0)} ${fmt(-y0)}L${fmt(x1)} ${fmt(-y1)}`);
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
 * Centre the name between the two radii at the given bearing in degrees. Side 1 faces outwards and −1 inwards.
 * Otherwise keep the text upright.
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
  side: 1 | -1 = bearing < 90 || bearing > 270 ? 1 : -1,
): void {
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
  const lines = NAME_LINES.get(ctx);
  if (!lines) return;
  // Centre Arabic by ink bounds and other text by advance.
  const [inkFace, inkSize] = isArabic ? [face, size] : [ctx.currentFont(), ctx.fontSize];
  const shaped = shapeText(inkFace, name, inkSize);
  const ink = shaped.inkBox();
  const offset = isArabic ? 0 : (ink.left + ink.right) / 2 - shaped.width / 2;
  const middle = radius + (side * (ink.top + ink.bottom)) / 2;
  // Point on the ink centreline at a given distance along the baseline.
  const at = (length: number) => {
    const angle = toRadians(bearing - 90) + (side * (offset + length)) / radius;
    return `${fmt(centre.x + middle * Math.cos(angle))} ${fmt(-centre.y + middle * Math.sin(angle))}`;
  };
  const half = (ink.right - ink.left) / 2;
  const arc = `M${at(-half)}A${fmt(middle)} ${fmt(middle)} 0 0 ${side > 0 ? 1 : 0} ${at(half)}`;
  lines.set(name, svgpath(arc).unarc().toString());
}

/**
 * Subdivide the outline into segments of at most 2 units so it follows a curved edge. Leave the sides that run to the
 * tip straight.
 */
function subdivideOutline(outline: [number, number][], straightAt?: [number, number]): [number, number][] {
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

/** Minimum detail on the traditional rete (0.5 mm). */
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
 * Give the flag two pointed corners and taper it to a blade just over half the body width (Oxford 47632). Omit the
 * blade when a hook attaches to the flag.
 */
function flagOutline(half: number, depth: number, base: number, tip?: [number, number]): [number, number][] {
  if (!tip) {
    return [
      [-half, base],
      [half, base],
      [half, depth],
      [-half, depth],
    ];
  }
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

/** Evaluate the Bézier point and tangent with de Casteljau's algorithm. */
function bezierAt(controls: [number, number][], t: number): { at: [number, number]; along: [number, number] } {
  let points = controls;
  while (points.length > 2) {
    points = points.slice(1).map(([x, y], i): [number, number] => {
      const [px, py] = points[i];
      return [px + (x - px) * t, py + (y - py) * t];
    });
  }
  const [[ax, ay], [bx, by]] = points;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return { at: [ax + (bx - ax) * t, ay + (by - ay) * t], along: [(bx - ax) / length, (by - ay) / length] };
}

/** Keep both the sampled points and the cubic curves for each SVG subpath. */
interface Contour {
  points: [number, number][];
  curves: [number, number][];
  isClosed: boolean;
}

/**
 * Apply the transform and flip y upwards. Sample each curve in 12 segments and represent straight lines as cubics
 * too.
 */
function pathContours(data: string, transform: string): Contour[] {
  const contours: Contour[] = [];
  svgpath(data)
    .transform(transform)
    .abs()
    .unarc()
    .unshort()
    .iterate((segment, _, x, y) => {
      const contour = contours.at(-1);
      // Count the start point when distinguishing lines, quadratics and cubics.
      let controls: [number, number][] | undefined;
      if (segment[0] === 'M') {
        contours.push({ points: [[segment[1], segment[2]]], curves: [[segment[1], segment[2]]], isClosed: false });
      } else if (segment[0] === 'Z') contour!.isClosed = true;
      else if (segment[0] === 'L') {
        controls = [
          [x, y],
          [segment[1], segment[2]],
        ];
      } else if (segment[0] === 'H') {
        controls = [
          [x, y],
          [segment[1], y],
        ];
      } else if (segment[0] === 'V') {
        controls = [
          [x, y],
          [x, segment[1]],
        ];
      } else if (segment[0] === 'C') {
        controls = [
          [x, y],
          [segment[1], segment[2]],
          [segment[3], segment[4]],
          [segment[5], segment[6]],
        ];
      } else if (segment[0] === 'Q') {
        controls = [
          [x, y],
          [segment[1], segment[2]],
          [segment[3], segment[4]],
        ];
      }
      if (!controls) return;
      const [start, end] = [controls[0], controls.at(-1)!];
      if (controls.length === 2) contour!.points.push(end);
      else for (let i = 1; i <= 12; i++) contour!.points.push(bezierAt(controls, i / 12).at);
      // Equivalent cubic control points.
      const [first, second] =
        controls.length === 4
          ? [controls[1], controls[2]]
          : controls.length === 3
            ? [bezierAt([start, controls[1]], 2 / 3).at, bezierAt([end, controls[1]], 2 / 3).at]
            : [bezierAt(controls, 1 / 3).at, bezierAt(controls, 2 / 3).at];
      contour!.curves.push(first, second, end);
    });
  return contours.map(({ points, curves, isClosed }) => ({
    points: points.map(([x, y]) => [x, -y]),
    curves: curves.map(([x, y]) => [x, -y]),
    isClosed,
  }));
}

/**
 * Hook bulb in points from the frame edge, with y up. Use sampled outlines for placement and the original curves for
 * drawing. Keep the cuts, engravings and blade attachment separate.
 */
interface Bulb {
  outlines: [number, number][][];
  curves: [number, number][][];
  openings: [number, number][][];
  lines: [number, number][][];
  blade: [number, number];
  half: number;
}

/**
 * In assets/rete, closed paths define the bulb outline and its cutouts. Open paths are engravings. The blade circle
 * marks the root and its diameter sets the blade width.
 */
function readBulb(svg: string): Bulb {
  const attribute = (element: string, name: string) => element.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
  const contours = (svg.match(/<path\b[^>]*>/g) ?? []).flatMap((path) =>
    pathContours(attribute(path, 'd'), attribute(path, 'transform')),
  );
  const closed = contours.filter(({ isClosed }) => isClosed);
  const shapes = closed.map(({ points }) => points.map(([x, y]) => ({ x, y })));
  const isOpening = shapes.map((shape, i) =>
    shapes.some((other, j) => j !== i && shape.every((point) => isInsidePolygons([other], point))),
  );
  const blade = svg.match(/<circle\b[^>]*\bid="blade"[^>]*>/)?.[0] ?? '';
  const [x, y, r] = ['cx', 'cy', 'r'].map((name) => Number(attribute(blade, name)));
  return {
    outlines: closed.filter((_, i) => !isOpening[i]).map(({ points }) => points),
    curves: closed.filter((_, i) => !isOpening[i]).map(({ curves }) => curves),
    openings: closed.filter((_, i) => isOpening[i]).map(({ curves }) => curves),
    lines: contours.filter(({ isClosed }) => !isClosed).map(({ curves }) => curves),
    blade: [x, -y],
    half: r,
  };
}

/** Use the three bulb sizes on Oxford 55331, with round bulbs on the shortest hooks. */
const BULBS = { round: readBulb(roundBulb), short: readBulb(shortBulb), long: readBulb(longBulb) };

/** Hook proportions from Oxford 55331. Length thresholds select the bulb size. */
const HOOK = { roundBelow: 13, shortBelow: 30, swell: 0.5, turn: Math.PI / 2 } as const;

function heightOf(bulb: Bulb): number {
  const heights = bulb.outlines.flat().map(([, y]) => y);
  return Math.max(...heights) - Math.min(...heights);
}

const [SHORT_BULB_HEIGHT, ROUND_BULB_HEIGHT] = [heightOf(BULBS.short), heightOf(BULBS.round)];

/** Build the hook in local coordinates along and perpendicular to its base, as on Oxford 55331. */
function hookOutline(tip: [number, number], hasRoundBulb = false) {
  const length = Math.hypot(...tip);
  const bulb = hasRoundBulb ? BULBS.round : length < HOOK.shortBelow ? BULBS.short : BULBS.long;
  const scale =
    bulb === BULBS.long
      ? Math.min(1, length / 45)
      : bulb === BULBS.round
        ? Math.min(1, length / (2 * ROUND_BULB_HEIGHT))
        : 1;
  // Draw the round bulb and spike upright, then rotate both towards the tip.
  const tilt = bulb === BULBS.round ? Math.atan2(...tip) : 0;
  const upright: [number, number] = bulb === BULBS.round ? [0, length] : tip;
  const turned = ([u, v]: [number, number]): [number, number] => [
    u * Math.cos(tilt) + v * Math.sin(tilt),
    v * Math.cos(tilt) - u * Math.sin(tilt),
  ];
  const inFrame = (polygons: [number, number][][]) =>
    polygons.map((polygon) => polygon.map(([u, v]) => turned([u * scale, v * scale])));
  const [start, neck] = [bulb.blade.map((value) => value * scale) as [number, number], 2 * bulb.half * scale];
  // The blade follows an Euler spiral. Curvature increases linearly from zero, so at fraction t of the length the
  // blade has turned through t² of the total angle.
  const [dx, dy] = [upright[0] - start[0], upright[1] - start[1]];
  const side = Math.sign(dx) || 1;
  const steps = 64;
  // A 240° spiral turn deflects the tip by only 60°. Use a circular arc for larger deflections.
  const tipAngle = Math.atan2(Math.abs(dx), dy);
  const growth = tipAngle < Math.PI / 3 ? 2 : 1;
  // The search needs only the direction of the tip. Keep the points once the turn is known.
  const spiral = (turn: number, points?: [number, number][]) => {
    let x = 0,
      y = 0;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const angle = turn * (growth === 2 ? t * t : t);
      x += Math.sin(angle) / steps;
      y += Math.cos(angle) / steps;
      points?.push([x, y]);
    }
    return Math.atan2(x, y);
  };
  // Tip deflection increases with the total turn, so we can find the turn by binary search.
  let [lowerTurn, upperTurn] = [0, growth === 2 ? (4 * Math.PI) / 3 : 2 * Math.PI];
  for (let k = 0; k < 24; k++) {
    if (spiral((lowerTurn + upperTurn) / 2) < tipAngle) lowerTurn = (lowerTurn + upperTurn) / 2;
    else upperTurn = (lowerTurn + upperTurn) / 2;
  }
  const turn = (lowerTurn + upperTurn) / 2;
  const points: [number, number][] = [[0, 0]];
  spiral(turn, points);
  const size = Math.hypot(dx, dy) / Math.hypot(...points[steps]);
  // The blade widens at the neck before tapering. A spike tapers throughout.
  const swell = bulb === BULBS.round ? 0 : HOOK.swell;
  // Centreline, tangent and half-width.
  const spine = points.map(([x, y], i) => {
    const t = i / steps;
    const at: [number, number] = [start[0] + side * size * x, start[1] + size * y];
    const along: [number, number] = [side * Math.sin(turn * t ** growth), Math.cos(turn * t ** growth)];
    const crescent = (1 - t) ** 0.8 * (neck + 4 * swell * neck * t * (1 - t));
    return { t, at, along, half: crescent / 2 };
  });
  // Offset from the centreline to the left (1) or right (−1) edge.
  const edge = ({ at: [x, y], along: [tx, ty], half }: (typeof spine)[number], s: number): [number, number] => [
    x - s * ty * half,
    y + s * tx * half,
  ];
  // The outer edge travels faster around a bend. Changes in half-width also move the edge across the centreline.
  const edgeStep = ({ t, along: [tx, ty], half }: (typeof spine)[number], s: number): [number, number] => {
    const turning = turn * growth * t ** (growth - 1);
    const widening =
      (((1 - t) ** 0.8 * 4 * swell * (1 - 2 * t) - 0.8 * (1 - t) ** -0.2 * (1 + 4 * swell * t * (1 - t))) * neck) / 2;
    const forward = size + s * side * turning * half;
    return [(forward * tx - s * widening * ty) / steps, (forward * ty + s * widening * tx) / steps];
  };
  // Fit cubic Béziers from root to tip using the tangent at each end.
  const sideCurves = (s: number): [number, number][] => {
    const curves = [edge(spine[0], s)];
    for (let i = 0; i < steps; i++) {
      const [from, to, startTangent] = [edge(spine[i], s), edge(spine[i + 1], s), edgeStep(spine[i], s)];
      const endTangent = i < steps - 1 ? edgeStep(spine[i + 1], s) : [to[0] - from[0], to[1] - from[1]];
      curves.push(
        [from[0] + startTangent[0] / 3, from[1] + startTangent[1] / 3],
        [to[0] - endTangent[0] / 3, to[1] - endTangent[1] / 3],
        to,
      );
    }
    return curves;
  };
  return {
    bulb: inFrame(bulb.outlines),
    blade: [...spine.map((point) => edge(point, 1)), ...spine.map((point) => edge(point, -1)).reverse()].map(turned),
    turn,
    bladeLength: size,
    // Only the chosen hook needs the Bézier curves and the details of the bulb.
    details: () => ({
      bladeCurves: [...sideCurves(1), ...sideCurves(-1).reverse().slice(1)].map(turned),
      curves: inFrame(bulb.curves),
      openings: inFrame(bulb.openings),
      lines: inFrame(bulb.lines),
    }),
  };
}

/**
 * Attach pointers to the nearest suitable frame edge (Oxford 47632 and 48470). Put short spikes' names on the frame.
 * Long pointers and those on the ecliptic ring carry flags. Slide flags apart along the edge while keeping the tips
 * on their stars.
 *
 * On the ornate rete (Oxford 55331), only hooks from the ring carry flags. Space the hooks evenly along each free
 * edge in star order. Shift each base towards its star just enough to avoid collisions and limit the turn to 90°
 * where possible.
 *
 * Trace spikes and flags with the frame. Defer fills, hook details and labels until the outlines are complete.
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
  const hasHooks = astrolabe.reteType === 'traditional-ornate';
  const isInFrame = frameHitTest(hasHooks ? frame : []);
  const stars = placedStars(astrolabe).map(({ star, at }) => {
    const name = inscriptionText(astrolabe.inscriptionLanguage, 'stars', star.key);
    const short = inscriptionText(astrolabe.inscriptionLanguage, 'short-stars', star.key);
    const ink = shapeText(face, name, size).inkBox();
    return {
      name,
      short,
      at,
      edges: nearestEdges(frame, at),
      width: ink.right - ink.left + 2 * FLAG.margin,
      depth: ink.top - ink.bottom + 2 * FLAG.margin,
    };
  });
  const outlines: Point[][] = [];
  // Group names and short forms by frame part. Keep each pointer position and star so its label can face it.
  const namesOnParts = new Map<Part, { name: string; short: string; at: Point; star?: Point }[]>();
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
  // Test the bulb and blade in the frame of the edge they rise from. Draw their curves after placement.
  const hookFrom = (at: Point, along: Point, across: Point, { at: tip }: (typeof stars)[number]) => {
    const point = frameAt(at, along, across);
    const [dx, dy] = [tip.x - at.x, tip.y - at.y];
    const tipInFrame: [number, number] = [dx * along.x + dy * along.y, dx * across.x + dy * across.y];
    const placed = (polygons: [number, number][][]) => polygons.map((polygon) => polygon.map(([u, v]) => point(u, v)));
    const hook = hookOutline(tipInFrame);
    return {
      bulb: placed(hook.bulb),
      blade: placed([hook.blade])[0],
      turn: hook.turn,
      bladeLength: hook.bladeLength,
      details: () => {
        // Fit the round bulb after placement so its shape cannot move another hook.
        const final = Math.hypot(...tipInFrame) < HOOK.roundBelow ? hookOutline(tipInFrame, true) : hook;
        const { bladeCurves, curves, openings, lines } = final.details();
        return {
          bladeCurves: placed([bladeCurves])[0],
          curves: placed(curves),
          openings: placed(openings),
          lines: placed(lines),
        };
      },
    };
  };
  // The outlines of the flag or frame under each hook clip its strokes.
  type Hook = ReturnType<typeof hookFrom>;
  const hooks: (ReturnType<Hook['details']> & { base: Point[][] })[] = [];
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
      // A straight blade points directly at the star. A hook starts at the centre of the far edge.
      const blade = hasHooks ? undefined : tipInFrame;
      const outline = subdivideOutline(flagOutline(half, depth, -1, blade), blade).map(([u, v]) => point(u, v));
      const angle = place / radius;
      const along = { x: Math.cos(angle), y: -Math.sin(angle) };
      const across = { x: -inward * Math.sin(angle), y: -inward * Math.cos(angle) };
      const hook = hasHooks ? hookFrom(point(0, depth), along, across, star) : undefined;
      const [inner, outer] = inward > 0 ? [radius - depth, radius] : [radius, radius + depth];
      const bearing = (toDegrees(place / radius) + 360) % 360;
      return {
        outline,
        hook,
        // Read towards the base of the pointer.
        writeName: () =>
          writeBentName(ctx, face, size, name, centre, inner, outer, bearing, isArabic, inward > 0 ? -1 : 1),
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
    const blade = hasHooks ? undefined : tipInFrame;
    const outline = flagOutline(half, depth, baseOverlap(edge.part, point, -half, half), blade).map(([u, v]) =>
      point(u, v),
    );
    const hook = hasHooks ? hookFrom(point(0, depth), along, across, star) : undefined;
    // Read towards the base of the pointer.
    const writeName = () => fillInkCentredText(ctx, face, size, name, point(0, depth / 2), along, across);
    return { outline, hook, writeName };
  };
  // Point, tangent and normal towards the star.
  const frameOn = (line: ReturnType<typeof lineAlong>, place: number, star: (typeof stars)[number]) => {
    const { at, along } = line.pointAt(place);
    if (line.circle) {
      const { centre, radius } = line.circle;
      const inward = isInsideCircle(star, line.circle) ? 1 : -1;
      return {
        at,
        along,
        across: { x: (-inward * (at.x - centre.x)) / radius, y: (-inward * (at.y - centre.y)) / radius },
      };
    }
    const side = Math.sign(along.x * (star.at.y - at.y) - along.y * (star.at.x - at.x)) || 1;
    return { at, along, across: { x: -side * along.y, y: side * along.x } };
  };
  // Find free intervals two units from the edge on the star's side. Join intervals that wrap around a full circle.
  const freeStretches = (part: Part, line: ReturnType<typeof lineAlong>, star: (typeof stars)[number]) => {
    const stretches: [number, number][] = [];
    for (let place = line.start; place <= line.end; place++) {
      const { at, across } = frameOn(line, place, star);
      const probePoint = { x: at.x + 2 * across.x, y: at.y + 2 * across.y };
      if (isInFrame(probePoint, part)) continue;
      const last = stretches.at(-1);
      if (last && place - last[1] < 1.5) last[1] = place;
      else stretches.push([place, place]);
    }
    const length = line.end - line.start;
    const isFullCircle = line.circle !== undefined && length > 2 * Math.PI * line.circle.radius - 1;
    if (
      isFullCircle &&
      stretches.length > 1 &&
      stretches[0][0] < line.start + 1 &&
      stretches.at(-1)![1] > line.end - 1
    ) {
      stretches[0][0] = stretches.pop()![0] - length;
    }
    return stretches.length ? stretches : [[line.start, line.end]];
  };
  type HookPointer = { star: (typeof stars)[number]; edge: Edge; line: ReturnType<typeof lineAlong>; isFlag: boolean };
  const hooksOnLines = new Map<string, HookPointer[]>();
  // Attach a hook to a flag or directly to the frame. Put the name on the corresponding base.
  const hookAt = (pointer: HookPointer, place: number) => {
    if (pointer.isFlag) {
      const { outline, hook, writeName } = flagFrom(pointer.star, pointer.edge, pointer.line, place);
      return { hook: hook!, flag: outline, writeName, at: undefined };
    }
    const { at, along, across } = frameOn(pointer.line, place, pointer.star);
    return { hook: hookFrom(at, along, across, pointer.star), flag: undefined, writeName: undefined, at };
  };
  // Leave at least enough room for the smallest bulb.
  const hookRoom = SHORT_BULB_HEIGHT;
  // Most hooks are far apart. Only test points against an outline if their bounds overlap.
  const shapeOf = (points: Point[]) => {
    const box: Box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    for (const { x, y } of points) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.bottom = Math.min(box.bottom, y);
      box.top = Math.max(box.top, y);
    }
    return { points, box };
  };
  type Shape = ReturnType<typeof shapeOf>;
  const placedShapes: Shape[] = [];
  const inside = ({ points, box }: Shape, point: Point) =>
    point.x >= box.left &&
    point.x <= box.right &&
    point.y >= box.bottom &&
    point.y <= box.top &&
    isInsidePolygons([points], point);
  const overlap = (a: Shape, b: Shape) =>
    a.box.left <= b.box.right &&
    a.box.right >= b.box.left &&
    a.box.bottom <= b.box.top &&
    a.box.top >= b.box.bottom &&
    (a.points.some((p) => inside(b, p)) || b.points.some((p) => inside(a, p)));
  // The bulb and flag may touch their own part, and the tip may reach the frame for a star at its edge.
  const isClear = ({ hook, flag }: ReturnType<typeof hookAt>, { star, edge }: HookPointer) => {
    const isAtEdge = star.edges[0].distance < hookRoom;
    for (const point of hook.blade) {
      if (isAtEdge && Math.hypot(point.x - star.at.x, point.y - star.at.y) <= hookRoom) continue;
      if (isInFrame(point)) return false;
    }
    const base = flag ? [flag, ...hook.bulb] : hook.bulb;
    if (base.some((outline) => outline.some((p) => isInFrame(p, edge.part)))) return false;
    return [...base, hook.blade].every((outline) => {
      const shape = shapeOf(outline);
      return (
        !stars.some((other) => other !== star && inside(shape, other.at)) &&
        !placedShapes.some((other) => overlap(shape, other))
      );
    });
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
      const names = namesOnParts.get(pointingPart) ?? [];
      namesOnParts.set(pointingPart, [...names, { name: star.name, short: star.short, at: star.at }]);
      continue;
    }
    const hasFlagRoom = ({ distance }: Edge) => distance >= star.depth + cornerDrop(star.width / 2) + 4;
    // On Oxford 55331 only pointers from the ecliptic ring carry flags. Other names go on the frame.
    const isFlag = (edge: Edge) =>
      hasFlagRoom(edge) && (edge.part === ring || (!hasHooks && edge.distance >= FLAG_LENGTH));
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
    // Require space for the full name or flag and keep other stars clear. On the ornate rete, allow room for the
    // hook beyond its base.
    const hasHookRoom = (candidate: Edge) => candidate.distance - (isFlag(candidate) ? star.depth : 0) >= hookRoom;
    // Try the nearest place first, then alternate sides up to 20 units away.
    function* clearHooks(candidate: Edge, maxTurn = Infinity) {
      const pointer = { star, edge: candidate, line: lineAlong(candidate), isFlag: isFlag(candidate) };
      const { start, end, place } = pointer.line;
      for (let i = 0; i <= 20; i++) {
        const at = place + (-1) ** i * Math.ceil(i / 2) * 2;
        if (at < start || at > end) continue;
        const tried = hookAt(pointer, at);
        if (tried.hook.turn < maxTurn && isClear(tried, pointer)) yield tried.hook;
      }
    }
    const hasClearHook = (candidate: Edge) => !clearHooks(candidate, Math.PI).next().done;
    // If no part has enough room, take the shortest clear hook on the four nearest parts.
    const withShortestHook = () => {
      let best: Edge | undefined;
      let length = Infinity;
      for (const candidate of candidates.slice(0, 4)) {
        for (const { bladeLength } of clearHooks(candidate)) {
          if (bladeLength < length) {
            best = candidate;
            length = bladeLength;
          }
        }
      }
      return best;
    };
    // Keep hooks off the outer scale of the ecliptic ring.
    const { centre, inner } = ring.band!;
    const isInsideRing = Math.hypot(star.at.x - centre.x, star.at.y - centre.y) < inner;
    const candidates = star.edges.filter(
      (candidate) => candidate.part !== ring || (hasFlagRoom(candidate) && (!hasHooks || isInsideRing)),
    );
    const edge =
      candidates.find(
        (candidate) =>
          fitsWidth(candidate.part, isFlag(candidate) ? star.width : star.width - 2 * FLAG.margin) &&
          !covers(outlineFrom(candidate)) &&
          (!hasHooks || (hasHookRoom(candidate) && hasClearHook(candidate))),
      ) ??
      (hasHooks ? withShortestHook() : undefined) ??
      candidates[0];
    const line = lineAlong(edge);
    const key = `${frame.indexOf(edge.part)} ${line.key}`;
    if (hasHooks) {
      hooksOnLines.set(key, [...(hooksOnLines.get(key) ?? []), { star, edge, line, isFlag: isFlag(edge) }]);
    } else if (isFlag(edge)) {
      flagsOnLines.set(key, [...(flagsOnLines.get(key) ?? []), { star, edge, line }]);
    } else {
      outlines.push(spikeFrom(star, edge));
      const names = namesOnParts.get(edge.part) ?? [];
      namesOnParts.set(edge.part, [...names, { name: star.name, short: star.short, at: edge.at, star: star.at }]);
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
  for (const pointers of hooksOnLines.values()) {
    const { star, edge, line } = pointers[0];
    const stretches = freeStretches(edge.part, line, star);
    // Assign each pointer to the nearest free interval, allowing for wraparound.
    const length = line.end - line.start;
    const isFullCircle = line.circle !== undefined && length > 2 * Math.PI * line.circle.radius - 1;
    const placed = pointers.map((pointer) => {
      let nearest = { stretch: stretches[0], place: pointer.line.place, distance: Infinity };
      for (const stretch of stretches) {
        for (const place of [pointer.line.place, ...(isFullCircle ? [pointer.line.place - length] : [])]) {
          const distance = Math.max(stretch[0] - place, 0, place - stretch[1]);
          if (distance < nearest.distance) nearest = { stretch, place, distance };
        }
      }
      return { ...pointer, ...nearest };
    });
    // Limits of the space for flags.
    const flagSpans: [number, number][] = [];
    for (const stretch of stretches) {
      const onStretch = placed.filter((pointer) => pointer.stretch === stretch).sort((a, b) => a.place - b.place);
      onStretch.forEach((pointer, k) => {
        // Move the base towards the star until the hook clears its neighbours and turns at most 90°. Otherwise use
        // the smallest turn that fits.
        const initialPosition = stretch[0] + ((k + 0.5) * (stretch[1] - stretch[0])) / onStretch.length;
        const half = pointer.isFlag ? flagHalf(pointer.star, pointer.line) : 0;
        const tryAt = (place: number) => ({ ...hookAt(pointer, place), place });
        const clearsFlags = (place: number) =>
          flagSpans.every(([from, to]) => place + half + FLAG.gap <= from || place - half - FLAG.gap >= to);
        const fits = (tried: ReturnType<typeof tryAt>) => clearsFlags(tried.place) && isClear(tried, pointer);
        const tries: ReturnType<typeof tryAt>[] = [];
        const firstClear = () => {
          for (let i = 0; i <= 8; i++) {
            const tried = tryAt(initialPosition + ((pointer.place - initialPosition) * i) / 8);
            if (tried.hook.turn <= HOOK.turn && fits(tried)) return tried;
            tries.push(tried);
          }
          tries.sort((a, b) => a.hook.turn - b.hook.turn);
          return tries.find((tried) => tried.hook.turn > HOOK.turn && fits(tried));
        };
        const nearestClear = () => {
          for (let searchDistance = 2; searchDistance <= stretch[1] - stretch[0]; searchDistance += 2) {
            for (const place of [initialPosition - searchDistance, initialPosition + searchDistance]) {
              if (place < stretch[0] || place > stretch[1]) continue;
              const tried = tryAt(place);
              if (tried.hook.turn < Math.PI && fits(tried)) return tried;
            }
          }
        };
        const { hook, flag, writeName, at, place } = firstClear() ?? nearestClear() ?? tries[0];
        if (flag) {
          flagSpans.push([place - half, place + half]);
          outlines.push(flag);
          placedShapes.push(shapeOf(flag));
        }
        const base = flag ? [flag] : pointer.edge.part.polygons;
        hooks.push({ ...hook.details(), base });
        placedShapes.push(...hook.bulb.map(shapeOf), shapeOf(hook.blade));
        if (writeName) flagNameWriters.push(writeName);
        else {
          const [{ name, short }, names] = [pointer.star, namesOnParts.get(pointer.edge.part) ?? []];
          namesOnParts.set(pointer.edge.part, [...names, { name, short, at: at!, star: pointer.star.at }]);
        }
      });
    }
  }
  const draw = () => {
    ctx.save();
    ctx.font = `${size}px serif`;
    if (isArabic) ctx.direction = 'rtl';
    ctx.fillStyle = '#ffffff';
    for (const outline of outlines) fillPolygons(ctx, [outline]);
    // Clip each hook's strokes to hide the overlap with its base.
    const strokeHooks = (lineJoin: CanvasLineJoin, trace: (group: typeof hooks) => void) => {
      for (const base of new Set(hooks.map((hook) => hook.base))) {
        ctx.save();
        SVGToolKit.clipOutside(ctx, () => tracePolygons(ctx, base));
        ctx.lineJoin = lineJoin;
        trace(hooks.filter((hook) => hook.base === base));
        ctx.stroke();
        ctx.restore();
      }
    };
    // The 3D view builds a half-needle from each blade. Trace one side from root to tip and the other in reverse,
    // matching the segment endpoints across the blade.
    ctx.className = 'half-needle';
    for (const { bladeCurves } of hooks) {
      traceCurves(ctx, [bladeCurves]);
      ctx.fillPart();
    }
    ctx.className = null;
    strokeHooks('miter', (group) => {
      // The join limit clips only tips sharper than 1.2°.
      ctx.miterLimit = 100;
      traceCurves(
        ctx,
        group.map(({ bladeCurves }) => bladeCurves),
      );
    });
    // Draw the bulb over the blade root with bevelled joins. Keep its openings clear.
    for (const { curves, openings } of hooks) {
      traceCurves(ctx, [
        ...curves.map((outline) => oriented(outline)),
        ...openings.map((hole) => oriented(hole, true)),
      ]);
      ctx.fillPart();
    }
    ctx.fillStyle = '#000000';
    strokeHooks('bevel', (group) =>
      traceCurves(
        ctx,
        group.flatMap(({ curves, openings }) => [...curves, ...openings]),
      ),
    );
    const lines = hooks.flatMap((hook) => hook.lines);
    if (lines.length) {
      traceCurves(ctx, lines, false);
      ctx.stroke();
    }
    for (const writeName of flagNameWriters) writeName();
    for (const [part, names] of namesOnParts) {
      const inkWidth = (name: string, nameSize: number) => {
        const { left, right } = shapeText(face, name, nameSize).inkBox();
        return right - left;
      };
      // Determine each name's available space and how much of the edge it occupies.
      let room: number, targetPositions: number[], start: number, end: number;
      let lengthening: (texts: string[], nameSize: number) => number;
      let write: (texts: string[], places: number[], nameSize: number) => void;
      if (part.band) {
        const { centre, from, to } = part.band;
        const [inner, outer] =
          part.band.inner > 0 ? [part.band.inner, part.band.outer] : [part.band.outer - 2 * size, part.band.outer];
        const radius = (inner + outer) / 2;
        [room, start, end] = [(2 * Math.PI * radius) / 3, toRadians(from) * radius, toRadians(to) * radius];
        targetPositions = names.map(
          ({ at }) =>
            toRadians(bearingOnBand(bearingOf({ x: at.x - centre.x, y: at.y - centre.y }), part.band!)) * radius,
        );
        // An inward offset shortens the baseline radius, so the same text spans a larger angle.
        const baseline = (texts: string[], nameSize: number, side: 1 | -1 = 1) =>
          SVGToolKit.fitLabelsInBand(face, texts, inner, outer, 2 * Math.PI, 1, nameSize, side).baselineRadius;
        lengthening = (texts, nameSize) => radius / baseline(texts, nameSize);
        // Face each name towards its star. Names facing the same way share a baseline.
        const sides = names.map(({ star }): 1 | -1 | undefined =>
          star ? (Math.hypot(star.x - centre.x, star.y - centre.y) > radius ? 1 : -1) : undefined,
        );
        write = (texts, places, nameSize) => {
          const baselines = new Map<1 | -1, number>();
          for (const side of [1, -1] as const) {
            const facing = texts.filter((_, i) => sides[i] === side);
            if (facing.length) baselines.set(side, baseline(facing, nameSize, side));
          }
          texts.forEach((text, i) => {
            const [bearing, side] = [toDegrees(places[i] / radius) % 360, sides[i]];
            if (side) {
              writeBentNameAtRadius(ctx, face, nameSize, text, centre, baselines.get(side)!, bearing, side, isArabic);
            } else {
              writeBentName(ctx, face, nameSize, text, centre, inner, outer, bearing, isArabic);
            }
          });
        };
      } else if (part.line) {
        const { from, to } = part.line;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
        [room, start, end] = [length - 2, 0, length];
        targetPositions = names.map(({ at }) => (at.x - from.x) * along.x + (at.y - from.y) * along.y);
        lengthening = () => 1;
        // Face the star unless the pointer is at the end of the part, where the text stays upright.
        write = (texts, places, nameSize) =>
          texts.forEach((text, i) => {
            const at = { x: from.x + places[i] * along.x, y: from.y + places[i] * along.y };
            const star = names[i].star;
            fillInkCentredText(ctx, face, nameSize, text, at, along, star && { x: star.x - at.x, y: star.y - at.y });
          });
      } else continue;
      // Leave half an em between labels and shrink them to fit. Treat a label as crowded when its centre moves more
      // than half its width from the pointer.
      const spread = (texts: string[]) => {
        const nameSize = SVGToolKit.labelSizeAtMost(
          Math.min(size, ...texts.map((text) => (size * room) / inkWidth(text, size))),
        );
        const scale = lengthening(texts, nameSize);
        const widths = texts.map((text) => scale * inkWidth(text, nameSize));
        const places = spreadLabels(targetPositions, widths, (scale * nameSize) / 2, start, end);
        const isCrowded = places.some((place, i) => Math.abs(place - targetPositions[i]) > widths[i] / 2);
        return { texts, nameSize, places, isCrowded };
      };
      // Use short forms for crowded names.
      const full = spread(names.map(({ name }) => name));
      const { texts, nameSize, places } = full.isCrowded ? spread(names.map(({ short }) => short)) : full;
      ctx.font = `${nameSize}px serif`;
      write(texts, places, nameSize);
    }
    ctx.restore();
  };
  return {
    outlines,
    draw,
  };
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
  let ticStart = { x: -astrolabe.plateRadius, y: 0.0 };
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
  // A framed rete has an extra circle under the sign names.
  if (astrolabe.reteForm !== 'modern') {
    ctx.beginPath();
    ctx.arc(0, 0, zodiacRadius - CIRCLE_UNDER_NAMES, 0, 2 * Math.PI);
    ctx.stroke();
  }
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
  if (astrolabe.hasSignSymbols) {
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
 * Follow Oxford 51459. Mark every 3° in the outer band and number the 6° cells inside it. A double circle separates
 * the numbers from the signs.
 */
const ECLIPTIC_RING = { divisions: 4.5, numbers: 11, names: 12.5, width: 25 } as const;

/** On framed retes, place the circle below the sign names 0.5 mm from the inner edge. */
const CIRCLE_UNDER_NAMES = ECLIPTIC_RING.width - 0.5 * MM;

/** Extend the names and dividers to the circle below them or, without a frame, to the inner edge. */
function ringFloor(astrolabe: Astrolabe): number {
  return astrolabe.reteForm === 'modern' ? ECLIPTIC_RING.width : CIRCLE_UNDER_NAMES;
}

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
    if (longitude % 30 === 0) depth = ringFloor(astrolabe);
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
  const [inner, outer] = [zodiacRadius - ringFloor(astrolabe), zodiacRadius - ECLIPTIC_RING.names];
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

/** Width reserved for the right ascension ticks and a small gap inside them. */
const RIGHT_ASCENSION_WIDTH = 7;

/** One tick every ten minutes of right ascension, with a longer one at each hour. */
function drawRightAscensionScale(ctx: GraphicsContext, edge: number): void {
  ctx.save();
  ctx.lineWidth = 0.36;
  ctx.beginPath();
  for (let i = 0; i < 24 * 6; i++) {
    const angle = toRadians(i * 2.5);
    const x = edge * Math.cos(angle);
    const y = edge * Math.sin(angle);
    const inner = i % 6 === 0 ? 0.975 : 0.9875;
    ctx.moveTo(x, y);
    ctx.lineTo(x * inner, y * inner);
  }
  ctx.stroke();
  ctx.restore();
}

type SkyPoint = Point & { radius: number };
type NamedStar = { at: SkyPoint; name: string; face: FontFamily };

/** Project the stars and the endpoints of the constellation lines together at the instrument's epoch. */
function drawModernRete(ctx: GraphicsContext, fonts: FontFaceSet, a: Astrolabe): void {
  drawRightAscensionScale(ctx, a.plateRadius);
  const t = AstroMath.getT(a.epochYear);
  const points = sky.points.map(([ra, dec, magnitude]) => {
    const { precessedRA, precessedDec } = AstroMath.precess(ra, dec, t);
    const at = locateStar(a, precessedRA, precessedDec);
    // Some lines end at stars fainter than magnitude 4. Only the line is visible there.
    return { ...at, radius: magnitude === undefined ? 0 : 0.44 * (5 - magnitude) };
  });
  const stars = modernReteStars(fonts, a, points);
  const labels = a.hasCurvedStarNames ? drawCurvedStarNames(ctx, a, stars) : drawStarNames(ctx, a, stars);
  const named = new Set(stars.map(({ at }) => at));
  const edge = a.plateRadius - RIGHT_ASCENSION_WIDTH;
  const ring = (a.capricornRadius + a.cancerRadius) / 2;
  const centre = a.capricornRadius - ring;
  const inner = ring - ECLIPTIC_RING.width;
  const margin = 0.9;
  const onFilm = ({ x, y }: Point) => Math.hypot(x, y) <= edge;

  // Keep the lines clear of the names, the ecliptic scale and the ticks at the edge of the film.
  ctx.save();
  ctx.beginPath();
  SVGToolKit.traceHole(ctx, 0, 0, edge);
  SVGToolKit.traceHole(ctx, 0, -centre, ring + 1);
  SVGToolKit.traceHole(ctx, 0, -centre, inner - 1);
  ctx.clip('evenodd');
  SVGToolKit.clipOutside(ctx, () => {
    for (const { left, right, top, bottom } of labels) {
      ctx.moveTo(left - margin, -top - margin);
      ctx.lineTo(right + margin, -top - margin);
      ctx.lineTo(right + margin, -bottom + margin);
      ctx.lineTo(left - margin, -bottom + margin);
      ctx.closePath();
    }
  });
  ctx.beginPath();
  SVGToolKit.traceHole(ctx, 0, 0, a.equatorRadius);
  SVGToolKit.traceHole(ctx, 0, 0, a.cancerRadius);
  ctx.lineWidth = 0.19;
  ctx.stroke();

  ctx.setLineDash([2, 2]);
  ctx.lineWidth = 0.46;
  ctx.strokeStyle = '#888888';
  ctx.beginPath();
  for (const [i, j] of sky.lines) {
    const from = points[i];
    const to = points[j];
    if (!onFilm(from) || !onFilm(to)) continue;
    ctx.moveTo(from.x, -from.y);
    ctx.lineTo(to.x, -to.y);
  }
  ctx.stroke();
  ctx.restore();

  // Skip faint stars that clipping would turn into partial dots.
  ctx.beginPath();
  for (const point of points) {
    const { x, y, radius } = point;
    if (!radius || Math.hypot(x, y) + radius > edge) continue;
    const distance = Math.hypot(x, y - centre);
    const onRing = distance < ring + 1 + radius && distance > inner - 1 - radius;
    if (!named.has(point)) {
      if (onRing) continue;
      const gap = radius + margin;
      const overlaps = ({ left, right, top, bottom }: Box) =>
        x + gap > left && x - gap < right && y + gap > bottom && y - gap < top;
      if (labels.some(overlaps)) continue;
    }
    SVGToolKit.traceHole(ctx, x, -y, onRing ? 1 : radius);
  }
  ctx.fill();
}

/** Space between a name and the edge of a star or the ecliptic ring. */
const STAR_NAME_GAP = 1.5;

/**
 * Project stars and select their names and fonts. For curved Arabic names, insert one kashida per joined run and
 * stretch to 1.5 times the widest name.
 */
function modernReteStars(fonts: FontFaceSet, astrolabe: Astrolabe, points: SkyPoint[]): NamedStar[] {
  const isArabic = astrolabe.hasArabicScript;
  const isElongated = isArabic && astrolabe.hasCurvedStarNames;
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  const stars = Star.getStarsList(astrolabe.location.latHemisphere).map((star) => {
    const name = inscriptionText(astrolabe.inscriptionLanguage, 'stars', star.key);
    return {
      at: points[sky.names[star.key]],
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

/**
 * Put each name to the right of its star, or to the left when that avoids a nearby star or name.
 * Move names off the ecliptic ring, which holds the scales, by the shorter route inward or outward.
 */
function drawStarNames(ctx: GraphicsContext, astrolabe: Astrolabe, named: NamedStar[]): Box[] {
  const isArabic = astrolabe.hasArabicScript;
  const size = FONT_SIZES.small;
  const gap = STAR_NAME_GAP;
  const zodiacRadius = (astrolabe.capricornRadius + astrolabe.cancerRadius) / 2;
  const ringCentre = { x: 0, y: astrolabe.capricornRadius - zodiacRadius };
  const stars = named.map((star) => ({
    ...star,
    ink: shapeText(star.face, star.name, size).inkBox(),
  }));
  // Bounds of stars and labels already placed, with y up.
  const taken: Box[] = stars.map(({ at: { x, y, radius } }) => ({
    left: x - radius,
    right: x + radius,
    bottom: y - radius,
    top: y + radius,
  }));
  // Keep the outermost corner clear of the rim ticks as well as the other stars and names.
  const isCrowded = (box: Box, own: number) =>
    Math.hypot(Math.max(-box.left, box.right), Math.max(-box.bottom, box.top)) >
      astrolabe.plateRadius - RIGHT_ASCENSION_WIDTH ||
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
    const offset = at.radius + gap;
    const sides = [at.x + offset, at.x - offset - width].map((left): Box => ({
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
    ctx.fillText(name, box.left - ink.left, -(box.bottom - ink.bottom));
    NAME_LINES.get(ctx)?.set(name, `M${fmt(box.left)} ${fmt(-(box.top + box.bottom) / 2)}H${fmt(box.right)}`);
  });
  ctx.restore();
  return taken.slice(stars.length);
}

/**
 * Bend each name along a circle through its star. Inside the ecliptic ring the circles share the ring's centre.
 * Outside it, their centres move towards the pole as the circles grow to fill the crescent up to the rim.
 * If a name crosses the ring, move it to the nearest clear circle on either side.
 */
function drawCurvedStarNames(ctx: GraphicsContext, astrolabe: Astrolabe, named: NamedStar[]): Box[] {
  const isArabic = astrolabe.hasArabicScript;
  const size = FONT_SIZES.small;
  const gap = STAR_NAME_GAP;
  const edge = astrolabe.plateRadius;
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
  const stars = named.map((star) => ({
    ...star,
    ink: shapeText(star.face, star.name, size).inkBox(),
  }));
  const placed: { place: LabelArc; outline: Point[] }[] = [];
  // Allow a line's width along the arc and the specified gap across it when checking for nearby stars and names.
  const isCrowded = (place: LabelArc, own: number) => {
    const outline = outlineOf(place);
    return (
      outline.some(({ x, y }) => Math.hypot(x, y) > edge - RIGHT_ASCENSION_WIDTH) ||
      stars.some(({ at }, i) => i !== own && pointInLabel(at, place, size + at.radius, gap + at.radius)) ||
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
        middle: bearing + (toRight * side * (at.radius + gap + width / 2)) / radius,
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
    const { centre, radius, middle, side } = place;
    writeBentNameAtRadius(ctx, face, size, name, centre, radius, toDegrees(middle), side, isArabic);
  });
  ctx.restore();
  return placed.map(({ outline }) => {
    const xs = outline.map(({ x }) => x);
    const ys = outline.map(({ y }) => y);
    return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) };
  });
}

/**
 * Interpolate position and direction by distance along the polyline. Extrapolate along the first or last segment
 * beyond the endpoints.
 */
function pointAlong(
  points: [number, number][],
  places: number[],
  place: number,
): { at: [number, number]; along: [number, number] } {
  const found = places.findIndex((end) => end >= place);
  const last = found < 0 ? points.length - 1 : Math.max(1, found);
  const [[x0, y0], [x1, y1]] = [points[last - 1], points[last]];
  const length = places[last] - places[last - 1];
  const fraction = (place - places[last - 1]) / length;
  return {
    at: [x0 + (x1 - x0) * fraction, y0 + (y1 - y0) * fraction],
    along: [(x1 - x0) / length, (y1 - y0) / length],
  };
}

/**
 * Centre the ink on the custom path and read towards the end nearest the star. Allow 0.25 point of metal around the
 * ink. Omit stars' names if they have no path.
 *
 * Try the full name at the traditional size, then the short form. Reduce the short form in half-point steps down to 3
 * points. If nothing fits, centre it at 3 points.
 */
function writeDrawnStarNames(
  ctx: GraphicsContext,
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  { contours, nameLines }: DrawnRete,
): void {
  const face = fontFor(fonts, 'serif', astrolabe.inscriptionLanguage)!;
  ctx.save();
  if (astrolabe.hasArabicScript) ctx.direction = 'rtl';
  for (const { star, at } of placedStars(astrolabe)) {
    const line = nameLines.get(star.key) ?? nameLines.get(inscriptionText('en', 'stars', star.key));
    const length = line?.places.at(-1);
    if (!line || !length) continue;
    const full = inscriptionText(astrolabe.inscriptionLanguage, 'stars', star.key);
    const short = inscriptionText(astrolabe.inscriptionLanguage, 'short-stars', star.key);
    // Sample every half point and include the endpoint.
    const places = [...Array.from({ length: Math.floor(2 * length) + 1 }, (_, k) => k / 2), length];
    // Search outwards from the centred position in half-point steps. Keep the ink within the path length and on the
    // metal.
    const placeAt = (text: string, size: number) => {
      const ink = shapeText(face, text, size).inkBox();
      const [width, reach] = [ink.right - ink.left, (ink.top - ink.bottom) / 2 + 0.25];
      // Check for 0.25 point of metal on both sides of the ink at each sample.
      const isOnMetal = places.map((place) => {
        const { at, along } = pointAlong(line.points, line.places, place);
        return [1, -1].every((side) =>
          isInsidePolygons(contours, { x: at[0] + side * reach * along[1], y: at[1] - side * reach * along[0] }),
        );
      });
      const centred = (length - width) / 2;
      for (let shift = 0; shift <= centred + 1e-6; shift += 0.5) {
        for (const start of shift ? [centred - shift, centred + shift] : [centred]) {
          const fitsOnMetal = places.every(
            (place, i) => place < start - 1e-6 || place > start + width + 1e-6 || isOnMetal[i],
          );
          if (fitsOnMetal) return { size, ink, start };
        }
      }
      return undefined;
    };
    // Use the largest size that fits.
    const largest = (text: string) => {
      const unit = shapeText(face, text, 1).inkBox();
      for (let size = Math.min(length / (unit.right - unit.left), STAR_NAME_SIZE); size >= 3; size -= 0.5) {
        const place = placeAt(text, size);
        if (place) return place;
      }
      return undefined;
    };
    // Allow a shortfall under half a point because a curved centreline can be shorter than the ink.
    const fullNamePlacement = largest(full);
    const useFullName =
      short === full || (fullNamePlacement !== undefined && fullNamePlacement.size > STAR_NAME_SIZE - 0.5);
    const name = useFullName ? full : short;
    const placed = useFullName ? fullNamePlacement : largest(short);
    const smallest = shapeText(face, name, 3).inkBox();
    const { size, ink, start } = placed ?? {
      size: 3,
      ink: smallest,
      start: (length - (smallest.right - smallest.left)) / 2,
    };
    // Read towards the star. Reverse the sign for right-to-left text.
    const [fromStart, fromEnd] = [line.points[0], line.points.at(-1)!].map(([x, y]) => Math.hypot(x - at.x, y + at.y));
    const toRight = (fromEnd < fromStart ? 1 : -1) * (astrolabe.hasArabicScript ? -1 : 1);
    // Distances along the path to the ink and advance midpoints.
    const inkMiddle = start + (ink.right - ink.left) / 2;
    const middle = inkMiddle - (toRight * (ink.left + ink.right - shapeText(face, name, size).width)) / 2;
    SVGToolKit.fillTextAlong(ctx, face, size, name, -(ink.top + ink.bottom) / 2, (place) => {
      const { at, along } = pointAlong(line.points, line.places, middle + toRight * place);
      return { at, along: [toRight * along[0], toRight * along[1]] };
    });
  }
  ctx.restore();
}

/**
 * Draws the rete and rules. When generating a template, record each label path by star name.
 * @param astrolabe Astrolabe containing settings
 * @returns returns String containing SVG code for Rete printing
 */
export const createRete = svgPage(drawRetePage);

export function drawRetePage(
  fonts: FontFaceSet,
  astrolabe: Astrolabe,
  nameLines?: Map<string, string>,
): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);
  if (nameLines) NAME_LINES.set(ctx, nameLines);

  // setup
  ctx.lineWidth = 0.1;

  ctx.save();
  SVGToolKit.registrationMarks(ctx, astrolabe);
  ctx.restore();
  ctx.save();
  SVGToolKit.placePart(ctx, astrolabe);

  ctx.save();
  SVGToolKit.clipPinHole(ctx);
  const { reteForm } = astrolabe;
  // Custom outlines already include their pointers.
  const hasPointers = reteForm === 'traditional-simple' || reteForm === 'traditional-ornate';
  const pointers = hasPointers ? placeStarPointers(ctx, fonts, astrolabe) : undefined;
  buildRete(ctx, astrolabe, pointers?.outlines);

  if (pointers) {
    pointers.draw();
  } else if (reteForm === 'custom') {
    writeDrawnStarNames(ctx, fonts, astrolabe, drawnRete(astrolabe));
  } else {
    drawModernRete(ctx, fonts, astrolabe);
  }

  zodiac(ctx, fonts, astrolabe);
  ctx.restore();

  // mark pivot point
  // Mark pivot
  SVGToolKit.markPivot(ctx);

  ctx.restore();

  return ctx;
}

/** Use a disc with a pin hole for the film in the 3D view. */
export const createFilmShape = svgPage(drawFilmShapePage);

export function drawFilmShapePage(fonts: FontFaceSet, astrolabe: Astrolabe): GraphicsContext {
  const ctx = new GraphicsContext(fonts, astrolabe);
  SVGToolKit.placePart(ctx, astrolabe);
  ctx.beginPath();
  ctx.arc(0, 0, astrolabe.plateRadius, 0, 2 * Math.PI);
  SVGToolKit.tracePinHole(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillPart('evenodd');
  return ctx;
}
