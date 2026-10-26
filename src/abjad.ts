/**
 * The astronomers' Mashriqi order and the Maghribi order used in al-Andalus and the Maghrib differ at 60, 90, 300,
 * 800, 900 and 1000.
 */
export type AbjadVariant = 'mashriqi' | 'maghribi';

/** The letters for 1–9, 10–90, 100–900 and 1000. */
const LETTERS: Record<AbjadVariant, string> = {
  mashriqi: 'ابجدهوزحطيكلمنسعفصقرشتثخذضظغ',
  maghribi: 'ابجدهوزحطيكلمنصعفضقرستثخذظغش',
};

/**
 * Write 1–9999 in descending powers of ten. For multiples of 1000, put the multiplier first. Al-Bīrūnī distinguishes
 * 1002 غب from 2000 بغ this way (Tafhīm §118).
 */
export function abjad(n: number, variant: AbjadVariant = 'mashriqi'): string {
  if (!Number.isInteger(n) || n < 1 || n > 9999) {
    throw new RangeError(`Expected an integer from 1 to 9999, got ${n}`);
  }
  const letters = LETTERS[variant];
  const letter = (digit: number, start: number) => (digit ? letters[start + digit - 1] : '');
  const thousands = Math.floor(n / 1000);
  return (
    (thousands ? (thousands > 1 ? letter(thousands, 0) : '') + letters[27] : '') +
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
export function abjadOnScale(n: number, form: AbjadForm, variant: AbjadVariant = 'mashriqi'): string {
  if (form === 'full') return abjad(n, variant);
  const value = n % 100 || n;
  return abjad(value % 10 === 5 ? 5 : value, variant);
}
