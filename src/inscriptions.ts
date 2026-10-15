import type { Astrolabe, InscriptionLanguage } from './astrolabe.ts';
import { Font, type FontSet } from './graphics/font.ts';

/** Write decimal digits in the selected style, keeping signs, spaces and leading zeros. */
export function formatDigits(value: number | string, numerals: 'arabic' | 'european'): string {
  const text = typeof value === 'number' && value < 0 ? '−' + -value : String(value);
  return numerals === 'arabic' ? text.replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]) : text;
}

/** Generic family for the inscriptions in each language. */
export const INSCRIPTION_GENERICS: Record<InscriptionLanguage, string> = { english: 'serif', arabic: 'arabic' };

/**
 * Default inscription features for bundled fonts, by family.
 * Astrolabe: dotless letters (ss01) and long final mīm (ss06). For abjad numerals, use final ḥāʾ, jīm and khāʾ
 * without tails (ss02) and final yāʾ with its tail turned back (ss07).
 */
export const INSCRIPTION_FEATURES: Record<string, string[]> = { Astrolabe: ['ss01', 'ss02', 'ss06', 'ss07'] };

/**
 * Applies the selected inscription font and features to all text.
 * Replaces the font's face in the set and maps all inscription font aliases to its family.
 * Leaves the font set unchanged if the selected font is missing.
 */
export function setInscriptionFonts(fonts: FontSet, astrolabe: Astrolabe): void {
  const language = astrolabe.inscriptionLanguage;
  const family = astrolabe.inscriptionFonts[language];
  const face = fonts.get(family);
  if (!face) return;
  const featureSettings = astrolabe.inscriptionFeatures[language].map((tag) => `'${tag}'`).join(', ') || 'normal';
  fonts.replace(new Font(family, face.data, { featureSettings }));
  for (const generic of Object.values(INSCRIPTION_GENERICS)) fonts.setGeneric(generic, family);
}
