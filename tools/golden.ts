// Needs a Java 22+ runtime that includes the jdk.compiler module, and Ghostscript.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { type TestCase, loadCases } from './cases.ts';
import { ROOT, compileJava, runJava } from './java.ts';
import { type MaskSettings, colorsFromRGB, hasColors, maskFromGray, readPNM, writeColors, writeMask } from './mask.ts';

export const GOLDEN_DIR = path.join(ROOT, 'test', 'golden');
export const DPI = 300;
export const MASK_SETTINGS: MaskSettings = {
  // Ghostscript draws 0.1pt hairlines at least one pixel wide while resvg anti-aliases
  // them to their true coverage, so faint pixels count as ink.
  ink: 245,
  markRadius: 3,
  // Lines at the edge of a grey fill have little contrast in resvg.
  markContrast: 15,
  weakMarkRadius: 4,
  weakMarkContrast: 10,
  color: 30,
  weakColor: 10,
};

const JAVA_SETTERS: Record<string, string> = {
  userName: 'setUserName',
  degreeInterval: 'setDegreeInterval',
  degreeScaleType: 'setDegreeScaleType',
  showAzimuthLines: 'setShowAzimuthLines',
  showTwilightLines: 'setShowTwilightLines',
  showAllTwilightLines: 'setShowAllTwilightLines',
  showUnequalHoursLines: 'setShowUnequalHoursLines',
  showHousesofHeavenLines: 'setShowHousesofHeavenLines',
  showThrone: 'setShowThrone',
  shapeOption: 'setShapeOption',
  zodiacSymbols: 'setShowZodiacSymbols',
  hourMarkings: 'setHourMarkings',
  showCosine: 'setShowCosine',
  use100: 'setUse100',
  gridPerDegree: 'setGridPerDegree',
  showRadials: 'setShowRadials',
  showArcs: 'setShowArcs',
  showObliqityArc: 'setShowObliqityArc',
  showTimeCorrection: 'setShowTimeCorrection',
  showCotangentScale: 'setShowCotangentScale',
  concentricCalendar: 'setShowConcentricCalendar',
  frontPrintOption: 'setFrontPrintOption',
  showHorizonPlate: 'setShowHorizonPlate',
  showLunarMansions: 'setShowLunarMansions',
  showEquationOfTime: 'setShowEquationOfTime',
  showRegistrationMarks: 'setShowRegistrationMarks',
  reteType: 'setReteType',
  topLeft: 'setTopLeft',
  topRight: 'setTopRight',
  bottomLeft: 'setBottomLeft',
  bottomRight: 'setBottomRight',
  printUniversalAstrolabe: 'setPrintUniversalAstrolabe',
  printAlidadeSheet: 'setPrintAlidadeSheet',
  printRuleSheet: 'setPrintRuleSheet',
  counterChanged: 'setCounterChanged',
  printBasicHoraryQuadrant: 'setPrintBasicHoraryQuadrant',
  printAdvancedHoraryQuadrant: 'setPrintAdvancedHoraryQuadrant',
  printEqualHoursHoraryQuadrant: 'setPrintEqualHoursHoraryQuadrant',
  printSineQuadrant: 'setPrintSineQuadrant',
  printColorSineQuadrant: 'setPrintColorSineQuadrant',
  printAdvancedSineQuadrant: 'setPrintAdvancedSineQuadrant',
};

// Pass only the settings specified by the case so the Java defaults are tested too.
function toProperties(testCase: TestCase, components: string[]): string {
  const lines = [`components=${components.join(',')}`];
  for (const [key, value] of Object.entries(testCase.settings)) {
    if (key === 'location' || key === 'locationName') {
      lines.push(`${key}=${value}`);
    } else if (key in JAVA_SETTERS) {
      lines.push(`${JAVA_SETTERS[key]}=${value}`);
    } else {
      throw new Error(`${testCase.name}: no Java setter for ${key}`);
    }
  }
  return lines.join('\n') + '\n';
}

const casesDir = path.join(ROOT, 'build', 'golden-cases');
rmSync(casesDir, { recursive: true, force: true });
mkdirSync(casesDir, { recursive: true });
const cases = loadCases();

// Pages approved with `npm run approve` keep their goldens; Java draws all the others.
const approved = (caseName: string, component: string) =>
  existsSync(path.join(GOLDEN_DIR, caseName, `${component}.approved.json`));
mkdirSync(GOLDEN_DIR, { recursive: true });
for (const entry of readdirSync(GOLDEN_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = path.join(GOLDEN_DIR, entry.name);
  const testCase = cases.find((c) => c.name === entry.name);
  for (const file of readdirSync(dir)) {
    const component = file.slice(0, file.indexOf('.'));
    if (!testCase?.components.includes(component) || !approved(entry.name, component)) rmSync(path.join(dir, file));
  }
}
for (const testCase of cases) {
  const components = testCase.components.filter((component) => !approved(testCase.name, component));
  if (components.length) writeFileSync(path.join(casesDir, `${testCase.name}.properties`), toProperties(testCase, components));
}

compileJava('Golden.java');
const year = Number(/year=(\d+)/.exec(runJava('Golden', casesDir, GOLDEN_DIR))![1]);

const rendered = path.join(ROOT, 'build', 'golden-render.pnm');
// Some pages (EqualHours) end without showpage; they are rendered as if they had one.
function render(file: string, device: string, showpage: boolean): ReturnType<typeof readPNM> {
  rmSync(rendered, { force: true }); // Fail if Ghostscript omits a page.
  execFileSync('gs', [
    '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE',
    `-sDEVICE=${device}`, `-r${DPI}`, '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4',
    '-dDEVICEWIDTHPOINTS=612', '-dDEVICEHEIGHTPOINTS=792', '-dFIXEDMEDIA',
    `-sOutputFile=${rendered}`,
    file,
    ...(showpage ? [] : ['-c', 'showpage']),
  ]);
  return readPNM(rendered);
}

for (const testCase of cases) {
  const dir = path.join(GOLDEN_DIR, testCase.name);
  if (!existsSync(dir)) continue;
  for (const eps of readdirSync(dir).filter((file) => file.endsWith('.eps'))) {
    const file = path.join(dir, eps);
    const text = readFileSync(file, 'latin1').replace(/^%%CreationDate:.*\n/m, '');
    writeFileSync(file, text, 'latin1');
    const showpage = /\bshowpage\b/.test(text);
    const gray = render(file, 'pgmraw', showpage);
    writeMask(path.join(dir, eps.replace(/\.eps$/, '.png')), maskFromGray(gray.width, gray.height, gray.data, MASK_SETTINGS));
    const rgb = render(file, 'ppmraw', showpage);
    const colors = colorsFromRGB(rgb.width, rgb.height, rgb.data, rgb.channels, MASK_SETTINGS);
    if (hasColors(colors)) writeColors(path.join(dir, eps.replace(/\.eps$/, '.colors.png')), colors);
  }
}
rmSync(rendered, { force: true });

writeFileSync(path.join(GOLDEN_DIR, 'meta.json'), JSON.stringify({ year, dpi: DPI, ...MASK_SETTINGS }, null, 2) + '\n');
console.log(`wrote ${cases.length} cases to ${path.relative(ROOT, GOLDEN_DIR)} (year ${year})`);
