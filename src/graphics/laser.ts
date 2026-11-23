import { dashes, intersect, linesIn, linesOnce, subtract, unite } from 'pathops';
import svgpath from 'svgpath';

import { fmt } from './graphics-context.ts';

const CUT_COLOR = '#ff0000';

/** Use one engraving colour regardless of the printed colours. */
const ENGRAVE_COLOR = '#000000';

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

function attributesOf(element: string): Record<string, string> {
  return Object.fromEntries([...element.matchAll(/ ([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

/** Round coordinates to the same precision as the printed pages. */
function rounded(data: string): string {
  return data.replace(/-?\d+(\.\d+)?/g, (number) => fmt(Number(number)));
}

/**
 * Cut the outlines and holes in red. Engrave visible marks on the material in black. Skip cut edges and registration
 * marks. Engrave overlapping lines once at the greater width. Keep curves and split dashed lines into dashes. Return
 * null for pages without parts.
 */
export function laserPage(page: string): string | null {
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

  const elements: string[] = [];
  // Process wider lines first so thinner overlapping lines cannot break them up.
  let drawn = '';
  for (const [width, data] of [...engraved].sort(([a], [b]) => Number(b) - Number(a))) {
    const all = data.join(' ');
    if (width === null) {
      const areas = intersect(all, false, parts, false);
      if (areas) elements.push(`<path d="${rounded(areas)}" fill="${ENGRAVE_COLOR}"/>`);
    } else {
      // Skip cut edges and engrave overlapping line segments only once.
      const pieces = linesOnce(linesIn(all, parts, true, false, false), drawn);
      if (pieces) elements.push(`<path d="${rounded(pieces)}" stroke="${ENGRAVE_COLOR}" stroke-width="${width}"/>`);
      drawn += ` ${pieces}`;
    }
  }
  elements.push(`<path d="${rounded(parts)}" stroke="${CUT_COLOR}" stroke-width="0.1"/>`);
  return [svg, root, ...elements, '</g>', '</svg>'].join('\n') + '\n';
}
