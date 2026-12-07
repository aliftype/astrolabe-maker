import { linesIn, strokeOutline, subtract, unite } from 'pathops';
import svgpath from 'svgpath';

import type { PaperSize, PartDrawing, ReteDrawing } from '../astrolabe.ts';
import { PAPER_SIZES, fmt } from '../graphics/graphics-context.ts';

export const RETE_LAYER = 'Rete';

export const NAMES_LAYER = 'Names';

/** Reference circle for the plate edge, centred on the rete pole. */
export const PLATE_EDGE = 'frame-rim-outer';

export const THRONE_LAYER = 'Throne';

export const ALIDADE_LAYER = 'Alidade';

export const RULE_LAYER = 'Rule';

/** Reference circle for the outer edge of the mater. */
export const MATER_EDGE = 'frame-mater';

export function templateLayer(label: string, attributes: string, description: string, content: string[]): string[] {
  return [
    `<g id="${label.toLowerCase().replaceAll(' ', '-')}"${attributes}>`,
    `<title>${label}</title>`,
    ...(description ? [`<desc>${description}</desc>`] : []),
    ...content,
    '</g>',
  ];
}

/** Template circle centred on the y axis. */
export function templateCircle(id: string, label: string, radius: number, cy = 0): string {
  return `<circle id="${id}" cx="0" cy="${fmt(cy)}" r="${fmt(radius)}"><title>${label}</title></circle>`;
}

export function templateRectangle(x0: number, y0: number, x1: number, y1: number): string {
  return `M${fmt(x0)} ${fmt(y0)}H${fmt(x1)}V${fmt(y1)}H${fmt(x0)}Z`;
}

/** Centre the template origin on the selected paper size. */
export function templateDrawing(paperSize: PaperSize, lines: string[]): string {
  const { width, height, size } = PAPER_SIZES[paperSize];
  return [
    '<svg xmlns="http://www.w3.org/2000/svg"' +
      ` width="${size[0]}" height="${size[1]}"` +
      ` viewBox="${fmt(-width / 2)} ${fmt(-height / 2)} ${fmt(width)} ${fmt(height)}">`,
    ...lines,
    '</svg>',
    '',
  ].join('\n');
}

/** Returns a star guide's key from its ID, or its name from its SVG title. */
function drawingLabel(element: Element): string | null {
  const id = element.getAttribute('id');
  if (id?.startsWith('name-line-')) return id.slice('name-line-'.length) || null;
  for (let child = element.firstChild; child; child = child.nextSibling) {
    if (
      child.nodeType === child.ELEMENT_NODE &&
      (child as Element).namespaceURI === 'http://www.w3.org/2000/svg' &&
      (child as Element).localName === 'title'
    ) {
      return child.textContent?.trim() || null;
    }
  }
  return null;
}

/** An inline style overrides the corresponding presentation attribute. */
function styleOf(element: Element, property: string): string | null {
  let value = element.getAttribute(property);
  let important = false;
  for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
    const [name, raw] = declaration.split(':');
    if (name.trim().toLowerCase() !== property || raw === undefined) continue;
    const isImportant = /!\s*important\s*$/i.test(raw);
    const candidate = raw.replace(/!\s*important\s*$/i, '').trim();
    if (!candidate || (important && !isImportant)) continue;
    value = candidate;
    important = isImportant;
  }
  return value;
}

const INHERITED_DEFAULTS = {
  fill: 'black',
  stroke: 'none',
  'fill-rule': 'nonzero',
  'fill-opacity': '1',
  'stroke-opacity': '1',
  'stroke-width': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-miterlimit': '4',
  visibility: 'visible',
};

/** Resolves an inherited property from inline styles and presentation attributes. */
function inheritedStyle(
  element: Element,
  property: keyof typeof INHERITED_DEFAULTS,
  parents?: ReadonlyMap<Node, Node>,
): string {
  for (
    let current: Node | null = element;
    current?.nodeType === element.ELEMENT_NODE;
    current = parents?.get(current) ?? current.parentNode
  ) {
    const value = styleOf(current as Element, property)?.trim();
    const keyword = value?.toLowerCase();
    if (keyword === 'initial') return INHERITED_DEFAULTS[property];
    if (value && keyword !== 'inherit' && keyword !== 'unset') return value;
  }
  return INHERITED_DEFAULTS[property];
}

/** Returns whether a numeric or percentage opacity makes paint fully transparent. */
function isTransparent(opacity: string | null): boolean {
  const value = opacity?.trim();
  return !!value && Number(value.replace(/%$/, '')) <= 0;
}

/**
 * Read template coordinates in points from the reference circle's centre. Combine non-black fills and strokes into
 * the outline. Black fills engrave areas and black strokes engrave lines. Later shapes cover earlier engravings.
 *
 * Identify parts and stars by ID, falling back to SVG titles for stars. Inherit paint from enclosing groups and the
 * SVG root. Skip hidden artwork but keep hidden guides. Apply each local clone's transforms and inherited paint.
 */
function readDrawing(
  drawing: Document,
  shapesLayer: string,
  { id: edgeId, radius: edgeRadius }: { id: string; radius: number },
): PartDrawing & { shapes: string[]; lines: Map<string, string> } {
  if (drawing.documentElement?.localName !== 'svg' || drawing.getElementsByTagName('parsererror').length) {
    throw new Error('Invalid SVG file');
  }
  // Shape fill and stroke outlines, engravings with the number of preceding shapes, and name lines, in drawing units.
  const shapes: string[] = [];
  const engravedAreas: { data: string; shapesBefore: number }[] = [];
  const engravedLines: { data: string; shapesBefore: number }[] = [];
  const lines = new Map<string, string>();
  const isBlack = (color: string) => /^(#000|#000000|black)$/i.test(color);
  const found: { edge?: { x: number; y: number; radius: number } } = {};
  // A referenced root inherits from its use instance, regardless of its original parents.
  const parents = new Map<Node, Node>();
  const inherited = (element: Element, property: keyof typeof INHERITED_DEFAULTS) =>
    inheritedStyle(element, property, parents);
  const active = new Set<Element>();
  // Apply the enclosing transforms and track the part or Names group.
  const read = (
    element: Element,
    outer: string,
    layer: string | null,
    hidden: boolean,
    instance = false,
    instanceLabel: string | null = null,
  ) => {
    const transforms = `${outer} ${element.getAttribute('transform') ?? ''}`;
    // Display and opacity affect the whole subtree. Check visibility on each shape.
    hidden ||=
      styleOf(element, 'display')?.trim().toLowerCase() === 'none' || isTransparent(styleOf(element, 'opacity'));
    const [id, label] = [element.getAttribute('id'), instanceLabel ?? drawingLabel(element)];
    const number = (name: string) => Number(element.getAttribute(name) ?? 0);
    if (!instance && element.localName === 'circle' && id === edgeId) {
      // Transform the reference along with the paths, keeping its centre and radius in the same coordinates.
      const points: number[][] = [];
      svgpath('M0 0L1 0L0 1')
        .transform(transforms)
        .iterate((segment) => points.push([segment[1]!, segment[2]!]));
      const [[ox, oy], [xx, xy], [yx, yy]] = points;
      const [ax, ay, bx, by] = [xx - ox, xy - oy, yx - ox, yy - oy];
      const [scaleX, scaleY] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
      // A single radius only describes the reference if the transformed axes stay equal and perpendicular.
      if (
        !(scaleX > 0 && scaleY > 0 && Number.isFinite(scaleX) && Number.isFinite(scaleY)) ||
        Math.abs(scaleX - scaleY) > 1e-6 * Math.max(scaleX, scaleY) ||
        Math.abs((ax / scaleX) * (bx / scaleY) + (ay / scaleX) * (by / scaleY)) > 1e-6
      ) {
        throw new Error(`Transform distorts reference circle ${edgeId}`);
      }
      const [cx, cy] = [number('cx'), number('cy')];
      found.edge = { x: ax * cx + bx * cy + ox, y: ay * cx + by * cy + oy, radius: number('r') * scaleX };
    } else if (element.localName === 'svg' || element.localName === 'g') {
      const group = [
        RETE_LAYER,
        NAMES_LAYER,
        THRONE_LAYER,
        ALIDADE_LAYER,
        RULE_LAYER,
        'Frame',
        'Stars',
        'Star points',
        'Star names',
      ].find((name) => id === name.toLowerCase().replaceAll(' ', '-'));
      const inner = instance ? layer : (group ?? layer);
      active.add(element);
      try {
        for (let child = element.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === child.ELEMENT_NODE) read(child as Element, transforms, inner, hidden, instance);
        }
      } finally {
        active.delete(element);
      }
    } else if (element.localName === 'use' && (layer === shapesLayer || layer === NAMES_LAYER)) {
      if (hidden && layer === shapesLayer) return;
      const useName = id ? `use ${id}` : 'use element';
      const href = (
        element.hasAttribute('href')
          ? element.getAttribute('href')
          : element.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      )?.trim();
      if (!href?.startsWith('#') || href.length === 1) {
        throw new Error(`${useName} must reference an element in this file`);
      }
      const target = drawing.getElementById(href.slice(1));
      if (!target) throw new Error(`${useName} references missing element ${href}`);
      if (!['path', 'rect', 'g', 'use'].includes(target.localName)) {
        throw new Error(`${useName} references unsupported element ${target.localName}`);
      }
      if (target === element || active.has(target)) {
        throw new Error(`Circular reference from ${useName} to ${href}`);
      }
      const [x, y] = [number('x'), number('y')];
      if (![x, y].every(Number.isFinite)) {
        throw new Error(`${useName} requires finite x and y coordinates`);
      }
      active.add(element);
      parents.set(target, element);
      try {
        // Apply the source transform first, then x/y, then the use transform.
        const name = layer === NAMES_LAYER && target.localName !== 'g' ? label : null;
        read(target, `${transforms} translate(${x} ${y})`, layer, hidden, true, name);
      } finally {
        parents.delete(target);
        active.delete(element);
      }
    } else if (layer === NAMES_LAYER && element.localName === 'path') {
      if (!label) throw new Error(`Path ${id} in ${NAMES_LAYER} has no star ID or SVG title`);
      lines.set(
        label,
        svgpath(element.getAttribute('d') ?? '')
          .transform(transforms)
          .toString(),
      );
    } else if (layer === shapesLayer && (element.localName === 'path' || element.localName === 'rect')) {
      if (hidden || inherited(element, 'visibility').toLowerCase() !== 'visible') return;
      const fill = isTransparent(inherited(element, 'fill-opacity')) ? 'none' : inherited(element, 'fill');
      const stroke = isTransparent(inherited(element, 'stroke-opacity')) ? 'none' : inherited(element, 'stroke');
      if (fill === 'none' && stroke === 'none') return;
      if (number('rx') || number('ry')) throw new Error(`The rectangle ${id} has round corners`);
      const [x, y, width, height] = [number('x'), number('y'), number('width'), number('height')];
      const shape =
        element.localName === 'rect' ? `M${x} ${y}h${width}v${height}h${-width}z` : element.getAttribute('d');
      const data = svgpath(shape ?? '')
        .transform(transforms)
        .toString();
      if (fill !== 'none') {
        const filled = unite(data, inherited(element, 'fill-rule') === 'evenodd', '', false);
        if (isBlack(fill)) engravedAreas.push({ data: filled, shapesBefore: shapes.length });
        else shapes.push(filled);
      }
      if (stroke !== 'none') {
        const [cap, join] = [inherited(element, 'stroke-linecap'), inherited(element, 'stroke-linejoin')];
        if (cap !== 'butt' || join !== 'miter')
          throw new Error(`Unsupported stroke of ${id} (linecap ${cap}, linejoin ${join})`);
        if (isBlack(stroke)) engravedLines.push({ data, shapesBefore: shapes.length });
        else {
          const width = Number(inherited(element, 'stroke-width'));
          const limit = Number(inherited(element, 'stroke-miterlimit'));
          // Outline the stroke before transforming it, so stretching or skewing affects its width too.
          const outline = svgpath(strokeOutline(shape ?? '', width, limit))
            .transform(transforms)
            .toString();
          shapes.push(unite(outline, false, '', false));
        }
      }
    }
  };
  read(drawing.documentElement, '', null, false);
  const { edge } = found;
  if (!edge || !(edge.radius > 0) || ![edge.x, edge.y, edge.radius].every(Number.isFinite)) {
    throw new Error(`Missing reference circle ${edgeId}`);
  }
  if (!shapes.length) throw new Error(`Group ${shapesLayer} contains no shapes`);

  // Convert paths to points relative to the reference circle's centre.
  const inPoints = (data: string) =>
    svgpath(data)
      .translate(-edge.x, -edge.y)
      .scale(edgeRadius / edge.radius)
      .round(3)
      .toString();
  // Later shapes hide the parts of the engraving they cover.
  const coverAfter = (shapesBefore: number) => shapes.slice(shapesBefore).join(' ');
  const shownAreas = engravedAreas.map(({ data, shapesBefore }) =>
    subtract(data, false, coverAfter(shapesBefore), false),
  );
  return {
    outline: inPoints(unite(shapes.join(' '), false, '', false)),
    shapes: shapes.map(inPoints),
    engravedAreas: inPoints(unite(shownAreas.join(' '), false, '', false)),
    engravedLines: engravedLines.flatMap(({ data, shapesBefore }) => {
      const visiblePath = linesIn(data, coverAfter(shapesBefore), false, true, true);
      return visiblePath ? [inPoints(visiblePath)] : [];
    }),
    lines: new Map([...lines].map(([label, data]) => [label, inPoints(data)])),
  };
}

/**
 * Read outlines and engravings from Rete and label paths from Names. The plate edge sets the pole and scale.
 * plateEdge is the radius in points.
 */
export function readReteDrawing(drawing: Document, plateEdge: number): ReteDrawing {
  const { lines, ...rete } = readDrawing(drawing, RETE_LAYER, { id: PLATE_EDGE, radius: plateEdge });
  return { ...rete, nameLines: lines };
}

/** Read the part's outline and engravings relative to the mater circle. materRadius is in points. */
export function readPartDrawing(drawing: Document, layer: string, materRadius: number): PartDrawing {
  const { outline, engravedAreas, engravedLines } = readDrawing(drawing, layer, {
    id: MATER_EDGE,
    radius: materRadius,
  });
  return { outline, engravedAreas, engravedLines };
}
