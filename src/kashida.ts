import { type CompiledPatternSet, builtinPatternSet, findKashidaPoints } from 'raqim-kashida';

/** Insert after the grapheme cluster at `index`. Priorities range from 0 to 9. */
interface KashidaPoint {
  index: number;
  priority: number;
}

/** The simple-font patterns suit Kufic. */
let simplePatterns: CompiledPatternSet | undefined;

/**
 * Inserts a kashida (tatweel) at the position with the highest priority,
 * using the arabic-simple patterns. Returns the cleaned text if no insertion
 * point is found. Requires raqim-kashida to be initialized.
 */
export function insertKashida(text: string): string {
  simplePatterns ??= builtinPatternSet('arabic-simple')!;
  const [cleaned, points]: [string, KashidaPoint[]] = findKashidaPoints(text, simplePatterns, true);
  if (!points.length) return cleaned;
  const best = points.reduce((point, next) => (next.priority > point.priority ? next : point));
  const graphemes = Array.from(
    new Intl.Segmenter('ar', { granularity: 'grapheme' }).segment(cleaned),
    ({ segment }) => segment,
  );
  return [...graphemes.slice(0, best.index + 1), '\u{640}', ...graphemes.slice(best.index + 1)].join('');
}
