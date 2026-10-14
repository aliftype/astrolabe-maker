import type { Astrolabe, InscriptionLanguage } from './astrolabe.ts';
import { Font, type FontSet } from './graphics/font.ts';

/** Generic family for the inscriptions in each language. */
export const INSCRIPTION_GENERICS: Record<InscriptionLanguage, string> = { english: 'serif', arabic: 'arabic' };

/**
 * Default inscription features for bundled fonts, by family.
 * Astrolabe: dotless letters (ss01) and long final mīm (ss06). For abjad numerals, use final ḥāʾ, jīm and khāʾ
 * without tails (ss02) and final yāʾ with its tail turned back (ss07).
 */
export const INSCRIPTION_FEATURES: Record<string, string[]> = { Astrolabe: ['ss01', 'ss02', 'ss06', 'ss07'] };

/**
 * Applies the selected font and features for each inscription language.
 * Replaces the font's face in the set and maps the language's generic family to it.
 * Skips languages whose selected font is missing from the set.
 */
export function setInscriptionFonts(fonts: FontSet, astrolabe: Astrolabe): void {
  for (const [language, generic] of Object.entries(INSCRIPTION_GENERICS) as [InscriptionLanguage, string][]) {
    const family = astrolabe.inscriptionFonts[language];
    const face = fonts.get(family);
    if (!face) continue;
    const featureSettings = astrolabe.inscriptionFeatures[language].map((tag) => `'${tag}'`).join(', ') || 'normal';
    fonts.replace(new Font(family, face.data, { featureSettings })).setGeneric(generic, family);
  }
}
