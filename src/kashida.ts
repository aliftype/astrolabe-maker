import { type CompiledPatternSet, builtinPatternSet, findKashidaPoints, segmentJoinedRuns } from 'raqim-kashida';

import type { Font } from './graphics/font.ts';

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
export function insertKashida(text: string, face?: Font): string {
  const boundaries = segmentJoinedRuns(text);
  return Array.from(boundaries.subarray(1), (end, i) => {
    const run = text.slice(boundaries[i], end);
    const cleaned = run.replaceAll('\u{640}', '');
    return face && stretchesByItself(face, cleaned) ? cleaned : insertKashidaInRun(run);
  }).join('');
}

/** Cached faces at both ends of the elongation axis. */
const AXIS_ENDS = new WeakMap<Font, [Font, Font]>();

/** Can the letters stretch without an extra kashida? */
function stretchesByItself(face: Font, text: string): boolean {
  const axis = face.axes[ELONGATION_AXIS];
  if (!axis) return false;
  if (!AXIS_ENDS.has(face)) {
    const ends = [axis.min, axis.max].map((value) => face.withVariations(`'${ELONGATION_AXIS}' ${value}`));
    AXIS_ENDS.set(face, ends as [Font, Font]);
  }
  const [narrowest, widest] = AXIS_ENDS.get(face)!;
  return widest.stringWidth(text, 1000) - narrowest.stringWidth(text, 1000) > 1;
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
export function elongate(face: Font, text: string, size: number, maxWidth: number): Font {
  return elongateWithin(
    face,
    (elongated) => {
      const { left, right } = elongated.inkBox(text, size);
      return right - left;
    },
    maxWidth,
  );
}

/** Choose kashidas and an axis value that fit the text to the requested width. */
export function stretch(face: Font, text: string, size: number, maxWidth: number): { text: string; face: Font } {
  const inkWidth = ([withKashidas]: string[], elongated: Font) => {
    const { left, right } = elongated.inkBox(withKashidas, size);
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
  face: Font,
  texts: string[],
  width: (texts: string[], elongated: Font) => number,
  maxWidth: number,
): { texts: string[]; face: Font } {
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
export function elongateWithin(face: Font, width: (elongated: Font) => number, maxWidth: number): Font {
  if (!face.axes[ELONGATION_AXIS]) return face;
  const elongated = (value: number) => face.withVariations(`'${ELONGATION_AXIS}' ${value}`);
  let { min: low, max: high } = face.axes[ELONGATION_AXIS];
  while (high - low > 0.1) {
    const value = (low + high) / 2;
    if (width(elongated(value)) > maxWidth) high = value;
    else low = value;
  }
  return elongated(Math.floor(low * 10) / 10);
}
