import type { Cluster, Font } from './Font.ts';

export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

interface Point {
  x: number;
  y: number;
}

type Segment =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'A'; cx: number; cy: number; r: number; a1: number; a2: number; x: number; y: number }
  | { type: 'Z' };

type Anchor = 'start' | 'middle' | 'end';

type Encoding = 'ISOLatin1Encoding' | 'StandardEncoding';

// The characters whose glyphs differ from their ASCII meaning in the PostScript encodings.
const ENCODINGS: Record<Encoding, Record<string, string>> = {
  ISOLatin1Encoding: { "'": '\u2019', '`': '\u2018', '-': '\u2212' },
  StandardEncoding: { "'": '\u2019', '`': '\u2018' },
};

type Item =
  | { kind: 'stroke'; path: Segment[]; color: string; lineWidth: number; dash: number[]; dashOffset: number; clip: number | null }
  | { kind: 'fill'; path: Segment[]; color: string; clip: number | null }
  | { kind: 'text'; text: string; size: number; matrix: Matrix; anchor: Anchor; color: string; clip: number | null };

interface ClipPath {
  parent: number | null;
  path: Segment[];
}

interface GraphicsState {
  ctm: Matrix;
  color: string;
  lineWidth: number;
  dash: number[];
  dashOffset: number;
  fontSize: number;
  encoding: Encoding;
  clip: number | null;
  path: Segment[];
  currentPoint: Point | null;
  subpathStart: Point | null;
}

export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
const FONT_FAMILY = "'Nimbus Roman', 'Nimbus Roman No9 L', 'TeX Gyre Termes', 'Times New Roman', Times, serif";

const DEGREES_TO_RADIANS = Math.PI / 180;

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

function gray(value: number): string {
  return rgb(value, value, value);
}

function rgb(r: number, g: number, b: number): string {
  const hex = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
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
export class PostScript {
  private state: GraphicsState = {
    ctm: [1, 0, 0, 1, 0, 0],
    color: gray(0),
    lineWidth: 1,
    dash: [],
    dashOffset: 0,
    fontSize: 0,
    encoding: 'ISOLatin1Encoding',
    clip: null,
    path: [],
    currentPoint: null,
    subpathStart: null,
  };
  private stack: GraphicsState[] = [];
  private items: Item[] = [];
  private clipPaths: ClipPath[] = [];
  private clipStack: (number | null)[] = [];

  private font: Font;

  constructor(font: Font) {
    this.font = font;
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
      throw new Error('nocurrentpoint');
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

  newPath(): void {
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

  arc(x: number, y: number, r: number, angle1: number, angle2: number): void {
    const m = this.state.ctm;
    if (Math.abs(m[0] - m[3]) > 1e-9 || Math.abs(m[1] + m[2]) > 1e-9) {
      throw new Error('arc needs a transformation without shearing, reflection or uneven scaling');
    }
    while (angle2 < angle1) {
      angle2 += 360;
    }
    const start = this.transform(x + r * Math.cos(angle1 * DEGREES_TO_RADIANS), y + r * Math.sin(angle1 * DEGREES_TO_RADIANS));
    const end = this.transform(x + r * Math.cos(angle2 * DEGREES_TO_RADIANS), y + r * Math.sin(angle2 * DEGREES_TO_RADIANS));
    if (this.state.currentPoint) {
      this.lineToDevice(start);
    } else {
      this.moveToDevice(start);
    }
    const center = this.transform(x, y);
    const rotation = Math.atan2(m[1], m[0]) / DEGREES_TO_RADIANS;
    this.state.path.push({
      type: 'A',
      cx: center.x,
      cy: center.y,
      r: r * this.scaleFactor,
      a1: angle1 + rotation,
      a2: angle2 + rotation,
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

  stroke(): void {
    const s = this.scaleFactor;
    this.items.push({
      kind: 'stroke',
      path: this.state.path,
      color: this.state.color,
      lineWidth: this.state.lineWidth * s,
      dash: this.state.dash.map((v) => v * s),
      dashOffset: this.state.dashOffset * s,
      clip: this.state.clip,
    });
    this.newPath();
  }

  fill(): void {
    this.items.push({ kind: 'fill', path: this.state.path, color: this.state.color, clip: this.state.clip });
    this.newPath();
  }

  clip(): void {
    this.clipPaths.push({ parent: this.state.clip, path: [...this.state.path] });
    this.state.clip = this.clipPaths.length - 1;
  }

  clipSave(): void {
    this.clipStack.push(this.state.clip);
  }

  clipRestore(): void {
    if (this.clipStack.length) {
      this.state.clip = this.clipStack.pop()!;
    }
  }

  gSave(): void {
    this.stack.push({ ...this.state, path: [...this.state.path] });
  }

  gRestore(): void {
    const state = this.stack.pop();
    if (state) {
      this.state = state;
    }
  }

  translate(tx: number, ty: number): void {
    this.state.ctm = multiply(this.state.ctm, [1, 0, 0, 1, tx, ty]);
  }

  rotate(angle: number): void {
    const c = Math.cos(angle * DEGREES_TO_RADIANS);
    const s = Math.sin(angle * DEGREES_TO_RADIANS);
    this.state.ctm = multiply(this.state.ctm, [c, s, -s, c, 0, 0]);
  }

  scale(sx: number, sy: number): void {
    this.state.ctm = multiply(this.state.ctm, [sx, 0, 0, sy, 0, 0]);
  }

  setGray(value: number): void {
    this.state.color = gray(value);
  }

  setRGBColor(r: number, g: number, b: number): void {
    this.state.color = rgb(r, g, b);
  }

  setLineWidth(width: number): void {
    this.state.lineWidth = width;
  }

  setDash(array: number[], offset: number): void {
    this.state.dash = [...array];
    this.state.dashOffset = offset;
  }

  setFont(size: number, encoding: Encoding = 'ISOLatin1Encoding'): void {
    this.state.fontSize = size;
    this.state.encoding = encoding;
  }

  private encode(text: string): string {
    const encoding = ENCODINGS[this.state.encoding];
    return [...text].map((char) => encoding[char] ?? char).join('');
  }

  shape(text: string): Cluster[] {
    return this.font.shape(this.encode(text), this.state.fontSize);
  }

  stringWidth(text: string): number {
    return this.font.stringWidth(this.encode(text), this.state.fontSize);
  }

  show(text: string, anchor: Anchor = 'start'): void {
    text = this.encode(text);
    const cp = this.currentPoint();
    const m = this.state.ctm;
    this.items.push({
      kind: 'text',
      text,
      size: this.state.fontSize,
      matrix: [m[0], m[1], m[2], m[3], cp.x, cp.y],
      anchor,
      color: this.state.color,
      clip: this.state.clip,
    });
    const width = this.stringWidth(text);
    const advance = anchor === 'start' ? width : anchor === 'middle' ? width / 2 : 0;
    const d = this.transformDistance(advance, 0);
    this.moveToDevice({ x: cp.x + d.x, y: cp.y + d.y });
  }

  imageMask(width: number, height: number, polarity: boolean, matrix: Matrix, data: Uint8Array): void {
    const [a, b, c, d, e, f] = matrix;
    const det = a * d - b * c;
    const inverse: Matrix = [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
    const corner = (ix: number, iy: number): Point =>
      this.transform(inverse[0] * ix + inverse[2] * iy + inverse[4], inverse[1] * ix + inverse[3] * iy + inverse[5]);
    const bytesPerRow = Math.ceil(width / 8);
    const painted = (row: number, column: number) =>
      (((data[row * bytesPerRow + (column >> 3)] >> (7 - (column & 7))) & 1) === 1) === polarity;

    const path: Segment[] = [];
    for (let row = 0; row < height; row++) {
      let column = 0;
      while (column < width) {
        if (!painted(row, column)) {
          column++;
          continue;
        }
        const start = column;
        while (column < width && painted(row, column)) column++;
        const points = [corner(start, row), corner(column, row), corner(column, row + 1), corner(start, row + 1)];
        path.push({ type: 'M', ...points[0] }, ...points.slice(1).map((p) => ({ type: 'L' as const, ...p })), { type: 'Z' });
      }
    }
    if (path.length) {
      this.items.push({ kind: 'fill', path, color: this.state.color, clip: this.state.clip });
    }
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
        const sweep = segment.a2 - segment.a1;
        const r = fmt(Math.abs(segment.r));
        if (sweep >= 360 - 1e-9) {
          const mid = (segment.a1 + 180) * DEGREES_TO_RADIANS;
          const mx = segment.cx + segment.r * Math.cos(mid);
          const my = segment.cy + segment.r * Math.sin(mid);
          d.push(`A${r} ${r} 0 0 0 ${fmt(mx)} ${y(my)}`);
          d.push(`A${r} ${r} 0 0 0 ${fmt(segment.x)} ${y(segment.y)}`);
        } else if (sweep > 0) {
          d.push(`A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${fmt(segment.x)} ${y(segment.y)}`);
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
    return `<text transform="matrix(${matrix})" font-size="${fmt(item.size)}"${anchor} fill="${item.color}">${escapeXml(item.text)}</text>`;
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
        return `<clipPath id="clip${id}"${parent}><path d="${this.pathData(clip.path)}"/></clipPath>`;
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
      `<g fill="none" stroke-miterlimit="10" font-family="${FONT_FAMILY}" style="font-kerning: none; font-variant-ligatures: none" xml:space="preserve">`,
      ...body,
      '</g>',
      '</svg>',
    );
    return lines.join('\n') + '\n';
  }
}
