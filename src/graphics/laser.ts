import { dashes, flatten, intersect, linesIn, linesOnce, order, subtract, unite } from 'pathops';
import svgpath from 'svgpath';

import { fmt } from './graphics-context.ts';

const CUT_COLOR = '#ff0000';

/** Front engraving uses blue for lines and black for areas, matching the DXF layers regardless of print colours. */
const ENGRAVE_COLORS = ['#0000ff', '#000000'];

/** Back engraving uses green for lines and magenta for areas, matching the DXF layers regardless of print colours. */
const BACK_COLORS = ['#00ff00', '#ff00ff'];

/** The fill colours of the shapes of the parts on paper: white, or grey when the shapes are filled. */
const PART_COLORS = new Set(['#ffffff', '#b3b3b3']);

/** Clip ID, parent clip ID, path data and fill rule. */
const CLIP_PATH = /<clipPath id="([^"]+)"(?: clip-path="url\(#([^)]+)\)")?><path d="([^"]*)"( clip-rule="evenodd")?/g;

/** A line, engraved area or part outline with its clipping path. Area and part contours do not overlap. */
interface Drawing {
  kind: 'line' | 'area' | 'part';
  width: string | null;
  data: string;
  clip: string | null;
}

/** Laser paths and the enclosing SVG tags for one page. */
interface LaserDrawings {
  svg: string;
  root: string;
  lines: { width: string; data: string }[];
  areas: string;
  parts: string;
}

/**
 * DXF layers use AutoCAD Colour Index values. The layer numbers give the work order. Engrave the front, cut the
 * parts, then turn them over and engrave the back.
 */
const DXF_LAYERS = {
  '01_FRONT_TEXT_SCAN': 7,
  '02_FRONT_LINES': 5,
  '03_CUT': 1,
  '04_BACK_TEXT_SCAN': 6,
  '05_BACK_LINES': 3,
};

/** Page and optional reverse side. */
export interface PageFaces {
  svg: string;
  back?: string;
}

/** Front and back paths with their offset on the sheet in points. */
interface Placed {
  laser: LaserDrawings;
  back: LaserDrawings | null;
  x: number;
  y: number;
}

/** Paths for both faces, bounds in page coordinates and the source page index. */
interface LaserPart {
  laser: LaserDrawings;
  back: LaserDrawings | null;
  box: number[];
  page: number;
}

/** Sheet contents and dimensions in points. */
interface Sheet {
  placed: Placed[];
  width: number;
  height: number;
}

/** Gap between parts and around the sheet, in millimetres. */
const SPACING = 5;

/** Outline vertices in order and their bounding box. */
interface Outline {
  points: number[][];
  box: number[];
}

/** Maximum curve approximation error in DXF, in millimetres. */
const DXF_TOLERANCE = 0.01;

/** Millimetres per point. */
const MM_PER_POINT = 25.4 / 72;

/** Allow 0.1 mm of error when approximating curves for packing. */
const FIT_TOLERANCE = 0.1 / MM_PER_POINT;

/** Try placements at 1 mm intervals. */
const FIT_STEP = 1 / MM_PER_POINT;

function attributesOf(element: string): Record<string, string> {
  return Object.fromEntries([...element.matchAll(/ ([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

/** Round coordinates to the same precision as the printed pages. */
function rounded(data: string): string {
  return data.replace(/-?\d+(\.\d+)?/g, (number) => fmt(Number(number)));
}

/** Include Bézier control points in the bounds. */
function boxOf(data: string): number[] {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [, x, y] of data.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) {
    box.splice(0, 4, Math.min(box[0], +x), Math.min(box[1], +y), Math.max(box[2], +x), Math.max(box[3], +y));
  }
  return box;
}

function areaOf([left, top, right, bottom]: number[]): number {
  return (right - left) * (bottom - top);
}

function outlineFrom(points: number[][]): Outline {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box.splice(0, 4, Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y));
  }
  return { points, box };
}

function squaredDistance([px, py]: number[], [ax, ay]: number[], [bx, by]: number[]): number {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
}

/** Test containment with the even–odd rule. */
function pointInOutline([x, y]: number[], { points }: Outline): boolean {
  let isInside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [points[i], points[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) isInside = !isInside;
  }
  return isInside;
}

/** Exclude intersections at endpoints. */
function segmentsCross([ax, ay]: number[], [bx, by]: number[], [cx, cy]: number[], [dx, dy]: number[]): boolean {
  if (
    Math.max(ax, bx) < Math.min(cx, dx) ||
    Math.max(cx, dx) < Math.min(ax, bx) ||
    Math.max(ay, by) < Math.min(cy, dy) ||
    Math.max(cy, dy) < Math.min(ay, by)
  )
    return false;
  const cSide = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const dSide = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const aSide = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const bSide = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return cSide * dSide < 0 && aSide * bSide < 0;
}

/** Check the minimum gap and reject nested outlines. */
function hasClearance(a: Outline, b: Outline, distance: number): boolean {
  // Check whether the point lies more than the given distance from the box.
  const isFar = ([x, y]: number[], [left, top, right, bottom]: number[]) =>
    x < left - distance || x > right + distance || y < top - distance || y > bottom + distance;
  if (
    a.box[0] > b.box[2] + distance ||
    b.box[0] > a.box[2] + distance ||
    a.box[1] > b.box[3] + distance ||
    b.box[1] > a.box[3] + distance
  ) {
    return true;
  }
  if (pointInOutline(a.points[0], b) || pointInOutline(b.points[0], a)) return false;
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    // Candidate segments from the second outline within the search distance.
    const segments = to.points
      .map((point, i) => [point, to.points[(i + 1) % to.points.length]])
      .filter(
        ([[x0, y0], [x1, y1]]) =>
          Math.max(x0, x1) >= from.box[0] - distance &&
          Math.min(x0, x1) <= from.box[2] + distance &&
          Math.max(y0, y1) >= from.box[1] - distance &&
          Math.min(y0, y1) <= from.box[3] + distance,
      );
    // Edges can cross even when their endpoints are far apart. Check each pair once, before skipping distant points.
    if (from === a) {
      for (let i = 0; i < from.points.length; i++) {
        for (const [p, q] of segments) {
          if (segmentsCross(from.points[i], from.points[(i + 1) % from.points.length], p, q)) return false;
        }
      }
    }
    for (const point of from.points) {
      if (isFar(point, to.box)) continue;
      for (const [p, q] of segments) if (squaredDistance(point, p, q) < distance ** 2) return false;
    }
  }
  return true;
}

/** Read the page translation from the root group. */
function shiftOf(root: string): number[] {
  return (/translate\(([^ ]+) ([^)]+)\)/.exec(root)?.slice(1) ?? ['0', '0']).map(Number);
}

/**
 * Cut a closed contour around each part and hole. Skip registration marks and strokes within one line width of a cut.
 * Engrave overlapping lines once at the greater width. Preserve curves and expand dashed lines. Return null if there
 * are no parts.
 */
function laserDrawings(page: string): LaserDrawings | null {
  const clipPaths = new Map(
    [...page.matchAll(CLIP_PATH)].map(([, id, parent, data, rule]) => [
      id,
      { parent: parent ?? null, data, isEvenOdd: rule !== undefined },
    ]),
  );
  const regions = new Map<string, string>();
  // Clip the shape to the visible region.
  const clipped = (shape: string, clip: string | null): string =>
    clip === null ? shape : intersect(shape, false, regionOf(clip), false);
  // Intersect the clip with all enclosing clips.
  const regionOf = (id: string): string => {
    if (!regions.has(id)) {
      const { parent, data, isEvenOdd } = clipPaths.get(id)!;
      regions.set(id, clipped(unite(data, isEvenOdd, '', false), parent));
    }
    return regions.get(id)!;
  };

  const lines = page.split('\n');
  const [svg, root] = [lines[0], lines.find((line) => line.startsWith('<g '))!];
  // Skip drawings before the first part. They lie underneath it or outside the material.
  const drawings: Drawing[] = [];
  // Track the class and clip of each enclosing group.
  const groups: { className: string | null; clip: string | null }[] = [];
  for (const line of lines) {
    if (line.startsWith('<g ')) {
      const { class: className, 'clip-path': clip } = attributesOf(line);
      groups.push({ className: className ?? null, clip: clip?.slice(5, -1) ?? null });
    } else if (line === '</g>') {
      groups.pop();
    } else if (line.startsWith('<path ') && groups.at(-1)?.className !== 'registration-marks') {
      const { d, transform, stroke, 'stroke-width': width, fill, ...attributes } = attributesOf(line);
      const kind = stroke ? 'line' : PART_COLORS.has(fill) ? 'part' : 'area';
      if (!(stroke ?? fill) || (kind !== 'part' && !drawings.length)) continue;
      let data = svgpath(d)
        .transform(transform ?? '')
        .toString();
      if (attributes['stroke-dasharray']) {
        const pattern = attributes['stroke-dasharray'].split(' ').map(Number);
        data = dashes(data, pattern, Number(attributes['stroke-dashoffset'] ?? 0));
      }
      // Convert fills to non-overlapping outlines before combining different fill rules.
      if (!stroke) data = unite(data, attributes['fill-rule'] === 'evenodd', '', false);
      drawings.push({ kind, width: width ?? null, data, clip: groups.at(-1)?.clip ?? null });
    }
  }
  if (!drawings.length) return null;

  // Work backwards so later parts mask earlier engravings. Combine adjacent parts in one union when the next
  // engraving needs it.
  let cover = '';
  let pending: string[] = [];
  // Batch engravings between parts by kind, stroke width and clipping path.
  let waiting = new Map<string, Drawing>();
  // Group engraved lines by width and keep filled areas separate.
  const engraved = new Map<string | null, string[]>();
  const flush = () => {
    if (!waiting.size) return;
    if (pending.length) [cover, pending] = [unite([cover, ...pending].join(' '), false, '', false), []];
    for (const { kind, width, data, clip } of waiting.values()) {
      let visiblePath: string;
      if (kind === 'line') {
        // Keep lines on a clip boundary because half the stroke is visible.
        visiblePath = clip === null ? data : linesIn(data, regionOf(clip), true, false, true);
        // Hide lines inside the part but keep those on its edge.
        if (cover) visiblePath = linesIn(visiblePath, cover, false, true, true);
      } else {
        visiblePath = clipped(data, clip);
        if (cover) visiblePath = subtract(visiblePath, false, cover, false);
      }
      engraved.set(width, [...(engraved.get(width) ?? []), visiblePath]);
    }
    waiting = new Map();
  };
  for (const drawing of drawings.toReversed()) {
    if (drawing.kind === 'part') {
      flush();
      pending.push(clipped(drawing.data, drawing.clip));
      continue;
    }
    const key = [drawing.kind, drawing.width, drawing.clip].join(' ');
    const group = waiting.get(key);
    if (group) group.data += ' ' + drawing.data;
    else waiting.set(key, { ...drawing });
  }
  flush();
  const parts = unite([cover, ...pending].join(' '), false, '', false);
  if (!parts) return null;

  const laser: LaserDrawings = { svg, root, lines: [], areas: '', parts };
  // Process wider lines first so thinner overlapping lines cannot break them up.
  let drawn = '';
  for (const [width, data] of [...engraved].sort(([a], [b]) => Number(b) - Number(a))) {
    const all = data.join(' ');
    if (width === null) {
      laser.areas = intersect(all, false, parts, false);
    } else {
      // Omit lines within one line width of a cut edge. This prevents engraving over the cut when an outline is drawn
      // on or just inside an edge. Drop tiny remnants of those edge outlines, keeping this cleanup separate from
      // ordinary clipping and duplicate removal. Where lines overlap, engrave the shared stretch once.
      const lineWidth = Number(width);
      const pieces = linesOnce(linesIn(all, parts, true, false, false, lineWidth, Math.max(0.1, 2 * lineWidth)), drawn);
      if (pieces) laser.lines.push({ width, data: pieces });
      drawn += ` ${pieces}`;
    }
  }
  return laser;
}

/**
 * Returns the outlines that a laser cuts along on a page, as path data in the coordinates of the page's root group: the
 * white shapes of the parts joined, with their holes. A page with no parts has none.
 */
export function cutOutline(page: string): string {
  return laserDrawings(page)?.parts ?? '';
}

/**
 * Export the laser paths as SVG, preserving curves and aligning the engraving on both faces. Return null for pages
 * without parts.
 */
export function laserPage(page: string, back?: string): string | null {
  const laser = laserDrawings(page);
  if (!laser) return null;
  const paths = laserPaths(laser, back ? laserDrawings(back) : null);
  return [laser.svg, laser.root, ...paths, '</g>', '</svg>'].join('\n') + '\n';
}

/**
 * Pack parts onto one SVG sheet using the same width in millimetres as the combined DXF export. Return null if there
 * are no parts.
 */
export function laserSheet(pages: PageFaces[], width: number): string | null {
  const sheet = packed(pages, width);
  if (!sheet.placed.length) return null;
  const size = `width="${fmt(sheet.width * MM_PER_POINT)}mm" height="${fmt(sheet.height * MM_PER_POINT)}mm"`;
  const elements = sheet.placed.flatMap(({ laser, back, x, y }) => [
    `<g transform="translate(${fmt(x)} ${fmt(y)})">`,
    laser.root,
    ...laserPaths(laser, back),
    '</g>',
    '</g>',
  ]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${fmt(sheet.width)} ${fmt(sheet.height)}">`;
  return [svg, ...elements, '</svg>'].join('\n') + '\n';
}

/**
 * Align pages along their bottom edges from left to right. Keep each back with its front and skip pages without
 * parts.
 */
function sideBySide(pages: PageFaces[]): Sheet {
  const drawn = pages.flatMap(({ svg, back }) => {
    const laser = laserDrawings(svg);
    if (!laser) return [];
    const [width, height] = /viewBox="([^"]*)"/.exec(laser.svg)![1].split(' ').map(Number).slice(2);
    return [{ laser, back: back ? laserDrawings(back) : null, width, height }];
  });
  const height = Math.max(0, ...drawn.map((page) => page.height));
  let right = 0;
  const placed = drawn.map(({ laser, back, width, height: pageHeight }) => {
    right += width;
    return { laser, back, x: right - width, y: height - pageHeight };
  });
  return { placed, width: right, height };
}

/**
 * Pack both faces together. Keep parts that already fit in an opening, such as a plate inside its ring, with their
 * enclosing part. Cut them before cutting the opening.
 */
function packed(pages: PageFaces[], width: number): Sheet {
  const parts = pages.flatMap(({ svg, back }, page) => {
    const laser = laserDrawings(svg);
    return laser ? partsOf(laser, back ? laserDrawings(back) : null, page) : [];
  });
  // Parts nested in each opening.
  const nestedParts = new Map<LaserPart, LaserPart[]>();
  const isNested = (part: LaserPart) => [...nestedParts.values()].some((inside) => inside.includes(part));
  // Check that the part fits inside the outline without touching it or any nested parts.
  const fitsIn = ({ laser, box }: LaserPart, other: LaserPart) =>
    box.every((value, i) => (i < 2 ? value >= other.box[i] : value <= other.box[i])) &&
    !subtract(laser.parts, false, outerContour(other), false) &&
    [other, ...(nestedParts.get(other) ?? [])].every((part) => !intersect(laser.parts, false, part.laser.parts, false));
  for (const part of parts) {
    if (nestedParts.has(part)) continue;
    const other = parts.find((other) => other !== part && !isNested(other) && fitsIn(part, other));
    if (other) nestedParts.set(other, [...(nestedParts.get(other) ?? []), part]);
  }
  const topLevelParts = parts.filter((part) => !isNested(part));
  const sizes = topLevelParts.map(({ box: [left, top, right, bottom] }) => [right - left, bottom - top]);
  const spacing = SPACING / MM_PER_POINT;
  const { places, size } = pack(sizes, width / MM_PER_POINT, spacing);
  const boxOffsets = places.map(([x, y], i) => [x - topLevelParts[i].box[0], y - topLevelParts[i].box[1]]);
  const offsets = tightenPacking(topLevelParts, boxOffsets, size[0], spacing);
  const placed = topLevelParts.flatMap((part, i) => {
    const [x, y] = offsets[i];
    return [...(nestedParts.get(part) ?? []), part].map(({ laser, back }) => ({ laser, back, x, y }));
  });
  const height = Math.max(spacing, ...topLevelParts.map(({ box }, i) => box[3] + offsets[i][1])) + spacing;
  return { placed, width: size[0], height };
}

/** Use the subpath with the largest bounding box as the outer contour. */
function outerContour({ laser }: LaserPart): string {
  return (laser.parts.match(/M[^M]*/g) ?? []).reduce((a, b) => (areaOf(boxOf(b)) > areaOf(boxOf(a)) ? b : a));
}

/** Approximate the outer contour with straight segments in page coordinates. */
function outlineOf(part: LaserPart): Outline {
  const [dx, dy] = shiftOf(part.laser.root);
  const points = [...flatten(outerContour(part), FIT_TOLERANCE).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)];
  return outlineFrom(points.map(([, x, y]) => [Number(x) + dx, Number(y) + dy]));
}

/** Split laser paths by part and attach both faces' engravings to each part. */
function partsOf(laser: LaserDrawings, back: LaserDrawings | null, page: number): LaserPart[] {
  const [dx, dy] = shiftOf(laser.root);
  const outlines = (laser.parts.match(/M[^M]*/g) ?? []).map((data) => ({ data, box: boxOf(data) }));
  const isInside = (a: number[], b: number[]) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3];
  const outer = outlines.filter(({ box }) => !outlines.some((other) => isInside(box, other.box)));
  // Find the part that owns this contour.
  const partOf = (box: number[]) =>
    outer
      .filter((part) => part.box === box || isInside(box, part.box))
      .reduce((smallest, part) => (areaOf(part.box) < areaOf(smallest.box) ? part : smallest));
  return outer.map((part) => {
    const box = [part.box[0] + dx, part.box[1] + dy, part.box[2] + dx, part.box[3] + dy];
    if (outer.length === 1) return { laser, back, box, page };
    const region = outlines
      .filter((outline) => partOf(outline.box) === part)
      .map(({ data }) => data)
      .join(' ');
    const clip = (drawings: LaserDrawings): LaserDrawings => ({
      ...drawings,
      lines: drawings.lines.flatMap(({ width, data }) => {
        const pieces = linesIn(data, region, true, false, true);
        return pieces ? [{ width, data: pieces }] : [];
      }),
      areas: drawings.areas && intersect(drawings.areas, false, region, false),
      parts: region,
    });
    return { laser: clip(laser), back: back && clip(back), box, page };
  });
}

/**
 * Pack the tallest boxes first, leaving a gap between boxes and around the sheet. Minimise the enclosing area,
 * breaking ties by height and then by distance from the left.
 */
function pack(sizes: number[][], width: number, spacing: number): { places: number[][]; size: number[] } {
  // Reserve space on the right and below each box. Offset the first box by the same amount.
  const room = Math.max(width - spacing, ...sizes.map(([boxWidth]) => boxWidth + spacing));
  // Top edges of the placed boxes, from left to right.
  let skyline = [{ x: 0, width: room, y: 0 }];
  const places: number[][] = [];
  // Right and bottom bounds including gaps.
  let [right, bottom] = [0, 0];
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1] || sizes[b][0] - sizes[a][0]);
  for (const i of order) {
    const [w, h] = [sizes[i][0] + spacing, sizes[i][1] + spacing];
    let best: { x: number; y: number; area: number } | null = null;
    for (const { x } of skyline) {
      if (x + w > room) break;
      const y = Math.max(...skyline.filter((step) => step.x < x + w && step.x + step.width > x).map((step) => step.y));
      const area = Math.max(right, x + w) * Math.max(bottom, y + h);
      if (!best || area < best.area - 0.01 || (area < best.area + 0.01 && y < best.y)) best = { x, y, area };
    }
    const { x, y } = best!;
    places[i] = [x + spacing, y + spacing];
    [right, bottom] = [Math.max(right, x + w), Math.max(bottom, y + h)];
    skyline = [
      ...skyline.filter((step) => step.x + step.width <= x),
      { x, width: w, y: y + h },
      ...skyline
        .filter((step) => step.x + step.width > x + w)
        .map((step) => (step.x >= x + w ? step : { x: x + w, width: step.x + step.width - x - w, y: step.y })),
    ];
  }
  return { places, size: [right + spacing, bottom + spacing] };
}

/**
 * Start with the packed boxes and use the actual outlines to move parts closer. Keep rows from the same page
 * together.
 *
 * Fill gaps along the top first, placing each row as low as possible and then as close to the gap centre as possible.
 * Place the remaining rows tallest first, preferring the highest available position and then the leftmost.
 */
function tightenPacking(parts: LaserPart[], offsets: number[][], width: number, spacing: number): number[][] {
  const outlines = parts.map(outlineOf);
  const moved = (i: number, [x, y]: number[]) => outlineFrom(outlines[i].points.map(([px, py]) => [px + x, py + y]));
  const placed = new Map(parts.map((_, i) => [i, moved(i, offsets[i])]));
  // Check the row's clearance from the sheet edges and other parts at this offset.
  const fits = (row: number[], offset: number[]) =>
    row.every((i) => {
      const outline = moved(i, offset);
      const [left, top, right] = outline.box;
      if (left < spacing - 0.01 || top < spacing - 0.01 || right > width - spacing + 0.01) return false;
      return [...placed].every(([j, other]) => row.includes(j) || hasClearance(outline, other, spacing));
    });
  const move = (row: number[], offset: number[]) => {
    for (const i of row) {
      offsets[i] = offset;
      placed.set(i, moved(i, offset));
    }
  };
  // Row bounds in page coordinates.
  const rowBounds = (row: number[]) => outlineFrom(row.flatMap((i) => outlines[i].points)).box;
  // The parts at the top of the sheet, from left to right, and the spaces between them.
  const tops = parts
    .map((_, i) => i)
    .filter((i) => parts[i].box[1] + offsets[i][1] < spacing + 0.01)
    .sort((i, j) => placed.get(i)!.box[0] - placed.get(j)!.box[0]);
  const spaces = tops.slice(1).map((right, k) => ({ left: tops[k], right, count: 0 }));
  // Group the remaining parts by page and overlapping vertical bounds.
  const rows: number[][] = [];
  for (const i of parts.map((_, i) => i).filter((i) => !tops.includes(i))) {
    const { page, box } = parts[i];
    const overlapsRow = (j: number) => parts[j].page === page && parts[j].box[1] < box[3] && box[1] < parts[j].box[3];
    const row = rows.find((row) => row.some(overlapsRow));
    if (row) row.push(i);
    else rows.push([i]);
  }
  rows.sort((a, b) => areaOf(rowBounds(b)) - areaOf(rowBounds(a)));
  for (const row of rows) {
    const box = rowBounds(row);
    const [w, h] = [box[2] - box[0], box[3] - box[1]];
    const space = spaces
      .toSorted((a, b) => a.count - b.count)
      .find(({ left, right }) => {
        const [l, r] = [placed.get(left)!, placed.get(right)!];
        // The gap spans the two part centres down to their closest approach.
        const [from, to] = [(l.box[0] + l.box[2]) / 2, (r.box[0] + r.box[2]) / 2];
        const bottom = Math.min(l.points.find(([x]) => x === l.box[2])![1], r.points.find(([x]) => x === r.box[0])![1]);
        let widest = -Infinity;
        for (let y = spacing; y + h <= bottom; y += 5 * FIT_STEP) {
          const xs = ({ points }: Outline) => points.filter(([, py]) => py > y - spacing && py < y + h + spacing);
          widest = Math.max(widest, Math.min(...xs(r).map(([x]) => x)) - Math.max(...xs(l).map(([x]) => x)));
        }
        if (w + 2 * spacing > widest) return false;
        // Try the lowest positions first, starting near the middle.
        const middle = (from + to - w) / 2;
        const corners: number[][] = [];
        for (let x = from - w / 2; x <= to - w / 2; x += FIT_STEP) {
          for (let y = spacing; y <= bottom - h; y += FIT_STEP) corners.push([x, y]);
        }
        corners.sort((p, q) => q[1] - p[1] || Math.abs(p[0] - middle) - Math.abs(q[0] - middle));
        for (const [x, y] of corners) {
          if (!fits(row, [x - box[0], y - box[1]])) continue;
          move(row, [x - box[0], y - box[1]]);
          return true;
        }
        return false;
      });
    if (space) space.count++;
    else for (const i of row) placed.delete(i);
  }
  const heightOf = (row: number[]) => rowBounds(row)[3] - rowBounds(row)[1];
  for (const row of rows.filter((row) => !placed.has(row[0])).sort((a, b) => heightOf(b) - heightOf(a))) {
    const box = rowBounds(row);
    const startY = Math.max(spacing, ...[...placed.values()].map((other) => other.box[3] + spacing));
    let best: { top: number; offset: number[] } | null = null;
    for (let x = spacing; x + box[2] - box[0] <= width - spacing; x += FIT_STEP) {
      // Move the row up from below the sheet until it meets another part.
      const [dx, dy] = [x - box[0], startY - box[1]];
      let [low, high] = [0, startY - spacing];
      while (high - low > FIT_TOLERANCE) {
        const rise = (low + high) / 2;
        if (fits(row, [dx, dy - rise])) low = rise;
        else high = rise;
      }
      if (!best || startY - low < best.top - 0.01) best = { top: startY - low, offset: [dx, dy - low] };
    }
    move(row, best?.offset ?? [spacing - box[0], startY - box[1]]);
  }
  return offsets;
}

/**
 * Use red for cuts and separate colours for line and area engraving on each face. Order the cuts and each group of
 * equal-width lines independently to reduce travel.
 */
function laserPaths(laser: LaserDrawings, back: LaserDrawings | null): string[] {
  // Returns engraving paths for one face, using separate colours for lines and areas.
  const engraved = ({ lines, areas }: LaserDrawings, [lineColor, areaColor]: string[]) => [
    ...lines.map(
      ({ width, data }) => `<path d="${rounded(order(data))}" stroke="${lineColor}" stroke-width="${width}"/>`,
    ),
    ...(areas ? [`<path d="${rounded(areas)}" fill="${areaColor}"/>`] : []),
  ];
  return [
    ...engraved(laser, ENGRAVE_COLORS),
    `<path d="${rounded(order(laser.parts))}" stroke="${CUT_COLOR}" stroke-width="0.1"/>`,
    ...(back ? engraved(back, BACK_COLORS) : []),
  ];
}

/**
 * Export R12 DXF in millimetres, with pages side by side or parts packed on one sheet. Approximate curves with
 * straight segments. Give cuts, lines and engraved areas separate layers and align the back layers with the front.
 *
 * Order cuts and engraved lines separately to reduce travel. DXF drops stroke widths, so all engraved lines can share
 * one ordering. Return null if there are no parts.
 */
export function laserDxf(pages: PageFaces[], width?: number): string | null {
  const entities: string[] = [];
  const sheet = width === undefined ? sideBySide(pages) : packed(pages, width);
  for (const { laser, back, x, y } of sheet.placed) {
    const [dx, dy] = shiftOf(laser.root);
    const add = (layer: keyof typeof DXF_LAYERS, data: string) => {
      const layerAttributes = `8\n${layer}\n62\n${DXF_LAYERS[layer]}`;
      let vertices: string[] = [];
      const end = (isClosed: boolean) => {
        if (vertices.length > 1) {
          entities.push(`0\nPOLYLINE\n${layerAttributes}\n66\n1\n10\n0\n20\n0\n70\n${Number(isClosed)}`, ...vertices);
          entities.push(`0\nSEQEND\n${layerAttributes}`);
        }
        vertices = [];
      };
      svgpath(flatten(data, DXF_TOLERANCE / MM_PER_POINT))
        .abs()
        .iterate((segment) => {
          if (segment[0] !== 'L') end(segment[0] === 'Z');
          if (segment[0] !== 'L' && segment[0] !== 'M') return;
          // DXF uses y up.
          const [px, py] = [(segment[1] + dx + x) * MM_PER_POINT, (sheet.height - segment[2] - dy - y) * MM_PER_POINT];
          vertices.push(`0\nVERTEX\n${layerAttributes}\n10\n${fmt(px)}\n20\n${fmt(py)}`);
        });
      end(false);
    };
    // Put engraved areas and lines on separate layers for each face.
    const engrave = ({ areas, lines }: LaserDrawings, scan: keyof typeof DXF_LAYERS, line: keyof typeof DXF_LAYERS) => {
      add(scan, areas);
      add(line, order(lines.map(({ data }) => data).join(' ')));
    };
    engrave(laser, '01_FRONT_TEXT_SCAN', '02_FRONT_LINES');
    add('03_CUT', order(laser.parts));
    if (back) engrave(back, '04_BACK_TEXT_SCAN', '05_BACK_LINES');
  }
  if (!entities.length) return null;
  const layers = Object.entries({ 0: 7, ...DXF_LAYERS }).map(
    ([layer, color]) => `0\nLAYER\n2\n${layer}\n70\n0\n62\n${color}\n6\nCONTINUOUS`,
  );
  return (
    [
      '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n9\n$MEASUREMENT\n70\n1',
      `9\n$EXTMIN\n10\n0\n20\n0\n9\n$EXTMAX\n10\n${fmt(sheet.width * MM_PER_POINT)}\n20\n${fmt(sheet.height * MM_PER_POINT)}`,
      '0\nENDSEC',
      '0\nSECTION\n2\nTABLES',
      '0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0\n0\nENDTAB',
      `0\nTABLE\n2\nLAYER\n70\n${layers.length}`,
      ...layers,
      '0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES',
      ...entities,
      '0\nENDSEC\n0\nEOF',
    ].join('\n') + '\n'
  );
}
