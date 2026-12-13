import { dashes, intersect, linesIn, strokeOutline, subtract, unite } from 'pathops';
import { SVGPathData } from 'svg-pathdata';
import svgpath from 'svgpath';

import type { Astrolabe, PartDrawing, ReteDrawing } from '../astrolabe.ts';
import { fmt } from '../graphics/graphics-context.ts';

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
export function templateDrawing(astrolabe: Astrolabe, lines: string[]): string {
  const { paper, drawingScale } = astrolabe;
  const { size } = paper;
  const width = paper.width / drawingScale;
  const height = paper.height / drawingScale;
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

function validPaintOrder(value: string): boolean {
  const order = value.trim().toLowerCase();
  if (['normal', 'initial', 'inherit', 'unset'].includes(order)) return true;
  const parts = order.split(/\s+/);
  return parts.every((part) => ['fill', 'stroke', 'markers'].includes(part)) && new Set(parts).size === parts.length;
}

/** An inline style overrides the corresponding presentation attribute. */
function styleOf(element: Element, property: string, attributes = true): string | null {
  let value = attributes ? element.getAttribute(property) : null;
  if (property === 'paint-order' && value !== null && !validPaintOrder(value)) value = null;
  if (property === 'mask-image') value ??= element.getAttribute('mask');
  const marker = ['marker-start', 'marker-mid', 'marker-end'].includes(property);
  if (marker) value ??= element.getAttribute('marker');
  let important = false;
  for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const key = declaration.slice(0, colon).trim().toLowerCase();
    const raw = declaration.slice(colon + 1);
    // The mask shorthand sets mask-image too. Respect declaration order and !important.
    if (
      key !== property &&
      !(['mask-image', 'mask-mode'].includes(property) && key === 'mask') &&
      !(marker && key === 'marker')
    )
      continue;
    const isImportant = /!\s*important\s*$/i.test(raw);
    let candidate = raw.replace(/!\s*important\s*$/i, '').trim();
    if (!candidate || (important && !isImportant)) continue;
    if (property === 'paint-order' && !validPaintOrder(candidate)) continue;
    if (key === 'mask') {
      const mode = /\s+(alpha|luminance|match-source)$/i.exec(candidate);
      if (property === 'mask-mode')
        candidate = ['inherit', 'initial', 'unset'].includes(candidate) ? candidate : (mode?.[1] ?? 'match-source');
      else if (mode) candidate = candidate.slice(0, mode.index);
    }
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
  'paint-order': 'normal',
  'marker-start': 'none',
  'marker-mid': 'none',
  'marker-end': 'none',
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

const NAMED_COLORS = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise
  palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown
  salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan
  teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/),
);

/** Classifies solid paint, checking that mask paint is fully opaque or fully transparent. */
function paintKind(value: string, maskType?: 'alpha' | 'luminance'): 'black' | 'material' | 'none' | 'unsupported' {
  const color = value.trim().toLowerCase();
  const classify = (black: boolean, white: boolean, alpha: number): 'black' | 'material' | 'none' => {
    if (alpha <= 0) return 'none';
    if (maskType && alpha < 1) throw new Error('Mask paint must be fully opaque or fully transparent');
    if (maskType === 'alpha') return 'material';
    if (maskType && !black && !white) throw new Error('Luminance masks need opaque black and white paint');
    return black ? 'black' : 'material';
  };
  if (color === 'none' || color === 'transparent') return 'none';
  if (NAMED_COLORS.has(color)) return classify(color === 'black', color === 'white', 1);
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(color)?.[1];
  if (hex) {
    const digits = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return classify(
      digits.slice(0, 6) === '000000',
      digits.slice(0, 6) === 'ffffff',
      digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : 1,
    );
  }
  const fn = /^(rgb|hsl)a?\((.*)\)$/s.exec(color);
  if (!fn) return 'unsupported';
  const [, model, args] = fn;
  const legacy = args.includes(',');
  let channels: string[];
  let alpha: string;
  if (legacy) {
    const parts = args.split(',').map((part) => part.trim());
    if (parts.length !== 3 && parts.length !== 4) return 'unsupported';
    channels = parts.slice(0, 3);
    alpha = parts[3] ?? '1';
  } else {
    const parts = args.split('/');
    if (parts.length > 2) return 'unsupported';
    channels = parts[0].trim().split(/\s+/);
    alpha = parts[1]?.trim() ?? '1';
  }
  const valid = (part: string) =>
    (!legacy && part === 'none') || /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?%?$/.test(part);
  const amount = (part: string) => (part === 'none' ? 0 : Number(part.replace(/%$/, '')));
  if (channels.length !== 3 || !valid(alpha)) return 'unsupported';
  const opacity = amount(alpha) / (alpha.endsWith('%') ? 100 : 1);
  if (model === 'hsl') {
    const [hue, saturation, lightness] = channels;
    const angle = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?(?:deg|grad|rad|turn)?$/;
    if (!angle.test(hue) && (legacy || hue !== 'none')) return 'unsupported';
    if (!valid(saturation) || !valid(lightness)) return 'unsupported';
    if (legacy && (!saturation.endsWith('%') || !lightness.endsWith('%'))) return 'unsupported';
    // At either end of the lightness scale, hue and saturation make no difference.
    return classify(amount(lightness) <= 0, amount(lightness) >= 100, opacity);
  }
  if (!channels.every(valid)) return 'unsupported';
  if (legacy && channels.some((part) => part.endsWith('%') !== channels[0].endsWith('%'))) return 'unsupported';
  return classify(
    channels.every((part) => amount(part) <= 0),
    channels.every((part) => amount(part) >= (part.endsWith('%') ? 100 : 255)),
    opacity,
  );
}

/** Inherit this property only when explicitly set to inherit. */
function ownStyle(element: Element, property: string, parents?: ReadonlyMap<Node, Node>): string | null {
  for (
    let current: Node | null = element;
    current?.nodeType === element.ELEMENT_NODE;
    current = parents?.get(current) ?? current.parentNode
  ) {
    const value = styleOf(current as Element, property)?.trim();
    if (
      !value ||
      ['initial', 'unset'].includes(value.toLowerCase()) ||
      (property !== 'display' && value.toLowerCase() === 'none')
    )
      return null;
    if (value.toLowerCase() !== 'inherit') return value;
  }
  return null;
}

/** Convert numbers and absolute CSS lengths to SVG user units. Return NaN for other values. */
function absoluteLength(value: string): number {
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
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)([a-z]*)$/i.exec(value);
  return match ? Number(match[1]) * units[match[2].toLowerCase()] : NaN;
}

/** Resolves a length whose percentage base is the viewport's normalized diagonal. */
function diagonalLength(value: string, viewportSize?: (axis: number) => number): number {
  if (!value.endsWith('%')) return absoluteLength(value);
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)%$/i.exec(value);
  if (!match) return NaN;
  const percentage = Number(match[1]);
  if (percentage === 0) return 0;
  if (!viewportSize) return NaN;
  const diagonal = Math.hypot(viewportSize(0), viewportSize(1)) / Math.SQRT2;
  return (percentage * diagonal) / 100;
}

/** Converts supported CSS transform functions to SVG's unitless 2D syntax. */
function cssTransform(value: string, size: (axis: number) => number): string {
  const number = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const scalar = (raw: string) => {
    if (!number.test(raw) || !Number.isFinite(Number(raw))) throw new Error('CSS transform values must be finite');
    return Number(raw);
  };
  const length = (raw: string, axis: number) => {
    const value = raw.endsWith('%') ? (scalar(raw.slice(0, -1)) * size(axis)) / 100 : absoluteLength(raw);
    if (!Number.isFinite(value) || (number.test(raw) && value !== 0))
      throw new Error('CSS translations need absolute lengths or percentages of a known reference box');
    return value;
  };
  const angle = (raw: string) => {
    const match = /^(.*?)(deg|grad|rad|turn)$/i.exec(raw);
    if (!match) {
      if (scalar(raw) === 0) return 0;
      throw new Error('Specify CSS rotation and skew angles in deg, grad, rad or turn');
    }
    const value = scalar(match[1]) * { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[match[2].toLowerCase()]!;
    if (!Number.isFinite(value)) throw new Error('CSS angles must be finite');
    return value;
  };
  const result: string[] = [];
  let remaining = value.trim();
  while (remaining) {
    const match = /^([a-z]+)\(([^()]*)\)\s*/i.exec(remaining);
    if (!match) throw new Error('Use 2D CSS transforms without calculations');
    remaining = remaining.slice(match[0].length);
    const name = match[1].toLowerCase();
    const args = match[2].split(',').map((part) => part.trim());
    const count = (...allowed: number[]) => {
      if (!allowed.includes(args.length)) throw new Error(`Invalid arguments for CSS ${name}`);
    };
    switch (name) {
      case 'matrix':
        count(6);
        result.push(`matrix(${args.map(scalar).join(' ')})`);
        break;
      case 'translate':
        count(1, 2);
        result.push(`translate(${length(args[0], 0)} ${length(args[1] ?? '0', 1)})`);
        break;
      case 'translatex':
      case 'translatey':
        count(1);
        result.push(
          name === 'translatex' ? `translate(${length(args[0], 0)} 0)` : `translate(0 ${length(args[0], 1)})`,
        );
        break;
      case 'scale':
        count(1, 2);
        result.push(`scale(${scalar(args[0])} ${scalar(args[1] ?? args[0])})`);
        break;
      case 'scalex':
      case 'scaley':
        count(1);
        result.push(name === 'scalex' ? `scale(${scalar(args[0])} 1)` : `scale(1 ${scalar(args[0])})`);
        break;
      case 'rotate':
        count(1);
        result.push(`rotate(${angle(args[0])})`);
        break;
      case 'skewx':
      case 'skewy':
        count(1);
        result.push(`${name === 'skewx' ? 'skewX' : 'skewY'}(${angle(args[0])})`);
        break;
      case 'skew':
        count(1, 2);
        result.push(
          `matrix(1 ${Math.tan((angle(args[1] ?? '0') * Math.PI) / 180)} ${Math.tan((angle(args[0]) * Math.PI) / 180)} 1 0 0)`,
        );
        break;
      default:
        throw new Error(`Unsupported CSS transform: ${name}`);
    }
  }
  return result.join(' ');
}

const SHAPE_ELEMENTS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline']);

/** Reads SVG geometry properties, including inline CSS and explicit inheritance. */
function geometryStyle(element: Element, name: string, parents?: ReadonlyMap<Node, Node>): string | null {
  if (['x1', 'x2', 'y1', 'y2', 'points'].includes(name)) return element.getAttribute(name);
  return ownStyle(element, name, parents);
}

function geometryLength(
  element: Element,
  name: string,
  viewportSize?: (axis: number) => number,
  parents?: ReadonlyMap<Node, Node>,
): number {
  const raw = geometryStyle(element, name, parents)?.trim() ?? '0';
  let value: number;
  if (name === 'r') value = diagonalLength(raw, viewportSize);
  else if (raw.endsWith('%')) {
    const base = viewportSize?.(['y', 'cy', 'y1', 'y2', 'height', 'ry'].includes(name) ? 1 : 0);
    value = (Number(raw.slice(0, -1)) * (base ?? NaN)) / 100;
  } else value = raw === 'auto' && ['width', 'height'].includes(name) ? 0 : absoluteLength(raw);
  if (!Number.isFinite(value)) throw new Error(`${element.localName} requires a finite SVG length for ${name}`);
  return value;
}

/** CSS path() quotes the path data. The SVG attribute takes it directly. */
function pathData(element: Element, parents?: ReadonlyMap<Node, Node>): string {
  for (
    let current: Node | null = element;
    current?.nodeType === element.ELEMENT_NODE;
    current = parents?.get(current) ?? current.parentNode
  ) {
    const css = styleOf(current as Element, 'd', false)?.trim();
    if (css?.toLowerCase() === 'inherit') continue;
    if (css === undefined) return (current as Element).getAttribute('d') ?? '';
    if (['none', 'initial', 'unset'].includes(css.toLowerCase())) return '';
    const match = /^path\(\s*(["'])([^\\]*)\1\s*\)$/i.exec(css);
    if (match) return match[2];
    throw new Error('Quote the path data inside CSS path()');
  }
  return '';
}

/** Returns a shape's path in its own coordinates, preserving open strokes. */
function shapePath(
  element: Element,
  viewportSize?: (axis: number) => number,
  parents?: ReadonlyMap<Node, Node>,
): string {
  const number = (name: string) => geometryLength(element, name, viewportSize, parents);
  const radius = (name: string, other: string) => {
    const value = geometryStyle(element, name, parents);
    if (value && value.trim().toLowerCase() !== 'auto') return number(name);
    const fallback = geometryStyle(element, other, parents);
    return fallback && fallback.trim().toLowerCase() !== 'auto' ? number(other) : 0;
  };
  switch (element.localName) {
    case 'path':
      return pathData(element, parents);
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
  let parents = new Map<Node, Node>();
  // Resources inherit where they are defined. Nested use elements create separate instances.
  const inDefinition = <T>(render: () => T): T => {
    const instances = parents;
    parents = new Map();
    try {
      return render();
    } finally {
      parents = instances;
    }
  };
  const inherited = (element: Element, property: keyof typeof INHERITED_DEFAULTS) =>
    inheritedStyle(element, property, parents);
  const binaryOpacity = (value: string | null): number => {
    const raw = value ?? '1';
    const amount = Number(raw.replace(/%$/, '')) / (raw.endsWith('%') ? 100 : 1);
    if (!Number.isFinite(amount) || (amount > 0 && amount < 1)) throw new Error('Mask opacity must be zero or one');
    return Math.max(0, Math.min(1, amount));
  };
  const paintColor = (element: Element, property: 'fill' | 'stroke') => {
    const color = inherited(element, property);
    return color.toLowerCase() === 'currentcolor' ? inherited(element, 'color') : color;
  };
  const paint = (element: Element, property: 'fill' | 'stroke', maskType?: 'alpha' | 'luminance') => {
    if (isTransparent(inherited(element, `${property}-opacity`))) return 'none';
    const kind = paintKind(paintColor(element, property), maskType);
    if (maskType && kind !== 'none') binaryOpacity(inherited(element, `${property}-opacity`));
    return kind;
  };
  // Group effects apply to descendants even when the descendants reset their own effect properties.
  const hasEffect = (element: Element, property: 'filter', stop?: Element): boolean => {
    for (
      let current: Node | null = element;
      current?.nodeType === element.ELEMENT_NODE && current !== stop;
      current = parents.get(current) ?? current.parentNode
    ) {
      const value = ownStyle(current as Element, property, parents)
        ?.trim()
        .toLowerCase();
      if (value && !['none', 'initial', 'unset', 'inherit'].includes(value)) return true;
    }
    return false;
  };
  // Embedded HTML can restore visibility inherited from a hidden foreignObject.
  const hasVisibleBox = (element: Element): boolean => {
    if (styleOf(element, 'display')?.trim().toLowerCase() === 'none' || isTransparent(styleOf(element, 'opacity')))
      return false;
    return (
      inherited(element, 'visibility').toLowerCase() === 'visible' ||
      [...element.childNodes].some((node) => node.nodeType === node.ELEMENT_NODE && hasVisibleBox(node as Element))
    );
  };
  // Text descendants can restore visibility or paint that the text element itself suppresses.
  const hasVisibleContent = (element: Element, inText = false, stop?: Element): boolean => {
    if (
      element.namespaceURI !== 'http://www.w3.org/2000/svg' ||
      styleOf(element, 'display')?.trim().toLowerCase() === 'none' ||
      isTransparent(styleOf(element, 'opacity'))
    )
      return false;
    if (hasEffect(element, 'filter', stop)) return true;
    const name = element.localName;
    const visible = inherited(element, 'visibility').toLowerCase() === 'visible';
    if (['image', 'foreignObject'].includes(name)) {
      return (
        (name === 'foreignObject' ? hasVisibleBox(element) : visible) &&
        !['width', 'height'].some((dimension) => absoluteLength(styleOf(element, dimension)?.trim() ?? '') === 0)
      );
    }
    if (name === 'use') return true;
    const text = ['text', 'tspan', 'textPath'].includes(name) || (inText && name === 'a');
    if (text || SHAPE_ELEMENTS.has(name)) {
      const painted = visible && (paint(element, 'fill') !== 'none' || paint(element, 'stroke') !== 'none');
      if (
        painted &&
        (!text ||
          [...element.childNodes].some(
            (node) =>
              (node.nodeType === node.TEXT_NODE || node.nodeType === node.CDATA_SECTION_NODE) &&
              !!node.textContent?.trim(),
          ))
      )
        return true;
    }
    if (text || ['svg', 'g', 'a', 'switch'].includes(name)) {
      return [...element.childNodes].some(
        (node) => node.nodeType === node.ELEMENT_NODE && hasVisibleContent(node as Element, text, stop),
      );
    }
    return false;
  };
  // Work in root viewBox coordinates until the reference circle sets the scale.
  const viewportOf = (element: Element, parentSize?: (axis: number) => number) => {
    const value = element.getAttribute('viewBox')?.trim();
    const box = value === undefined ? null : value.split(/[\s,]+/).map(Number);
    if (box && (box.length !== 4 || !box.every(Number.isFinite) || box[2] < 0 || box[3] < 0)) {
      throw new Error('An SVG viewBox must contain four numbers with nonnegative width and height');
    }
    const length = (name: string, fallback: string, axis: number) => {
      let value = geometryStyle(element, name, parents)?.trim() ?? fallback;
      if (['auto', 'initial', 'unset'].includes(value)) value = fallback;
      const percentage = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)%$/i.exec(value);
      const amount = percentage ? (Number(percentage[1]) * (parentSize?.(axis) ?? NaN)) / 100 : absoluteLength(value);
      if (!Number.isFinite(amount)) {
        throw new Error(`SVG ${name} requires a number, an absolute length or a percentage of a known viewport`);
      }
      return amount;
    };
    if (!parentSize) {
      return {
        transform: '',
        clip: null,
        empty: false,
        size: (axis: number) => box?.[axis + 2] ?? length(axis === 0 ? 'width' : 'height', '100%', axis),
      };
    }
    const [x, y] = [length('x', '0', 0), length('y', '0', 1)];
    const [width, height] = [length('width', '100%', 0), length('height', '100%', 1)];
    if (width < 0 || height < 0) throw new Error('SVG viewport width and height must not be negative');
    if (!width || !height || (box && (!box[2] || !box[3]))) {
      return { transform: '', clip: null, empty: true, size: () => 0 };
    }
    let [tx, ty, sx, sy] = [x, y, 1, 1];
    if (box) {
      const ratio = element.getAttribute('preserveAspectRatio')?.trim() ?? 'xMidYMid meet';
      const align = /^(?:defer\s+)?(none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/.exec(ratio);
      if (!align) throw new Error(`Unsupported SVG preserveAspectRatio: ${ratio}`);
      sx = width / box[2];
      sy = height / box[3];
      if (align[1] !== 'none') {
        sx = sy = align[4] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
        const offset = (align: string, extra: number) => (align === 'Max' ? extra : align === 'Mid' ? extra / 2 : 0);
        tx += offset(align[2], width - box[2] * sx);
        ty += offset(align[3], height - box[3] * sy);
      }
      tx -= box[0] * sx;
      ty -= box[1] * sy;
    }
    if (![tx, ty, sx, sy].every(Number.isFinite)) throw new Error('The SVG viewport transform must be finite');
    let overflow = 'hidden';
    for (
      let current: Node | null = element;
      current?.nodeType === element.ELEMENT_NODE;
      current = parents.get(current) ?? current.parentNode
    ) {
      const own = styleOf(current as Element, 'overflow')
        ?.trim()
        .toLowerCase();
      if (own === 'inherit') continue;
      overflow =
        own === 'initial' || own === 'unset'
          ? 'visible'
          : (own ??
            (current !== drawing.documentElement && (current as Element).localName === 'svg' ? 'hidden' : 'visible'));
      break;
    }
    if (!['visible', 'hidden', 'clip', 'scroll', 'auto'].includes(overflow))
      throw new Error(`Unsupported SVG overflow: ${overflow}`);
    return {
      transform: `translate(${tx} ${ty}) scale(${sx} ${sy})`,
      clip: overflow === 'visible' || overflow === 'auto' ? null : `M${x} ${y}h${width}v${height}h${-width}Z`,
      empty: false,
      size: (axis: number) => box?.[axis + 2] ?? [width, height][axis],
    };
  };
  // Dash lengths are measured before transforms, just like stroke width.
  const dashed = (element: Element, shape: string, viewportSize?: (axis: number) => number): string => {
    const value = inherited(element, 'stroke-dasharray');
    if (value.toLowerCase() === 'none') return shape;
    const length = (value: string) => {
      const amount = diagonalLength(value, viewportSize);
      if (!Number.isFinite(amount))
        throw new Error('Use numbers, absolute lengths or viewport percentages for dash lengths and offsets');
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
  type ReadMode =
    | { kind: 'bounds'; root: Element; paths: string[]; active: Set<Element> }
    | { kind: 'clip'; root: Element; region: string; active: Set<Element> }
    | { kind: 'mask'; root: Element; type: 'alpha' | 'luminance'; region: string; active: Set<Element> };
  const activeMasks = new Set<Element>();
  const activeClips = new Set<Element>();
  const objectBounds = (owner: Element, viewportSize?: (axis: number) => number): number[] => {
    const bounds: ReadMode = { kind: 'bounds', root: owner, paths: [], active: new Set() };
    read(
      owner,
      () => '',
      shapesLayer,
      false,
      false,
      null,
      () => null,
      viewportSize,
      bounds,
    );
    const { minX, minY, maxX, maxY } = new SVGPathData(bounds.paths.join(' ')).getBounds();
    return [minX, minY, maxX - minX, maxY - minY];
  };
  const transformOf = (
    element: Element,
    viewportSize?: (axis: number) => number,
    boundsSize = viewportSize,
  ): string => {
    for (const property of ['translate', 'rotate', 'scale', 'offset', 'offset-path']) {
      for (
        let current: Node | null = element;
        current?.nodeType === element.ELEMENT_NODE;
        current = parents.get(current) ?? current.parentNode
      ) {
        const value = styleOf(current as Element, property, false)
          ?.trim()
          .toLowerCase();
        if (value === 'inherit') continue;
        if (value && !['none', 'initial', 'unset'].includes(value))
          throw new Error(`Use the transform property instead of CSS ${property}`);
        break;
      }
    }
    let value = '';
    let css = false;
    for (
      let current: Node | null = element;
      current?.nodeType === element.ELEMENT_NODE;
      current = parents.get(current) ?? current.parentNode
    ) {
      const inline = styleOf(current as Element, 'transform', false);
      const raw = (inline ?? (current as Element).getAttribute('transform'))?.trim() ?? '';
      if (raw.toLowerCase() === 'inherit') continue;
      if (!['none', 'initial', 'unset'].includes(raw.toLowerCase())) value = raw;
      css = inline !== null;
      break;
    }
    if (!value) return '';
    let box: number[] | undefined;
    const getBox = () => {
      if (!box) {
        const type = ownStyle(element, 'transform-box', parents)?.toLowerCase() ?? 'view-box';
        if (type === 'view-box') box = [0, 0, viewportSize?.(0) ?? NaN, viewportSize?.(1) ?? NaN];
        else if (type === 'fill-box' || type === 'content-box') {
          box = objectBounds(element, boundsSize);
          if (!box.every(Number.isFinite)) box = [0, 0, 0, 0];
        } else throw new Error('Set transform-box to view-box or fill-box');
      }
      return box;
    };
    const transform = css ? cssTransform(value, (axis) => getBox()[axis + 2]) : value;
    // Root origin shifts move the reference circle and artwork equally, so normalization removes them.
    if (element === drawing.documentElement) return transform;
    let origin = '0 0';
    let cssOrigin = false;
    for (
      let current: Node | null = element;
      current?.nodeType === element.ELEMENT_NODE;
      current = parents.get(current) ?? current.parentNode
    ) {
      const raw = styleOf(current as Element, 'transform-origin')
        ?.trim()
        .toLowerCase();
      if (raw === 'inherit') continue;
      cssOrigin = styleOf(current as Element, 'transform-origin', false) !== null;
      origin =
        raw === 'initial' || raw === 'unset' || (!raw && current === drawing.documentElement)
          ? '50% 50%'
          : (raw ?? '0 0');
      break;
    }
    let parts = origin.split(/\s+/);
    if (parts.length === 3) {
      if (absoluteLength(parts[2]) !== 0) throw new Error('Use a 2D transform origin');
      parts = parts.slice(0, 2);
    }
    if (parts.length === 1) parts = ['top', 'bottom'].includes(parts[0]) ? ['center', parts[0]] : [parts[0], 'center'];
    if (parts.length !== 2) throw new Error('Use two coordinates for the SVG transform origin');
    if (['top', 'bottom'].includes(parts[0]) || ['left', 'right'].includes(parts[1])) parts.reverse();
    const position = (raw: string, axis: number) => {
      if (raw === 'center') raw = '50%';
      if (raw === ['left', 'top'][axis]) raw = '0%';
      if (raw === ['right', 'bottom'][axis]) raw = '100%';
      const percentage = raw.endsWith('%');
      const offset = percentage ? (Number(raw.slice(0, -1)) * getBox()[axis + 2]) / 100 : absoluteLength(raw);
      if (cssOrigin && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) && offset !== 0)
        throw new Error('CSS transform origins need lengths with units or percentages');
      const type = ownStyle(element, 'transform-box', parents)?.toLowerCase() ?? 'view-box';
      const start = type === 'view-box' ? 0 : getBox()[axis];
      if (!Number.isFinite(offset + start))
        throw new Error('Transform origin coordinates must be finite in the reference box');
      return offset + start;
    };
    const x = position(parts[0], 0),
      y = position(parts[1], 1);
    return x || y ? `translate(${x} ${y}) ${transform} translate(${-x} ${-y})` : transform;
  };
  // Clip children contribute their silhouettes, regardless of their fill, stroke or opacity.
  const readClip = (
    value: string,
    owner: Element,
    transform: string,
    viewportSize?: (axis: number) => number,
  ): string => {
    const reference = /^url\(\s*(?:"#([^"]+)"|'#([^']+)'|#([^\s)]+))\s*\)$/i.exec(value);
    if (!reference) throw new Error('Expected a local clipPath reference');
    const id = reference[1] ?? reference[2] ?? reference[3];
    const element = drawing.getElementById(id);
    if (!element || element.namespaceURI !== 'http://www.w3.org/2000/svg' || element.localName !== 'clipPath') {
      throw new Error(`Missing clipping path ${id}`);
    }
    if (activeClips.has(element)) throw new Error(`Circular reference in clipping path ${id}`);
    const units = element.getAttribute('clipPathUnits');
    let boxTransform = '';
    if (units === 'objectBoundingBox') {
      const box = objectBounds(owner, viewportSize);
      const [x, y, width, height] = box;
      if (!box.every(Number.isFinite) || width <= 0 || height <= 0) return '';
      boxTransform = `translate(${x} ${y}) scale(${width} ${height})`;
    } else if (units && units !== 'userSpaceOnUse') {
      throw new Error(`Unsupported coordinate units for clipping path ${id}`);
    }
    activeClips.add(element);
    try {
      const region = inDefinition(() => {
        const clip: ReadMode = { kind: 'clip', root: element, region: '', active: new Set() };
        for (let node = element.firstChild; node; node = node.nextSibling) {
          if (node.nodeType === node.ELEMENT_NODE)
            read(
              node as Element,
              () => '',
              shapesLayer,
              false,
              false,
              null,
              () => null,
              viewportSize,
              clip,
            );
        }
        // The clipPath transform acts in the owner's coordinates after the bounding-box scale.
        return svgpath(clip.region)
          .transform(`${transform} ${transformOf(element, viewportSize)} ${boxTransform}`)
          .toString();
      });
      // Chained clipPath definitions share the reference box of the element being clipped.
      const ownClip = ownStyle(element, 'clip-path');
      return ownClip ? intersect(region, false, readClip(ownClip, owner, transform, viewportSize), false) : region;
    } finally {
      activeClips.delete(element);
    }
  };
  const readMask = (
    value: string,
    owner: Element,
    transform: string,
    viewportSize?: (axis: number) => number,
  ): string => {
    const reference = /^url\(\s*(?:"#([^"]+)"|'#([^']+)'|#([^\s)]+))\s*\)$/i.exec(value);
    if (!reference) throw new Error('Expected a single local mask reference');
    const id = reference[1] ?? reference[2] ?? reference[3];
    const element = drawing.getElementById(id);
    if (!element || element.namespaceURI !== 'http://www.w3.org/2000/svg' || element.localName !== 'mask')
      throw new Error(`Missing mask ${id}`);
    if (activeMasks.has(element)) throw new Error(`Circular reference in mask ${id}`);
    activeMasks.add(element);
    try {
      const units = element.getAttribute('maskUnits') ?? 'objectBoundingBox';
      const contentUnits = element.getAttribute('maskContentUnits') ?? 'userSpaceOnUse';
      if (![units, contentUnits].every((value) => ['objectBoundingBox', 'userSpaceOnUse'].includes(value)))
        throw new Error(`Unsupported coordinate units for mask ${id}`);
      let box = [0, 0, 0, 0];
      if (units === 'objectBoundingBox' || contentUnits === 'objectBoundingBox') {
        box = objectBounds(owner, viewportSize);
        if (!box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) return '';
      }
      const length = (name: string, fallback: string, axis: number) => {
        const value = element.getAttribute(name)?.trim() ?? fallback;
        let amount = value.endsWith('%') ? Number(value.slice(0, -1)) / 100 : absoluteLength(value);
        if (units === 'objectBoundingBox') amount *= box[axis + 2];
        else if (value.endsWith('%')) amount *= viewportSize?.(axis) ?? NaN;
        if (!Number.isFinite(amount))
          throw new Error(`Mask ${id} requires a finite length for ${name} in its coordinate system`);
        return amount;
      };
      const x = length('x', '-10%', 0) + (units === 'objectBoundingBox' ? box[0] : 0);
      const y = length('y', '-10%', 1) + (units === 'objectBoundingBox' ? box[1] : 0);
      const width = length('width', '120%', 0);
      const height = length('height', '120%', 1);
      if (width < 0 || height < 0) throw new Error(`Mask ${id} cannot have negative width or height`);
      if (!width || !height) return '';
      const region = svgpath(`M${x} ${y}h${width}v${height}h${-width}Z`).transform(transform).toString();
      const mode = ownStyle(owner, 'mask-mode', parents)?.toLowerCase() ?? 'match-source';
      const type = mode === 'match-source' ? (ownStyle(element, 'mask-type')?.toLowerCase() ?? 'luminance') : mode;
      if (type !== 'alpha' && type !== 'luminance') throw new Error(`Unsupported mask mode: ${type}`);
      const mask: ReadMode = { kind: 'mask', root: element, type, region: '', active: new Set() };
      const contentTransform =
        contentUnits === 'objectBoundingBox'
          ? `${transform} translate(${box[0]} ${box[1]}) scale(${box[2]} ${box[3]})`
          : transform;
      // A mask's own transform, display and compositing effects do not apply to its contents.
      return inDefinition(() => {
        for (let child = element.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === child.ELEMENT_NODE)
            read(
              child as Element,
              () => contentTransform,
              shapesLayer,
              false,
              false,
              null,
              () => region,
              viewportSize,
              mask,
            );
        }
        return mask.region;
      });
    } finally {
      activeMasks.delete(element);
    }
  };
  // Apply the enclosing transforms and track the part or Names group.
  const read = (
    element: Element,
    outer: () => string | null,
    layer: string | null,
    hidden: boolean,
    instance = false,
    instanceLabel: string | null = null,
    outerClip: () => string | null = () => null,
    viewportSize?: (axis: number) => number,
    mode?: ReadMode,
  ) => {
    if (element.namespaceURI !== 'http://www.w3.org/2000/svg') return;
    const boundsRoot = mode?.kind === 'bounds' && element === mode.root;
    const isSvg = element.localName === 'svg' && !boundsRoot;
    const visiting = mode?.active ?? active;
    const parentSize = viewportSize;
    let viewport: ReturnType<typeof viewportOf> | undefined;
    const getViewport = () => (viewport ??= viewportOf(element, parentSize));
    let ownTransform: string | undefined;
    const getTransform = () =>
      (ownTransform ??= boundsRoot ? '' : transformOf(element, parentSize ?? viewportSize, viewportSize));
    // Resolve viewport geometry only for imported content. Null means a zero-sized viewport hides it.
    const transforms = (): string | null => {
      const parent = outer();
      if (parent === null) return null;
      const transform = `${parent} ${getTransform()}`;
      if (!isSvg) return transform;
      const viewport = getViewport();
      return viewport.empty ? null : `${transform} ${viewport.transform}`;
    };
    const readsPaint = !mode || mode.kind === 'mask';
    const checkFilter = () => {
      if (readsPaint && !hidden && hasEffect(element, 'filter', mode?.root) && transforms() !== null) {
        throw new Error('Unsupported filter. Remove it or convert its output to paths');
      }
    };
    if (isSvg) viewportSize = (axis) => getViewport().size(axis);
    // Display and opacity affect the whole subtree. Check visibility on each shape.
    hidden ||=
      ownStyle(element, 'display', parents)?.toLowerCase() === 'none' ||
      (readsPaint && isTransparent(ownStyle(element, 'opacity', parents)));
    if (!readsPaint && hidden) return;
    if (mode?.kind === 'clip' && element.localName !== 'use' && !SHAPE_ELEMENTS.has(element.localName)) {
      if (
        ['title', 'desc', 'metadata'].includes(element.localName) ||
        inherited(element, 'visibility').toLowerCase() !== 'visible'
      )
        return;
      throw new Error(`Convert ${element.localName} elements to paths`);
    }
    const [id, label] = [element.getAttribute('id'), instanceLabel ?? drawingLabel(element)];
    const number = (name: string) => geometryLength(element, name, viewportSize, parents);
    const ownClip = ownStyle(element, 'clip-path', parents);
    const ownMask = readsPaint ? ownStyle(element, 'mask-image', parents) : null;
    let region: string | null | undefined;
    // Resolve clips only for imported paint, so unused definitions and guides remain harmless.
    const getClip =
      ownClip || ownMask || isSvg
        ? () => {
            if (region === undefined) {
              region = outerClip();
              const viewportClip = isSvg ? getViewport().clip : null;
              if (viewportClip !== null) {
                const clip = svgpath(viewportClip).transform(`${outer()} ${getTransform()}`).toString();
                region = region === null ? clip : intersect(region, false, clip, false);
              }
              if (ownClip) {
                const transform =
                  element.localName === 'use'
                    ? `${transforms()} translate(${number('x')} ${number('y')})`
                    : transforms()!;
                const clip = readClip(ownClip, element, transform, viewportSize);
                region = region === null ? clip : intersect(region, false, clip, false);
              }
              if (ownMask) {
                const transform =
                  element.localName === 'use'
                    ? `${transforms()} translate(${number('x')} ${number('y')})`
                    : transforms()!;
                const mask = readMask(ownMask, element, transform, viewportSize);
                region = region === null ? mask : intersect(region, false, mask, false);
              }
            }
            return region;
          }
        : outerClip;
    if (!mode && element.localName === 'circle' && id === edgeId) {
      if (instance) return;
      const transform = transforms();
      if (transform === null) return;
      // Transform the reference along with the paths, keeping its centre and radius in the same coordinates.
      const points: number[][] = [];
      svgpath('M0 0L1 0L0 1')
        .transform(transform)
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
    } else if (
      ['svg', 'g', 'a'].includes(element.localName) ||
      (mode?.kind === 'bounds' && element.localName === 'clipPath')
    ) {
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
      const inner = instance || mode ? layer : (group ?? layer);
      if (inner === shapesLayer) checkFilter();
      visiting.add(element);
      try {
        for (let child = element.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === child.ELEMENT_NODE)
            read(child as Element, transforms, inner, hidden, instance, null, getClip, viewportSize, mode);
        }
      } finally {
        visiting.delete(element);
      }
    } else if (element.localName === 'use' && (layer === shapesLayer || layer === NAMES_LAYER)) {
      if (hidden && layer === shapesLayer) return;
      if (layer === shapesLayer) checkFilter();
      const useName = id ? `use ${id}` : 'use element';
      const href = (
        element.hasAttribute('href')
          ? element.getAttribute('href')
          : element.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      )?.trim();
      const targetId = href?.startsWith('#') ? href.slice(1) : '';
      const target = targetId ? drawing.getElementById(targetId) : null;
      if (!target) {
        if (mode?.kind === 'clip' && inherited(element, 'visibility').toLowerCase() !== 'visible') return;
        if (!targetId) throw new Error(`${useName} must reference an element in this file`);
        throw new Error(`${useName} references missing element ${href}`);
      }
      if (
        mode?.kind === 'clip' &&
        (target.namespaceURI !== element.namespaceURI || !SHAPE_ELEMENTS.has(target.localName))
      )
        throw new Error('A use element in a clipping path must refer directly to an SVG shape');
      const supported =
        ['path', 'rect', 'g', 'a', 'use'].includes(target.localName) ||
        (layer === shapesLayer && SHAPE_ELEMENTS.has(target.localName));
      if (!supported) {
        throw new Error(`${useName} references unsupported element ${target.localName}`);
      }
      if (target === element || visiting.has(target)) {
        throw new Error(`Circular reference from ${useName} to ${href}`);
      }
      const [x, y] = boundsRoot ? [0, 0] : [number('x'), number('y')];
      if (![x, y].every(Number.isFinite)) {
        throw new Error(`${useName} requires finite x and y coordinates`);
      }
      visiting.add(element);
      const previousParent = parents.get(target);
      parents.set(target, element);
      try {
        // Apply the source transform first, then x/y, then the use transform.
        const name = layer === NAMES_LAYER && !['g', 'a'].includes(target.localName) ? label : null;
        const translated = () => {
          const transform = transforms();
          return transform === null ? null : `${transform} translate(${x} ${y})`;
        };
        read(target, translated, layer, hidden, true, name, getClip, viewportSize, mode);
      } finally {
        if (previousParent) parents.set(target, previousParent);
        else parents.delete(target);
        visiting.delete(element);
      }
    } else if (layer === NAMES_LAYER && element.localName === 'path') {
      const transform = transforms();
      if (transform === null) return;
      if (!label) throw new Error(`Path ${id} in ${NAMES_LAYER} has no star ID or SVG title`);
      lines.set(label, svgpath(pathData(element, parents)).transform(transform).toString());
    } else if (layer === shapesLayer && SHAPE_ELEMENTS.has(element.localName)) {
      if (mode?.kind === 'bounds') {
        const transform = transforms();
        if (transform !== null)
          mode.paths.push(
            svgpath(shapePath(element, viewportSize, parents))
              .transform(transform)
              .toString(),
          );
        return;
      }
      // Filters can create paint even when fill, stroke or visibility suppress the source shape.
      checkFilter();
      if (hidden || inherited(element, 'visibility').toLowerCase() !== 'visible') return;
      if (mode?.kind === 'clip') {
        const path = shapePath(element, viewportSize, parents);
        const silhouette = unite(path, inherited(element, 'clip-rule').toLowerCase() === 'evenodd', '', false);
        const data = svgpath(silhouette).transform(transforms()!).toString();
        const clip = getClip();
        mode.region = unite(mode.region, false, clip === null ? data : intersect(data, false, clip, false), false);
        return;
      }
      let fill = paint(element, 'fill');
      let stroke = paint(element, 'stroke');
      if (
        mode?.kind === 'mask' &&
        (['marker-start', 'marker-mid', 'marker-end'] as const).some(
          (property) => inherited(element, property).toLowerCase() !== 'none',
        ) &&
        transforms() !== null
      )
        throw new Error('Convert markers in masks to paths');
      if (fill === 'none' && stroke === 'none') return;
      const transform = transforms();
      if (transform === null) return;
      const width = stroke === 'none' ? 0 : diagonalLength(inherited(element, 'stroke-width'), viewportSize);
      if (!Number.isFinite(width) || width < 0)
        throw new Error('Use a nonnegative number, absolute length or viewport percentage for stroke-width');
      if (width === 0) {
        stroke = 'none';
        if (fill === 'none') return;
      }
      if (mode?.kind === 'mask') {
        for (
          let current: Node | null = element;
          current?.nodeType === element.ELEMENT_NODE && current !== mode.root;
          current = parents.get(current) ?? current.parentNode
        ) {
          binaryOpacity(ownStyle(current as Element, 'opacity', parents));
          const blend = ownStyle(current as Element, 'mix-blend-mode', parents)?.toLowerCase();
          if (blend && blend !== 'normal') throw new Error('Blend modes are not supported in masks');
        }
        fill = paint(element, 'fill', mode.type);
        if (stroke !== 'none') stroke = paint(element, 'stroke', mode.type);
        if (stroke !== 'none' && ownStyle(element, 'vector-effect', parents))
          throw new Error('Convert non-scaling strokes in masks to paths');
      }
      if (fill === 'unsupported' || stroke === 'unsupported') {
        const property = fill === 'unsupported' ? 'fill' : 'stroke';
        const value = paintColor(element, property);
        if (/^url\s*\(/i.test(value)) throw new Error('Use solid fills and strokes in place of gradients or patterns');
        throw new Error(`Unsupported SVG ${property} paint: ${value}`);
      }
      const clip = getClip();
      const clipped = (data: string) => (clip === null ? data : intersect(data, false, clip, false));
      const shape = shapePath(element, viewportSize, parents);
      const data = svgpath(shape).transform(transform).toString();
      const maskPaint = (data: string, kind: 'black' | 'material') => {
        if (mode?.kind === 'mask')
          mode.region =
            kind === 'black' ? subtract(mode.region, false, data, false) : unite(mode.region, false, data, false);
      };
      const paintOrder = inherited(element, 'paint-order').toLowerCase();
      const order = paintOrder === 'normal' ? [] : paintOrder.split(/\s+/);
      // Unlisted operations follow the specified ones in the default SVG painting order.
      for (const property of new Set([...order, 'fill', 'stroke'])) {
        if (property === 'fill' && fill !== 'none') {
          const filled = clipped(unite(data, inherited(element, 'fill-rule') === 'evenodd', '', false));
          if (mode) maskPaint(filled, fill);
          else if (fill === 'black') engravedAreas.push({ data: filled, shapesBefore: shapes.length });
          else shapes.push(filled);
        }
        if (property === 'stroke' && stroke !== 'none') {
          const [cap, join] = [inherited(element, 'stroke-linecap'), inherited(element, 'stroke-linejoin')];
          if (cap !== 'butt' || join !== 'miter')
            throw new Error(`Unsupported stroke of ${id} (linecap ${cap}, linejoin ${join})`);
          const stroked = dashed(element, shape, viewportSize);
          if (stroke === 'black' && !mode) {
            const line = stroked === shape ? data : svgpath(stroked).transform(transform).toString();
            engravedLines.push({
              data: clip === null ? line : linesIn(line, clip, true, false, true),
              shapesBefore: shapes.length,
            });
          } else {
            const limit = Number(inherited(element, 'stroke-miterlimit'));
            if (mode && (!Number.isFinite(limit) || limit < 1))
              throw new Error('Mask strokes require a finite miter limit of at least one');
            // Outline the stroke before transforming it, so stretching or skewing affects its width too.
            const outline = svgpath(strokeOutline(stroked, width, limit))
              .transform(transform)
              .toString();
            const filled = clipped(unite(outline, false, '', false));
            if (mode) maskPaint(filled, stroke);
            else shapes.push(filled);
          }
        }
      }
    } else if (
      layer === shapesLayer &&
      ['text', 'tspan', 'textPath', 'image', 'foreignObject', 'switch'].includes(element.localName)
    ) {
      if (
        !hidden &&
        (mode?.kind === 'bounds' || hasVisibleContent(element, false, mode?.root)) &&
        transforms() !== null
      ) {
        checkFilter();
        throw new Error(`Convert ${element.localName} content to paths`);
      }
    }
  };
  read(drawing.documentElement, () => '', null, false);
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
  const { minX, minY, maxX, maxY } = new SVGPathData(outline).getBounds();
  const extent = { x: Math.max(-minX, maxX), y: Math.max(-minY, maxY) };
  return { outline, engravedAreas, engravedLines, extent };
}
