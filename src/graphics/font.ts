import * as hb from 'harfbuzzjs';

export interface Cluster {
  text: string;
  advance: number;
}

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** A shaped glyph, in px relative to the start of the text on its baseline, with y up. */
export interface Glyph {
  /** Outline commands from harfbuzzjs, relative to the glyph's origin. */
  outline: hb.SvgPathCommand[];
  /** Start of the glyph's advance. */
  x: number;
  advance: number;
  /** Offset of the glyph's origin from the start of its advance. */
  dx: number;
  dy: number;
  /** UTF-16 offset of the cluster in the original text. A mark shares its base's cluster. */
  cluster: number;
}

/** CSS font face descriptors. */
export interface FontDescriptors {
  /** CSS font-feature-settings, either 'normal' or a list such as "'ss01', 'ss02'". */
  featureSettings?: string;
  /** CSS font-variation-settings, either 'normal' or a list such as "'MSHQ' 120". */
  variationSettings?: string;
  /**
   * These extra OpenType settings override featureSettings for digits and all text shaped with forNumbers(). This
   * descriptor extends CSS.
   */
  numberFeatureSettings?: string;
}

/** Features that HarfBuzz applies by default in the scripts that use them, plus its own Harf and Buzz tags. */
export const DEFAULT_FEATURES = new Set(
  (
    'abvf abvm abvs akhn blwf blwm blws calt ccmp cfar cjct clig cswh curs dist dnom fin2 fin3 fina frac half haln ' +
    'init isol kern liga ljmo locl ltra ltrm mark med2 medi mkmk mset nukt numr pref pres pstf psts rclt rkrf rlig ' +
    'rphf rtla rtlm rvrn stch tjmo vatu vjmo vkrn Harf HARF Buzz BUZZ'
  ).split(' '),
);

/** Caches one HarfBuzz face per font data object, shared by Font instances. */
const HB_FACES = new WeakMap<Uint8Array | ArrayBuffer, hb.Face>();

function hbFace(data: Uint8Array | ArrayBuffer): hb.Face {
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

/** Split CSS settings at commas. Treat 'normal' as an empty list. */
function splitSettings(settings: string): string[] {
  return settings.trim() === 'normal' ? [] : settings.split(',').map((setting) => setting.trim());
}

/** A font face, like the CSS Font Loading API's FontFace: a family, the font's data, and descriptors. */
export class Font {
  readonly family: string;
  readonly data: Uint8Array | ArrayBuffer;
  readonly featureSettings: string;
  readonly variationSettings: string;
  readonly numberFeatureSettings: string;
  /** Variation axes by tag, with their minimum, default and maximum values. */
  readonly axes: Record<string, hb.AxisInfo>;
  private face: hb.Face;
  private font: hb.Font;
  /** HarfBuzz features parsed from featureSettings. */
  private hbFeatures: hb.Feature[];
  /** HarfBuzz features parsed from numberFeatureSettings. */
  private hbNumberFeatures: hb.Feature[];
  private upem: number;
  /** Reuse one buffer because harfbuzzjs releases buffers only during garbage collection. */
  private buffer = new hb.Buffer();

  constructor(family: string, data: Uint8Array | ArrayBuffer, descriptors: FontDescriptors = {}) {
    const face = hbFace(data);
    this.face = face;
    this.family = family;
    this.data = data;
    this.featureSettings = descriptors.featureSettings ?? 'normal';
    this.variationSettings = descriptors.variationSettings ?? 'normal';
    this.numberFeatureSettings = descriptors.numberFeatureSettings ?? this.featureSettings;
    this.upem = face.upem;
    this.axes = face.getAxisInfos();
    this.font = new hb.Font(face);
    this.font.setVariations(splitSettings(this.variationSettings).map((setting) => hb.Variation.fromString(setting)!));
    this.hbFeatures = splitSettings(this.featureSettings).map((setting) => hb.Feature.fromString(setting)!);
    this.hbNumberFeatures = splitSettings(this.numberFeatureSettings).map((setting) => hb.Feature.fromString(setting)!);
  }

  /**
   * Returns a face that applies number features to all text.
   * Use it for numbers written as letters, such as abjad numerals.
   */
  forNumbers(): Font {
    return new Font(this.family, this.data, {
      featureSettings: this.numberFeatureSettings,
      variationSettings: this.variationSettings,
      numberFeatureSettings: this.numberFeatureSettings,
    });
  }

  /** Returns a face like this one with the given values for variation axes, in the format of variationSettings. */
  withVariations(variationSettings: string): Font {
    return new Font(this.family, this.data, {
      featureSettings: this.featureSettings,
      variationSettings,
      numberFeatureSettings: this.numberFeatureSettings,
    });
  }

  /** Returns a face like this one with the given features for text other than numbers, in the format of featureSettings. */
  withFeatures(featureSettings: string): Font {
    return new Font(this.family, this.data, {
      featureSettings,
      variationSettings: this.variationSettings,
      numberFeatureSettings: this.numberFeatureSettings,
    });
  }

  /** Returns HarfBuzz features using numberFeatureSettings for digits and featureSettings for the rest of the text. */
  private featuresFor(text: string): hb.Feature[] {
    if (this.numberFeatureSettings === this.featureSettings) return this.hbFeatures;
    return [...text.matchAll(/\p{Nd}+|\P{Nd}+/gu)].flatMap((run) => {
      const start = run.index!;
      const features = /\p{Nd}/u.test(run[0]) ? this.hbNumberFeatures : this.hbFeatures;
      return features.map(({ tag, value }) => new hb.Feature(tag, value, start, start + run[0].length));
    });
  }

  /** Shapes the text into the buffer with the face's features and variations. */
  private shapeBuffer(text: string): hb.Buffer {
    const buffer = this.buffer;
    buffer.reset();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    // HarfBuzz guesses right to left for Arabic-Indic digits, but numbers run left to right.
    // Shape text without letters left to right.
    if (!/\p{L}/u.test(text)) buffer.setDirection(hb.Direction.LTR);
    hb.shape(this.font, buffer, this.featuresFor(text));
    return buffer;
  }

  /** Returns the shaped clusters and their advances. */
  shape(text: string, size: number): Cluster[] {
    const buffer = this.shapeBuffer(text);
    const infos = buffer.getGlyphInfos();
    const positions = buffer.getGlyphPositions();

    const starts = [...new Set(infos.map((info) => info.cluster))];
    const ends = new Map(
      [...starts].sort((a, b) => a - b).map((start, i, sorted) => [start, sorted[i + 1] ?? text.length]),
    );
    const clusters = new Map<number, Cluster>(
      starts.map((start) => [start, { text: text.slice(start, ends.get(start)), advance: 0 }]),
    );
    infos.forEach((info, i) => {
      clusters.get(info.cluster)!.advance += (positions[i].xAdvance * size) / this.upem;
    });
    return [...clusters.values()];
  }

  /** The box around the ink of the text, with x from where the text starts and y from its baseline */
  inkBox(text: string, size: number): Box {
    return this.glyphsInkBox(text, size, true);
  }

  /** Like inkBox, but excludes marks such as dots. */
  inkBoxWithoutMarks(text: string, size: number): Box {
    return this.glyphsInkBox(text, size, false);
  }

  /** Ink bounds with or without glyphs in the font's mark class. */
  private glyphsInkBox(text: string, size: number, includesMarks: boolean): Box {
    const buffer = this.shapeBuffer(text);
    const positions = buffer.getGlyphPositions();
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    let x = 0;
    buffer.getGlyphInfos().forEach((info, i) => {
      const { xAdvance, xOffset, yOffset } = positions[i];
      const extents = this.font.glyphExtents(info.codepoint);
      const isIncluded = includesMarks || this.face.getGlyphClass(info.codepoint) !== hb.GlyphClass.MARK;
      if (extents && extents.width && extents.height && isIncluded) {
        box.left = Math.min(box.left, x + xOffset + extents.xBearing);
        box.right = Math.max(box.right, x + xOffset + extents.xBearing + extents.width);
        box.top = Math.max(box.top, yOffset + extents.yBearing);
        box.bottom = Math.min(box.bottom, yOffset + extents.yBearing + extents.height);
      }
      x += xAdvance;
    });
    const scale = size / this.upem;
    return { left: box.left * scale, right: box.right * scale, bottom: box.bottom * scale, top: box.top * scale };
  }

  stringWidth(text: string, size: number): number {
    return this.shape(text, size).reduce((width, cluster) => width + cluster.advance, 0);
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

  /** Returns the text's glyphs in visual order, with their outlines. */
  glyphs(text: string, size: number): Glyph[] {
    const buffer = this.shapeBuffer(text);
    const positions = buffer.getGlyphPositions();
    const scale = size / this.upem;
    let x = 0;
    return buffer.getGlyphInfos().map((info, i) => {
      const { xAdvance, xOffset, yOffset } = positions[i];
      const outline = this.font
        .glyphToJson(info.codepoint)
        .map(({ type, values }) => ({ type, values: values.map((value) => value * scale) }));
      const glyph = {
        outline,
        x,
        advance: xAdvance * scale,
        dx: xOffset * scale,
        dy: yOffset * scale,
        cluster: info.cluster,
      };
      x += xAdvance * scale;
      return glyph;
    });
  }
}

/** A set of faces with aliases for generic family names. */
export class FontSet extends Set<Font> {
  private generics = new Map<string, string>();

  /** Creates a font set, preserving generic mappings when copying another FontSet. */
  constructor(faces: Iterable<Font> = []) {
    super(faces);
    if (faces instanceof FontSet) this.generics = new Map(faces.generics);
  }

  /** Maps a generic family name, such as 'serif', to a specific family. */
  setGeneric(generic: string, family: string): this {
    this.generics.set(generic, family);
    return this;
  }

  /** Replace the previous choice when loading a font or changing inscription settings. */
  replace(face: Font): this {
    for (const existing of this) {
      if (existing.family === face.family) this.delete(existing);
    }
    return this.add(face);
  }

  /** Returns the first face matching a family or generic alias. */
  get(family: string): Font | undefined {
    const name = this.generics.get(family) ?? family;
    for (const face of this) {
      if (face.family === name) return face;
    }
    return undefined;
  }
}
