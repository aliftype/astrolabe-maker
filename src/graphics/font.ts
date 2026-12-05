import * as hb from 'harfbuzzjs';

/** CSS font face descriptors. */
export interface FontFaceDescriptors {
  /** CSS font-feature-settings, either 'normal' or a list such as "'ss01', 'ss02'". */
  featureSettings?: string;
  /** CSS font-variation-settings, either 'normal' or a list such as "'MSHQ' 120". */
  variationSettings?: string;
  /** Stroke open contours in single-line fonts. This descriptor extends CSS. */
  isSingleLine?: boolean;
}

/** A saved font face entry using the FontFace constructor's argument names. */
export interface FontFaceInit {
  /** Family name used by the drawing code. */
  family: string;
  /** Settings refer to a bundled or imported font by family name. */
  source: string;
  featureSettings: string;
}

/** Features that HarfBuzz applies by default in the scripts that use them, plus its own Harf and Buzz tags. */
export const DEFAULT_FEATURES = new Set(
  (
    'abvf abvm abvs akhn blwf blwm blws calt ccmp cfar cjct clig cswh curs dist dnom fin2 fin3 fina frac half haln ' +
    'init isol kern liga ljmo locl ltra ltrm mark med2 medi mkmk mset nukt numr pref pres pstf psts rclt rkrf rlig ' +
    'rphf rtla rtlm rvrn stch tjmo vatu vjmo vkrn Harf HARF Buzz BUZZ'
  ).split(' '),
);

/** Caches one HarfBuzz face per font data object, shared by FontFace instances. */
const HB_FACES = new WeakMap<Uint8Array | ArrayBuffer, hb.Face>();

export function hbFace(data: Uint8Array | ArrayBuffer): hb.Face {
  let face = HB_FACES.get(data);
  if (!face) {
    face = new hb.Face(new hb.Blob(data));
    HB_FACES.set(data, face);
  }
  return face;
}

/**
 * Prefer the typographic family name (ID 16), then the family name (ID 1). Return an empty string if both are
 * missing.
 */
export function familyName(data: Uint8Array | ArrayBuffer): string {
  const face = hbFace(data);
  const names = face.listNames();
  for (const nameId of [16, 1]) {
    const entry = names.find((name) => name.nameId === nameId);
    if (entry) return face.getName(nameId, entry.language);
  }
  return '';
}

/** Family, font data and descriptors, following the CSS Font Loading API. */
export class FontFace {
  readonly family: string;
  readonly data: Uint8Array | ArrayBuffer;
  readonly featureSettings: string;
  readonly variationSettings: string;
  readonly isSingleLine: boolean;
  /** Variation axes by tag, with their minimum, default and maximum values. */
  readonly axes: Record<string, hb.AxisInfo>;
  private face: hb.Face;

  constructor(family: string, data: Uint8Array | ArrayBuffer, descriptors: FontFaceDescriptors = {}) {
    const face = hbFace(data);
    this.face = face;
    this.family = family;
    this.data = data;
    this.featureSettings = descriptors.featureSettings ?? 'normal';
    this.variationSettings = descriptors.variationSettings ?? 'normal';
    this.isSingleLine = descriptors.isSingleLine ?? false;
    this.axes = face.getAxisInfos();
  }

  /** List each feature once in tag order. Fall back to English if the font has no name in the requested language. */
  features(language: string): { tag: string; name?: string }[] {
    const names = this.face.listNames();
    const nameOf = (nameId: number) => {
      const languages = names.filter((name) => name.nameId === nameId).map((name) => name.language.split('-')[0]);
      const nameLanguage = [language, 'en'].find((tag) => languages.includes(tag));
      return nameLanguage && this.face.getName(nameId, nameLanguage);
    };
    const features = new Map<string, string | undefined>();
    for (const table of ['GSUB', 'GPOS'] as const) {
      this.face.getTableFeatureTags(table).forEach((tag, index) => {
        const nameId = this.face.getFeatureNameIds(table, index)?.uiLabelNameId;
        if (!features.get(tag)) features.set(tag, nameId === undefined ? undefined : nameOf(nameId));
      });
    }
    return [...features].sort(([a], [b]) => a.localeCompare(b)).map(([tag, name]) => ({ tag, name }));
  }
}

/** Faces are distinct even when they share a family. */
export class FontFaceSet extends Set<FontFace> {}

/** Imported files and inscription settings replace all faces previously registered under that name. */
export function replaceFamily(fonts: FontFaceSet, face: FontFace, ...fallbacks: FontFace[]): void {
  for (const existing of fonts) {
    if (existing.family === face.family) fonts.delete(existing);
  }
  fonts.add(face);
  for (const fallback of fallbacks) fonts.add(fallback);
}

/** Look up a bundled or imported font by its family name. */
export function findFace(fonts: FontFaceSet, family: string): FontFace | undefined {
  for (const face of fonts) {
    if (face.family === family) return face;
  }
  return undefined;
}

/** Font fallback order for shaping. */
export interface FontFamily {
  readonly primary: FontFace;
  readonly fallbacks: readonly FontFace[];
  readonly numberFont?: FontFamily;
}

export function fontFor(fonts: FontFaceSet, family: string, language?: string): FontFamily | undefined {
  const matches = (name: string) => [...fonts].filter((face) => face.family === name);
  const localized = language ? matches(`${language} ${family}`) : [];
  const [primary, ...fallbacks] = localized.length ? localized : matches(family);
  if (!primary) return undefined;
  const match = /^(\w+) (serif|signature)$/.exec(primary.family);
  const numberFont = match ? fontFor(fonts, 'numbers', match[1]) : undefined;
  return { primary, fallbacks, numberFont };
}

/** Vary the primary face without changing the fallback order. */
export function withVariations(font: FontFamily, variationSettings: string): FontFamily {
  const { family, data, featureSettings, isSingleLine } = font.primary;
  return {
    primary: new FontFace(family, data, { featureSettings, variationSettings, isSingleLine }),
    fallbacks: font.fallbacks,
    numberFont: font.numberFont,
  };
}
