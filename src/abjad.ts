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

/** Forms of the abjad numbers on the scales of Oxford's Kufic astrolabes. */
export type AbjadForm = 'full' | 'single-letters';

/**
 * Full abjad gives 115 as قيه (Oxford 55331). On crowded scales, omit hundreds except at exact hundreds and use ه
 * alone for values ending in 5. Thus 110 is ي, 115 is ه and 52 is نب (Oxford 37148 and 47632).
 */
export function abjadOnScale(n: number, form: AbjadForm, order: AbjadOrder = 'eastern'): string {
  if (form === 'full') return abjad(n, order);
  const value = n % 100 || n;
  return abjad(value % 10 === 5 ? 5 : value, order);
}
