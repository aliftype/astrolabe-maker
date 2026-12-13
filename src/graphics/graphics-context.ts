import type { PaperSize } from '../astrolabe.ts';
import { type FontFaceSet, type FontFamily, fontFor } from './font.ts';
import { MITER_LIMIT, MM, escapeXml, fmt, pageFrame } from './svg-page.ts';
import { type Direction, type Glyph, type GlyphRun, type ShapedText, shapeText } from './text-layout.ts';

export { MM, PAGE_HEIGHT, PAGE_WIDTH, PAPER_SIZES, fmt, pageFrame, paperDimensions } from './svg-page.ts';

export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

interface Point {
  x: number;
  y: number;
}

type Segment =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'Q'; x1: number; y1: number; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Z' };

export interface TextMetrics {
  width: number;
  actualBoundingBoxLeft: number;
  actualBoundingBoxRight: number;
  actualBoundingBoxAscent: number;
  actualBoundingBoxDescent: number;
}

type Item = { paperOnly?: boolean } & (
  | {
      kind: 'stroke';
      path: Segment[];
      color: string;
      lineWidth: number;
      lineJoin: CanvasLineJoin;
      miterLimit: number;
      dash: number[];
      dashOffset: number;
      ariaLabel?: string;
      clip: number | null;
      className: string | null;
    }
  | {
      kind: 'area' | 'part';
      path: Segment[];
      color: string;
      evenOdd: boolean;
      ariaLabel?: string;
      clip: number | null;
      className: string | null;
    }
  | {
      kind: 'text';
      text: string;
      /** Text outlines in local coordinates. */
      outlines: string;
      matrix: Matrix;
      color: string;
      clip: number | null;
      className: string | null;
    }
);

interface ClipPath {
  parent: number | null;
  path: Segment[];
  evenOdd: boolean;
}

/** Drawing operations sent to the laser export worker in painting order. */
export interface LaserPage {
  paperSize: PaperSize;
  pageScale?: number;
  name?: string;
  labels?: { name: string; x: number; y: number }[];
  clips: { parent: number | null; data: string; evenOdd: boolean }[];
  paths: ({
    data: string;
    clip: number | null;
  } & (
    | { kind: 'line'; width: number; dash: number[]; dashOffset: number }
    | { kind: 'part' | 'area'; evenOdd: boolean; matrix?: Matrix }
  ))[];
}

interface GraphicsState {
  ctm: Matrix;
  strokeStyle: string;
  fillStyle: string;
  lineWidth: number;
  lineJoin: CanvasLineJoin;
  miterLimit: number;
  dash: number[];
  dashOffset: number;
  font: string;
  fontSize: number;
  family: string;
  faces?: FontFamily;
  direction: Direction;
  lang: string;
  textAlign: CanvasTextAlign;
  clip: number | null;
  /** CSS class of the enclosing SVG group, or null. */
  className: string | null;
}

export const BRASS_FILL = '#dfc88d';

interface SvgColors {
  partFill?: string;
  currentColor?: string;
}

/** Maximum arc angle per cubic Bézier. The error stays within five millionths of the radius. */
const ARC_PIECE = Math.PI / 4;

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    n[0] * m[0] + n[1] * m[2],
    n[0] * m[1] + n[1] * m[3],
    n[2] * m[0] + n[3] * m[2],
    n[2] * m[1] + n[3] * m[3],
    n[4] * m[0] + n[5] * m[2] + m[4],
    n[4] * m[1] + n[5] * m[3] + m[5],
  ];
}

export function svgPage<Args extends unknown[]>(draw: (...args: Args) => GraphicsContext) {
  return (...args: Args) => draw(...args).toSVG();
}

/** Control points precede the endpoint. */
function segmentOf(type: string, [a, b, c]: Point[]): Segment {
  if (type === 'M' || type === 'L') return { type, x: a.x, y: a.y };
  if (type === 'Q') return { type, x1: a.x, y1: a.y, x: b.x, y: b.y };
  return { type: 'C', x1: a.x, y1: a.y, x2: b.x, y2: b.y, x: c.x, y: c.y };
}

/**
 * A drawing context that records Canvas 2D drawing operations and writes them as SVG.
 */
export class GraphicsContext {
  private state: GraphicsState = {
    ctm: [1, 0, 0, 1, 0, 0],
    strokeStyle: '#000000',
    fillStyle: '#000000',
    lineWidth: 1,
    lineJoin: 'miter',
    miterLimit: MITER_LIMIT,
    dash: [],
    dashOffset: 0,
    font: '10px serif',
    fontSize: 10,
    family: 'serif',
    direction: 'inherit',
    lang: 'inherit',
    textAlign: 'start',
    clip: null,
    className: null,
  };
  private stack: GraphicsState[] = [];
  private items: Item[] = [];
  private partStarts = new Map<number, { name: string; x: number; y: number }>();
  private clipPaths: ClipPath[] = [];
  private path: Segment[] = [];
  private point: Point | null = null;
  private subpathStart: Point | null = null;

  /** Font families available to ctx.font. */
  private fonts: FontFaceSet;

  /** Paper size for this page. */
  private paperSize: PaperSize;
  private pageScale: number;
  /** Use brass for white part fills. */
  fillsShapes: boolean;
  /** Pin hole radius. */
  pinHoleRadius: number;

  /** Text defaults to the inscription language unless the caller specifies another language. */
  constructor(
    fonts: FontFaceSet,
    page: {
      paperSize: PaperSize;
      pageScale?: number;
      fillsShapes?: boolean;
      inscriptionLanguage?: string;
      pinHoleRadius?: number;
    } = {
      paperSize: 'letter',
    },
  ) {
    this.fonts = fonts;
    this.paperSize = page.paperSize;
    this.pageScale = page.pageScale ?? 1;
    this.fillsShapes = page.fillsShapes ?? false;
    this.pinHoleRadius = page.pinHoleRadius ?? 3 * MM;
    this.state.lang = page.inscriptionLanguage ?? 'en';
  }

  private transform(x: number, y: number): Point {
    const m = this.state.ctm;
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  private get scaleFactor(): number {
    const m = this.state.ctm;
    return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  }

  private currentPoint(): Point {
    if (!this.point) {
      throw new Error('No current point');
    }
    return this.point;
  }

  private moveToDevice(p: Point): void {
    const path = this.path;
    if (path.length && path[path.length - 1].type === 'M') {
      path.pop();
    }
    path.push({ type: 'M', x: p.x, y: p.y });
    this.point = p;
    this.subpathStart = p;
  }

  private lineToDevice(p: Point): void {
    this.currentPoint();
    this.path.push({ type: 'L', x: p.x, y: p.y });
    this.point = p;
  }

  beginPath(): void {
    this.path = [];
    this.point = null;
    this.subpathStart = null;
  }

  moveTo(x: number, y: number): void {
    this.moveToDevice(this.transform(x, y));
  }

  lineTo(x: number, y: number): void {
    this.lineToDevice(this.transform(x, y));
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    this.currentPoint();
    const control = this.transform(cpx, cpy);
    this.point = this.transform(x, y);
    this.path.push({ type: 'Q', x1: control.x, y1: control.y, x: this.point.x, y: this.point.y });
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {
    this.currentPoint();
    const [control1, control2] = [this.transform(cp1x, cp1y), this.transform(cp2x, cp2y)];
    this.point = this.transform(x, y);
    this.path.push({
      type: 'C',
      x1: control1.x,
      y1: control1.y,
      x2: control2.x,
      y2: control2.y,
      x: this.point.x,
      y: this.point.y,
    });
  }

  arc(x: number, y: number, r: number, startAngle: number, endAngle: number, counterclockwise = false): void {
    const turn = 2 * Math.PI;
    const span = counterclockwise ? startAngle - endAngle : endAngle - startAngle;
    const sweep = (span >= turn ? turn : ((span % turn) + turn) % turn) * (counterclockwise ? -1 : 1);
    const start = this.transform(x + r * Math.cos(startAngle), y + r * Math.sin(startAngle));
    if (this.point) {
      this.lineToDevice(start);
    } else {
      this.moveToDevice(start);
    }
    const count = Math.ceil(Math.abs(sweep) / ARC_PIECE - 1e-9);
    const step = sweep / count;
    // Distance from each endpoint to its control point along the tangent.
    const handle = (4 / 3) * Math.tan(step / 4) * r;
    for (let i = 1; i <= count; i++) {
      const from = startAngle + (i - 1) * step;
      // A full turn returns to the exact starting point.
      const to = i < count ? startAngle + i * step : Math.abs(sweep) === turn ? startAngle : endAngle;
      const [x0, y0] = [x + r * Math.cos(from), y + r * Math.sin(from)];
      const [x1, y1] = [x + r * Math.cos(to), y + r * Math.sin(to)];
      const [cp1x, cp1y] = [x0 - handle * Math.sin(from), y0 + handle * Math.cos(from)];
      this.bezierCurveTo(cp1x, cp1y, x1 + handle * Math.sin(to), y1 - handle * Math.cos(to), x1, y1);
    }
  }

  closePath(): void {
    if (this.subpathStart) {
      this.path.push({ type: 'Z' });
      this.point = this.subpathStart;
    }
  }

  /** Strokes the current path, optionally labelling the text it represents. */
  stroke(ariaLabel?: string): void {
    this.addLine([...this.path], this.state.strokeStyle, ariaLabel);
  }

  /** Adds a coloured line using the current line settings and an optional text label. */
  private addLine(path: Segment[], color: string, ariaLabel?: string): void {
    const s = this.scaleFactor;
    this.items.push({
      kind: 'stroke',
      path,
      color,
      lineWidth: this.state.lineWidth * s,
      lineJoin: this.state.lineJoin,
      miterLimit: this.state.miterLimit,
      dash: this.state.dash.map((v) => v * s),
      dashOffset: this.state.dashOffset * s,
      ariaLabel,
      clip: this.state.clip,
      className: this.state.className,
    });
  }

  /** Fill the path and optionally label the text it represents. */
  fill(fillRule: 'nonzero' | 'evenodd' = 'nonzero', ariaLabel?: string): void {
    this.addFill('area', fillRule, ariaLabel);
  }

  /** Fills material that forms a part and covers earlier engravings. */
  fillPart(fillRule: 'nonzero' | 'evenodd' = 'nonzero'): void {
    this.addFill('part', fillRule);
  }

  private addFill(kind: 'area' | 'part', fillRule: 'nonzero' | 'evenodd', ariaLabel?: string): void {
    this.items.push({
      kind,
      path: [...this.path],
      color:
        kind === 'part' && this.fillsShapes && this.state.fillStyle === '#ffffff' ? BRASS_FILL : this.state.fillStyle,
      evenOdd: fillRule === 'evenodd',
      ariaLabel,
      clip: this.state.clip,
      className: this.state.className,
    });
  }

  /** Draws print guides that the laser should skip. */
  onPaper(draw: () => void): void {
    const start = this.items.length;
    draw();
    for (let i = start; i < this.items.length; i++) this.items[i].paperOnly = true;
  }

  /** Starts a part on a shared page. The point identifies its bounding box in a laser export. */
  beginPart(name: string, x = 0, y = 0): void {
    this.partStarts.set(this.items.length, { name, ...this.transform(x, y) });
  }

  /** With 'evenodd', a path of two nested circles clips to the ring between them */
  clip(fillRule: 'nonzero' | 'evenodd' = 'nonzero'): void {
    this.clipPaths.push({ parent: this.state.clip, path: [...this.path], evenOdd: fillRule === 'evenodd' });
    this.state.clip = this.clipPaths.length - 1;
  }

  save(): void {
    this.stack.push({ ...this.state });
  }

  restore(): void {
    const state = this.stack.pop();
    if (state) {
      this.state = state;
    }
  }

  translate(tx: number, ty: number): void {
    this.state.ctm = multiply(this.state.ctm, [1, 0, 0, 1, tx, ty]);
  }

  rotate(angle: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.state.ctm = multiply(this.state.ctm, [c, s, -s, c, 0, 0]);
  }

  scale(sx: number, sy: number): void {
    this.state.ctm = multiply(this.state.ctm, [sx, 0, 0, sy, 0, 0]);
  }

  get strokeStyle(): string {
    return this.state.strokeStyle;
  }

  set strokeStyle(style: string) {
    this.state.strokeStyle = style;
  }

  get fillStyle(): string {
    return this.state.fillStyle;
  }

  set fillStyle(style: string) {
    this.state.fillStyle = style;
  }

  get lineWidth(): number {
    return this.state.lineWidth;
  }

  set lineWidth(width: number) {
    if (width > 0 && Number.isFinite(width)) this.state.lineWidth = width;
  }

  get lineJoin(): CanvasLineJoin {
    return this.state.lineJoin;
  }

  set lineJoin(join: CanvasLineJoin) {
    this.state.lineJoin = join;
  }

  get miterLimit(): number {
    return this.state.miterLimit;
  }

  set miterLimit(limit: number) {
    if (limit > 0 && Number.isFinite(limit)) this.state.miterLimit = limit;
  }

  setLineDash(segments: number[]): void {
    if (segments.some((v) => v < 0 || !Number.isFinite(v))) return;
    this.state.dash = segments.length % 2 ? [...segments, ...segments] : [...segments];
  }

  getLineDash(): number[] {
    return [...this.state.dash];
  }

  get lineDashOffset(): number {
    return this.state.dashOffset;
  }

  set lineDashOffset(offset: number) {
    if (Number.isFinite(offset)) this.state.dashOffset = offset;
  }

  get font(): string {
    return this.state.font;
  }

  /** Font size in px, followed by the family of a face in the font set. */
  set font(value: string) {
    const match = /^(\d*\.?\d+(?:e[-+]?\d+)?)px (.+)$/.exec(value);
    const faces = match && fontFor(this.fonts, match[2], this.state.lang);
    if (!faces) throw new Error(`Unknown font ${value}`);
    this.state.font = value;
    this.state.fontSize = Number(match[1]);
    this.state.family = match[2];
    this.state.faces = faces;
  }

  /** Save and restore the font variation with the other drawing settings. */
  setFont(faces: FontFamily, size: number): void {
    this.state.font = `${size}px ${faces.primary.family}`;
    this.state.fontSize = size;
    this.state.family = faces.primary.family;
    this.state.faces = faces;
  }

  get textAlign(): CanvasTextAlign {
    return this.state.textAlign;
  }

  set textAlign(value: CanvasTextAlign) {
    this.state.textAlign = value;
  }

  get direction(): Direction {
    return this.state.direction;
  }

  set direction(value: Direction) {
    this.state.direction = value;
  }

  /** Text language, such as 'ar', also determines the font. */
  get lang(): string {
    return this.state.lang;
  }

  set lang(value: string) {
    if (value !== this.state.lang) this.state.faces = undefined;
    this.state.lang = value;
  }

  get className(): string | null {
    return this.state.className;
  }

  set className(value: string | null) {
    this.state.className = value;
  }

  /** Current font size in pixels. */
  get fontSize(): number {
    return this.state.fontSize;
  }

  /** Resolve the family again when the language changes. */
  currentFont(): FontFamily {
    return (this.state.faces ??= fontFor(this.fonts, this.state.family, this.state.lang)!);
  }

  shapeText(text: string): ShapedText {
    return shapeText(this.currentFont(), text, this.fontSize, this.state, this.textAlign);
  }

  measureText(text: string): TextMetrics {
    const shaped = this.shapeText(text);
    const box = shaped.actualBoundingBox();
    return {
      width: shaped.width,
      actualBoundingBoxLeft: -box.left,
      actualBoundingBoxRight: box.right,
      actualBoundingBoxAscent: -box.top,
      actualBoundingBoxDescent: box.bottom,
    };
  }

  fillText(text: string, x: number, y: number): void {
    this.fillGlyphs(text, this.shapeText(text).glyphs(), x, y);
  }

  /** Draw a run or cluster at its position in the original text. */
  fillGlyphRun(run: GlyphRun, x: number, y: number): void {
    this.fillGlyphs(run.text, run.glyphs(), x, y);
  }

  /** Stroke single-line glyphs in the text colour and fill the other glyphs. */
  private fillGlyphs(text: string, glyphs: Glyph[], x: number, y: number): void {
    // Glyphs use y up and pages use y down.
    const lines = glyphs
      .filter((glyph) => glyph.isSingleLine)
      .flatMap((glyph) =>
        glyph.outline.map(({ type, values }) => {
          const points: Point[] = [];
          for (let i = 0; i < values.length; i += 2) {
            points.push(this.transform(x + glyph.x + glyph.dx + values[i], y - glyph.dy - values[i + 1]));
          }
          return segmentOf(type, points);
        }),
      );
    if (lines.length) this.addLine(lines, this.state.fillStyle, text);
    // Glyphs use y up and SVG uses y down.
    const outlines = glyphs
      .filter((glyph) => !glyph.isSingleLine)
      .flatMap((glyph) =>
        glyph.outline.map(({ type, values }) => {
          const point = values.map((value, i) => fmt(i % 2 ? -glyph.dy - value : glyph.x + glyph.dx + value));
          return type + point.join(' ');
        }),
      )
      .join('');
    if (!outlines) return;
    const p = this.transform(x, y);
    const m = this.state.ctm;
    this.items.push({
      kind: 'text',
      text,
      outlines,
      matrix: [m[0], m[1], m[2], m[3], p.x, p.y],
      color: this.state.fillStyle,
      clip: this.state.clip,
      className: this.state.className,
    });
  }

  private pathData(path: Segment[]): string {
    const d: string[] = [];
    for (const segment of path) {
      if (segment.type === 'M' || segment.type === 'L') {
        d.push(`${segment.type}${fmt(segment.x)} ${fmt(segment.y)}`);
      } else if (segment.type === 'Q') {
        d.push(`Q${[segment.x1, segment.y1, segment.x, segment.y].map(fmt).join(' ')}`);
      } else if (segment.type === 'C') {
        d.push(`C${[segment.x1, segment.y1, segment.x2, segment.y2, segment.x, segment.y].map(fmt).join(' ')}`);
      } else {
        d.push('Z');
      }
    }
    return d.join('');
  }

  private itemElement(item: Item, colors: SvgColors): string {
    const color = item.color === 'currentColor' ? (colors.currentColor ?? '#000000') : item.color;
    if (item.kind === 'stroke') {
      const dash = item.dash.length
        ? ` stroke-dasharray="${item.dash.map(fmt).join(' ')}"` +
          (item.dashOffset ? ` stroke-dashoffset="${fmt(item.dashOffset)}"` : '')
        : '';
      const join =
        (item.lineJoin === 'miter' ? '' : ` stroke-linejoin="${item.lineJoin}"`) +
        (item.miterLimit === MITER_LIMIT ? '' : ` stroke-miterlimit="${fmt(item.miterLimit)}"`);
      const label = item.ariaLabel === undefined ? '' : `aria-label="${escapeXml(item.ariaLabel)}" `;
      return `<path ${label}d="${this.pathData(item.path)}" stroke="${color}" stroke-width="${fmt(item.lineWidth)}"${join}${dash}/>`;
    }
    if (item.kind !== 'text') {
      const rule = item.evenOdd ? ' fill-rule="evenodd"' : '';
      const label = item.ariaLabel === undefined ? '' : `aria-label="${escapeXml(item.ariaLabel)}" `;
      const fill = item.kind === 'part' ? (colors.partFill ?? color) : color;
      return `<path ${label}d="${this.pathData(item.path)}" fill="${fill}"${rule}/>`;
    }
    const matrix = item.matrix.map(fmt).join(' ');
    return `<path aria-label="${escapeXml(item.text)}" transform="matrix(${matrix})" d="${item.outlines}" fill="${color}"/>`;
  }

  toLaserPage({ partsOnly = false, name }: { partsOnly?: boolean; name?: string } = {}): LaserPage {
    const paths: LaserPage['paths'] = [];
    for (const item of this.items) {
      if (item.paperOnly || (partsOnly && item.kind !== 'part')) continue;
      const { clip } = item;
      if (item.kind === 'stroke') {
        paths.push({
          kind: 'line',
          clip,
          data: this.pathData(item.path),
          width: item.lineWidth,
          dash: item.dash,
          dashOffset: item.dashOffset,
        });
      } else if (item.kind === 'text') {
        paths.push({ kind: 'area', clip, data: item.outlines, evenOdd: false, matrix: item.matrix });
      } else {
        paths.push({
          kind: item.kind,
          clip,
          data: this.pathData(item.path),
          evenOdd: item.evenOdd,
        });
      }
    }
    const clips = this.clipPaths.map(({ parent, path, evenOdd }) => ({ parent, data: this.pathData(path), evenOdd }));
    return {
      paperSize: this.paperSize,
      pageScale: this.pageScale,
      paths,
      clips,
      name,
      labels: [...this.partStarts.values()],
    };
  }

  toSVG(pageName?: string, colors: SvgColors = {}): string {
    const used = new Set<number>();
    for (const item of this.items) {
      for (let clip = item.clip; clip !== null && !used.has(clip); clip = this.clipPaths[clip].parent) {
        used.add(clip);
      }
    }
    const defs = [...used]
      .sort((a, b) => a - b)
      .map((id) => {
        const clip = this.clipPaths[id];
        const parent = clip.parent === null ? '' : ` clip-path="url(#clip${clip.parent})"`;
        const rule = clip.evenOdd ? ' clip-rule="evenodd"' : '';
        return `<clipPath id="clip${id}"${parent}><path d="${this.pathData(clip.path)}"${rule}/></clipPath>`;
      });

    const frame = pageFrame(this.paperSize, this.pageScale);
    // Each part has its own group on the page. Items with a shared clip or class form groups within it.
    const body: string[] = [];
    let group: { clip: number | null; className: string | null } = { clip: null, className: null };
    const isGrouped = ({ clip, className }: typeof group) => clip !== null || className !== null;
    let name = pageName;
    let openPart: string | undefined;
    for (const [i, item] of this.items.entries()) {
      if (pageName) name = this.partStarts.get(i)?.name ?? name;
      const part = item.className === 'registration-marks' ? undefined : name;
      const startsGroup = i === 0 || part !== openPart;
      if (startsGroup || item.clip !== group.clip || item.className !== group.className) {
        if (isGrouped(group)) body.push('</g>');
        if (startsGroup) {
          if (i > 0) body.push('</g>');
          body.push(frame.group(part));
          openPart = part;
        }
        const className = item.className === null ? '' : ` class="${item.className}"`;
        const clipPath = item.clip === null ? '' : ` clip-path="url(#clip${item.clip})"`;
        if (isGrouped(item)) body.push(`<g${className}${clipPath}>`);
        group = item;
      }
      body.push(this.itemElement(item, colors));
    }
    if (isGrouped(group)) body.push('</g>');
    if (!body.length) body.push(frame.group());

    const lines = [frame.svg];
    if (defs.length) lines.push(`<defs>${defs.join('')}</defs>`);
    lines.push(...body, '</g>', '</svg>');
    return lines.join('\n') + '\n';
  }
}
