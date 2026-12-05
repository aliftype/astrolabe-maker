import { readFileSync } from 'node:fs';
import { bidiRuns } from 'bidi';
import { describe, expect, it } from 'vitest';

import { FontFace, FontFaceSet, type FontFamily, familyName, fontFor } from '../../src/graphics/font.ts';
import { type Direction, shapeText } from '../../src/graphics/text-layout.ts';
import { ROOT, close, loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const font = fontFor(fonts, 'Nimbus Roman')!;
const arabic = fontFor(fonts, 'Astrolabe')!;
const symbols = fontFor(fonts, 'Noto Sans Symbols')!;
const singleLine = fontFor(fonts, 'Astrolabe Single Line')!;
const mada = { primary: new FontFace('Mada', readFileSync(`${ROOT}/assets/fonts/mada/Mada.ttf`)), fallbacks: [] };

/** Cluster text in visual order. */
function visualText(face: FontFamily, text: string, direction: Direction = 'inherit'): string {
  const clusters = shapeText(face, text, 10, { direction, lang: 'inherit' }).glyphClusters();
  return clusters.map((cluster) => cluster.text).join('');
}

describe('text layout', () => {
  it('orders mixed text by its base direction', () => {
    expect(visualText(font, 'ABC אבג DEF', 'ltr')).to.equal('ABC גבא DEF');
    expect(visualText(font, 'ABC אבג DEF', 'rtl')).to.equal('DEF גבא ABC');
  });

  it('takes the base direction from the first strong character', () => {
    expect(visualText(font, 'ABC אבג')).to.equal('ABC גבא');
    expect(visualText(font, 'אבג ABC')).to.equal('ABC גבא');
  });

  it('keeps numbers left to right in right-to-left text', () => {
    expect(visualText(arabic, 'بسم 30')).to.equal('30 مسب');
    expect(visualText(arabic, 'بسم ٣٠')).to.equal('٣٠ مسب');
  });

  it('places neutrals by the base direction', () => {
    expect(visualText(arabic, '٣٠°')).to.equal('٣٠°');
    expect(visualText(arabic, '٣٠°', 'rtl')).to.equal('°٣٠');
  });

  it('orders right-to-left characters beyond U+FFFF', () => {
    expect(visualText(arabic, '\u{1EE00}\u{1EE01}')).to.equal('\u{1EE01}\u{1EE00}');
  });

  it('gives the glyphs in visual order', () => {
    const glyphs = shapeText(font, 'ABC אבג', 10, { direction: 'rtl', lang: 'inherit' }).glyphs();
    expect(glyphs.map(({ cluster }) => cluster)).to.deep.equal([6, 5, 4, 3, 0, 1, 2]);
  });
});

describe('bidiRuns', () => {
  it('returns the runs in visual order, in UTF-16 code units', () => {
    expect([...bidiRuns('ABC אבג DEF', 0)]).to.deep.equal([0, 4, 0, 4, 7, 1, 7, 11, 0]);
    expect([...bidiRuns('ABC אבג DEF', 1)]).to.deep.equal([8, 11, 2, 3, 8, 1, 0, 3, 2]);
    expect([...bidiRuns('\u{1EE00}\u{1EE01}')], 'Arabic math letters').to.deep.equal([0, 4, 1]);
    expect([...bidiRuns('\u{10E60}')], 'a Rumi digit').to.deep.equal([0, 2, 2]);
  });

  it('uses Unicode 18 data', () => {
    // Unicode 18 assigns U+05C8 to a Hebrew nonspacing mark. Earlier versions treated it as an unassigned
    // right-to-left character.
    expect([...bidiRuns('a׈b')]).to.deep.equal([0, 3, 0]);
  });
});

describe('font fallback', () => {
  const withFallback = (face: FontFamily, ...fallbacks: FontFamily[]) => ({
    primary: face.primary,
    fallbacks: fallbacks.map((font) => font.primary),
  });
  const outlines = (face: FontFamily, text: string, cluster: number) =>
    shapeText(face, text, 10)
      .glyphs()
      .filter((glyph) => glyph.cluster === cluster)
      .map(({ outline }) => outline);

  it('falls back for missing glyphs', () => {
    expect(shapeText(withFallback(font, arabic), 'ب', 10).glyphs()).to.deep.equal(shapeText(arabic, 'ب', 10).glyphs());
  });

  it('tries fallback fonts in order', () => {
    const face = withFallback(font, symbols, arabic);
    expect(shapeText(face, '♈', 10).glyphs(), 'in the first').to.deep.equal(shapeText(symbols, '♈', 10).glyphs());
    expect(shapeText(face, 'ب', 10).glyphs(), 'in the second').to.deep.equal(shapeText(arabic, 'ب', 10).glyphs());
  });

  it('keeps the source ranges and positions of mixed-script runs', () => {
    const text = 'Jerusalem القدس';
    const shaped = shapeText(withFallback(font, arabic), text, 12);
    const runs = shaped.glyphRuns();
    expect(runs.map(({ start, end }) => text.slice(start, end))).to.deep.equal(['Jerusalem ', 'القدس']);
    expect(runs[0].x).to.equal(0);
    expect(runs[1].x).to.equal(runs[0].width);
    expect(runs[1].x + runs[1].width).to.be.closeTo(shaped.width, 1e-9);
    expect(runs[1].glyphs()[0].cluster).to.equal(text.length - 1);
  });

  it('moves whole clusters to the fallback font in either text direction', () => {
    // Nimbus Roman has a but not fatha, and Astrolabe has ب but not U+0657.
    expect(shapeText(withFallback(font, mada), 'aَ', 10).glyphs()).to.deep.equal(shapeText(mada, 'aَ', 10).glyphs());
    expect(shapeText(withFallback(arabic, mada), 'بٗ', 10).glyphs()).to.deep.equal(shapeText(mada, 'بٗ', 10).glyphs());
  });

  it('keeps adjacent clusters and the spaces between them together', () => {
    const face = withFallback(font, arabic);
    expect(shapeText(arabic, ' ', 10).width, 'spaces of different widths').not.to.equal(shapeText(font, ' ', 10).width);
    expect(shapeText(face, 'بسم الله', 10).width).to.equal(shapeText(arabic, 'بسم الله', 10).width);
  });

  it('keeps trailing spaces in the original font face', () => {
    const width = shapeText(withFallback(font, arabic), 'بسم ', 10).width;
    close(width, shapeText(arabic, 'بسم', 10).width + shapeText(font, ' ', 10).width, 'width');
  });

  it('joins letters across fonts', () => {
    // Astrolabe lacks U+063B, a letter that joins on both sides.
    const face = withFallback(arabic, mada);
    expect(outlines(face, 'بػم', 1), 'in Mada, medial').to.deep.equal(outlines(mada, 'بػم', 1));
    expect(outlines(face, 'بػم', 1), 'not isolated').not.to.deep.equal(outlines(mada, 'ػ', 0));
    expect(outlines(face, 'بػم', 0), 'in Astrolabe, initial').to.deep.equal(outlines(arabic, 'بػم', 0));
    expect(outlines(face, 'بػم', 2), 'in Astrolabe, final').to.deep.equal(outlines(arabic, 'بػم', 2));
  });

  it('keeps the parts of a right-to-left run in visual order', () => {
    const glyphs = shapeText(withFallback(arabic, mada), 'بػم', 10).glyphs();
    expect([...new Set(glyphs.map(({ cluster }) => cluster))]).to.deep.equal([2, 1, 0]);
    expect(glyphs.at(-1)!.x + glyphs.at(-1)!.advance).to.be.greaterThan(glyphs[0].x);
  });

  it('keeps the primary font’s .notdef when no fallback covers the cluster', () => {
    const plain = { primary: new FontFace(font.primary.family, font.primary.data), fallbacks: [] };
    expect(shapeText(withFallback(font, symbols), 'ب', 10).glyphs()).to.deep.equal(shapeText(plain, 'ب', 10).glyphs());
  });

  it('measures ink across fonts with different units per em', () => {
    const box = shapeText(withFallback(font, arabic), 'ب', 750).inkBox();
    for (const side of ['left', 'right', 'bottom', 'top'] as const)
      close(box[side], shapeText(arabic, 'ب', 750).inkBox()[side], side);
  });
});

describe('ShapedText', () => {
  it('width uses the Times-compatible advances', () => {
    expect(shapeText(font, 'XII', 10).width).to.equal(13.88);
    expect(shapeText(font, '40° 58’', 12).width).to.equal((500 + 500 + 400 + 250 + 500 + 500 + 333) * 0.012);
  });

  it('glyphClusters splits text into clusters', () => {
    const clusters = shapeText(font, 'Sept', 10).glyphClusters();
    expect(clusters.map((c) => c.text)).to.deep.equal(['S', 'e', 'p', 't']);
    // Se and pt are kerning pairs.
    expect(clusters.map((c) => c.width)).to.deep.equal([5.46, 4.44, 4.95, 2.78]);
  });

  it('inkBox encloses the glyph outlines', () => {
    const symbols = fontFor(fonts, 'Noto Sans Symbols')!;
    expect(shapeText(symbols, '\u2648', 1000).inkBox()).to.deep.equal({ left: 51, right: 879, bottom: 0, top: 725 });
  });

  it('inkBox includes marks at their offsets', () => {
    // The dot of ب is a mark below the letter.
    expect(shapeText(arabic, 'ب', 750).inkBox()).to.deep.equal({ left: 0, right: 507, bottom: -125, top: 205 });
  });

  it('returns single-line glyphs as open paths', () => {
    const [alef] = shapeText(singleLine, 'ا', 750).glyphs();
    expect(alef.outline.map(({ type }) => type)).not.to.include('Z');
    const [start, end] = [alef.outline[0], alef.outline.at(-1)!].map(({ values }) => values.slice(-2));
    expect(end, 'the end of the stroke').not.to.deep.equal(start);
  });

  it('measures a straight stroke in a single-line font', () => {
    // The kashida is a straight line with a bounding box of zero height.
    expect(shapeText(singleLine, 'ـ', 750).inkBox()).to.deep.equal({ left: 0, right: 50, bottom: 25, top: 25 });
  });

  it('shapes text with its feature and variation settings', () => {
    const dotless = {
      primary: new FontFace('Astrolabe', arabic.primary.data, { featureSettings: "'ss01'" }),
      fallbacks: [],
    };
    expect(shapeText(dotless, 'ب', 750).inkBox(), 'without the dot').to.deep.equal({
      left: 0,
      right: 507,
      bottom: 0,
      top: 205,
    });
    const elongated = {
      primary: new FontFace('Astrolabe', arabic.primary.data, { variationSettings: "'MSHQ' 200" }),
      fallbacks: [],
    };
    expect(shapeText(elongated, 'بـا', 10).width).to.be.greaterThan(shapeText(arabic, 'بـا', 10).width);
  });

  it('uses the number font for digit runs and the text font elsewhere', () => {
    const numberFont = {
      primary: new FontFace('Astrolabe', arabic.primary.data, { featureSettings: "'tnum'" }),
      fallbacks: [],
    };
    const face = {
      primary: new FontFace('Astrolabe', arabic.primary.data, { featureSettings: "'ss01'" }),
      fallbacks: [],
      numberFont,
    };
    expect(shapeText(face, 'ب', 750).inkBox().bottom, 'dotless').to.equal(0);
    expect(shapeText(face, '١٢', 10).glyphs(), 'digits with tnum').to.deep.equal(
      shapeText(numberFont, '١٢', 10).glyphs(),
    );
    expect(shapeText(numberFont, '١٢', 10).glyphs(), 'tnum changes them').not.to.deep.equal(
      shapeText(arabic, '١٢', 10).glyphs(),
    );
  });

  it('keeps the digits of a run in visual order', () => {
    const face = { ...font, numberFont: font };
    const clusters = (text: string) =>
      shapeText(face, text, 10)
        .glyphs()
        .map(({ cluster }) => cluster);
    expect(clusters('A12B'), 'left to right').to.deep.equal([0, 1, 2, 3]);
    // N'Ko digits stay in the same right-to-left run as the surrounding letters.
    expect(clusters('ߊ߁ߊ'), 'right to left').to.deep.equal([2, 1, 0]);
  });

  it("glyphs returns each glyph's outline and advance in px", () => {
    const glyphs = shapeText(font, 'AV', 100).glyphs();
    expect(glyphs.map(({ x }) => x)).to.deep.equal([0, glyphs[0].advance]);
    expect(glyphs[0].advance + glyphs[1].advance).to.be.closeTo(shapeText(font, 'AV', 100).width, 1e-9);
    const xs = glyphs[0].outline.flatMap(({ values }) => values.filter((_, i) => i % 2 === 0));
    const { left, right } = shapeText(font, 'A', 100).inkBox();
    expect([Math.min(...xs), Math.max(...xs)]).to.deep.equal([left, right]);
  });
});

describe('FontFace', () => {
  it('features returns names in the requested language or English', () => {
    const findFeature = (language: string, tag: string) =>
      arabic.primary.features(language).find((feature) => feature.tag === tag);
    const tags = arabic.primary.features('ar').map(({ tag }) => tag);
    expect(tags).to.include.members(['init', 'ss01', 'ss02', 'ss03', 'ss04', 'ss05', 'ss06', 'ss07']);
    expect(findFeature('ar', 'ss01')).to.deep.equal({ tag: 'ss01', name: 'حروف مهملة (بلا نقاط)' });
    expect(findFeature('fr', 'ss01'), 'English fallback').to.deep.equal({ tag: 'ss01', name: 'Dot-less Letter Forms' });
    expect(findFeature('ar', 'init')).to.deep.equal({ tag: 'init', name: undefined });
  });

  it('familyName reads the family name from font data', () => {
    expect(familyName(arabic.primary.data)).to.equal('Astrolabe');
  });
});

describe('FontFaceSet', () => {
  it('keeps distinct faces in the same family and adds each face only once', () => {
    const original = arabic.primary;
    const elongated = new FontFace(original.family, original.data, { variationSettings: "'MSHQ' 200" });
    const set = new FontFaceSet([original]).add(elongated).add(original);
    expect(set.size).to.equal(2);
    expect([...set]).to.deep.equal([original, elongated]);
    expect(set.has(original)).to.equal(true);
    expect(set.delete(elongated)).to.equal(true);
    expect(set.has(original)).to.equal(true);
    expect(set.has(elongated)).to.equal(false);
  });

  it('falls back to the unqualified family when a language-specific face is missing', () => {
    const set = new FontFaceSet([font.primary, new FontFace('ar serif', arabic.primary.data)]);
    expect(fontFor(set, 'serif', 'ar')!.primary.family).to.equal('ar serif');
    expect(fontFor(set, 'serif', 'en')).to.equal(undefined);
    expect(fontFor(set, 'Nimbus Roman', 'ar')!.primary).to.equal(font.primary);
  });
});
