// Compare a page with its reference mask. A fresh process per page lets the OS reclaim resvg's native buffers.
//
// node parity-page.js <case> <component>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import type { Astrolabe } from '../src/Astrolabe.ts';
import { BackPrintEngine } from '../src/generator/printengines/svg/BackPrintEngine.ts';
import { FrontPrintEngine } from '../src/generator/printengines/svg/FrontPrintEngine.ts';
import { RetePrintEngine } from '../src/generator/printengines/svg/RetePrintEngine.ts';
import { RulePrintEngine } from '../src/generator/printengines/svg/RulePrintEngine.ts';
import { UniversalPrintEngine } from '../src/generator/printengines/svg/extras/universal/UniversalPrintEngine.ts';
import { Font } from '../src/generator/printengines/svg/util/Font.ts';
import { loadCases, makeAstrolabe } from './cases.ts';
import { ROOT } from './java.ts';
import { maskFromRGBA, readMask, writeIndexed, writeMask } from './mask.ts';

const GOLDEN_DIR = path.join(ROOT, 'test', 'golden');
const OUT_DIR = path.join(ROOT, 'test', 'out');
const FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'urw-base35', 'NimbusRoman-Regular.otf');

const RADIUS = 2; // pixels an ink pixel may be off and still match

const RENDERERS: Record<string, (font: Font, astrolabe: Astrolabe) => string> = {
  AstrolabeFront: (font, astrolabe) => new FrontPrintEngine(font).createFront(astrolabe),
  AstrolabeBack: (font, astrolabe) => new BackPrintEngine(font).createBack(astrolabe),
  AstrolabeRete: (font, astrolabe) => new RetePrintEngine(font).createRete(astrolabe),
  AstrolabeRules: (font, astrolabe) => new RulePrintEngine(font).createCombinedSheet(astrolabe, true),
  AstrolabeRulesSheet: (font, astrolabe) => new RulePrintEngine(font).buildRulesSheet(astrolabe, astrolabe.counterChanged),
  AstrolabeAlidadeSheet: (font, astrolabe) => new RulePrintEngine(font).buildAlidadeSheet(astrolabe, astrolabe.counterChanged),
  UniversalPlate: (font, astrolabe) => new UniversalPrintEngine(font).createPlate(astrolabe),
  UniversalPlateRete: (font, astrolabe) => new UniversalPrintEngine(font).createRete(astrolabe),
  UniversalPlateRegula: (font, astrolabe) => new UniversalPrintEngine(font).createRegula(astrolabe),
};

function dilate(layer: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!layer[y * width + x]) continue;
      for (let ny = Math.max(0, y - RADIUS); ny <= Math.min(height - 1, y + RADIUS); ny++) {
        out.fill(1, ny * width + Math.max(0, x - RADIUS), ny * width + Math.min(width - 1, x + RADIUS) + 1);
      }
    }
  }
  return out;
}

const [caseName, component] = process.argv.slice(2);
const render = RENDERERS[component];
if (!render) {
  console.log(JSON.stringify({ skipped: true }));
  process.exit(0);
}

const meta = JSON.parse(readFileSync(path.join(GOLDEN_DIR, 'meta.json'), 'utf8'));
const testCase = loadCases().find((c) => c.name === caseName);
if (!testCase) throw new Error(`Unknown case ${caseName}`);

const outDir = path.join(OUT_DIR, caseName);
mkdirSync(outDir, { recursive: true });
const svg = render(new Font(readFileSync(FONT_FILE)), makeAstrolabe(testCase.settings, meta.year));
writeFileSync(path.join(outDir, `${component}.svg`), svg);

const rendered = new Resvg(svg, {
  fitTo: { mode: 'width', value: Math.round((612 / 72) * meta.dpi) },
  background: 'white',
  font: { fontFiles: [FONT_FILE], loadSystemFonts: false, defaultFontFamily: 'Nimbus Roman' },
}).render();
const actual = maskFromRGBA(rendered.width, rendered.height, rendered.pixels, meta);
const golden = readMask(path.join(GOLDEN_DIR, caseName, `${component}.png`));
const { width, height } = golden;
if (width !== actual.width || height !== actual.height) {
  throw new Error(`size ${actual.width}x${actual.height}, golden ${width}x${height}`);
}

// palette: 0 white, 1 ink in both, 2 marks in both, 3 golden ink missing from ours,
// 4 extra ink in ours, 5 golden marks missing from ours, 6 extra marks in ours
const diff = new Uint8Array(width * height);
const result = { ink: { missing: 0, extra: 0 }, marks: { missing: 0, extra: 0 } };
// A nearby weak mark in the other image is enough for a match.
for (const [layer, matcher, both, missing, extra] of [['ink', 'ink', 1, 3, 4], ['marks', 'weakMarks', 2, 5, 6]] as const) {
  const nearGolden = dilate(golden[matcher], width, height);
  const nearActual = dilate(actual[matcher], width, height);
  for (let i = 0; i < diff.length; i++) {
    if (golden[layer][i]) {
      if (nearActual[i]) diff[i] = both;
      else {
        diff[i] = missing;
        result[layer].missing++;
      }
    } else if (actual[layer][i] && !nearGolden[i]) {
      diff[i] = extra;
      result[layer].extra++;
    }
  }
}
if (result.ink.missing || result.ink.extra || result.marks.missing || result.marks.extra) {
  writeMask(path.join(outDir, `${component}.png`), actual);
  writeIndexed(path.join(outDir, `${component}.diff.png`), width, height,
    [[255, 255, 255], [210, 210, 210], [120, 120, 120], [255, 60, 60], [60, 60, 255], [150, 0, 0], [0, 0, 150]], diff);
}
console.log(JSON.stringify(result));
