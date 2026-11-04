import { bidiRuns } from 'bidi';
import { describe, expect, it } from 'vitest';

import { type Direction, Font, FontSet, familyName } from '../../src/graphics/font.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();
const font = fonts.get('serif')!;
const arabic = fonts.get('Astrolabe')!;

/** Cluster text in visual order. */
function visualText(face: Font, text: string, direction: Direction = 'inherit'): string {
  const clusters = face.shape(text, 10, { direction, lang: 'inherit' });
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
    const glyphs = font.glyphs('ABC אבג', 10, { direction: 'rtl', lang: 'inherit' });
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

describe('Font', () => {
  it('stringWidth uses the Times-compatible advances', () => {
    expect(font.stringWidth('XII', 10)).to.equal(13.88);
    expect(font.stringWidth('40° 58’', 12)).to.equal((500 + 500 + 400 + 250 + 500 + 500 + 333) * 0.012);
  });

  it('shape splits text into clusters', () => {
    const clusters = font.shape('Sept', 10);
    expect(clusters.map((c) => c.text)).to.deep.equal(['S', 'e', 'p', 't']);
    // Se and pt are kerning pairs.
    expect(clusters.map((c) => c.advance)).to.deep.equal([5.46, 4.44, 4.95, 2.78]);
  });

  it('inkBox encloses the glyph outlines', () => {
    const symbols = fonts.get('Noto Sans Symbols')!;
    expect(symbols.inkBox('\u2648', 1000)).to.deep.equal({ left: 51, right: 879, bottom: 0, top: 725 });
  });

  it('inkBox includes marks at their offsets', () => {
    // The dot of ب is a mark below the letter.
    expect(arabic.inkBox('ب', 750)).to.deep.equal({ left: 0, right: 507, bottom: -125, top: 205 });
  });

  it('shapes text with its feature and variation settings', () => {
    const dotless = new Font('Astrolabe', arabic.data, { featureSettings: "'ss01'" });
    expect(dotless.inkBox('ب', 750), 'without the dot').to.deep.equal({ left: 0, right: 507, bottom: 0, top: 205 });
    const elongated = new Font('Astrolabe', arabic.data, { variationSettings: "'MSHQ' 200" });
    expect(elongated.stringWidth('بـا', 10)).to.be.greaterThan(arabic.stringWidth('بـا', 10));
  });

  it('applies number features to digits and text features to the rest', () => {
    const tabularFont = new Font('Astrolabe', arabic.data, { featureSettings: "'tnum'" });
    const fontWithTextFeatures = new Font('Astrolabe', arabic.data, {
      featureSettings: "'ss01', 'tnum'",
      numberFeatureSettings: 'normal',
    });
    const fontWithNumberFeatures = new Font('Astrolabe', arabic.data, { numberFeatureSettings: "'tnum'" });
    expect(fontWithTextFeatures.inkBox('ب', 750).bottom, 'dotless').to.equal(0);
    expect(fontWithTextFeatures.glyphs('١٢', 10), 'digits without tnum').to.deep.equal(arabic.glyphs('١٢', 10));
    expect(fontWithNumberFeatures.glyphs('١٢', 10), 'digits with tnum').to.deep.equal(tabularFont.glyphs('١٢', 10));
    expect(fontWithNumberFeatures.inkBox('ب', 750).bottom, 'dotted').to.be.lessThan(0);
  });

  it('forNumbers applies number features to all text', () => {
    const font = new Font('Astrolabe', arabic.data, { numberFeatureSettings: "'ss01'" });
    expect(font.forNumbers().inkBox('ب', 750).bottom, 'dotless').to.equal(0);
    expect(font.forNumbers().featureSettings).to.equal("'ss01'");
  });

  it("glyphs returns each glyph's outline and advance in px", () => {
    const glyphs = font.glyphs('AV', 100);
    expect(glyphs.map(({ x }) => x)).to.deep.equal([0, glyphs[0].advance]);
    expect(glyphs[0].advance + glyphs[1].advance).to.be.closeTo(font.stringWidth('AV', 100), 1e-9);
    const xs = glyphs[0].outline.flatMap(({ values }) => values.filter((_, i) => i % 2 === 0));
    const { left, right } = font.inkBox('A', 100);
    expect([Math.min(...xs), Math.max(...xs)]).to.deep.equal([left, right]);
  });

  it('features returns names in the requested language or English', () => {
    const findFeature = (language: string, tag: string) =>
      arabic.features(language).find((feature) => feature.tag === tag);
    const tags = arabic.features('ar').map(({ tag }) => tag);
    expect(tags).to.include.members(['init', 'ss01', 'ss02', 'ss03', 'ss04', 'ss05', 'ss06', 'ss07']);
    expect(findFeature('ar', 'ss01')).to.deep.equal({ tag: 'ss01', name: 'حروف مهملة (بلا نقاط)' });
    expect(findFeature('fr', 'ss01'), 'English fallback').to.deep.equal({ tag: 'ss01', name: 'Dot-less Letter Forms' });
    expect(findFeature('ar', 'init')).to.deep.equal({ tag: 'init', name: undefined });
  });

  it('familyName reads the family name from font data', () => {
    expect(familyName(arabic.data)).to.equal('Astrolabe');
  });
});

describe('FontSet', () => {
  it('keeps distinct faces in a family and supports generic aliases', () => {
    const elongated = new Font('Astrolabe', arabic.data, { variationSettings: "'MSHQ' 200" });
    const set = new FontSet(fonts).add(elongated).add(elongated);
    expect(set.get('arabic')).to.equal(arabic);
    expect(fonts.get('arabic')).to.equal(arabic);
    expect(set.get('serif')!.family).to.equal('Nimbus Roman');
    expect([...set]).to.deep.equal([...fonts, elongated]);
    expect(set.delete(elongated)).to.equal(true);
    expect(set.has(arabic)).to.equal(true);
  });
});
