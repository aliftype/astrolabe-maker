import { dashes, intersect, linesIn, strokeOutline, subtract, unite } from 'pathops';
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
  color: 'black',
  fill: 'black',
  stroke: 'none',
  'fill-rule': 'nonzero',
  'clip-rule': 'nonzero',
  'fill-opacity': '1',
  'stroke-opacity': '1',
  'stroke-width': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-miterlimit': '4',
  'stroke-dasharray': 'none',
  'stroke-dashoffset': '0',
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
    if (property === 'color' && keyword === 'currentcolor') continue;
    if (value && keyword !== 'inherit' && keyword !== 'unset') return value;
  }
  return INHERITED_DEFAULTS[property];
}

/** Returns whether a numeric or percentage opacity makes paint fully transparent. */
function isTransparent(opacity: string | null): boolean {
  const value = opacity?.trim();
  return !!value && Number(value.replace(/%$/, '')) <= 0;
}

/** Classifies named black, RGB and hex paint as engraving, material, or no paint. */
function paintKind(value: string): 'black' | 'material' | 'none' {
  const color = value.trim().toLowerCase();
  if (color === 'none' || color === 'transparent') return 'none';
  if (color === 'black') return 'black';
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(color)?.[1];
  if (hex) {
    const digits = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join('') : hex;
    if (digits.slice(6) === '00') return 'none';
    return digits.slice(0, 6) === '000000' ? 'black' : 'material';
  }
  const rgb = /^rgba?\((.*)\)$/s.exec(color)?.[1];
  if (rgb) {
    const legacy = rgb.includes(',');
    let channels: string[];
    let alpha: string;
    if (legacy) {
      const parts = rgb.split(',').map((part) => part.trim());
      channels = parts.slice(0, 3);
      alpha = parts[3] ?? '1';
      if (parts.length !== 3 && parts.length !== 4) return 'material';
      if (channels.some((part) => part.endsWith('%') !== channels[0].endsWith('%'))) return 'material';
    } else {
      const parts = rgb.split('/');
      if (parts.length > 2) return 'material';
      channels = parts[0].trim().split(/\s+/);
      alpha = parts[1]?.trim() ?? '1';
    }
    const valid = (part: string) =>
      (!legacy && part === 'none') || /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?%?$/.test(part);
    if (channels.length === 3 && channels.every(valid) && valid(alpha)) {
      // Only zero matters here: negative channels and alpha clamp to zero in CSS.
      const amount = (part: string) => (part === 'none' ? 0 : Number(part.replace(/%$/, '')));
      if (amount(alpha) <= 0) return 'none';
      return channels.every((part) => amount(part) <= 0) ? 'black' : 'material';
    }
  }
  return 'material';
}

/** Resolves an element's own clip; only an explicit inherit takes the parent's value. */
function clipOf(element: Element, parents?: ReadonlyMap<Node, Node>): string | null {
  for (
    let current: Node | null = element;
    current?.nodeType === element.ELEMENT_NODE;
    current = parents?.get(current) ?? current.parentNode
  ) {
    const value = styleOf(current as Element, 'clip-path')?.trim();
    if (!value || ['none', 'initial', 'unset'].includes(value.toLowerCase())) return null;
    if (value.toLowerCase() !== 'inherit') return value;
  }
  return null;
}

const SHAPE_ELEMENTS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline']);

/** Returns a shape's path in its own coordinates, preserving open strokes. */
function shapePath(element: Element): string {
  const number = (name: string) => {
    const value = Number(element.getAttribute(name) ?? 0);
    if (!Number.isFinite(value)) throw new Error(`The ${name} of ${element.localName} must be a finite number`);
    return value;
  };
  const radius = (name: string, other: string) => {
    const value = element.getAttribute(name);
    if (value && value.trim().toLowerCase() !== 'auto') return number(name);
    const fallback = element.getAttribute(other);
    return fallback && fallback.trim().toLowerCase() !== 'auto' ? number(other) : 0;
  };
  switch (element.localName) {
    case 'path':
      return element.getAttribute('d') ?? '';
    case 'rect': {
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(number);
      if (width <= 0 || height <= 0) return '';
      const rx = Math.min(width / 2, Math.max(0, radius('rx', 'ry')));
      const ry = Math.min(height / 2, Math.max(0, radius('ry', 'rx')));
      if (!rx || !ry) return `M${x} ${y}h${width}v${height}h${-width}z`;
      return (
        `M${x + rx} ${y}h${width - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}` +
        `v${height - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}` +
        `h${2 * rx - width}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}` +
        `v${2 * ry - height}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`
      );
    }
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = ['cx', 'cy'].map(number);
      const rx = element.localName === 'circle' ? number('r') : radius('rx', 'ry');
      const ry = element.localName === 'circle' ? number('r') : radius('ry', 'rx');
      return rx > 0 && ry > 0 ? `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z` : '';
    }
    case 'polygon':
    case 'polyline': {
      const points = element.getAttribute('points')?.trim();
      return points ? `M${points}${element.localName === 'polygon' ? 'Z' : ''}` : '';
    }
    case 'line':
      return `M${number('x1')} ${number('y1')}L${number('x2')} ${number('y2')}`;
    default:
      throw new Error(`Convert ${element.localName} elements to paths`);
  }
}

/**
 * Read a custom SVG template in points from the reference circle's centre. Non-black fills and strokes form the
 * outline. Black fills mark engraved areas and black strokes mark lines engraved at the page line width. Later shapes
 * cover earlier engravings.
 *
 * Identify parts and star labels by ID, falling back to SVG titles for star names. Keep reference circles and label
 * paths even when hidden.
 */
function readDrawing(
  drawing: Document,
  shapesLayer: string,
  { id: edgeId, radius: edgeRadius }: { id: string; radius: number },
): PartDrawing & { shapes: string[]; lines: Map<string, string> } {
  if (drawing.documentElement?.localName !== 'svg' || drawing.getElementsByTagName('parsererror').length) {
    throw new Error('Invalid SVG file');
  }
  // Stylesheets anywhere in the document can change the imported shapes, including rules inside defs.
  const hasStylesheet = [...drawing.getElementsByTagName('*')].some((element) => {
    const html = element.namespaceURI === 'http://www.w3.org/1999/xhtml';
    return (
      ((html || element.namespaceURI === 'http://www.w3.org/2000/svg') &&
        element.localName === 'style' &&
        !!element.textContent?.trim()) ||
      (html &&
        element.localName === 'link' &&
        (element.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes('stylesheet'))
    );
  });
  const hasExternalStylesheet = [...drawing.childNodes].some(
    (node) => node.nodeType === node.PROCESSING_INSTRUCTION_NODE && node.nodeName === 'xml-stylesheet',
  );
  if (hasStylesheet || hasExternalStylesheet) {
    throw new Error('Stylesheets are not supported. Apply styles directly to the SVG elements before importing');
  }
  // Shape fill and stroke outlines, engravings with the number of preceding shapes, and name lines, in drawing units.
  const shapes: string[] = [];
  const engravedAreas: { data: string; shapesBefore: number }[] = [];
  const engravedLines: { data: string; shapesBefore: number }[] = [];
  const lines = new Map<string, string>();
  const found: { edge?: { x: number; y: number; radius: number } } = {};
  // A referenced root inherits from its use instance, regardless of its original parents.
  const parents = new Map<Node, Node>();
  const inherited = (element: Element, property: keyof typeof INHERITED_DEFAULTS) =>
    inheritedStyle(element, property, parents);
  const paint = (element: Element, property: 'fill' | 'stroke') => {
    if (isTransparent(inherited(element, `${property}-opacity`))) return 'none';
    const color = inherited(element, property);
    return paintKind(color.toLowerCase() === 'currentcolor' ? inherited(element, 'color') : color);
  };
  // Dash lengths are measured before transforms, just like stroke width.
  const dashed = (element: Element, shape: string): string => {
    const value = inherited(element, 'stroke-dasharray');
    if (value.toLowerCase() === 'none') return shape;
    const units: Record<string, number> = {
      '': 1,
      px: 1,
      pt: 96 / 72,
      pc: 16,
      in: 96,
      cm: 96 / 2.54,
      mm: 96 / 25.4,
      q: 96 / 101.6,
    };
    const length = (value: string) => {
      const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)([a-z]*)$/i.exec(value);
      const amount = match ? Number(match[1]) * units[match[2].toLowerCase()] : NaN;
      if (!Number.isFinite(amount)) throw new Error('Use numbers or absolute units for dash lengths and offsets');
      return amount;
    };
    let pattern = value.split(/\s*,\s*|\s+/).map(length);
    if (pattern.some((part) => part < 0)) throw new Error('Dash lengths must not be negative');
    if (pattern.length % 2) pattern = [...pattern, ...pattern];
    const total = pattern.reduce((sum, part) => sum + part, 0);
    if (!Number.isFinite(total)) throw new Error('The total dash pattern length must be finite');
    if (!total) return shape;
    if (element.hasAttribute('pathLength')) {
      throw new Error('Convert pathLength dash values to drawing units');
    }
    return dashes(shape, pattern, length(inherited(element, 'stroke-dashoffset')));
  };
  const active = new Set<Element>();
  const clipRegions = new Map<Element, string>();
  const activeClips = new Set<Element>();
  // Clip children contribute their silhouettes, regardless of their fill, stroke or opacity.
  const readClip = (value: string, transform: string): string => {
    const reference = /^url\(\s*(?:"#([^"]+)"|'#([^']+)'|#([^\s)]+))\s*\)$/i.exec(value);
    if (!reference) throw new Error('Expected a local clipPath reference');
    const id = reference[1] ?? reference[2] ?? reference[3];
    const element = drawing.getElementById(id);
    if (!element || element.namespaceURI !== 'http://www.w3.org/2000/svg' || element.localName !== 'clipPath') {
      throw new Error(`Missing clipping path ${id}`);
    }
    if (activeClips.has(element)) throw new Error(`Circular reference in clipping path ${id}`);
    if (!clipRegions.has(element)) {
      const units = element.getAttribute('clipPathUnits');
      if (units && units !== 'userSpaceOnUse') {
        throw new Error(`Use userSpaceOnUse for clipping path ${id}`);
      }
      activeClips.add(element);
      try {
        let region = '';
        for (let node = element.firstChild; node; node = node.nextSibling) {
          if (node.nodeType !== node.ELEMENT_NODE) continue;
          const child = node as Element;
          if (child.namespaceURI !== 'http://www.w3.org/2000/svg') continue;
          if (['title', 'desc', 'metadata'].includes(child.localName)) continue;
          if (
            styleOf(child, 'display')?.trim().toLowerCase() === 'none' ||
            inheritedStyle(child, 'visibility').toLowerCase() !== 'visible'
          )
            continue;
          const childTransform = child.getAttribute('transform') ?? '';
          let data = svgpath(
            unite(shapePath(child), inheritedStyle(child, 'clip-rule').toLowerCase() === 'evenodd', '', false),
          )
            .transform(childTransform)
            .toString();
          const childClip = clipOf(child);
          if (childClip) data = intersect(data, false, readClip(childClip, childTransform), false);
          region = unite(region, false, data, false);
        }
        const ownClip = clipOf(element);
        if (ownClip) region = intersect(region, false, readClip(ownClip, ''), false);
        clipRegions.set(
          element,
          svgpath(region)
            .transform(element.getAttribute('transform') ?? '')
            .toString(),
        );
      } finally {
        activeClips.delete(element);
      }
    }
    return svgpath(clipRegions.get(element)!).transform(transform).toString();
  };
  // Apply the enclosing transforms and track the part or Names group.
  const read = (
    element: Element,
    outer: string,
    layer: string | null,
    hidden: boolean,
    instance = false,
    instanceLabel: string | null = null,
    outerClip: () => string | null = () => null,
  ) => {
    const transforms = `${outer} ${element.getAttribute('transform') ?? ''}`;
    // Display and opacity affect the whole subtree. Check visibility on each shape.
    hidden ||=
      styleOf(element, 'display')?.trim().toLowerCase() === 'none' || isTransparent(styleOf(element, 'opacity'));
    const [id, label] = [element.getAttribute('id'), instanceLabel ?? drawingLabel(element)];
    const number = (name: string) => Number(element.getAttribute(name) ?? 0);
    const ownClip = clipOf(element, parents);
    let region: string | null | undefined;
    // Resolve clips only for imported paint, so unused definitions and guides remain harmless.
    const getClip = ownClip
      ? () => {
          if (region === undefined) {
            const outerRegion = outerClip();
            const transform =
              element.localName === 'use' ? `${transforms} translate(${number('x')} ${number('y')})` : transforms;
            region = readClip(ownClip, transform);
            if (outerRegion !== null) region = intersect(region, false, outerRegion, false);
          }
          return region;
        }
      : outerClip;
    if (element.localName === 'circle' && id === edgeId) {
      if (instance) return;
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
          if (child.nodeType === child.ELEMENT_NODE)
            read(child as Element, transforms, inner, hidden, instance, null, getClip);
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
      const supported =
        ['path', 'rect', 'g', 'use'].includes(target.localName) ||
        (layer === shapesLayer && SHAPE_ELEMENTS.has(target.localName));
      if (!supported) {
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
        read(target, `${transforms} translate(${x} ${y})`, layer, hidden, true, name, getClip);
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
    } else if (layer === shapesLayer && SHAPE_ELEMENTS.has(element.localName)) {
      if (hidden || inherited(element, 'visibility').toLowerCase() !== 'visible') return;
      const fill = paint(element, 'fill');
      const stroke = paint(element, 'stroke');
      if (fill === 'none' && stroke === 'none') return;
      const clip = getClip();
      const clipped = (data: string) => (clip === null ? data : intersect(data, false, clip, false));
      const shape = shapePath(element);
      const data = svgpath(shape).transform(transforms).toString();
      if (fill !== 'none') {
        const filled = clipped(unite(data, inherited(element, 'fill-rule') === 'evenodd', '', false));
        if (fill === 'black') engravedAreas.push({ data: filled, shapesBefore: shapes.length });
        else shapes.push(filled);
      }
      if (stroke !== 'none') {
        const [cap, join] = [inherited(element, 'stroke-linecap'), inherited(element, 'stroke-linejoin')];
        if (cap !== 'butt' || join !== 'miter')
          throw new Error(`Unsupported stroke of ${id} (linecap ${cap}, linejoin ${join})`);
        const stroked = dashed(element, shape);
        if (stroke === 'black') {
          const line = stroked === shape ? data : svgpath(stroked).transform(transforms).toString();
          engravedLines.push({
            data: clip === null ? line : linesIn(line, clip, true, false, true),
            shapesBefore: shapes.length,
          });
        } else {
          const width = Number(inherited(element, 'stroke-width'));
          const limit = Number(inherited(element, 'stroke-miterlimit'));
          // Outline the stroke before transforming it, so stretching or skewing affects its width too.
          const outline = svgpath(strokeOutline(stroked, width, limit))
            .transform(transforms)
            .toString();
          shapes.push(clipped(unite(outline, false, '', false)));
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
