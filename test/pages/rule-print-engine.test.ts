import { SVGPathData } from 'svg-pathdata';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { MM } from '../../src/graphics/graphics-context.ts';
import { Location } from '../../src/location.ts';
import { ALIDADE_LAYER, readPartDrawing } from '../../src/pages/drawing.ts';
import * as RulePrintEngine from '../../src/pages/rule-print-engine.ts';
import { loadFonts, loadKashida, parseDrawing, writtenTexts } from '../helpers.ts';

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

/** Measure the start of the label along the rule from the pivot. */
function placeOf(svg: string, placedText: string): number {
  return writtenTexts(svg).find(({ text }) => text === placedText)!.matrix[4] - 306;
}

/**
 * Returns the left and right slots on the page of an alidade with its pivot at (306, 396), the only closed rectangles
 * stroked on it.
 */
function slotsOf(svg: string) {
  const slots = [...svg.matchAll(/<path d="M(-?[\d.]+) ([\d.]+)L(-?[\d.]+) \2L\3 ([\d.]+)L\1 \4Z" stroke=/g)];
  expect(slots).to.have.length(2);
  return slots.map(([, x, y0, end, y1]) => ({
    nearX: Number(x),
    width: Math.abs(Number(end) - Number(x)),
    ys: [Number(y0), Number(y1)].sort((a, b) => a - b),
  }));
}

/** Distance from the pivot to the nearest edge of the sight foot. */
function nearestFoot(svg: string): number {
  return Math.min(...slotsOf(svg).map(({ nearX }) => Math.abs(nearX - 306)));
}

/** Measure how far the ink extends along the left arm from the pivot. */
function reachOf(svg: string, text: string): number {
  const pattern = new RegExp(
    `aria-label="${text}" transform="matrix\\(([\\d.]+) 0 0 \\1 ([\\d.]+) [\\d.]+\\)" d="([^"]*)"`,
  );
  const [, scale, x, outlines] = svg.match(pattern)!;
  const inkLeft = Math.min(...[...outlines.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map(([, value]) => Number(value)));
  return 306 - (Number(x) + Number(scale) * inkLeft);
}

describe('RulePrintEngine', () => {
  it('keeps the sight slots wide enough for the material and clearance as the arms scale', () => {
    const a = astrolabeWith({ layerThicknesses: { alidade: 2.7 }, clearance: 0.4 });
    const pin = RulePrintEngine.createPinParts(fonts, a).pin;
    for (const materDiameter of [135, 260]) {
      a.materDiameter = materDiameter;
      const arm = RulePrintEngine.createAlidade(fonts, a);
      for (const { width } of slotsOf(arm)) expect(width / MM).to.be.closeTo(3.1, 0.001);
      expect(RulePrintEngine.createPinParts(fonts, a).pin).to.deep.equal(pin);
    }
  });

  it('fits the pin to the assembled layers and the sights to the alidade', () => {
    const a = astrolabeWith({
      materialThickness: 3,
      clearance: 0.2,
      layerThicknesses: { alidade: 2, mater: 4, plate: 1.5, rete: 1, rule: 2.5, washer: 1.2, wedge: 1.8 },
    });
    const sight = RulePrintEngine.sightOf(a, true);
    expect((sight.thickness * a.drawingScale) / MM).to.be.closeTo(2, 1e-9);
    const uniform = astrolabeWith({ materialThickness: 2, clearance: 0.2 });
    expect(RulePrintEngine.createAlidadeTemplate(a)).to.equal(RulePrintEngine.createAlidadeTemplate(uniform));
    expect(RulePrintEngine.createSightParts(fonts, a)).to.deep.equal(RulePrintEngine.createSightParts(fonts, uniform));
    for (const hasRule of [true, false]) {
      a.hasRule = hasRule;
      const { pin } = RulePrintEngine.createPinParts(fonts, a);
      expect(pin.slotStart / MM).to.be.closeTo(hasRule ? 12.2 : 9.7, 1e-9);
      expect(pin.slotWidth / MM).to.be.closeTo(2, 1e-9);
      expect(pin.length / MM).to.be.closeTo(hasRule ? 20.7 : 18.2, 1e-9);
    }
  });

  it('keeps the pin dimensions and cut sheet unchanged when generating spare plates', () => {
    const a = astrolabeWith({ materialThickness: 3 });
    const originalPin = RulePrintEngine.createPinParts(fonts, a).pin;
    const originalSheet = RulePrintEngine.createCombinedSheet(fonts, a);
    const cases: Partial<Astrolabe>[] = [
      { plateMode: 'set', plateSetBy: 'latitudes', plateLatitudeFrom: 21, plateLatitudeTo: 36, plateLatitudeStep: 3 },
      {
        plateMode: 'set',
        plateSetBy: 'places',
        platePlaces: [Location.at('212522N 0394935E', 'Mecca'), Location.at('242800N 0393600E', 'Medina')],
      },
      { plateMode: 'one', showHorizonPlate: true },
    ];
    for (const settings of cases) {
      Object.assign(a, settings);
      expect(RulePrintEngine.createPinParts(fonts, a).pin, JSON.stringify(settings)).to.deep.equal(originalPin);
      expect(RulePrintEngine.createCombinedSheet(fonts, a), JSON.stringify(settings)).to.equal(originalSheet);
    }
  });

  it.each(['classic', 'octagonal'] as const)('scales the wedge length with the %s mater diameter', (shapeOption) => {
    for (const materDiameter of [150, 300]) {
      const a = astrolabeWith({ shapeOption, materDiameter, layerThicknesses: { wedge: 2 } });
      const model = RulePrintEngine.createPinParts(fonts, a);
      const sheet = RulePrintEngine.drawCombinedSheetPage(fonts, a).toLaserPage({ partsOnly: true });
      const cut = new SVGPathData(sheet.paths.at(-1)!.data).getBounds();
      expect((cut.maxX - cut.minX) / MM).to.be.closeTo(0.16 * materDiameter, 0.001);
      expect((cut.maxY - cut.minY) / MM).to.be.closeTo(4, 0.001);
      expect(cut.maxX - 306).to.be.closeTo(-model.rowStart, 0.001);

      const front = RulePrintEngine.drawAssembledPinFrontPage(fonts, a).toLaserPage({ partsOnly: true });
      const wedge = front.paths[1].data;
      const placed = new SVGPathData(wedge).getBounds();
      expect((placed.maxY - placed.minY) / MM).to.be.closeTo(0.16 * materDiameter, 0.001);
      expect((placed.maxX - placed.minX) / MM).to.be.closeTo(2, 0.001);
      expect(model.wedge).to.contain(`d="${wedge}"`);
    }
  });

  it('places the wedge slot after the washer at the chosen material thickness', () => {
    const cases: [thickness: number, hasRule: boolean, slotStart: number, length: number][] = [
      [3, true, 18, 26.5],
      [3, false, 15, 23.5],
      [2.7, true, 16.2, 24.7],
      [1.5, false, 7.5, 16],
      [0.1, true, 0.6, 9.1],
    ];
    for (const [materialThickness, hasRule, slotStart, length] of cases) {
      const a = astrolabeWith({ materialThickness, hasRule, plateMode: 'set', showHorizonPlate: true });
      const parts = RulePrintEngine.createPinParts(fonts, a);
      expect(parts.pin.slotStart / MM).to.be.closeTo(slotStart, 1e-9);
      expect(parts.pin.length / MM).to.be.closeTo(length, 1e-9);
      expect(parts.slotLength / MM).to.be.closeTo(3.5, 1e-9);
    }
  });

  it('uses negative decimal numbers for southern declinations', () => {
    const written = new Set(texts(RulePrintEngine.createRule(fonts, new Astrolabe())));
    expect([...written].sort()).to.deep.equal(['−10', '−20', '0', '10', '20', '30', '40', '50'].sort());
  });

  it('names both halves of the abjad declination scale and counts from the equator without signs or zero', () => {
    const a = astrolabeWith({ scaleNumerals: 'abjad' });
    const written = new Set(texts(RulePrintEngine.createRule(fonts, a)));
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
      const svg = RulePrintEngine.createRule(fonts, astrolabeWith({ scaleNumerals: 'abjad' }, location));
      expect(placeOf(svg, inner), location).to.be.below(placeOf(svg, outer));
    }
  });

  it("numbers the alidade's 60 parts in abjad from 5, with no zero", () => {
    const svg = RulePrintEngine.createAlidade(fonts, astrolabeWith({ scaleNumerals: 'abjad', counterChanged: true }));
    const written = new Set(texts(svg));
    expect([...written].sort()).to.deep.equal(['ه', 'ي', 'يه', 'ك', 'كه', 'ل', 'له', 'م', 'مه', 'ن', 'نه', 'س'].sort());
  });

  it('labels both halves of the declination scale in Arabic', () => {
    const a = astrolabeWith({ inscriptionLanguage: 'ar', scaleNumerals: 'abjad' });
    const written = texts(RulePrintEngine.createRule(fonts, a));
    expect(written).to.include.members(['الميل الشمالي', 'الميل الجنوبي']);
  });

  it('keeps sight slots clear of the bevels at any clearance', () => {
    for (const counterChanged of [true, false]) {
      for (const clearance of [0, 0.5, 1]) {
        const svg = RulePrintEngine.createAlidade(fonts, astrolabeWith({ counterChanged, clearance }));
        for (const { ys } of slotsOf(svg)) {
          // The fiducial line is at the height of the pivot, and the bevels are 5 points wide along it.
          const nearest = Math.min(...ys.map((y) => Math.abs(y - 396)));
          expect(nearest, JSON.stringify({ counterChanged, clearance })).to.be.above(5);
        }
      }
    }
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

  it('determines the alidade style from the custom outline regardless of the selected style', () => {
    for (const counterChanged of [true, false]) {
      const a = astrolabeWith({ counterChanged });
      const drawing = parseDrawing(RulePrintEngine.createAlidadeTemplate(a));
      a.alidadeDrawing = readPartDrawing(drawing, ALIDADE_LAYER, a.materRadius);
      a.counterChanged = !counterChanged;
      expect(RulePrintEngine.isCounterChanged(a)).to.equal(counterChanged);
    }
  });
});
