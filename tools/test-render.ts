// Compare rendered SVGs with test/expectations and save a copy in test/out. Select <case> or <case>/<component> and
// pass --update to replace its references.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Astrolabe } from '../src/astrolabe.ts';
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
import { Font } from '../src/graphics/font.ts';
import { ROOT, loadCases, makeAstrolabe } from './cases.ts';

const EXPECTATIONS_DIR = path.join(ROOT, 'test', 'expectations');
const OUT_DIR = path.join(ROOT, 'test', 'out');
const FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'urw-base35', 'NimbusRoman-Regular.otf');
const SYMBOLS_FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'noto', 'NotoSansSymbols-Regular.ttf');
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

const args = process.argv.slice(2);
const update = args.includes('--update');
const picks = args.filter((arg) => arg !== '--update');
if (update && !picks.length) throw new Error('Specify pages to update with --update');
const cases = loadCases();
const labels = cases.flatMap((testCase) => [
  testCase.name,
  ...testCase.components.map((component) => `${testCase.name}/${component}`),
]);
for (const pick of picks) if (!labels.includes(pick)) throw new Error(`Unknown page ${pick}`);

const font = new Font(readFileSync(FONT_FILE), new Font(readFileSync(SYMBOLS_FONT_FILE)));

let failures = 0;
for (const testCase of cases) {
  for (const component of testCase.components) {
    const label = `${testCase.name}/${component}`;
    if (picks.length && !picks.includes(testCase.name) && !picks.includes(label)) continue;
    const render = RENDERERS[component];
    if (!render) {
      console.log(`skip  ${label} (no renderer)`);
      continue;
    }
    const svg = render(font, makeAstrolabe(testCase.settings, YEAR));
    mkdirSync(path.join(OUT_DIR, testCase.name), { recursive: true });
    writeFileSync(path.join(OUT_DIR, testCase.name, `${component}.svg`), svg);
    const expectedFile = path.join(EXPECTATIONS_DIR, testCase.name, `${component}.svg`);
    if (update) {
      mkdirSync(path.dirname(expectedFile), { recursive: true });
      writeFileSync(expectedFile, svg);
      console.log(`updated ${label}`);
    } else if (!existsSync(expectedFile)) {
      failures++;
      console.log(`FAIL  ${label}  missing expected SVG`);
    } else if (readFileSync(expectedFile, 'utf8') !== svg) {
      failures++;
      console.log(`FAIL  ${label}  differs from expected SVG`);
    } else {
      console.log(`ok    ${label}`);
    }
  }
}
process.exitCode = failures ? 1 : 0;
