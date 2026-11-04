import { FluentBundle, FluentResource, type FluentVariable } from '@fluent/bundle';

import type { Astrolabe, InscriptionLanguage, ScaleNumerals, TextNumerals } from './astrolabe.ts';
import { FontFace, type FontFaceSet } from './graphics/font.ts';
import type { InscriptionMessages } from './inscription-messages.ts';
import arabic from '../assets/inscriptions/ar.ftl?raw';
import english from '../assets/inscriptions/en.ftl?raw';

/** Generic family for the inscriptions in each language. */
export const INSCRIPTION_GENERICS: Record<InscriptionLanguage, string> = { en: 'serif', ar: 'arabic' };

/** Set label direction explicitly and keep the editable signature templates free of isolation marks. */
function createCatalogue(language: InscriptionLanguage, source: string): FluentBundle {
  const bundle = new FluentBundle(language, { useIsolating: false });
  bundle.addResource(new FluentResource(source));
  return bundle;
}

/** Inscription catalogues by language. */
const INSCRIPTION_CATALOGUES: Record<InscriptionLanguage, FluentBundle> = {
  en: createCatalogue('en', english),
  ar: createCatalogue('ar', arabic),
};

/** Write decimal digits in the selected style, keeping signs, spaces and leading zeros. */
export function formatDigits(value: number | string, numerals: ScaleNumerals | TextNumerals): string {
  const text = typeof value === 'number' && value < 0 ? '−' + -value : String(value);
  return numerals === 'arabic' ? text.replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]) : text;
}

/** Format an inscription using the selected catalogue. */
export function inscriptionText<Id extends keyof InscriptionMessages>(
  language: InscriptionLanguage,
  id: Id,
  attribute: InscriptionMessages[Id],
  args?: Record<string, FluentVariable>,
): string {
  const catalogue = INSCRIPTION_CATALOGUES[language];
  return catalogue.formatPattern(catalogue.getMessage(id)!.attributes[attribute], args);
}

/** Each placeholder corresponds to a catalogue attribute. */
export type SignaturePlaceholder = Exclude<InscriptionMessages['signature'], 'template'>;

const SIGNATURE_PLACEHOLDERS: SignaturePlaceholder[] = ['name', 'day', 'month', 'year'];

/** Write the localised placeholder in braces. */
function writePlaceholder(language: InscriptionLanguage, placeholder: SignaturePlaceholder): string {
  return `{${inscriptionText(language, 'signature', placeholder)}}`;
}

/** All accepted spellings of this placeholder. */
export function signaturePlaceholders(placeholder: SignaturePlaceholder): string[] {
  return (Object.keys(INSCRIPTION_CATALOGUES) as InscriptionLanguage[]).map((language) =>
    writePlaceholder(language, placeholder),
  );
}

/** Use localised placeholders in the default template. */
export function defaultSignatureTemplate(language: InscriptionLanguage): string {
  const placeholders = SIGNATURE_PLACEHOLDERS.map((placeholder) => [
    placeholder,
    writePlaceholder(language, placeholder),
  ]);
  return inscriptionText(language, 'signature', 'template', Object.fromEntries(placeholders));
}

/**
 * Default text features for bundled inscription fonts, by family.
 * Astrolabe: dotless letters (ss01).
 */
export const INSCRIPTION_FEATURES: Record<string, string[]> = { Astrolabe: ['ss01'] };

/**
 * Default number features for bundled inscription fonts, by family.
 * Astrolabe: dotless letters (ss01); for abjad numerals, final ḥāʾ, jīm and khāʾ without tails (ss02), alternate
 * isolated and final lām (ss05), long final mīm (ss06) and final yāʾ with its tail turned back (ss07).
 */
export const INSCRIPTION_NUMBER_FEATURES: Record<string, string[]> = {
  Astrolabe: ['ss01', 'ss02', 'ss05', 'ss06', 'ss07'],
};

/** Font fallback order by inscription language. */
const INSCRIPTION_FALLBACK_FAMILIES: Record<InscriptionLanguage, string[]> = {
  en: ['Astrolabe', 'Noto Sans Symbols'],
  ar: ['Nimbus Roman', 'Noto Sans Symbols'],
};

/**
 * Applies the selected font to all text, with separate features for text and numbers.
 * Replaces the font's face in the set and maps all inscription font aliases to its family.
 * Leaves the font set unchanged if the selected font is missing, and skips fallback fonts that are.
 */
export function setInscriptionFonts(fonts: FontFaceSet, astrolabe: Astrolabe): void {
  const language = astrolabe.inscriptionLanguage;
  const family = astrolabe.inscriptionFonts[language];
  const face = fonts.get(family);
  if (!face) return;
  const fallbackFonts = INSCRIPTION_FALLBACK_FAMILIES[language].flatMap((fallbackFamily) => {
    const fallbackFace = fonts.get(fallbackFamily);
    if (!fallbackFace || fallbackFamily === family) return [];
    return new FontFace(fallbackFamily, fallbackFace.data, {
      featureSettings: formatFeatureSettings(INSCRIPTION_FEATURES[fallbackFamily] ?? []),
      numberFeatureSettings: formatFeatureSettings(INSCRIPTION_NUMBER_FEATURES[fallbackFamily] ?? []),
    });
  });
  fonts.replace(
    new FontFace(family, face.data, {
      featureSettings: formatFeatureSettings(astrolabe.inscriptionFeatures[language]),
      numberFeatureSettings: formatFeatureSettings(astrolabe.inscriptionNumberFeatures[language]),
      fallbackFonts,
    }),
  );
  for (const generic of Object.values(INSCRIPTION_GENERICS)) fonts.setGeneric(generic, family);
}

/** Returns OpenType feature tags as the value of font-feature-settings. */
function formatFeatureSettings(tags: string[]): string {
  return tags.map((tag) => `'${tag}'`).join(', ') || 'normal';
}

/** Returns the face of the signature: the inscriptions' face, with the signature's own features unless it takes the text's. */
export function signatureFace(fonts: FontFaceSet, astrolabe: Astrolabe): FontFace {
  const language = astrolabe.inscriptionLanguage;
  const face = fonts.get(INSCRIPTION_GENERICS[language])!;
  const features = astrolabe.signatureFeatures[language];
  return features ? face.withFeatures(formatFeatureSettings(features)) : face;
}
