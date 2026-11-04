import type { PaperSize } from '../astrolabe.ts';
import type { Cluster, Direction, Font, FontSet } from './font.ts';

export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

interface Point {
  x: number;
  y: number;
}

type Segment =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'A'; cx: number; cy: number; r: number; start: number; sweep: number; x: number; y: number }
  | { type: 'Q'; x1: number; y1: number; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Z' };

type Anchor = 'start' | 'middle' | 'end';

type TextAlign = 'start' | 'end' | 'left' | 'right' | 'center';

export interface TextMetrics {
  width: number;
  actualBoundingBoxLeft: number;
  actualBoundingBoxRight: number;
  actualBoundingBoxAscent: number;
  actualBoundingBoxDescent: number;
}

type Item =
  | {
      kind: 'stroke';
      path: Segment[];
      color: string;
      lineWidth: number;
      dash: number[];
      dashOffset: number;
      clip: number | null;
      className: string | null;
    }
  | { kind: 'fill'; path: Segment[]; color: string; evenOdd: boolean; clip: number | null; className: string | null }
  | {
      kind: 'text';
      text: string;
      size: number;
      family: string;
      features: string;
      numberFeatures: string;
      variations: string;
      direction: Direction;
      lang: string;
      matrix: Matrix;
      anchor: Anchor;
      color: string;
      clip: number | null;
      className: string | null;
    };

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
  family: string;
  face?: Font;
  direction: Direction;
  lang: string;
  textAlign: TextAlign;
  clip: number | null;
  /** CSS class of the enclosing SVG group, or null. */
  className: string | null;
}

/** Page dimensions in points. */
export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;

/** Paper dimensions in points, SVG/CSS size strings and CSS @page names. */
export const PAPER_SIZES: Record<PaperSize, { width: number; height: number; size: [string, string]; page: string }> = {
  a4: { width: (210 / 25.4) * 72, height: (297 / 25.4) * 72, size: ['210mm', '297mm'], page: 'A4' },
  letter: { width: PAGE_WIDTH, height: PAGE_HEIGHT, size: ['8.5in', '11in'], page: 'letter' },
};
const FONT_FAMILY = "'Nimbus Roman', 'Nimbus Roman No9 L', 'TeX Gyre Termes', 'Times New Roman', Times, serif";
const SYMBOLS_FAMILY = "'Noto Sans Symbols', 'Segoe UI Symbol', 'Apple Symbols', sans-serif";

/** Returns the font-family attribute of a text element; Nimbus Roman, the page's default, needs none. */
function familyAttribute(family: string): string {
  if (family === 'Nimbus Roman') return '';
  return ` font-family="${family === 'Noto Sans Symbols' ? SYMBOLS_FAMILY : family}"`;
}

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
 * A drawing context that records Canvas 2D drawing operations and writes them as SVG.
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
    family: 'serif',
    direction: 'inherit',
    lang: 'inherit',
    textAlign: 'start',
    clip: null,
    className: null,
  };
  private stack: GraphicsState[] = [];
  private items: Item[] = [];
  private clipPaths: ClipPath[] = [];
  private path: Segment[] = [];
  private point: Point | null = null;
  private subpathStart: Point | null = null;

  /** Font families available to ctx.font. */
  private fonts: FontSet;

  /** Paper size for this page. */
  private paperSize: PaperSize;
  /** Use grey fills for solid parts. */
  fillsShapes: boolean;

  /** Creates a page context with the given paper size and optional grey fills for the parts. */
  constructor(fonts: FontSet, page: { paperSize: PaperSize; fillsShapes?: boolean } = { paperSize: 'letter' }) {
    this.fonts = fonts;
    this.paperSize = page.paperSize;
    this.fillsShapes = page.fillsShapes ?? false;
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
    const m = this.state.ctm;
    const reflected = m[0] * m[3] - m[1] * m[2] < 0;
    const similar = reflected
      ? Math.abs(m[0] + m[3]) <= 1e-9 && Math.abs(m[1] - m[2]) <= 1e-9
      : Math.abs(m[0] - m[3]) <= 1e-9 && Math.abs(m[1] + m[2]) <= 1e-9;
    if (!similar) {
      throw new Error('Arcs require a uniform scale without shear');
    }
    const turn = 2 * Math.PI;
    const span = counterclockwise ? startAngle - endAngle : endAngle - startAngle;
    const sweep = (span >= turn ? turn : ((span % turn) + turn) % turn) * (counterclockwise ? -1 : 1);
    const endAngleOnCircle = Math.abs(sweep) === turn ? startAngle : endAngle;
    const start = this.transform(x + r * Math.cos(startAngle), y + r * Math.sin(startAngle));
    const end = this.transform(x + r * Math.cos(endAngleOnCircle), y + r * Math.sin(endAngleOnCircle));
    if (this.point) {
      this.lineToDevice(start);
    } else {
      this.moveToDevice(start);
    }
    const center = this.transform(x, y);
    const rotation = Math.atan2(m[1], m[0]);
    this.path.push({
      type: 'A',
      cx: center.x,
      cy: center.y,
      r: r * this.scaleFactor,
      start: reflected ? rotation - startAngle : startAngle + rotation,
      sweep: reflected ? -sweep : sweep,
      x: end.x,
      y: end.y,
    });
    this.point = end;
  }

  closePath(): void {
    if (this.subpathStart) {
      this.path.push({ type: 'Z' });
      this.point = this.subpathStart;
    }
  }

  stroke(): void {
    const s = this.scaleFactor;
    this.items.push({
      kind: 'stroke',
      path: [...this.path],
      color: this.state.strokeStyle,
      lineWidth: this.state.lineWidth * s,
      dash: this.state.dash.map((v) => v * s),
      dashOffset: this.state.dashOffset * s,
      clip: this.state.clip,
      className: this.state.className,
    });
  }

  /** With 'evenodd', a path of two nested circles fills the ring between them. */
  fill(fillRule: 'nonzero' | 'evenodd' = 'nonzero'): void {
    this.items.push({
      kind: 'fill',
      path: [...this.path],
      color: this.fillsShapes && this.state.fillStyle === '#ffffff' ? '#b3b3b3' : this.state.fillStyle,
      evenOdd: fillRule === 'evenodd',
      clip: this.state.clip,
      className: this.state.className,
    });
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

  /** Select a variation for this context only. */
  setFont(face: Font): void {
    this.state.face = face;
  }

  get font(): string {
    return this.state.font;
  }

  /** Font size in px, followed by the family of a face in the font set. */
  set font(value: string) {
    const match = /^(\d*\.?\d+(?:e[-+]?\d+)?)px (.+)$/.exec(value);
    if (!match || !this.fonts.get(match[2])) throw new Error(`Unknown font ${value}`);
    this.state.font = value;
    this.state.fontSize = Number(match[1]);
    this.state.family = match[2];
  }

  get textAlign(): TextAlign {
    return this.state.textAlign;
  }

  set textAlign(value: TextAlign) {
    this.state.textAlign = value;
  }

  get direction(): Direction {
    return this.state.direction;
  }

  set direction(value: Direction) {
    this.state.direction = value;
  }

  /** The language of text, such as 'ar', or 'inherit'. */
  get lang(): string {
    return this.state.lang;
  }

  set lang(value: string) {
    this.state.lang = value;
  }

  get className(): string | null {
    return this.state.className;
  }

  set className(value: string | null) {
    this.state.className = value;
  }

  private currentFont(): Font {
    const face = this.fonts.get(this.state.family)!;
    return this.state.face?.family === face.family ? this.state.face : face;
  }

  /** Returns the SVG text anchor for the current alignment and direction. */
  private anchor(): Anchor {
    const { textAlign, direction } = this.state;
    if (textAlign === 'center') return 'middle';
    if (textAlign === 'start' || textAlign === 'end') return textAlign;
    return (textAlign === 'left') === (direction !== 'rtl') ? 'start' : 'end';
  }

  shape(text: string): Cluster[] {
    return this.currentFont().shape(text, this.state.fontSize, this.state);
  }

  measureText(text: string): TextMetrics {
    const font = this.currentFont();
    const width = font.stringWidth(text, this.state.fontSize, this.state);
    const ink = font.inkBox(text, this.state.fontSize, this.state);
    // Text direction determines which edge to use for start and end alignment.
    const anchor = this.anchor();
    const isStartOnLeft = this.state.direction !== 'rtl';
    const origin = anchor === 'middle' ? width / 2 : (anchor === 'start') === isStartOnLeft ? 0 : width;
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
    const font = this.currentFont();
    this.items.push({
      kind: 'text',
      text,
      size: this.state.fontSize,
      family: font.family,
      features: font.featureSettings,
      numberFeatures: font.numberFeatureSettings,
      variations: font.variationSettings,
      direction: this.state.direction,
      lang: this.state.lang,
      matrix: [m[0], m[1], m[2], m[3], p.x, p.y],
      anchor: this.anchor(),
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
      } else if (segment.type === 'Z') {
        d.push('Z');
      } else {
        const sweep = Math.abs(segment.sweep);
        // SVG sweep flag 1 follows increasing angles.
        const direction = segment.sweep > 0 ? 1 : 0;
        const r = fmt(Math.abs(segment.r));
        if (sweep >= 2 * Math.PI - 1e-11) {
          const mid = segment.start + Math.sign(segment.sweep) * Math.PI;
          const mx = segment.cx + segment.r * Math.cos(mid);
          const my = segment.cy + segment.r * Math.sin(mid);
          d.push(`A${r} ${r} 0 0 ${direction} ${fmt(mx)} ${fmt(my)}`);
          d.push(`A${r} ${r} 0 0 ${direction} ${fmt(segment.x)} ${fmt(segment.y)}`);
        } else if (sweep > 0) {
          d.push(`A${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} ${direction} ${fmt(segment.x)} ${fmt(segment.y)}`);
        }
      }
    }
    return d.join('');
  }

  private itemElement(item: Item): string {
    if (item.kind === 'stroke') {
      const dash = item.dash.length
        ? ` stroke-dasharray="${item.dash.map(fmt).join(' ')}"` +
          (item.dashOffset ? ` stroke-dashoffset="${fmt(item.dashOffset)}"` : '')
        : '';
      return `<path d="${this.pathData(item.path)}" stroke="${item.color}" stroke-width="${fmt(item.lineWidth)}"${dash}/>`;
    }
    if (item.kind === 'fill') {
      const rule = item.evenOdd ? ' fill-rule="evenodd"' : '';
      return `<path d="${this.pathData(item.path)}" fill="${item.color}"${rule}/>`;
    }
    const matrix = item.matrix.map(fmt).join(' ');
    const anchor = item.anchor === 'start' ? '' : ` text-anchor="${item.anchor}"`;
    const direction = item.direction === 'inherit' ? '' : ` direction="${item.direction}"`;
    const lang = item.lang === 'inherit' ? '' : ` xml:lang="${item.lang}"`;
    // Apply number features to the whole <text> element when it contains only digits.
    // In mixed text, wrap digit runs in <tspan> elements with their own feature settings.
    const runs = item.text.match(/\p{Nd}+|\P{Nd}+/gu) ?? [];
    const isDigitRun = (run: string) => /\p{Nd}/u.test(run);
    const featureSettings = runs.length === 1 && isDigitRun(runs[0]) ? item.numberFeatures : item.features;
    const content =
      item.numberFeatures !== item.features && runs.length > 1
        ? runs
            .map((run) =>
              isDigitRun(run)
                ? `<tspan style="font-feature-settings: ${item.numberFeatures}">${escapeXml(run)}</tspan>`
                : escapeXml(run),
            )
            .join('')
        : escapeXml(item.text);
    // Browsers support the face's descriptors on elements more widely than in @font-face rules.
    const settings = [
      ...(featureSettings === 'normal' ? [] : [`font-feature-settings: ${featureSettings}`]),
      ...(item.variations === 'normal' ? [] : [`font-variation-settings: ${item.variations}`]),
    ];
    const style = settings.length ? ` style="${settings.join('; ')}"` : '';
    return `<text transform="matrix(${matrix})"${familyAttribute(item.family)}${direction}${lang}${style} font-size="${fmt(item.size)}"${anchor} fill="${item.color}">${content}</text>`;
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

    // Group consecutive items that share a clip or class.
    const body: string[] = [];
    let group: { clip: number | null; className: string | null } = { clip: null, className: null };
    const isGrouped = ({ clip, className }: typeof group) => clip !== null || className !== null;
    for (const item of this.items) {
      if (item.clip !== group.clip || item.className !== group.className) {
        if (isGrouped(group)) body.push('</g>');
        const className = item.className === null ? '' : ` class="${item.className}"`;
        const clipPath = item.clip === null ? '' : ` clip-path="url(#clip${item.clip})"`;
        if (isGrouped(item)) body.push(`<g${className}${clipPath}>`);
        group = item;
      }
      body.push(this.itemElement(item));
    }
    if (isGrouped(group)) body.push('</g>');

    // Centre the Letter layout on the chosen paper.
    const { width, height, size } = PAPER_SIZES[this.paperSize];
    const [dx, dy] = [(width - PAGE_WIDTH) / 2, (height - PAGE_HEIGHT) / 2];
    const transform = dx || dy ? ` transform="translate(${fmt(dx)} ${fmt(dy)})"` : '';
    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}" viewBox="0 0 ${fmt(width)} ${fmt(height)}">`,
    ];
    if (defs.length) lines.push(`<defs>${defs.join('')}</defs>`);
    lines.push(
      `<g fill="none" stroke-miterlimit="10" font-family="${FONT_FAMILY}" xml:space="preserve"${transform}>`,
      ...body,
      '</g>',
      '</svg>',
    );
    return lines.join('\n') + '\n';
  }
}
