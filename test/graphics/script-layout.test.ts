import { readFileSync } from 'node:fs';
import { scriptRuns } from 'bidi';
import { describe, expect, it } from 'vitest';

import { FontFace, type FontFamily, fontFor } from '../../src/graphics/font.ts';
import { type Glyph, type TextContext, shapeText } from '../../src/graphics/text-layout.ts';
import { ROOT, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const arabic = fontFor(fonts, 'Astrolabe')!;
const roman = fontFor(fonts, 'Nimbus Roman')!;
const mada = { primary: new FontFace('Mada', readFileSync(`${ROOT}/assets/fonts/mada/Mada.ttf`)), fallbacks: [] };
const context: TextContext = { direction: 'inherit', lang: 'inherit' };

/** Compare shaping independently of the word's position and cluster offsets in the full text. */
function expectWord(face: FontFamily, text: string, word: string, expectedFace = face, textContext = context): Glyph[] {
  const start = text.indexOf(word);
  expect(start).to.be.at.least(0);
  const all = shapeText(face, text, 12, textContext).glyphs();
  const actual = all.filter(({ cluster }) => cluster >= start && cluster < start + word.length);
  const expected = shapeText(expectedFace, word, 12, textContext).glyphs();
  expect(actual).to.have.length(expected.length);
  expect(actual.map(({ cluster }) => cluster - start)).to.deep.equal(expected.map(({ cluster }) => cluster));
  const origin = actual[0]?.x ?? 0;
  expected.forEach((glyph, index) => {
    const { x: expectedX, cluster: expectedCluster, ...expectedShape } = glyph;
    const { x, cluster, ...actualShape } = actual[index];
    expect(actualShape, `glyph at UTF-16 offset ${cluster}`).to.deep.equal(expectedShape);
    expect(x - origin).to.be.closeTo(expectedX - (expected[0]?.x ?? 0), 1e-9);
    expect(cluster).to.equal(expectedCluster + start);
  });
  return all;
}

function logicalCharacterOffsets(text: string): number[] {
  let offset = 0;
  return [...text].map((character) => {
    const start = offset;
    offset += character.length;
    return start;
  });
}

function scriptRanges(text: string): [number, number, string][] {
  const runs = scriptRuns(text);
  const decoded: [number, number, string][] = [];
  for (let i = 0; i < runs.length; i += 3) {
    const tag = runs[i + 2];
    decoded.push([
      runs[i],
      runs[i + 1],
      String.fromCharCode((tag >>> 24) & 255, (tag >>> 16) & 255, (tag >>> 8) & 255, tag & 255),
    ]);
  }
  return decoded;
}

function expectScripts(text: string, expected: [string, string][]): void {
  expect(
    scriptRanges(text).map(([start, end, script]) => [text.slice(start, end), script]),
    text,
  ).to.deep.equal(expected);
}

describe('mixed-script text layout', () => {
  for (const [name, face] of [
    ['Astrolabe', arabic],
    ['Mada', mada],
  ] as const) {
    for (const text of ['ירושלים القدس', 'القدس ירושלים']) {
      it(`shapes the Arabic word independently of script order in ${name}: ${text}`, () => {
        // Compare only the Arabic glyphs so the test works without Hebrew fonts.
        const glyphs = expectWord(face, text, 'القدس');
        expect([...new Set(glyphs.map(({ cluster }) => cluster))]).to.deep.equal(
          logicalCharacterOffsets(text).reverse(),
        );
      });
    }
  }

  it('preserves visual order and UTF-16 cluster offsets after a supplementary RTL character', () => {
    const text = '\u{1EE00} ירושלים القدس';
    const glyphs = expectWord(arabic, text, 'القدس');
    expect([...new Set(glyphs.map(({ cluster }) => cluster))]).to.deep.equal(logicalCharacterOffsets(text).reverse());
    expect(
      glyphs.some(({ cluster }) => cluster === 1),
      'never splits a surrogate pair',
    ).to.equal(false);
  });

  it('keeps Arabic vowel marks with their letters beside another script and common punctuation', () => {
    expectWord(mada, 'ירושלים — قُدْس!', 'قُدْس');
    const word = 'قُدْس';
    const text = `ירושלים (${word})`;
    expectWord(arabic, text, word);
    const clusters = shapeText(arabic, text, 12)
      .glyphClusters()
      .map(({ text }) => text);
    expect(clusters.join('')).to.include('(').and.include(')');
    expect(clusters.some((cluster) => cluster === 'ُ' || cluster === 'ْ')).to.equal(false);
  });

  it('keeps an inherited Latin combining mark with its base before Arabic', () => {
    expectWord(mada, 'a\u0301 القدس', 'a\u0301');
    const clusters = shapeText(mada, 'a\u0301 القدس', 12)
      .glyphClusters()
      .map(({ text }) => text);
    expect(clusters).to.include('a\u0301').and.not.include('\u0301');
  });

  it('preserves Arabic script when a whole word comes from a fallback font', () => {
    const face = { primary: roman.primary, fallbacks: [arabic.primary] };
    expectWord(face, 'ירושלים القدس', 'القدس', arabic);
  });

  it('preserves Arabic script and joining context when only a letter comes from a fallback', () => {
    // Astrolabe lacks U+063B, so Mada draws the middle letter while Astrolabe draws its neighbours.
    const face = { primary: arabic.primary, fallbacks: [mada.primary] };
    expectWord(face, 'ירושלים بػم', 'بػم');
  });

  it('preserves feature and variation settings when another script precedes the Arabic text', () => {
    const face = {
      primary: new FontFace(arabic.primary.family, arabic.primary.data, {
        featureSettings: "'ss01'",
        variationSettings: "'MSHQ' 200",
      }),
      fallbacks: [],
    };
    expectWord(face, 'ירושלים بـا', 'بـا');
    expect(shapeText(face, 'بـا', 12).glyphs()).not.to.deep.equal(shapeText(arabic, 'بـا', 12).glyphs());
  });

  it('keeps the number font and its digit order alongside mixed-script text and a fallback word', () => {
    const numberFont = {
      primary: new FontFace(arabic.primary.family, arabic.primary.data, { featureSettings: "'tnum'" }),
      fallbacks: [],
    };
    const face = { primary: roman.primary, fallbacks: [arabic.primary], numberFont };
    const text = 'ירושלים القدس ١٢';
    expectWord(face, text, 'القدس', arabic);
    expectWord(face, text, '١٢', numberFont);
    const start = text.indexOf('١٢');
    expect(
      shapeText(face, text, 12)
        .glyphs()
        .filter(({ cluster }) => cluster >= start)
        .map(({ cluster }) => cluster),
    ).to.deep.equal(
      shapeText(numberFont, '١٢', 12)
        .glyphs()
        .map(({ cluster }) => cluster + start),
    );
  });
});

describe('script run interface', () => {
  it('returns logical UTF-16 ranges with packed ISO 15924 script tags', () => {
    expect(scriptRanges('\u{1EE00}אבب')).to.deep.equal([
      [0, 2, 'Arab'],
      [2, 4, 'Hebr'],
      [4, 5, 'Arab'],
    ]);
  });

  it('follows Raqim when resolving Common, Inherited and script-specific marks', () => {
    expectScripts('aーあ', [
      ['aー', 'Latn'],
      ['あ', 'Hira'],
    ]);
    expectScripts('ー', [['ー', 'Zyyy']]);
    expectScripts('َ', [['َ', 'Zyyy']]);
    expectScripts('aَβ', [
      ['aَ', 'Latn'],
      ['β', 'Grek'],
    ]);
    expectScripts('aְβ', [
      ['a', 'Latn'],
      ['ְ', 'Hebr'],
      ['β', 'Grek'],
    ]);
    expectScripts('◌ְβ', [
      ['◌ְ', 'Hebr'],
      ['β', 'Grek'],
    ]);
    expectScripts('... 123 (😀)', [['... 123 (😀)', 'Zyyy']]);
  });

  it('assigns Raqim’s paired quotation marks to the surrounding script', () => {
    for (const [open, close] of [
      ['«', '»'],
      ['‘', '’'],
      ['“', '”'],
      ['‹', '›'],
    ]) {
      expectScripts(`a${open}β${close}z`, [
        [`a${open}`, 'Latn'],
        ['β', 'Grek'],
        [`${close}z`, 'Latn'],
      ]);
    }
  });

  it('discards mismatched openers before resolving later closing brackets, as Raqim does', () => {
    expectScripts('a(β]γ)', [
      ['a(', 'Latn'],
      ['β]γ)', 'Grek'],
    ]);
  });

  it('resets script and bracket context at paragraph boundaries', () => {
    // Raqim processes one paragraph per call. This helper also handles multiple paragraphs.
    expectScripts('a“\nβ”', [
      ['a“\n', 'Latn'],
      ['β”', 'Grek'],
    ]);
  });
});
