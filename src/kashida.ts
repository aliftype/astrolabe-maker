import { type CompiledPatternSet, builtinPatternSet, findKashidaPoints, segmentJoinedRuns } from 'raqim-kashida';

import { Font } from './graphics/font.ts';

/** Insert after the grapheme cluster at `index`. Priorities range from 0 to 9. */
interface KashidaPoint {
  index: number;
  priority: number;
}

/** The simple-font patterns suit Kufic. */
let simplePatterns: CompiledPatternSet | undefined;

/**
 * Inserts a kashida (tatweel) in each joined run at the position with the highest priority,
 * using the arabic-simple patterns. Returns the cleaned text if no insertion
 * point is found. Requires raqim-kashida to be initialized.
 */
export function insertKashida(text: string): string {
  const boundaries = segmentJoinedRuns(text);
  return Array.from(boundaries.subarray(1), (end, i) => insertKashidaInRun(text.slice(boundaries[i], end))).join('');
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
 * Returns a face elongated along ELONGATION_AXIS to make the text's ink as wide as possible within the given width.
 * Returns the original face if it has no such axis.
 */
export function elongate(face: Font, text: string, size: number, maxWidth: number): Font {
  if (!face.axes[ELONGATION_AXIS]) return face;
  const elongated = (value: number) =>
    new Font(face.family, face.data, {
      featureSettings: face.featureSettings,
      variationSettings: `'${ELONGATION_AXIS}' ${value}`,
      numberFeatureSettings: face.numberFeatureSettings,
    });
  let { min: low, max: high } = face.axes[ELONGATION_AXIS];
  while (high - low > 0.1) {
    const value = (low + high) / 2;
    const { left, right } = elongated(value).inkBox(text, size);
    if (right - left > maxWidth) high = value;
    else low = value;
  }
  return elongated(Math.floor(low * 10) / 10);
}
