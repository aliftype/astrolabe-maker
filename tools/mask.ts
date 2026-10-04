import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

export interface Mask {
  width: number;
  height: number;
  ink: Uint8Array;
}

/** Treat pixels darker than `cutoff` as ink. */
export function inkMaskFromGray(width: number, height: number, gray: Uint8Array, cutoff: number): Mask {
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) ink[i] = gray[i] < cutoff ? 1 : 0;
  return { width, height, ink };
}

/** Count pixels below the luminance threshold as ink. */
export function inkMaskFromRGBA(width: number, height: number, rgba: Uint8Array, cutoff: number): Mask {
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) {
    const luminance = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    ink[i] = luminance < cutoff ? 1 : 0;
  }
  return { width, height, ink };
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

/** Use black for ink in the one-bit mask. */
export function writeMask(file: string, mask: Mask): void {
  const rowBytes = Math.ceil(mask.width / 8);
  const rows = Buffer.alloc((rowBytes + 1) * mask.height, 0);
  for (let y = 0; y < mask.height; y++) {
    const row = y * (rowBytes + 1);
    for (let x = 0; x < mask.width; x++) {
      if (!mask.ink[y * mask.width + x]) rows[row + 1 + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  writePNG(file, mask.width, mask.height, 1, 0, rows);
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
      if (body[8] !== 1 || body[9] !== 0 || body[12] !== 0) throw new Error(`${file}: not a 1-bit grayscale mask`);
    } else if (type === 'IDAT') {
      idat.push(body);
    }
    pos += 12 + length;
  }
  const rowBytes = Math.ceil(width / 8);
  const rows = inflateSync(Buffer.concat(idat));
  const ink = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1);
    if (rows[row] !== 0) throw new Error(`${file}: unexpected PNG row filter`);
    for (let x = 0; x < width; x++) {
      ink[y * width + x] = rows[row + 1 + (x >> 3)] & (0x80 >> (x & 7)) ? 0 : 1;
    }
  }
  return { width, height, ink };
}

/** Each entry in `indices` is the palette index for one pixel. */
export function writeIndexed(file: string, width: number, height: number, palette: number[][], indices: Uint8Array): void {
  const rows = Buffer.alloc((width + 1) * height, 0);
  for (let y = 0; y < height; y++) {
    rows.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  writePNG(file, width, height, 8, 3, rows, Buffer.from(palette.flat()));
}
