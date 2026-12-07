import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { FontFace, familyName, fontFor } from '../../src/graphics/font.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = new Uint8Array(readFileSync(`${ROOT}/assets/fonts/astrolabe/Astrolabe.ttf`));
const roman = new Uint8Array(readFileSync(`${ROOT}/assets/fonts/urw-base35/NimbusRoman-Regular.otf`));
const viewOf = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);

function sampleGlyphs(primary: FontFace, text: string) {
  return shapeText({ primary, fallbacks: [] }, text, 10).glyphs();
}

/** Both public entry points must reject the same bytes, without caching an unusable face. */
function expectInvalid(data: Uint8Array | ArrayBuffer): void {
  expect(() => familyName(data)).to.throw(/font file is invalid or incomplete/);
  expect(() => new FontFace('Interrupted download', data)).to.throw(/font file is invalid or incomplete/);
}

/** Wrap a valid SFNT in a collection and adjust its table offsets from the start of the file. */
function collection(font: Uint8Array, version: 1 | 2): Uint8Array {
  const headerLength = version === 1 ? 16 : 28;
  const data = new Uint8Array(headerLength + font.byteLength);
  data.set(font, headerLength);
  const view = viewOf(data);
  view.setUint32(0, 0x74746366);
  view.setUint32(4, version * 0x10000);
  view.setUint32(8, 1);
  view.setUint32(12, headerLength);
  for (let i = 0; i < view.getUint16(headerLength + 4); i++) {
    const offset = headerLength + 12 + i * 16 + 8;
    view.setUint32(offset, view.getUint32(offset) + headerLength);
  }
  return data;
}

describe('font data validation', () => {
  it('rejects empty bytes and text renamed as a font', () => {
    for (const data of [new Uint8Array(), new ArrayBuffer(0), new TextEncoder().encode('This is not a font file')]) {
      expectInvalid(data);
    }
  });

  it('rejects incomplete directories and the real Arabic font truncated after its character map', () => {
    const directoryLength = 12 + viewOf(arabic).getUint16(4) * 16;
    expectInvalid(arabic.subarray(0, 11));
    expectInvalid(arabic.subarray(0, directoryLength - 1));
    // At 3,000 bytes, cmap survives but glyf contains only 12 of its declared 16,184 bytes.
    expectInvalid(arabic.subarray(0, 3000));
    expectInvalid(roman.subarray(0, 512));
  });

  it('reads only the supplied byte range of the buffer', () => {
    const padded = new Uint8Array(arabic.byteLength + 37);
    padded.set(arabic, 17);
    const complete = padded.subarray(17, 17 + arabic.byteLength);
    expect(familyName(complete)).to.equal('Astrolabe');
    expect(sampleGlyphs(new FontFace('Subview', complete), 'مدينة القاهرة')).to.deep.equal(
      shapeText(fontFor(fonts, 'Astrolabe')!, 'مدينة القاهرة', 10).glyphs(),
    );
    expectInvalid(padded.subarray(17, 3017));
    expectInvalid(complete.slice(0, 3000).buffer);
  });

  it('rejects out-of-bounds table offsets and lengths and directories without any data', () => {
    for (const field of [20, 24]) {
      const broken = arabic.slice();
      viewOf(broken).setUint32(field, 0xffffffff);
      expectInvalid(broken);
    }
    const noTables = arabic.slice();
    viewOf(noTables).setUint16(4, 0);
    expectInvalid(noTables);
    const emptyTables = arabic.slice();
    const view = viewOf(emptyTables);
    for (let i = 0; i < view.getUint16(4); i++) view.setUint32(12 + i * 16 + 12, 0);
    expectInvalid(emptyTables);
    const emptyOptional = arabic.slice();
    viewOf(emptyOptional).setUint32(20, 0xffffffff);
    viewOf(emptyOptional).setUint32(24, 0);
    expect(familyName(emptyOptional)).to.equal('Astrolabe');
  });

  it('accepts the bundled TrueType, CFF, variable, symbol and single-line fonts', () => {
    for (const [name, file, sample] of [
      ['Astrolabe', 'astrolabe/Astrolabe.ttf', 'مدينة القاهرة'],
      ['Astrolabe Single Line', 'astrolabe/AstrolabeSingleLine.ttf', 'خالد بن حسني'],
      ['Mada', 'mada/Mada.ttf', 'القاهرة'],
      ['Noto Sans Symbols', 'noto/NotoSansSymbols-Regular.ttf', '♈♉'],
      ['Nimbus Roman', 'urw-base35/NimbusRoman-Regular.otf', 'Made by'],
    ]) {
      const data = new Uint8Array(readFileSync(`${ROOT}/assets/fonts/${file}`));
      const face = new FontFace(name, data, { isSingleLine: name === 'Astrolabe Single Line' });
      const fromBuffer = new FontFace(name, data.buffer, { isSingleLine: face.isSingleLine });
      expect(familyName(data)).not.to.equal('');
      const glyphs = sampleGlyphs(face, sample);
      expect(glyphs).to.deep.equal(sampleGlyphs(fromBuffer, sample));
      expect(glyphs.some(({ outline }) => outline.length > 0)).to.equal(true);
    }
  });

  it('preserves the first face of TrueType and CFF collections and the older SFNT signatures', () => {
    for (const [data, sample] of [
      [arabic, 'خالد بن حسني'],
      [roman, 'Made by'],
    ] as const) {
      const expected = sampleGlyphs(new FontFace('Original', data), sample);
      for (const version of [1, 2] as const) {
        const wrapped = collection(data, version);
        expect(familyName(wrapped)).to.equal(familyName(data));
        expect(sampleGlyphs(new FontFace('Collection', wrapped), sample)).to.deep.equal(expected);
      }
    }
    for (const signature of [0x74727565, 0x74797031]) {
      const data = arabic.slice();
      viewOf(data).setUint32(0, signature);
      expect(familyName(data)).to.equal('Astrolabe');
      expect(sampleGlyphs(new FontFace('Legacy', data), 'القاهرة')).to.deep.equal(
        shapeText(fontFor(fonts, 'Astrolabe')!, 'القاهرة', 10).glyphs(),
      );
    }
  });

  it('rejects truncated collection headers, first-face directories and table data', () => {
    for (const version of [1, 2] as const) {
      const data = collection(arabic, version);
      const directory = viewOf(data).getUint32(12);
      const directoryLength = 12 + viewOf(arabic).getUint16(4) * 16;
      expectInvalid(data.subarray(0, directory - 1));
      expectInvalid(data.subarray(0, directory + directoryLength - 1));
      expectInvalid(data.subarray(0, directory + 3000));
      for (const count of [0, 0xffffffff]) {
        const broken = data.slice();
        viewOf(broken).setUint32(8, count);
        expectInvalid(broken);
      }
      viewOf(data).setUint32(12, 0xffffffff);
      expectInvalid(data);
    }
  });
});
