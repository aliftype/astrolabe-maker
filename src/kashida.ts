import { type CompiledPatternSet, builtinPatternSet, findKashidaPoints, segmentJoinedRuns } from 'raqim-kashida';

import { type FontFamily, withVariations } from './graphics/font.ts';
import { shapeText } from './graphics/text-layout.ts';

/** Insert after the grapheme cluster at `index`. Priorities range from 0 to 9. */
interface KashidaPoint {
  index: number;
  priority: number;
}

/** The simple-font patterns suit Kufic. */
let simplePatterns: CompiledPatternSet | undefined;

/**
 * Insert one kashida at the highest-priority position in each joined run. Skip runs that can stretch along the
 * supplied font axis. If no position qualifies, return the cleaned text. Initialise raqim-kashida before calling.
 */
export function insertKashida(text: string, face?: FontFamily): string {
  const boundaries = segmentJoinedRuns(text);
  return Array.from(boundaries.subarray(1), (end, i) => {
    const run = text.slice(boundaries[i], end);
    const cleaned = run.replaceAll('\u{640}', '');
    return face && stretchesByItself(face, cleaned) ? cleaned : insertKashidaInRun(run);
  }).join('');
}

/** Cached faces at both ends of the elongation axis. */
const AXIS_ENDS = new WeakMap<FontFamily, [FontFamily, FontFamily]>();

/** Can the letters stretch without an extra kashida? */
function stretchesByItself(face: FontFamily, text: string): boolean {
  const axis = face.primary.axes[ELONGATION_AXIS];
  if (!axis) return false;
  if (!AXIS_ENDS.has(face)) {
    const ends = [axis.min, axis.max].map((value) => withVariations(face, `'${ELONGATION_AXIS}' ${value}`));
    AXIS_ENDS.set(face, ends as [FontFamily, FontFamily]);
  }
  const [narrowest, widest] = AXIS_ENDS.get(face)!;
  return shapeText(widest, text, 1000).width - shapeText(narrowest, text, 1000).width > 1;
}

/** Insert a kashida at the best available position in the cleaned run. */
function insertKashidaInRun(run: string): string {
  simplePatterns ??= builtinPatternSet('arabic-simple')!;
  const [cleaned, points]: [string, KashidaPoint[]] = findKashidaPoints(run, simplePatterns, true);
  if (!points.length) return cleaned;
  const best = points.reduce((point, next) => (next.priority > point.priority ? next : point));
  const graphemes = Array.from(
    new Intl.Segmenter('ar', { granularity: 'grapheme' }).segment(cleaned),
    ({ segment }) => segment,
  );
  return [...graphemes.slice(0, best.index + 1), '\u{640}', ...graphemes.slice(best.index + 1)].join('');
}

/** The Astrolabe font's Mashq axis elongates letters and kashidas. */
const ELONGATION_AXIS = 'MSHQ';

/**
 * Stretch the ink to fit the available width. Use the narrowest face if none fits and leave fonts without an
 * elongation axis unchanged.
 */
export function elongate(face: FontFamily, text: string, size: number, maxWidth: number): FontFamily {
  return elongateWithin(
    face,
    (elongated) => {
      const { left, right } = shapeText(elongated, text, size).inkBox();
      return right - left;
    },
    maxWidth,
  );
}

/** Choose kashidas and an axis value that fit the text to the requested width. */
export function stretch(
  face: FontFamily,
  text: string,
  size: number,
  maxWidth: number,
): { text: string; face: FontFamily } {
  const inkWidth = ([withKashidas]: string[], elongated: FontFamily) => {
    const { left, right } = shapeText(elongated, withKashidas, size).inkBox();
    return right - left;
  };
  const {
    texts: [stretched],
    face: elongated,
  } = stretchWithin(face, [text], inkWidth, maxWidth);
  return { text: stretched, face: elongated };
}

/**
 * First add kashidas only to runs whose letters cannot stretch. If the result falls short by at least half a unit,
 * try every run. Fit all runs at the same axis value.
 */
export function stretchWithin(
  face: FontFamily,
  texts: string[],
  width: (texts: string[], elongated: FontFamily) => number,
  maxWidth: number,
): { texts: string[]; face: FontFamily } {
  const fill = (withKashidas: string[]) => ({
    texts: withKashidas,
    face: elongateWithin(face, (elongated) => width(withKashidas, elongated), maxWidth),
  });
  const letters = fill(texts.map((text) => insertKashida(text, face)));
  return maxWidth - width(letters.texts, letters.face) < 0.5 ? letters : fill(texts.map((text) => insertKashida(text)));
}

/**
 * Use the largest axis value that fits maxWidth, or the minimum if none fits. Leave fonts without this axis
 * unchanged.
 */
export function elongateWithin(
  face: FontFamily,
  width: (elongated: FontFamily) => number,
  maxWidth: number,
): FontFamily {
  if (!face.primary.axes[ELONGATION_AXIS]) return face;
  const elongated = (value: number) => withVariations(face, `'${ELONGATION_AXIS}' ${value}`);
  let { min: low, max: high } = face.primary.axes[ELONGATION_AXIS];
  while (high - low > 0.1) {
    const value = (low + high) / 2;
    if (width(elongated(value)) > maxWidth) high = value;
    else low = value;
  }
  return elongated(Math.floor(low * 10) / 10);
}
