import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as RulePrintEngine from '../../src/pages/rule-print-engine.ts';
import { loadFonts, loadKashida, writtenTexts } from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

function astrolabeWith(settings: Partial<Astrolabe>, location?: string): Astrolabe {
  const a = Object.assign(new Astrolabe(), settings);
  if (location) a.location.setLocation(location);
  return a;
}

/** Strip spaces from the sheet labels. */
function texts(svg: string): string[] {
  return writtenTexts(svg).map(({ text }) => text.trim());
}

/** Returns where along the rule a text of a sheet of rules starts, from the pivot. */
function placeOf(svg: string, placedText: string): number {
  return writtenTexts(svg).find(({ text }) => text === placedText)!.matrix[4] - 306;
}

describe('RulePrintEngine', () => {
  it('names both halves of the declination scale and counts from the equator without signs or zero', () => {
    const written = new Set(texts(RulePrintEngine.buildRulesSheet(fonts, new Astrolabe())));
    expect([...written].sort()).to.deep.equal(
      ['10', '20', '30', '40', '50', 'Northern declination', 'Southern declination'].sort(),
    );
  });

  it('uses negative numbers for southern declinations on the signed scale', () => {
    const a = astrolabeWith({ hasSignedDeclinations: true });
    const written = new Set(texts(RulePrintEngine.buildRulesSheet(fonts, a)));
    expect([...written].sort()).to.deep.equal(['−10', '−20', '0', '10', '20', '30', '40', '50'].sort());
  });

  it('omits signs from abjad declinations even on the signed scale', () => {
    const a = astrolabeWith({ scaleNumerals: 'abjad', hasSignedDeclinations: true });
    const written = new Set(texts(RulePrintEngine.buildRulesSheet(fonts, a)));
    expect([...written].sort()).to.deep.equal(
      ['ي', 'ك', 'ل', 'م', 'ن', 'Northern declination', 'Southern declination'].sort(),
    );
  });

  it('labels the inner half of the rule as southern in the southern hemisphere', () => {
    const cases: [location: string | undefined, inner: string, outer: string][] = [
      [undefined, 'Northern declination', 'Southern declination'],
      ['333900S 1511200E', 'Southern declination', 'Northern declination'],
    ];
    for (const [location, inner, outer] of cases) {
      const svg = RulePrintEngine.buildRulesSheet(fonts, astrolabeWith({}, location));
      expect(placeOf(svg, inner), location).to.be.below(placeOf(svg, outer));
    }
  });

  it("numbers the alidade's 60 parts in abjad from 5, with no zero", () => {
    const svg = RulePrintEngine.buildAlidadeSheet(fonts, astrolabeWith({ scaleNumerals: 'abjad' }), true);
    const written = new Set(texts(svg));
    expect([...written].sort()).to.deep.equal(['ه', 'ي', 'يه', 'ك', 'كه', 'ل', 'له', 'م', 'مه', 'ن', 'نه', 'س'].sort());
  });

  it('labels both halves of the declination scale in Arabic', () => {
    const a = astrolabeWith({ inscriptionLanguage: 'ar' });
    const written = texts(RulePrintEngine.buildRulesSheet(fonts, a));
    expect(written).to.include.members(['الميل الشمالي', 'الميل الجنوبي']);
  });

  it('draws the selected single or double rule and one alidade on the combined sheet', () => {
    for (const hasSingleRule of [false, true]) {
      const svg = RulePrintEngine.createCombinedSheet(fonts, astrolabeWith({ hasSingleRule }), true);
      const labels = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(([, text]) => text);
      expect(labels.sort(), `single rule: ${hasSingleRule}`).to.deep.equal(
        [hasSingleRule ? 'Single Rule' : 'Double Rule', 'Alidade'].sort(),
      );
    }
  });

  it('uses SVG text for part labels without applying inscription fonts or features', () => {
    for (const [language, names] of [
      ['en', ['Double Rule', 'Alidade']],
      ['ar', ['مسطرة مزدوجة', 'عضادة']],
    ] as const) {
      const a = astrolabeWith({ inscriptionLanguage: language });
      a.inscriptionFonts[language][0].featureSettings = "'hist'";
      const svg = RulePrintEngine.createCombinedSheet(fonts, a, true);
      for (const name of names) {
        const [element] = svg.match(new RegExp(`<text [^>]*>${name}</text>`))!;
        expect(element, name).to.include('font-family="serif"').and.not.include('font-feature-settings');
      }
    }
  });
});
