import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../src/astrolabe.ts';
import type { Font } from '../src/graphics/font.ts';
import * as BackPrintEngine from '../src/pages/back-print-engine.ts';
import * as FrontPrintEngine from '../src/pages/front-print-engine.ts';
import * as RetePrintEngine from '../src/pages/rete-print-engine.ts';
import * as RulePrintEngine from '../src/pages/rule-print-engine.ts';
import * as AdvancedHoraryQuadrant from '../src/pages/advanced-horary-quadrant.ts';
import * as BasicHoraryQuadrant from '../src/pages/basic-horary-quadrant.ts';
import * as EqualHours from '../src/pages/equal-hours.ts';
import * as SineQuadrant from '../src/pages/sine-quadrant.ts';
import * as VernierSineQuadrant from '../src/pages/vernier-sine-quadrant.ts';
import * as UniversalPrintEngine from '../src/pages/universal-print-engine.ts';
import { ROOT, loadFont } from './helpers.ts';

const CASES_DIR = path.join(ROOT, 'test', 'cases');
/** Use a fixed year so test output doesn't change from year to year. */
const YEAR = 2026;

const RENDERERS: Record<string, (font: Font, astrolabe: Astrolabe) => string> = {
  AstrolabeFront: (font, astrolabe) => FrontPrintEngine.createFront(font, astrolabe),
  AstrolabeBack: (font, astrolabe) => BackPrintEngine.createBack(font, astrolabe),
  AstrolabeRete: (font, astrolabe) => RetePrintEngine.createRete(font, astrolabe),
  AstrolabeRules: (font, astrolabe) => RulePrintEngine.createCombinedSheet(font, astrolabe, true),
  AstrolabeRulesSheet: (font, astrolabe) => RulePrintEngine.buildRulesSheet(font, astrolabe),
  AstrolabeAlidadeSheet: (font, astrolabe) =>
    RulePrintEngine.buildAlidadeSheet(font, astrolabe, astrolabe.counterChanged),
  UniversalPlate: (font, astrolabe) => UniversalPrintEngine.createPlate(font, astrolabe),
  UniversalPlateRete: (font, astrolabe) => UniversalPrintEngine.createRete(font, astrolabe),
  UniversalPlateRegula: (font, astrolabe) => UniversalPrintEngine.createRegula(font, astrolabe),
  BasicHoraryQuadrant: (font) => BasicHoraryQuadrant.printQuadrant(font),
  AdvancedHoraryQuadrant: (font, astrolabe) => AdvancedHoraryQuadrant.printQuadrant(font, astrolabe),
  SineQuadrant: (font, astrolabe) => SineQuadrant.printQuadrant(font, false, astrolabe.epochYear),
  ColorSineQuadrant: (font, astrolabe) => SineQuadrant.printQuadrant(font, true, astrolabe.epochYear),
  VernierSineQuadrant: (font, astrolabe) => VernierSineQuadrant.printQuadrant(font, astrolabe.epochYear),
  EqualHoursQuadrantBack: (font, astrolabe) => EqualHours.createQuadrantBack(font, astrolabe, false, false),
  EqualHoursQuadrantFront: (font, astrolabe) => EqualHours.createQuadrantFront(font, astrolabe, true, false),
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
    } else if (key in astrolabe) {
      (astrolabe as unknown as Record<string, unknown>)[key] = value;
    } else {
      throw new Error(`Unknown setting ${key}`);
    }
  }
  return astrolabe;
}

const font = loadFont();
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
        await expect(render(font, makeAstrolabe(settings))).toMatchFileSnapshot(
          `expectations/${name}/${component}.svg`,
        );
      });
    }
  });
}
