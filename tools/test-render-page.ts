// Compare one page per process to release resvg's buffers between pages. Pass --update to replace the reference.
//
// node --import tsx test-render-page.ts <case> <component> [--update]

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import type { Astrolabe } from '../src/Astrolabe.ts';
import { BackPrintEngine } from '../src/generator/printengines/svg/BackPrintEngine.ts';
import { FrontPrintEngine } from '../src/generator/printengines/svg/FrontPrintEngine.ts';
import { RetePrintEngine } from '../src/generator/printengines/svg/RetePrintEngine.ts';
import { RulePrintEngine } from '../src/generator/printengines/svg/RulePrintEngine.ts';
import { AdvancedHoraryQuadrant } from '../src/generator/printengines/svg/extras/horary/AdvancedHoraryQuadrant.ts';
import { BasicHoraryQuadrant } from '../src/generator/printengines/svg/extras/horary/BasicHoraryQuadrant.ts';
import { EqualHours } from '../src/generator/printengines/svg/extras/horary/EqualHours.ts';
import { SineQuadrant } from '../src/generator/printengines/svg/extras/sine/SineQuadrant.ts';
import { VernierSineQuadrant } from '../src/generator/printengines/svg/extras/sine/VernierSineQuadrant.ts';
import { UniversalPrintEngine } from '../src/generator/printengines/svg/extras/universal/UniversalPrintEngine.ts';
import { Font } from '../src/generator/printengines/svg/util/Font.ts';
import { ROOT, loadCases, makeAstrolabe } from './cases.ts';
import {
  colorsFromRGB,
  hasColors,
  maskFromRGBA,
  readColors,
  readMask,
  writeColors,
  writeIndexed,
  writeMask,
} from './mask.ts';

const EXPECTATIONS_DIR = path.join(ROOT, 'test', 'expectations');
const OUT_DIR = path.join(ROOT, 'test', 'out');
const FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'urw-base35', 'NimbusRoman-Regular.otf');
const SYMBOLS_FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'noto', 'NotoSansSymbols-Regular.ttf');

const RADIUS = 2; // pixels an ink pixel may be off and still match

const RENDERERS: Record<string, (font: Font, astrolabe: Astrolabe) => string> = {
  AstrolabeFront: (font, astrolabe) => new FrontPrintEngine(font).createFront(astrolabe),
  AstrolabeBack: (font, astrolabe) => new BackPrintEngine(font).createBack(astrolabe),
  AstrolabeRete: (font, astrolabe) => new RetePrintEngine(font).createRete(astrolabe),
  AstrolabeRules: (font, astrolabe) => new RulePrintEngine(font).createCombinedSheet(astrolabe, true),
  AstrolabeRulesSheet: (font, astrolabe) => new RulePrintEngine(font).buildRulesSheet(astrolabe),
  AstrolabeAlidadeSheet: (font, astrolabe) =>
    new RulePrintEngine(font).buildAlidadeSheet(astrolabe, astrolabe.counterChanged),
  UniversalPlate: (font, astrolabe) => new UniversalPrintEngine(font).createPlate(astrolabe),
  UniversalPlateRete: (font, astrolabe) => new UniversalPrintEngine(font).createRete(astrolabe),
  UniversalPlateRegula: (font, astrolabe) => new UniversalPrintEngine(font).createRegula(astrolabe),
  BasicHoraryQuadrant: (font) => new BasicHoraryQuadrant(font).printQuadrant(),
  AdvancedHoraryQuadrant: (font, astrolabe) => new AdvancedHoraryQuadrant(font).printQuadrant(astrolabe),
  SineQuadrant: (font, astrolabe) => new SineQuadrant(font).printQuadrant(false, astrolabe.epochYear),
  ColorSineQuadrant: (font, astrolabe) => new SineQuadrant(font).printQuadrant(true, astrolabe.epochYear),
  VernierSineQuadrant: (font, astrolabe) => new VernierSineQuadrant(font).printQuadrant(astrolabe.epochYear),
  EqualHoursQuadrantBack: (font, astrolabe) => new EqualHours(font, astrolabe, false, false).createQuadrantBack(),
  EqualHoursQuadrantFront: (font, astrolabe) => new EqualHours(font, astrolabe, true, false).createQuadrantFront(),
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

const [caseName, component, flag] = process.argv.slice(2);
const update = flag === '--update';
const render = RENDERERS[component];
if (!render) {
  console.log(JSON.stringify({ skipped: true }));
  process.exit(0);
}

const meta = JSON.parse(readFileSync(path.join(EXPECTATIONS_DIR, 'meta.json'), 'utf8'));
const testCase = loadCases().find((c) => c.name === caseName);
if (!testCase) throw new Error(`Unknown case ${caseName}`);

const expectedDir = path.join(EXPECTATIONS_DIR, caseName);

const outDir = path.join(OUT_DIR, caseName);
mkdirSync(outDir, { recursive: true });
const svg = render(
  new Font(readFileSync(FONT_FILE), new Font(readFileSync(SYMBOLS_FONT_FILE))),
  makeAstrolabe(testCase.settings, meta.year),
);
writeFileSync(path.join(outDir, `${component}.svg`), svg);

const rendered = new Resvg(svg, {
  fitTo: { mode: 'width', value: Math.round((612 / 72) * meta.dpi) },
  background: 'white',
  font: { fontFiles: [FONT_FILE, SYMBOLS_FONT_FILE], loadSystemFonts: false, defaultFontFamily: 'Nimbus Roman' },
}).render();
const actual = maskFromRGBA(rendered.width, rendered.height, rendered.pixels, meta);
const actualColors = colorsFromRGB(rendered.width, rendered.height, rendered.pixels, 4, meta);
// Pages without a colours file are monochrome.
const colorsFile = path.join(expectedDir, `${component}.colors.png`);

if (update) {
  mkdirSync(expectedDir, { recursive: true });
  writeMask(path.join(expectedDir, `${component}.png`), actual);
  if (hasColors(actualColors)) writeColors(colorsFile, actualColors);
  else rmSync(colorsFile, { force: true });
  console.log(JSON.stringify({ updated: true }));
  process.exit(0);
}

const expectedFile = path.join(expectedDir, `${component}.png`);
if (!existsSync(expectedFile)) {
  writeMask(path.join(outDir, `${component}.png`), actual);
  writeColors(path.join(outDir, `${component}.colors.png`), actualColors);
  console.log(JSON.stringify({ missing: true }));
  process.exit(0);
}
const expected = readMask(expectedFile);
const { width, height } = expected;
if (width !== actual.width || height !== actual.height) {
  throw new Error(`size ${actual.width}x${actual.height}, expected ${width}x${height}`);
}

const expectedColors = existsSync(colorsFile)
  ? readColors(colorsFile)
  : { width, height, hue: new Uint8Array(width * height), weakHue: new Uint8Array(width * height) };

// palette: 0 white, 1 ink in both, 2 marks in both, 3 expected ink missing from ours,
// 4 extra ink in ours, 5 expected marks missing from ours, 6 extra marks in ours,
// 7 expected colour missing from ours, 8 extra colour in ours
const diff = new Uint8Array(width * height);
const result = { ink: { missing: 0, extra: 0 }, marks: { missing: 0, extra: 0 }, colors: { missing: 0, extra: 0 } };
// A nearby weak mark in the other image is enough for a match.
for (const [layer, matcher, both, missing, extra] of [
  ['ink', 'ink', 1, 3, 4],
  ['marks', 'weakMarks', 2, 5, 6],
] as const) {
  const nearExpected = dilate(expected[matcher], width, height);
  const nearActual = dilate(actual[matcher], width, height);
  for (let i = 0; i < diff.length; i++) {
    if (expected[layer][i]) {
      if (nearActual[i]) diff[i] = both;
      else {
        diff[i] = missing;
        result[layer].missing++;
      }
    } else if (actual[layer][i] && !nearExpected[i]) {
      diff[i] = extra;
      result[layer].extra++;
    }
  }
}
// Match each hue against weak pixels of that hue.
const present = new Uint8Array(7);
for (let i = 0; i < diff.length; i++) present[expectedColors.hue[i]] = present[actualColors.hue[i]] = 1;
const hues = [1, 2, 3, 4, 5, 6].filter((h) => present[h]);
const layer = (values: Uint8Array, h: number) => values.map((v) => (v === h ? 1 : 0));
// Where lines of different hues cross, each renderer blends them into in-between hues
// at slightly different pixels, so an image's hues are not checked where it has more
// than one hue within the matching radius.
const expectedHues = new Uint8Array(width * height);
const actualHues = new Uint8Array(width * height);
for (const h of hues) {
  const nearExpected = dilate(layer(expectedColors.hue, h), width, height);
  const nearActual = dilate(layer(actualColors.hue, h), width, height);
  for (let i = 0; i < diff.length; i++) {
    expectedHues[i] += nearExpected[i];
    actualHues[i] += nearActual[i];
  }
}
for (const h of hues) {
  const expectedHue = layer(expectedColors.hue, h);
  const actualHue = layer(actualColors.hue, h);
  const nearExpected = dilate(layer(expectedColors.weakHue, h), width, height);
  const nearActual = dilate(layer(actualColors.weakHue, h), width, height);
  for (let i = 0; i < diff.length; i++) {
    if (expectedHue[i] && !nearActual[i] && expectedHues[i] < 2) {
      diff[i] = 7;
      result.colors.missing++;
    } else if (actualHue[i] && !nearExpected[i] && actualHues[i] < 2) {
      diff[i] = 8;
      result.colors.extra++;
    }
  }
}
if (Object.values(result).some(({ missing, extra }) => missing || extra)) {
  writeMask(path.join(outDir, `${component}.png`), actual);
  writeColors(path.join(outDir, `${component}.colors.png`), actualColors);
  writeIndexed(
    path.join(outDir, `${component}.diff.png`),
    width,
    height,
    [
      [255, 255, 255],
      [210, 210, 210],
      [120, 120, 120],
      [255, 60, 60],
      [60, 60, 255],
      [150, 0, 0],
      [0, 0, 150],
      [255, 140, 0],
      [150, 0, 255],
    ],
    diff,
  );
}
console.log(JSON.stringify(result));
