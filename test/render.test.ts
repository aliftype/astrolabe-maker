import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { Astrolabe } from '../src/astrolabe.ts';
import type { FontFaceSet } from '../src/graphics/font.ts';
import { setInscriptionFonts } from '../src/inscriptions.ts';
import * as BackPrintEngine from '../src/pages/back-print-engine.ts';
import * as FrontPrintEngine from '../src/pages/front-print-engine.ts';
import { readReteDrawing } from '../src/pages/rete-drawing.ts';
import * as RetePrintEngine from '../src/pages/rete-print-engine.ts';
import * as RulePrintEngine from '../src/pages/rule-print-engine.ts';
import * as AdvancedHoraryQuadrant from '../src/pages/advanced-horary-quadrant.ts';
import * as BasicHoraryQuadrant from '../src/pages/basic-horary-quadrant.ts';
import * as EqualHours from '../src/pages/equal-hours.ts';
import * as SineQuadrant from '../src/pages/sine-quadrant.ts';
import * as UniversalPrintEngine from '../src/pages/universal-print-engine.ts';
import { ROOT, loadFonts, loadKashida, parseDrawing } from './helpers.ts';

const CASES_DIR = path.join(ROOT, 'test', 'cases');
/** Use a fixed year so test output doesn't change from year to year. */
const YEAR = 2026;
// Fix today's date too because it determines the Hijri year in the signature.
vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-26T12:00:00Z') });

const RENDERERS: Record<string, (fonts: FontFaceSet, astrolabe: Astrolabe) => string> = {
  AstrolabeMater: (fonts, astrolabe) => FrontPrintEngine.createMater(fonts, astrolabe),
  AstrolabeRing: (fonts, astrolabe) => FrontPrintEngine.createRing(fonts, astrolabe),
  AstrolabeLimb: (fonts, astrolabe) => FrontPrintEngine.createLimb(fonts, astrolabe),
  AstrolabePlate: (fonts, astrolabe) => FrontPrintEngine.createPlate(fonts, astrolabe),
  AstrolabeHorizonPlate: (fonts, astrolabe) => FrontPrintEngine.createPlate(fonts, astrolabe, true),
  AstrolabeBack: (fonts, astrolabe) => BackPrintEngine.createBack(fonts, astrolabe),
  AstrolabeRete: (fonts, astrolabe) => RetePrintEngine.createRete(fonts, astrolabe),
  AstrolabeRules: (fonts, astrolabe) => RulePrintEngine.createCombinedSheet(fonts, astrolabe),
  AstrolabeRulesSheet: (fonts, astrolabe) => RulePrintEngine.buildRulesSheet(fonts, astrolabe),
  AstrolabeAlidadeSheet: (fonts, astrolabe) =>
    RulePrintEngine.buildAlidadeSheet(fonts, astrolabe, astrolabe.counterChanged),
  AstrolabeSightsSheet: (fonts, astrolabe) =>
    RulePrintEngine.buildSightsSheet(fonts, astrolabe, astrolabe.counterChanged),
  AstrolabePinsSheet: (fonts, astrolabe) => RulePrintEngine.buildPinsSheet(fonts, astrolabe),
  AstrolabeAssembledSights: (fonts, astrolabe) => RulePrintEngine.createAssembledSights(fonts, astrolabe),
  AstrolabeAssembledPinFront: (fonts, astrolabe) => RulePrintEngine.createAssembledPinFront(fonts, astrolabe),
  AstrolabeAssembledPinBack: (fonts, astrolabe) => RulePrintEngine.createAssembledPinBack(fonts, astrolabe),
  UniversalPlate: (fonts, astrolabe) => UniversalPrintEngine.createPlate(fonts, astrolabe),
  UniversalPlateRete: (fonts, astrolabe) => UniversalPrintEngine.createRete(fonts, astrolabe),
  UniversalPlateRegula: (fonts, astrolabe) => UniversalPrintEngine.createRegula(fonts, astrolabe),
  BasicHoraryQuadrant: (fonts, astrolabe) => BasicHoraryQuadrant.printQuadrant(fonts, astrolabe),
  AdvancedHoraryQuadrant: (fonts, astrolabe) => AdvancedHoraryQuadrant.printQuadrant(fonts, astrolabe),
  SineQuadrant: (fonts, astrolabe) => SineQuadrant.printQuadrant(fonts, astrolabe, false),
  ColorSineQuadrant: (fonts, astrolabe) => SineQuadrant.printQuadrant(fonts, astrolabe, true),
  VernierSineQuadrant: (fonts, astrolabe) => SineQuadrant.printVernierQuadrant(fonts, astrolabe),
  EqualHoursQuadrantBack: (fonts, astrolabe) => EqualHours.createQuadrantBack(fonts, astrolabe, false, false),
  EqualHoursQuadrantFront: (fonts, astrolabe) => EqualHours.createQuadrantFront(fonts, astrolabe, true, false),
};

interface TestCase {
  components: string[];
  settings: Record<string, string | number | boolean>;
}

function makeAstrolabe(settings: TestCase['settings']): Astrolabe {
  const astrolabe = new Astrolabe();
  astrolabe.epochYear = YEAR;
  for (const [key, value] of Object.entries(settings)) {
    if (key === 'location') {
      astrolabe.location.setLocation(String(value));
      // Leave the place name blank for manually entered coordinates.
      if (!('locationName' in settings)) astrolabe.location.locationName = '';
    } else if (key === 'locationName') {
      astrolabe.location.locationName = String(value);
    } else if (key === 'reteDrawing') {
      // Read the custom rete from the test fixtures.
      const drawing = readFileSync(path.join(ROOT, 'test', 'fixtures', String(value)), 'utf8');
      astrolabe.reteDrawing = readReteDrawing(parseDrawing(drawing), astrolabe.innerLimbRadius);
    } else if (key in astrolabe) {
      (astrolabe as unknown as Record<string, unknown>)[key] = value;
    } else {
      throw new Error(`Unknown setting ${key}`);
    }
  }
  return astrolabe;
}

const fonts = loadFonts();
loadKashida();
const caseFiles = readdirSync(CASES_DIR)
  .filter((file) => file.endsWith('.json'))
  .sort();

for (const file of caseFiles) {
  const name = path.basename(file, '.json');
  const { components, settings }: TestCase = JSON.parse(readFileSync(path.join(CASES_DIR, file), 'utf8'));
  describe(name, () => {
    for (const component of components) {
      it(`${component} matches its expected SVG`, async () => {
        const render = RENDERERS[component];
        if (!render) throw new Error(`No renderer for ${component}`);
        const astrolabe = makeAstrolabe(settings);
        setInscriptionFonts(fonts, astrolabe);
        await expect(render(fonts, astrolabe)).toMatchFileSnapshot(`expectations/${name}/${component}.svg`);
      });
    }
  });
}
