// Compare a page with its reference mask. A fresh process per page lets the OS reclaim resvg's native buffers.
//
// node parity-page.js <case> <component>

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { Resvg } from '@resvg/resvg-js';

import type { Astrolabe } from '../src/Astrolabe.ts';
import { BackPrintEngine } from '../src/generator/printengines/svg/BackPrintEngine.ts';
import { FrontPrintEngine } from '../src/generator/printengines/svg/FrontPrintEngine.ts';
import { Font } from '../src/generator/printengines/svg/util/Font.ts';
import { loadCases, makeAstrolabe } from './cases.ts';
import { ROOT } from './java.ts';
import { type Mask, inkMaskFromRGBA, readMask, writeIndexed } from './mask.ts';

const GOLDEN_DIR = path.join(ROOT, 'test', 'golden');
const OUT_DIR = path.join(ROOT, 'test', 'out');
const FONT_FILE = path.join(ROOT, 'assets', 'fonts', 'urw-base35', 'NimbusRoman-Regular.otf');

const RADIUS = 2; // pixels an ink pixel may be off and still match

const RENDERERS: Record<string, (font: Font, astrolabe: Astrolabe) => string> = {
  AstrolabeFront: (font, astrolabe) => new FrontPrintEngine(font).createFront(astrolabe),
  AstrolabeBack: (font, astrolabe) => new BackPrintEngine(font).createBack(astrolabe),
};

function dilate(mask: Mask): Uint8Array {
  const { width, height, ink } = mask;
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!ink[y * width + x]) continue;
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
const actual = inkMaskFromRGBA(rendered.width, rendered.height, rendered.pixels, meta.ink);
const golden = readMask(path.join(GOLDEN_DIR, caseName, `${component}.png`));
if (golden.width !== actual.width || golden.height !== actual.height) {
  throw new Error(`size ${actual.width}x${actual.height}, golden ${golden.width}x${golden.height}`);
}

const nearGolden = dilate(golden);
const nearActual = dilate(actual);
// palette: 0 white, 1 ink in both, 2 golden ink missing from ours, 3 extra ink in ours
const diff = new Uint8Array(golden.width * golden.height);
let missing = 0;
let extra = 0;
for (let i = 0; i < diff.length; i++) {
  if (golden.ink[i]) {
    if (nearActual[i]) diff[i] = 1;
    else {
      diff[i] = 2;
      missing++;
    }
  } else if (actual.ink[i] && !nearGolden[i]) {
    diff[i] = 3;
    extra++;
  }
}
if (missing || extra) {
  writeFileSync(path.join(outDir, `${component}.png`), rendered.asPng());
  writeIndexed(path.join(outDir, `${component}.diff.png`), golden.width, golden.height,
    [[255, 255, 255], [200, 200, 200], [220, 0, 0], [0, 0, 220]], diff);
}
console.log(JSON.stringify({ missing, extra }));
