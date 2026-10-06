import type { Cluster, Font } from './Font.ts';

export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

interface Point {
  x: number;
  y: number;
}

type Segment =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'A'; cx: number; cy: number; r: number; start: number; sweep: number; x: number; y: number }
  | { type: 'Z' };

type Anchor = 'start' | 'middle' | 'end';

type TextAlign = 'start' | 'end' | 'left' | 'right' | 'center';

const ANCHORS: Record<TextAlign, Anchor> = { start: 'start', left: 'start', center: 'middle', end: 'end', right: 'end' };

export interface TextMetrics {
  width: number;
  actualBoundingBoxLeft: number;
  actualBoundingBoxRight: number;
  actualBoundingBoxAscent: number;
  actualBoundingBoxDescent: number;
}

type Item =
  | { kind: 'stroke'; path: Segment[]; color: string; lineWidth: number; dash: number[]; dashOffset: number; clip: number | null }
  | { kind: 'fill'; path: Segment[]; color: string; clip: number | null }
  | { kind: 'text'; text: string; size: number; symbols: boolean; matrix: Matrix; anchor: Anchor; color: string; clip: number | null };

interface ClipPath {
  parent: number | null;
  path: Segment[];
  evenOdd: boolean;
}

interface GraphicsState {
  ctm: Matrix;
  strokeStyle: string;
  fillStyle: string;
  lineWidth: number;
  dash: number[];
  dashOffset: number;
  font: string;
  fontSize: number;
  symbols: boolean;
  textAlign: TextAlign;
  clip: number | null;
  path: Segment[];
  currentPoint: Point | null;
  subpathStart: Point | null;
}

export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
const FONT_FAMILY = "'Nimbus Roman', 'Nimbus Roman No9 L', 'TeX Gyre Termes', 'Times New Roman', Times, serif";
const SYMBOLS_FAMILY = "'Noto Sans Symbols', 'Segoe UI Symbol', 'Apple Symbols', sans-serif";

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

function fmt(value: number): string {
  const s = Number(value.toFixed(3)).toString();
  return s === '-0' ? '0' : s;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * A drawing context that follows the PostScript imaging model, recording
 * what is painted so it can be written out as SVG.
 */
export class GraphicsContext {
  private state: GraphicsState = {
    ctm: [1, 0, 0, 1, 0, 0],
    strokeStyle: '#000000',
    fillStyle: '#000000',
    lineWidth: 1,
    dash: [],
    dashOffset: 0,
    font: '10px serif',
    fontSize: 10,
    symbols: false,
    textAlign: 'start',
    clip: null,
    path: [],
    currentPoint: null,
    subpathStart: null,
  };
  private stack: GraphicsState[] = [];
  private items: Item[] = [];
  private clipPaths: ClipPath[] = [];

  private textFont: Font;

  constructor(font: Font) {
    this.textFont = font;
  }

  private transform(x: number, y: number): Point {
    const m = this.state.ctm;
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  private transformDistance(dx: number, dy: number): Point {
    const m = this.state.ctm;
    return { x: m[0] * dx + m[2] * dy, y: m[1] * dx + m[3] * dy };
  }

  private get scaleFactor(): number {
    const m = this.state.ctm;
    return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  }

  private currentPoint(): Point {
    if (!this.state.currentPoint) {
      throw new Error('No current point');
    }
    return this.state.currentPoint;
  }

  private moveToDevice(p: Point): void {
    const path = this.state.path;
    if (path.length && path[path.length - 1].type === 'M') {
      path.pop();
    }
    path.push({ type: 'M', x: p.x, y: p.y });
    this.state.currentPoint = p;
    this.state.subpathStart = p;
  }

  private lineToDevice(p: Point): void {
    this.currentPoint();
    this.state.path.push({ type: 'L', x: p.x, y: p.y });
    this.state.currentPoint = p;
  }

  beginPath(): void {
    this.state.path = [];
    this.state.currentPoint = null;
    this.state.subpathStart = null;
  }

  moveTo(x: number, y: number): void {
    this.moveToDevice(this.transform(x, y));
  }

  rMoveTo(dx: number, dy: number): void {
    const cp = this.currentPoint();
    const d = this.transformDistance(dx, dy);
    this.moveToDevice({ x: cp.x + d.x, y: cp.y + d.y });
  }

  lineTo(x: number, y: number): void {
    this.lineToDevice(this.transform(x, y));
  }

  rLineTo(dx: number, dy: number): void {
    const cp = this.currentPoint();
    const d = this.transformDistance(dx, dy);
    this.lineToDevice({ x: cp.x + d.x, y: cp.y + d.y });
  }

  // As in Canvas, angles are in radians. Arcs follow increasing angles, or decreasing angles when counterclockwise.
  // Sweeps of one turn or more draw a full circle.
  arc(x: number, y: number, r: number, startAngle: number, endAngle: number, counterclockwise = false): void {
    const m = this.state.ctm;
    if (Math.abs(m[0] - m[3]) > 1e-9 || Math.abs(m[1] + m[2]) > 1e-9) {
      throw new Error('arc needs a transformation without shearing, reflection or uneven scaling');
    }
    const turn = 2 * Math.PI;
    const span = counterclockwise ? startAngle - endAngle : endAngle - startAngle;
    const sweep = (span >= turn ? turn : ((span % turn) + turn) % turn) * (counterclockwise ? -1 : 1);
    const endAngleOnCircle = Math.abs(sweep) === turn ? startAngle : endAngle;
    const start = this.transform(x + r * Math.cos(startAngle), y + r * Math.sin(startAngle));
    const end = this.transform(x + r * Math.cos(endAngleOnCircle), y + r * Math.sin(endAngleOnCircle));
    if (this.state.currentPoint) {
      this.lineToDevice(start);
    } else {
      this.moveToDevice(start);
    }
    const center = this.transform(x, y);
    const rotation = Math.atan2(m[1], m[0]);
    this.state.path.push({
      type: 'A',
      cx: center.x,
      cy: center.y,
      r: r * this.scaleFactor,
      start: startAngle + rotation,
      sweep,
      x: end.x,
      y: end.y,
    });
    this.state.currentPoint = end;
  }

  closePath(): void {
    if (this.state.subpathStart) {
      this.state.path.push({ type: 'Z' });
      this.state.currentPoint = this.state.subpathStart;
    }
  }

  // Painting preserves the current path until beginPath(), as in Canvas.
  stroke(): void {
    const s = this.scaleFactor;
    this.items.push({
      kind: 'stroke',
      path: [...this.state.path],
      color: this.state.strokeStyle,
      lineWidth: this.state.lineWidth * s,
      dash: this.state.dash.map((v) => v * s),
      dashOffset: this.state.dashOffset * s,
      clip: this.state.clip,
    });
  }

  fill(): void {
    this.items.push({ kind: 'fill', path: [...this.state.path], color: this.state.fillStyle, clip: this.state.clip });
  }

  // With 'evenodd', a path of two nested circles clips to the ring between them
  clip(fillRule: 'nonzero' | 'evenodd' = 'nonzero'): void {
    this.clipPaths.push({ parent: this.state.clip, path: [...this.state.path], evenOdd: fillRule === 'evenodd' });
    this.state.clip = this.clipPaths.length - 1;
  }

  save(): void {
    this.stack.push({ ...this.state, path: [...this.state.path] });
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

  // As in Canvas, widths that are not positive and finite are ignored
  set lineWidth(width: number) {
    if (width > 0 && Number.isFinite(width)) this.state.lineWidth = width;
  }

  // As in Canvas, lists with negative or infinite values are ignored, and lists of an odd length are repeated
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

  // Font sizes are in px. 'serif' selects the text font and 'Noto Sans Symbols' selects the symbols font.
  set font(value: string) {
    const match = /^(\d*\.?\d+(?:e[-+]?\d+)?)px (serif|Noto Sans Symbols)$/.exec(value);
    if (!match) throw new Error(`Unknown font ${value}`);
    this.state.font = value;
    this.state.fontSize = Number(match[1]);
    this.state.symbols = match[2] === 'Noto Sans Symbols';
  }

  get textAlign(): TextAlign {
    return this.state.textAlign;
  }

  set textAlign(value: TextAlign) {
    this.state.textAlign = value;
  }

  private currentFont(): Font {
    if (!this.state.symbols) return this.textFont;
    if (!this.textFont.symbols) throw new Error('No symbols font');
    return this.textFont.symbols;
  }

  shape(text: string): Cluster[] {
    return this.currentFont().shape(text, this.state.fontSize);
  }

  // As in Canvas, measure the bounding box from the text's alignment point. Left and descent are positive to the
  // left and downward, respectively.
  measureText(text: string): TextMetrics {
    const font = this.currentFont();
    const width = font.stringWidth(text, this.state.fontSize);
    const ink = font.inkBox(text, this.state.fontSize);
    const anchor = ANCHORS[this.state.textAlign];
    const origin = anchor === 'start' ? 0 : anchor === 'middle' ? width / 2 : width;
    return {
      width,
      actualBoundingBoxLeft: origin - ink.left,
      actualBoundingBoxRight: ink.right - origin,
      actualBoundingBoxAscent: ink.top,
      actualBoundingBoxDescent: -ink.bottom,
    };
  }

  fillText(text: string, x: number, y: number): void {
    const p = this.transform(x, y);
    const m = this.state.ctm;
    this.items.push({
      kind: 'text',
      text,
      size: this.state.fontSize,
      symbols: this.state.symbols,
      matrix: [m[0], m[1], m[2], m[3], p.x, p.y],
      anchor: ANCHORS[this.state.textAlign],
      color: this.state.fillStyle,
      clip: this.state.clip,
    });
  }

  private pathData(path: Segment[]): string {
    const y = (v: number) => fmt(PAGE_HEIGHT - v);
    const d: string[] = [];
    for (const segment of path) {
      if (segment.type === 'M' || segment.type === 'L') {
        d.push(`${segment.type}${fmt(segment.x)} ${y(segment.y)}`);
      } else if (segment.type === 'Z') {
        d.push('Z');
      } else {
        const sweep = Math.abs(segment.sweep);
        // the page's y is flipped, so increasing angles go the negative way in SVG
        const direction = segment.sweep < 0 ? 1 : 0;
        const r = fmt(Math.abs(segment.r));
        if (sweep >= 2 * Math.PI - 1e-11) {
          const mid = segment.start + Math.sign(segment.sweep) * Math.PI;
          const mx = segment.cx + segment.r * Math.cos(mid);
          const my = segment.cy + segment.r * Math.sin(mid);
          d.push(`A${r} ${r} 0 0 ${direction} ${fmt(mx)} ${y(my)}`);
          d.push(`A${r} ${r} 0 0 ${direction} ${fmt(segment.x)} ${y(segment.y)}`);
        } else if (sweep > 0) {
          d.push(`A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} ${direction} ${fmt(segment.x)} ${y(segment.y)}`);
        }
      }
    }
    return d.join('');
  }

  private itemElement(item: Item): string {
    if (item.kind === 'stroke') {
      const dash = item.dash.length
        ? ` stroke-dasharray="${item.dash.map(fmt).join(' ')}"` + (item.dashOffset ? ` stroke-dashoffset="${fmt(item.dashOffset)}"` : '')
        : '';
      return `<path d="${this.pathData(item.path)}" stroke="${item.color}" stroke-width="${fmt(item.lineWidth)}"${dash}/>`;
    }
    if (item.kind === 'fill') {
      return `<path d="${this.pathData(item.path)}" fill="${item.color}"/>`;
    }
    // Text space is y-down in SVG and y-up in PostScript, and the page is flipped too.
    const [a, b, c, d, e, f] = item.matrix;
    const matrix = [a, -b, -c, d, e, PAGE_HEIGHT - f].map(fmt).join(' ');
    const anchor = item.anchor === 'start' ? '' : ` text-anchor="${item.anchor}"`;
    const family = item.symbols ? ` font-family="${SYMBOLS_FAMILY}"` : '';
    return `<text transform="matrix(${matrix})"${family} font-size="${fmt(item.size)}"${anchor} fill="${item.color}">${escapeXml(item.text)}</text>`;
  }

  toSVG(): string {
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

    const body: string[] = [];
    let group: number | null = null;
    for (const item of this.items) {
      if (item.clip !== group) {
        if (group !== null) body.push('</g>');
        if (item.clip !== null) body.push(`<g clip-path="url(#clip${item.clip})">`);
        group = item.clip;
      }
      body.push(this.itemElement(item));
    }
    if (group !== null) body.push('</g>');

    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_WIDTH / 72}in" height="${PAGE_HEIGHT / 72}in" viewBox="0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}">`,
    ];
    if (defs.length) lines.push(`<defs>${defs.join('')}</defs>`);
    lines.push(
      `<g fill="none" stroke-miterlimit="10" font-family="${FONT_FAMILY}" xml:space="preserve">`,
      ...body,
      '</g>',
      '</svg>',
    );
    return lines.join('\n') + '\n';
  }
}
