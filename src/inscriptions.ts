import { FluentBundle, FluentResource, type FluentVariable } from '@fluent/bundle';

import type { Astrolabe, InscriptionLanguage, ScaleNumerals, TextNumerals } from './astrolabe.ts';
import { FontFace, type FontFaceInit, type FontFaceSet, findFace, replaceFamily } from './graphics/font.ts';
import type { InscriptionMessages } from './inscription-messages.ts';
import arabic from '../assets/inscriptions/ar.ftl?raw';
import english from '../assets/inscriptions/en.ftl?raw';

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

export const INSCRIPTION_LANGUAGES = Object.keys(INSCRIPTION_CATALOGUES) as InscriptionLanguage[];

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

/** Default text features by font family. Use dotless letters (ss01) in Astrolabe. */
export const INSCRIPTION_FEATURES: Record<string, string> = { Astrolabe: "'ss01'" };

/**
 * Default features for scale and signature numbers. Astrolabe uses dotless letters (ss01) and four abjad variants for
 * isolated and final letters. These are tailless jīm (ss02), alternate lām (ss05), long mīm (ss06) and yāʾ with a
 * turned-back tail (ss07).
 */
export const INSCRIPTION_NUMBER_FEATURES: Record<string, string> = {
  Astrolabe: "'ss01', 'ss02', 'ss05', 'ss06', 'ss07'",
};

/** Maps bundled font families to their single-line versions. */
export const SINGLE_LINE_FONTS = new Map([['Astrolabe', 'Astrolabe Single Line']]);

/**
 * The signature shares the text font (`serif`) by default. Scale labels (`numbers`) and signature numbers
 * (`signature-numbers`) start with the same settings but can change independently.
 * The first face of each family is its main font. The rest are fallbacks.
 */
export const DEFAULT_INSCRIPTION_FONTS: Record<InscriptionLanguage, FontFaceInit[]> = {
  en: [
    { family: 'serif', source: 'Nimbus Roman', featureSettings: 'normal' },
    { family: 'serif', source: 'Astrolabe', featureSettings: INSCRIPTION_FEATURES.Astrolabe },
    { family: 'serif', source: 'Noto Sans Symbols', featureSettings: 'normal' },
    { family: 'numbers', source: 'Nimbus Roman', featureSettings: 'normal' },
    { family: 'signature-numbers', source: 'Nimbus Roman', featureSettings: 'normal' },
  ],
  ar: [
    { family: 'serif', source: 'Astrolabe', featureSettings: INSCRIPTION_FEATURES.Astrolabe },
    { family: 'serif', source: 'Nimbus Roman', featureSettings: 'normal' },
    { family: 'serif', source: 'Noto Sans Symbols', featureSettings: 'normal' },
    { family: 'numbers', source: 'Astrolabe', featureSettings: INSCRIPTION_NUMBER_FEATURES.Astrolabe },
    { family: 'signature-numbers', source: 'Astrolabe', featureSettings: INSCRIPTION_NUMBER_FEATURES.Astrolabe },
  ],
};

/**
 * Register families such as "ar serif" from the astrolabe's font table. Missing glyphs fall back to the
 * remaining faces in the family, then to the serif faces.
 * If a saved font is unavailable, use the language's default font. Use single-line versions when enabled.
 */
export function setInscriptionFonts(fonts: FontFaceSet, astrolabe: Astrolabe): void {
  /** Returns the named font, using its single-line version when enabled and available. */
  const fontOf = (name: string) =>
    findFace(fonts, (astrolabe.hasSingleLineFonts && SINGLE_LINE_FONTS.get(name)) || name);
  for (const language of INSCRIPTION_LANGUAGES) {
    const entries = (family: string) => astrolabe.inscriptionFonts[language].filter((entry) => entry.family === family);
    const [serif, ...serifFallbacks] = entries('serif');
    const signature = entries('signature');
    /** Create a face for this language and family. */
    const faceOf = (family: string, entry: FontFaceInit) => {
      const source = (fontOf(entry.source) ?? fontOf(DEFAULT_INSCRIPTION_FONTS[language][0].source))!;
      return new FontFace(`${language} ${family}`, source.data, {
        featureSettings: entry.featureSettings,
        isSingleLine: source.isSingleLine,
      });
    };
    const addFamily = (family: string, [main, ...familyFallbacks]: FontFaceInit[]) => {
      const fallbacks = [...familyFallbacks, ...serifFallbacks].map((entry) => faceOf(family, entry));
      replaceFamily(fonts, faceOf(family, main), ...fallbacks);
    };
    addFamily('numbers', entries('numbers'));
    addFamily('serif', [serif]);
    addFamily('signature', signature.length ? signature : [serif]);
    addFamily('signature-numbers', entries('signature-numbers'));
  }
}
