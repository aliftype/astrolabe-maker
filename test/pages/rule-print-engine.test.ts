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

/**
 * Returns the left and right slots on the page of an alidade with its pivot at (306, 396), the only closed rectangles
 * stroked on it: the x of the edge nearer the pivot, and the ys of the ends.
 */
function slotsOf(svg: string): { nearX: number; ys: number[] }[] {
  const slots = [...svg.matchAll(/<path d="M([\d.]+) ([\d.]+)L([\d.]+) \2L\3 ([\d.]+)L\1 \4Z" stroke=/g)];
  expect(slots).to.have.length(2);
  return slots.map(([, x, y0, , y1]) => ({ nearX: Number(x), ys: [Number(y0), Number(y1)].sort((a, b) => a - b) }));
}

/** Distance from the pivot to the nearest edge of the sight foot. */
function nearestFoot(svg: string): number {
  return Math.min(...slotsOf(svg).map(({ nearX }) => Math.abs(nearX - 306)));
}

/** Measure how far the ink extends along the left arm from the pivot. */
function reachOf(svg: string, text: string): number {
  const pattern = new RegExp(`aria-label="${text}" transform="matrix\\(1 0 0 1 ([\\d.]+) [\\d.]+\\)" d="([^"]*)"`);
  const [, x, outlines] = svg.match(pattern)!;
  const inkLeft = Math.min(...[...outlines.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map(([, value]) => Number(value)));
  return 306 - (Number(x) + inkLeft);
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

  it('keeps sights clear of the final scale label for both numeral styles and ring depths', () => {
    const scales: [settings: Partial<Astrolabe>, lastNumber: string][] = [
      [{}, ' 60'],
      [{ scaleNumerals: 'abjad', showZodiacAndCalendar: false }, 'س'],
      [{ scaleNumerals: 'abjad', backScaleLayout: 'cells' }, 'س'],
    ];
    for (const counterChanged of [true, false]) {
      for (const [settings, lastNumber] of scales) {
        const svg = RulePrintEngine.createAlidade(fonts, astrolabeWith({ counterChanged, ...settings }));
        expect(reachOf(svg, lastNumber), JSON.stringify({ counterChanged, ...settings })).to.be.below(nearestFoot(svg));
      }
    }
  });
});
