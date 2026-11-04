import { bidiRuns } from 'bidi';
import * as hb from 'harfbuzzjs';

/** With 'inherit', the first strong character sets the base direction. */
export type Direction = 'ltr' | 'rtl' | 'inherit';

export interface TextContext {
  direction: Direction;
  /** The language of the text, such as 'ar', or 'inherit'. */
  lang: string;
}

/** Outside a graphics context, infer the direction from the text. */
const AUTOMATIC_CONTEXT: TextContext = { direction: 'inherit', lang: 'inherit' };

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
export interface FontFaceDescriptors {
  /** CSS font-feature-settings, either 'normal' or a list such as "'ss01', 'ss02'". */
  featureSettings?: string;
  /** CSS font-variation-settings, either 'normal' or a list such as "'MSHQ' 120". */
  variationSettings?: string;
  /**
   * These extra OpenType settings override featureSettings for digits and all text shaped with forNumbers(). This
   * descriptor extends CSS.
   */
  numberFeatureSettings?: string;
  /** Fallback order for clusters missing from the primary face. */
  fallbackFonts?: FontFace[];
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

/** Shaped glyph in its own font's units. */
type ShapedGlyph = hb.GlyphInfo & hb.GlyphPosition & { face: FontFace };

/** A part of a text in one direction, in UTF-16 code units; the rest of the text is its context. */
interface TextRun {
  text: string;
  start: number;
  end: number;
  isRtl: boolean;
  lang: string;
}

/** HarfBuzz uses .notdef for missing glyphs. */
function hasNotdef(glyphs: ShapedGlyph[]): boolean {
  return glyphs.some(({ codepoint }) => codepoint === 0);
}

/** Group glyphs by cluster in visual order and retain each cluster's text range. */
function glyphClusters(
  glyphs: ShapedGlyph[],
  textEnd: number,
): { start: number; end: number; glyphs: ShapedGlyph[] }[] {
  const clusters = new Map<number, ShapedGlyph[]>();
  for (const glyph of glyphs) clusters.set(glyph.cluster, [...(clusters.get(glyph.cluster) ?? []), glyph]);
  const starts = [...clusters.keys()].sort((a, b) => a - b);
  const ends = new Map(starts.map((start, i) => [start, starts[i + 1] ?? textEnd]));
  return [...clusters].map(([start, glyphs]) => ({ start, end: ends.get(start)!, glyphs }));
}

/** Family, font data and descriptors, following the CSS Font Loading API. */
export class FontFace {
  readonly family: string;
  readonly data: Uint8Array | ArrayBuffer;
  readonly featureSettings: string;
  readonly variationSettings: string;
  readonly numberFeatureSettings: string;
  readonly fallbackFonts: FontFace[];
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

  constructor(family: string, data: Uint8Array | ArrayBuffer, descriptors: FontFaceDescriptors = {}) {
    const face = hbFace(data);
    this.face = face;
    this.family = family;
    this.data = data;
    this.featureSettings = descriptors.featureSettings ?? 'normal';
    this.variationSettings = descriptors.variationSettings ?? 'normal';
    this.numberFeatureSettings = descriptors.numberFeatureSettings ?? this.featureSettings;
    this.fallbackFonts = descriptors.fallbackFonts ?? [];
    this.upem = face.upem;
    this.axes = face.getAxisInfos();
    this.font = new hb.Font(face);
    this.font.setVariations(splitSettings(this.variationSettings).map((setting) => hb.Variation.fromString(setting)!));
    this.hbFeatures = splitSettings(this.featureSettings).map((setting) => hb.Feature.fromString(setting)!);
    this.hbNumberFeatures = splitSettings(this.numberFeatureSettings).map((setting) => hb.Feature.fromString(setting)!);
  }

  /** Copy the face with the specified descriptor overrides. */
  private withDescriptors(descriptors: FontFaceDescriptors): FontFace {
    return new FontFace(this.family, this.data, {
      featureSettings: this.featureSettings,
      variationSettings: this.variationSettings,
      numberFeatureSettings: this.numberFeatureSettings,
      fallbackFonts: this.fallbackFonts,
      ...descriptors,
    });
  }

  /**
   * Returns a face that applies number features to all text, as do its fallback fonts.
   * Use it for numbers written as letters, such as abjad numerals.
   */
  forNumbers(): FontFace {
    return this.withDescriptors({
      featureSettings: this.numberFeatureSettings,
      fallbackFonts: this.fallbackFonts.map((font) => font.forNumbers()),
    });
  }

  /** Returns a face like this one with the given values for variation axes, in the format of variationSettings. */
  withVariations(variationSettings: string): FontFace {
    return this.withDescriptors({ variationSettings });
  }

  /** Returns a face like this one with the given features for text other than numbers, in the format of featureSettings. */
  withFeatures(featureSettings: string): FontFace {
    return this.withDescriptors({ featureSettings });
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

  /**
   * Returns the text's glyphs in visual order. Each run of one BiDi level is shaped in its direction, with the rest of
   * the text as context, so the glyphs' clusters are offsets into the whole text.
   */
  private layout(text: string, { direction, lang }: TextContext): ShapedGlyph[] {
    const baseLevel = direction === 'inherit' ? undefined : Number(direction === 'rtl');
    const runs = bidiRuns(text, baseLevel);
    const glyphs: ShapedGlyph[] = [];
    for (let i = 0; i < runs.length; i += 3) {
      const isRtl = runs[i + 2] % 2 === 1;
      glyphs.push(...this.shapeRun({ text, start: runs[i], end: runs[i + 1], isRtl, lang }));
    }
    return glyphs;
  }

  /**
   * Use one font per cluster to keep marks with their base. Pass missing clusters and intervening spaces to the next
   * fallback font. Keep the primary font's .notdef if none can shape the cluster.
   */
  private shapeRun(run: TextRun, fallbackFonts = this.fallbackFonts): ShapedGlyph[] {
    const glyphs = this.shapeInFace(run);
    const [nextFont, ...laterFonts] = fallbackFonts;
    if (!nextFont || !hasNotdef(glyphs)) return glyphs;
    const clusters = glyphClusters(glyphs, run.end);
    // Classify clusters as missing, space or other for the regular expression.
    const kinds = clusters
      .map(({ start, end, glyphs }) => (hasNotdef(glyphs) ? 'm' : /^\s+$/.test(run.text.slice(start, end)) ? 's' : 'o'))
      .join('');
    return [...kinds.matchAll(/m(?:s*m)*|[so]+/g)].flatMap((part) => {
      const partClusters = clusters.slice(part.index, part.index + part[0].length);
      const partGlyphs = partClusters.flatMap((cluster) => cluster.glyphs);
      if (!part[0].startsWith('m')) return partGlyphs;
      const start = Math.min(...partClusters.map((cluster) => cluster.start));
      const end = Math.max(...partClusters.map((cluster) => cluster.end));
      return glyphClusters(nextFont.shapeRun({ ...run, start, end }, laterFonts), end).flatMap((cluster) =>
        hasNotdef(cluster.glyphs)
          ? partGlyphs.filter((glyph) => glyph.cluster >= cluster.start && glyph.cluster < cluster.end)
          : cluster.glyphs,
      );
    });
  }

  /** Shape the run without fallback and return glyphs in visual order. */
  private shapeInFace({ text, start, end, isRtl, lang }: TextRun): ShapedGlyph[] {
    const buffer = this.buffer;
    buffer.reset();
    buffer.addText(text, start, end - start);
    buffer.guessSegmentProperties();
    buffer.setDirection(isRtl ? hb.Direction.RTL : hb.Direction.LTR);
    if (lang !== 'inherit') buffer.setLanguage(lang);
    hb.shape(this.font, buffer, this.featuresFor(text));
    const positions = buffer.getGlyphPositions();
    return buffer.getGlyphInfos().map((info, i) => ({ ...info, ...positions[i], face: this }));
  }

  /** Returns the shaped clusters and their advances. */
  shape(text: string, size: number, context = AUTOMATIC_CONTEXT): Cluster[] {
    const glyphs = this.layout(text, context);
    return glyphClusters(glyphs, text.length).map(({ start, end, glyphs }) => ({
      text: text.slice(start, end),
      advance: glyphs.reduce((advance, { face, xAdvance }) => advance + (xAdvance * size) / face.upem, 0),
    }));
  }

  /** The box around the ink of the text, with x from where the text starts and y from its baseline */
  inkBox(text: string, size: number, context = AUTOMATIC_CONTEXT): Box {
    return this.glyphsInkBox(text, size, true, context);
  }

  /** Like inkBox, but excludes marks such as dots. */
  inkBoxWithoutMarks(text: string, size: number): Box {
    return this.glyphsInkBox(text, size, false);
  }

  /** Ink bounds with or without glyphs in the font's mark class. */
  private glyphsInkBox(text: string, size: number, includesMarks: boolean, context = AUTOMATIC_CONTEXT): Box {
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    let x = 0;
    for (const { face, codepoint, xAdvance, xOffset, yOffset } of this.layout(text, context)) {
      // Convert fallback measurements to the primary font's units.
      const unit = this.upem / face.upem;
      const extents = face.font.glyphExtents(codepoint);
      const isIncluded = includesMarks || face.face.getGlyphClass(codepoint) !== hb.GlyphClass.MARK;
      if (extents && extents.width && extents.height && isIncluded) {
        box.left = Math.min(box.left, x + (xOffset + extents.xBearing) * unit);
        box.right = Math.max(box.right, x + (xOffset + extents.xBearing + extents.width) * unit);
        box.top = Math.max(box.top, (yOffset + extents.yBearing) * unit);
        box.bottom = Math.min(box.bottom, (yOffset + extents.yBearing + extents.height) * unit);
      }
      x += xAdvance * unit;
    }
    const scale = size / this.upem;
    return { left: box.left * scale, right: box.right * scale, bottom: box.bottom * scale, top: box.top * scale };
  }

  stringWidth(text: string, size: number, context = AUTOMATIC_CONTEXT): number {
    return this.shape(text, size, context).reduce((width, cluster) => width + cluster.advance, 0);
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
  glyphs(text: string, size: number, context = AUTOMATIC_CONTEXT): Glyph[] {
    let x = 0;
    return this.layout(text, context).map(({ face, codepoint, cluster, xAdvance, xOffset, yOffset }) => {
      const scale = size / face.upem;
      const outline = face.font
        .glyphToJson(codepoint)
        .map(({ type, values }) => ({ type, values: values.map((value) => value * scale) }));
      const glyph = { outline, x, advance: xAdvance * scale, dx: xOffset * scale, dy: yOffset * scale, cluster };
      x += xAdvance * scale;
      return glyph;
    });
  }
}

/** A set of faces with aliases for generic family names. */
export class FontFaceSet extends Set<FontFace> {
  private generics = new Map<string, string>();

  /** Creates a font set, preserving generic mappings when copying another FontFaceSet. */
  constructor(faces: Iterable<FontFace> = []) {
    super(faces);
    if (faces instanceof FontFaceSet) this.generics = new Map(faces.generics);
  }

  /** Maps a generic family name, such as 'serif', to a specific family. */
  setGeneric(generic: string, family: string): this {
    this.generics.set(generic, family);
    return this;
  }

  /** Replace the previous choice when loading a font or changing inscription settings. */
  replace(face: FontFace): this {
    for (const existing of this) {
      if (existing.family === face.family) this.delete(existing);
    }
    return this.add(face);
  }

  /** Returns the first face matching a family or generic alias. */
  get(family: string): FontFace | undefined {
    const name = this.generics.get(family) ?? family;
    for (const face of this) {
      if (face.family === name) return face;
    }
    return undefined;
  }
}
