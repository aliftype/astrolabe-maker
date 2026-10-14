/**
 * The letter values: `eastern` is the astronomers' order, with س 60, ص 90, ش 300, ض 800, ظ 900 and غ 1000;
 * `maghribi` is the order of al-Andalus and the Maghrib, with ص 60, ض 90, س 300, ظ 800, غ 900 and ش 1000.
 */
export type AbjadOrder = 'eastern' | 'maghribi';

/** The letters for 1–9, 10–90, 100–900 and 1000. */
const LETTERS: Record<AbjadOrder, string> = {
  eastern: 'ابجدهوزحطيكلمنسعفصقرشتثخذضظغ',
  maghribi: 'ابجدهوزحطيكلمنصعفضقرستثخذظغش',
};

/** Writes a whole number from 1 to 1999 in abjad letters: thousands, hundreds, tens and units, so 115 is قيه. */
export function abjad(n: number, order: AbjadOrder = 'eastern'): string {
  if (!Number.isInteger(n) || n < 1 || n > 1999) {
    throw new RangeError(`Expected an integer from 1 to 1999, got ${n}`);
  }
  const letters = LETTERS[order];
  const letter = (digit: number, start: number) => (digit ? letters[start + digit - 1] : '');
  return (
    letter(Math.floor(n / 1000), 27) +
    letter(Math.floor(n / 100) % 10, 18) +
    letter(Math.floor(n / 10) % 10, 9) +
    letter(n % 10, 0)
  );
}

/**
 * Writes a scale number in abjad, using just ه for numbers ending in 5.
 * The neighbouring tens make the full value clear.
 */
export function abjadOnScale(n: number, order: AbjadOrder = 'eastern'): string {
  return abjad(n % 10 === 5 ? 5 : n, order);
}

/** Abjad numbering styles used on Oxford's Kufic astrolabes. */
export type LimbNumberForm = 'full' | 'without-hundreds' | 'single-letters';

/**
 * Writes a limb number in one of the abjad forms used on Oxford's Kufic astrolabes:
 * - full: write the whole number, as on Oxford 55331.
 * - without-hundreds: omit hundreds except for exact multiples of 100, as on Oxford 47632. For example, 115 is يه.
 * - single-letters: also use ه for numbers ending in 5, as on Oxford 37148. For example, 110 is ي and 115 is ه.
 */
export function abjadOnLimb(n: number, form: LimbNumberForm, order: AbjadOrder = 'eastern'): string {
  const value = form === 'full' ? n : n % 100 || n;
  return form === 'single-letters' ? abjadOnScale(value, order) : abjad(value, order);
}
