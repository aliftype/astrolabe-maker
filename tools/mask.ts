import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/**
 * Separate dark pixels from fine details such as text and ticks on a grey fill. Detect faint details with a wider
 * window and lower contrast. Match each strong mark against these weaker marks in the other image to tolerate small
 * differences near either threshold.
 */
export interface Mask {
  width: number;
  height: number;
  ink: Uint8Array;
  marks: Uint8Array;
  weakMarks: Uint8Array;
}

export interface MaskSettings {
  ink: number; // gray levels darker than this are ink
  markRadius: number; // features narrower than 2 * markRadius + 1 pixels can be marks
  markContrast: number; // Minimum contrast between a mark and its surroundings.
  weakMarkRadius: number;
  weakMarkContrast: number; // Keep the threshold at 10 or above so weak marks still count as ink.
}

// Apply the square min or max filter to rows first, then columns.
function rankFilter(src: Uint8Array, width: number, height: number, radius: number, max: boolean): Uint8Array {
  const rows = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let v = src[row + x];
      for (let k = Math.max(0, x - radius); k <= Math.min(width - 1, x + radius); k++) {
        const s = src[row + k];
        if (max ? s > v : s < v) v = s;
      }
      rows[row + x] = v;
    }
  }
  const out = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      let v = rows[y * width + x];
      for (let k = y0; k <= y1; k++) {
        const s = rows[k * width + x];
        if (max ? s > v : s < v) v = s;
      }
      out[y * width + x] = v;
    }
  }
  return out;
}

/** Selects pixels more than `contrast` darker than the image closed over `radius` (a black top-hat). */
function topHat(width: number, height: number, gray: Uint8Array, radius: number, contrast: number): Uint8Array {
  const closed = rankFilter(rankFilter(gray, width, height, radius, true), width, height, radius, false);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = closed[i] - gray[i] > contrast ? 1 : 0;
  return out;
}

export function maskFromGray(width: number, height: number, gray: Uint8Array, settings: MaskSettings): Mask {
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) ink[i] = gray[i] < settings.ink ? 1 : 0;
  return {
    width,
    height,
    ink,
    marks: topHat(width, height, gray, settings.markRadius, settings.markContrast),
    weakMarks: topHat(width, height, gray, settings.weakMarkRadius, settings.weakMarkContrast),
  };
}

export function maskFromRGBA(width: number, height: number, rgba: Uint8Array, settings: MaskSettings): Mask {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  }
  return maskFromGray(width, height, gray, settings);
}

/** Reads a binary 8-bit PGM (P5) file, as written by Ghostscript's pgmraw device. */
export function readPGM(file: string): { width: number; height: number; gray: Uint8Array } {
  const data = readFileSync(file);
  const fields: string[] = [];
  let pos = 0;
  while (fields.length < 4) {
    while (/\s/.test(String.fromCharCode(data[pos]))) pos++;
    if (data[pos] === 0x23) {
      while (data[pos] !== 0x0a) pos++;
      continue;
    }
    const start = pos;
    while (!/\s/.test(String.fromCharCode(data[pos]))) pos++;
    fields.push(data.toString('latin1', start, pos));
  }
  const [magic, width, height, maxval] = [fields[0], Number(fields[1]), Number(fields[2]), Number(fields[3])];
  if (magic !== 'P5' || maxval !== 255) throw new Error(`${file}: not an 8-bit binary PGM`);
  pos++; // Skip the single whitespace character after maxval.
  return { width, height, gray: data.subarray(pos, pos + width * height) };
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function writePNG(file: string, width: number, height: number, bitDepth: number, colorType: number, rows: Buffer, palette?: Buffer): void {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = bitDepth;
  header[9] = colorType;
  const chunks = [SIGNATURE, chunk('IHDR', header)];
  if (palette) chunks.push(chunk('PLTE', palette));
  chunks.push(chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)));
  writeFileSync(file, Buffer.concat(chunks));
}

// Mask pixels as 2-bit gray levels
const MARK = 0;
const WEAK_MARK = 1;
const INK = 2;
const PAPER = 3;

/** Writes the mask as a 2-bit grayscale PNG: marks black, weak marks dark gray, other ink light gray, paper white. */
export function writeMask(file: string, mask: Mask): void {
  const rowBytes = Math.ceil(mask.width / 4);
  const rows = Buffer.alloc((rowBytes + 1) * mask.height, 0);
  for (let y = 0; y < mask.height; y++) {
    const row = y * (rowBytes + 1) + 1;
    for (let x = 0; x < mask.width; x++) {
      const i = y * mask.width + x;
      const level = mask.marks[i] ? MARK : mask.weakMarks[i] ? WEAK_MARK : mask.ink[i] ? INK : PAPER;
      rows[row + (x >> 2)] |= level << (6 - 2 * (x & 3));
    }
  }
  writePNG(file, mask.width, mask.height, 2, 0, rows);
}

/** Reads a mask written by writeMask. */
export function readMask(file: string): Mask {
  const data = readFileSync(file);
  if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error(`${file}: not a PNG`);
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  for (let pos = 8; pos < data.length; ) {
    const length = data.readUInt32BE(pos);
    const type = data.toString('latin1', pos + 4, pos + 8);
    const body = data.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 2 || body[9] !== 0 || body[12] !== 0) throw new Error(`${file}: not a 2-bit grayscale mask`);
    } else if (type === 'IDAT') {
      idat.push(body);
    }
    pos += 12 + length;
  }
  const rowBytes = Math.ceil(width / 4);
  const rows = inflateSync(Buffer.concat(idat));
  const ink = new Uint8Array(width * height);
  const marks = new Uint8Array(width * height);
  const weakMarks = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1);
    if (rows[row] !== 0) throw new Error(`${file}: unexpected PNG row filter`);
    for (let x = 0; x < width; x++) {
      const level = (rows[row + 1 + (x >> 2)] >> (6 - 2 * (x & 3))) & 3;
      ink[y * width + x] = level !== PAPER ? 1 : 0;
      marks[y * width + x] = level === MARK ? 1 : 0;
      weakMarks[y * width + x] = level <= WEAK_MARK ? 1 : 0;
    }
  }
  return { width, height, ink, marks, weakMarks };
}

/** Each entry in `indices` is the palette index for one pixel. */
export function writeIndexed(file: string, width: number, height: number, palette: number[][], indices: Uint8Array): void {
  const rows = Buffer.alloc((width + 1) * height, 0);
  for (let y = 0; y < height; y++) {
    rows.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  writePNG(file, width, height, 8, 3, rows, Buffer.from(palette.flat()));
}
