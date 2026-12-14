import type { GraphicsContext } from './graphics-context.ts';
import type { Glyph } from './text-layout.ts';

type Point = [number, number];
export type TextGuide = (place: number) => { at: Point; along: Point };

interface Span {
  left: number;
  right: number;
}

function mergeSpans(spans: Span[], gap: number): Span[] {
  const merged: Span[] = [];
  for (const { left, right } of spans.sort((a, b) => a.left - b.left)) {
    const last = merged.at(-1);
    if (last && left - last.right <= gap) last.right = Math.max(last.right, right);
    else merged.push({ left, right });
  }
  return merged;
}

interface Rotation {
  centre: number;
  joint?: Point;
}

interface Edge {
  type: Glyph['outline'][number]['type'];
  points: Point[];
  span: Span;
  horizontal: boolean;
  stem: boolean;
  rotation?: Rotation;
}

/** Positions the glyph on the straight baseline and finds the ends of its horizontal strokes. */
function positionedOutline(glyph: Glyph, size: number) {
  let current: Point = [0, 0];
  let start = current;
  const edges = glyph.outline.map(({ type, values }): Edge => {
    const points: Point[] = type === 'M' ? [] : [current];
    for (let i = 0; i < values.length; i += 2) points.push([glyph.x + glyph.dx + values[i], glyph.dy + values[i + 1]]);
    if (type === 'Z') points.push(start);
    current = points[points.length - 1];
    if (type === 'M') start = current;
    else if (current[0] === start[0] && current[1] === start[1]) {
      // A contour can return to its starting point explicitly before Z.
      current = start;
      points[points.length - 1] = start;
    }
    const xs = points.map(([x]) => x);
    const span = { left: Math.min(...xs), right: Math.max(...xs) };
    const direction = Math.sign(current[0] - points[0][0]);
    // Keep tiny flats on serifs and curves that double back on themselves intact.
    const horizontal =
      span.right - span.left > size / 60 &&
      points.every(
        ([x, y], i) =>
          y === current[1] && (i === 0 || x === points[i - 1][0] || direction * (x - points[i - 1][0]) > 0),
      );
    const height = Math.abs(current[1] - points[0][1]);
    // Allow for a slight taper and skip the short ends of joining strokes.
    const stem = height >= size / 8 && span.right - span.left <= height / 12;
    return { type, points, span, horizontal, stem };
  });
  const fixed = positionBodies(edges);
  for (const [i, edge] of edges.entries()) {
    if (edge.type === 'M') edge.rotation = edges[i + 1]?.rotation;
  }
  return { edges, fixed };
}

/** Find overlapping outlines within one glyph, including the two sides of a bowl. */
function groupEdges(edges: Edge[]) {
  const spans = edges.map((edge) => edge.span);
  return mergeSpans(spans, 0).map(({ left, right }) => ({
    centre: (left + right) / 2,
    edges: edges.filter(({ span }) => span.left >= left && span.right <= right),
  }));
}

/** Rotate the bar inside a bowl with its wall. Bending it independently
 * can open a gap at the end of the bar, as in the final ق of العيوق. */
function keepInnerBarsRigid(contour: Edge[]): void {
  const closing = contour.at(-1);
  if (closing?.type !== 'Z') return;
  const count = closing.points[0] === closing.points.at(-1) ? contour.length - 1 : contour.length;
  for (let i = 0; i < count; i++) {
    const cap = contour[i];
    if (cap.stem || cap.span.left !== cap.span.right) continue;
    const a = contour[(i + count - 1) % count],
      b = contour[(i + 1) % count];
    if (!a.horizontal || !b.horizontal) continue;
    const x = cap.span.left;
    const atRightEnd = a.span.right === x;
    if (atRightEnd !== (b.span.right === x)) continue;
    // Look out from the middle of the cap. A bowl has one wall beyond
    // the cap. A neighbouring stem contributes two crossings that cancel.
    const y = (a.points[0][1] + b.points[0][1]) / 2;
    let inside = false;
    for (const { span, points } of contour) {
      if (atRightEnd ? span.left <= x : span.right >= x) continue;
      const startsAbove = points[0][1] > y;
      const endsAbove = points.at(-1)![1] > y;
      if (startsAbove !== endsAbove) inside = !inside;
    }
    if (inside) {
      a.horizontal = false;
      b.horizontal = false;
    }
  }
}

/** A bowl can overhang a joining stroke. Only the points where they meet
 * constrain the bend of the stroke. */
function positionBodies(edges: Edge[]): Span[] {
  const ends = new Set<Point>();
  const attached: Edge[] = [];
  const separate: Edge[] = [];
  for (let first = 0; first < edges.length;) {
    let end = first + 1;
    while (end < edges.length && edges[end].type !== 'M') end++;
    const contour = edges.slice(first + 1, end);
    keepInnerBarsRigid(contour);
    for (const edge of contour) {
      if (edge.horizontal) {
        ends.add(edge.points[0]);
        ends.add(edge.points.at(-1)!);
      }
    }
    const group = contour.some((e) => e.horizontal || e.stem) ? attached : separate;
    for (const edge of contour) {
      if (edge.horizontal) continue;
      const a = edge.points[0],
        b = edge.points.at(-1)!;
      if (edge.type === 'Z' && a === b) continue;
      // A short vertical across a connector follows the normal at its own position.
      if (!edge.stem && edge.span.left === edge.span.right && ends.has(a) && ends.has(b)) continue;
      group.push(edge);
    }
    first = end;
  }

  const fixed: Span[] = [];
  const joints = new Map<string, Span>();
  for (const group of groupEdges(attached)) {
    const xs: number[] = [];
    for (const { stem, points } of group.edges) {
      for (const p of [points[0], points.at(-1)!]) if (stem || ends.has(p)) xs.push(p[0]);
    }
    const base = { left: Math.min(...xs), right: Math.max(...xs) };
    if (base.left < base.right) fixed.push(base);
    const rotation = { centre: xs.length ? (base.left + base.right) / 2 : group.centre };
    for (const edge of group.edges) {
      edge.rotation = rotation;
      if (xs.length) {
        joints.set(edge.points[0].join(), base);
        joints.set(edge.points.at(-1)!.join(), base);
      }
    }
  }

  // A separate contour can turn about a point on the foot of a letter (as in ة).
  // If it joins a projecting stroke (as in ك), rotate it with that stroke.
  for (const group of groupEdges(separate)) {
    const rotation: Rotation = { centre: group.centre };
    for (const { points } of group.edges) {
      const p = points[0];
      const base = joints.get(p.join());
      if (!base) continue;
      if (base.left <= p[0] && p[0] <= base.right) rotation.joint = p;
      else rotation.centre = (base.left + base.right) / 2;
      break;
    }
    for (const edge of group.edges) edge.rotation = rotation;
  }
  return fixed;
}

interface Section {
  x: number;
  angle: number;
  curvature: number;
  at: Point;
}

/** Each section of the baseline is a straight line or a circular arc.
 * Its final tangent gives the direction of the next section. */
function frame(section: Section, x: number) {
  const length = x - section.x;
  const halfTurn = (length * section.curvature) / 2;
  const chord = halfTurn === 0 ? length : (length * Math.sin(halfTurn)) / halfTurn;
  const angle = section.angle + halfTurn;
  const at: Point = [section.at[0] + chord * Math.cos(angle), section.at[1] + chord * Math.sin(angle)];
  return { at, angle: angle + halfTurn };
}

function sectionIndex(sections: Section[], x: number): number {
  let low = 0;
  let high = sections.length;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (sections[mid].x <= x) low = mid;
    else high = mid;
  }
  return low;
}

/**
 * Keep marks with their clusters. Give adjacent stems the same tangent at their midpoint, even across letter
 * boundaries.
 */
function layout(
  outlines: ReturnType<typeof positionedOutline>[],
  glyphs: Glyph[],
  size: number,
  rise: number,
  step: number,
  guide: TextGuide,
) {
  const clusters = new Map<number, Span>();
  const bodies: Span[] = [];
  const stems: Span[] = [];
  for (const [i, outline] of outlines.entries()) {
    bodies.push(...outline.fixed);
    for (const { span, stem } of outline.edges) {
      const cluster = glyphs[i].cluster;
      const ink = clusters.get(cluster);
      if (ink) {
        ink.left = Math.min(ink.left, span.left);
        ink.right = Math.max(ink.right, span.right);
      } else clusters.set(cluster, { ...span });
      if (stem) stems.push(span);
    }
  }
  const pairs = mergeSpans(stems, size / 6);
  // Rotate a mark with its base. If the cluster spans more than an em, as
  // in الثور, keep just the dots together so the long stroke can bend.
  for (const [i, glyph] of glyphs.entries()) {
    if (glyph.advance || !glyph.outline.length) continue;
    const ink = clusters.get(glyph.cluster)!;
    if (ink.right - ink.left <= size) bodies.push(ink);
    else {
      const spans = outlines[i].edges.map(({ span }) => span);
      bodies.push({ left: Math.min(...spans.map((s) => s.left)), right: Math.max(...spans.map((s) => s.right)) });
    }
  }
  // Lay out adjacent letters together to preserve spacing on tight curves.
  const pieces = mergeSpans([...clusters.values(), ...pairs], size / 2);
  const centre = glyphs.reduce((width, glyph) => width + glyph.advance, 0) / 2;
  const all: Section[] = [];
  for (const piece of pieces) {
    const within = (span: Span) => span.left >= piece.left && span.right <= piece.right;
    const uprights = pairs.filter(within);
    const rigid = mergeSpans([...bodies.filter(within), ...uprights], size / 60);
    const sections: Section[] = [];
    const add = (x: number, anchor: number) => {
      const last = sections.at(-1);
      if (last && x <= last.x) return;
      const [tx, ty] = guide(anchor - centre).along;
      const angle = Math.atan2(ty, tx);
      if (last) {
        const turn = angle - last.angle;
        last.curvature = Math.atan2(Math.sin(turn), Math.cos(turn)) / (x - last.x);
      }
      sections.push({ x, angle, curvature: 0, at: last ? frame(last, x).at : [0, 0] });
    };
    // Spread the turn between the two tangents over the whole joining stroke.
    let previousAnchor = piece.left;
    const gapTo = (x: number, anchor: number) => {
      const from = sections.at(-1)?.x ?? x;
      const count = Math.ceil((x - from) / step);
      for (let i = 1; i < count; i++) {
        const place = from + ((x - from) * i) / count;
        add(place, previousAnchor + ((anchor - previousAnchor) * i) / count);
      }
      add(x, anchor);
      previousAnchor = anchor;
    };
    if (!rigid.length || piece.left < rigid[0].left) add(piece.left, piece.left);
    let pivot = (piece.left + piece.right) / 2;
    for (const { left, right } of rigid) {
      const inside = uprights.filter((s) => s.left >= left && s.right <= right);
      const anchor = inside.length ? (inside[0].left + inside.at(-1)!.right) / 2 : (left + right) / 2;
      gapTo(left, anchor);
      add(right, anchor);
      if (rigid.length === 1) pivot = anchor;
    }
    gapTo(piece.right, piece.right);
    const middle = frame(sections[sectionIndex(sections, pivot)], pivot);
    const {
      at: [gx, gy],
      along: [tx, ty],
    } = guide(pivot - centre);
    const dx = gx - middle.at[0] + rise * ty;
    const dy = gy - middle.at[1] - rise * tx;
    for (const section of sections) {
      section.at[0] += dx;
      section.at[1] += dy;
      all.push(section);
    }
  }
  return all;
}

function positionGlyphs(glyphs: Glyph[], size: number, rise: number, step: number, guide: TextGuide) {
  const outlines = glyphs.map((glyph) => positionedOutline(glyph, size));
  const sections = layout(outlines, glyphs, size, rise, step, guide);
  const move = ([x, y]: Point, section = sections[sectionIndex(sections, x)]): Point => {
    const { at, angle } = frame(section, x);
    return [at[0] + y * Math.sin(angle), at[1] - y * Math.cos(angle)];
  };
  const rotate = (point: Point, rotation?: Rotation): Point => {
    if (!rotation) return move(point);
    const { centre, joint } = rotation;
    const { at, angle } = frame(sections[sectionIndex(sections, centre)], centre);
    const origin = joint ? move(joint) : at;
    const dx = point[0] - (joint?.[0] ?? centre),
      dy = point[1] - (joint?.[1] ?? 0);
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    return [origin[0] + dx * cos + dy * sin, origin[1] + dx * sin - dy * cos];
  };
  return { outlines, sections, move, rotate };
}

/** Glyph outlines fitted to the guide. */
export function bentGlyphPoints(glyphs: Glyph[], size: number, step: number, guide: TextGuide): Point[] {
  const { outlines, rotate } = positionGlyphs(glyphs, size, 0, step, guide);
  const result: Point[] = [];
  for (const { edges } of outlines) {
    for (const { type, points, rotation } of edges) {
      if (type === 'Z') continue;
      for (let i = type === 'M' ? 0 : 1; i < points.length; i++) result.push(rotate(points[i], rotation));
    }
  }
  return result;
}

export function fillBentGlyphs(
  ctx: GraphicsContext,
  label: string,
  glyphs: Glyph[],
  size: number,
  rise: number,
  step: number,
  guide: TextGuide,
): void {
  const { outlines, sections, move, rotate } = positionGlyphs(glyphs, size, rise, step, guide);
  const horizontalTo = (from: number, to: number, y: number) => {
    const cuts: number[] = [];
    const high = Math.max(from, to);
    for (let i = sectionIndex(sections, Math.min(from, to)) + 1; i < sections.length && sections[i].x < high; i++) {
      cuts.push(sections[i].x);
    }
    if (from > to) cuts.reverse();
    for (const end of [...cuts, to]) {
      const section = sections[sectionIndex(sections, (from + end) / 2)];
      const turn = (end - from) * section.curvature;
      if (turn === 0) ctx.lineTo(...move([end, y], section));
      else {
        // A horizontal edge at height y traces a concentric arc of radius 1/curvature + y.
        const count = Math.ceil(Math.abs(turn) / (Math.PI / 2));
        const handle = (4 / 3) * Math.tan(turn / (4 * count)) * (1 / section.curvature + y);
        let x = from;
        for (let i = 1; i <= count; i++) {
          const next = from + ((end - from) * i) / count;
          const a = section.angle + (x - section.x) * section.curvature;
          const b = section.angle + (next - section.x) * section.curvature;
          const p = move([x, y], section);
          const q = move([next, y], section);
          ctx.bezierCurveTo(
            p[0] + handle * Math.cos(a),
            p[1] + handle * Math.sin(a),
            q[0] - handle * Math.cos(b),
            q[1] - handle * Math.sin(b),
            ...q,
          );
          x = next;
        }
      }
      from = end;
    }
  };
  const trace = (outline: (typeof outlines)[number]) => {
    for (const { type, points, horizontal, rotation } of outline.edges) {
      const last = points[points.length - 1];
      if (type === 'M') ctx.moveTo(...rotate(last, rotation));
      else if (horizontal) {
        horizontalTo(points[0][0], last[0], last[1]);
      } else if (type === 'L') ctx.lineTo(...rotate(last, rotation));
      else if (type === 'Q') ctx.quadraticCurveTo(...rotate(points[1], rotation), ...rotate(last, rotation));
      else if (type === 'C')
        ctx.bezierCurveTo(...rotate(points[1], rotation), ...rotate(points[2], rotation), ...rotate(last, rotation));
      if (type === 'Z') ctx.closePath();
    }
  };
  if (!glyphs.length || glyphs.some((glyph) => !glyph.isSingleLine)) {
    ctx.beginPath();
    outlines.forEach((outline, i) => {
      if (!glyphs[i].isSingleLine) trace(outline);
    });
    ctx.fill('nonzero', label);
  }
  if (glyphs.some((glyph) => glyph.isSingleLine)) {
    ctx.beginPath();
    outlines.forEach((outline, i) => {
      if (glyphs[i].isSingleLine) trace(outline);
    });
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.stroke(label);
    ctx.restore();
  }
}
