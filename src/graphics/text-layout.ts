import { bidiRuns, scriptRuns } from 'bidi';
import * as hb from 'harfbuzzjs';

import { type FontFace, type FontFamily, hbFace } from './font.ts';

/** With 'inherit', the first strong character sets the base direction. */
export type Direction = 'ltr' | 'rtl' | 'inherit';

export interface TextContext {
  direction: Direction;
  /** The language of the text, such as 'ar', or 'inherit'. */
  lang: string;
}

/** Outside a graphics context, infer the direction from the text. */
const AUTOMATIC_CONTEXT: TextContext = { direction: 'inherit', lang: 'inherit' };

/** A range of the original string in UTF-16 code units, positioned relative to the text anchor. */
export interface GlyphRun {
  readonly start: number;
  readonly end: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly text: string;
  glyphs(): Glyph[];
}

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** A shaped glyph, in px relative to the text anchor on its baseline, with y up. */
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
  /** Stroke the open contours of single-line glyphs. */
  isSingleLine?: boolean;
  joinHeight?: number;
}

/** Split CSS settings at commas. Treat 'normal' as an empty list. */
function splitSettings(settings: string): string[] {
  return settings.trim() === 'normal' ? [] : settings.split(',').map((setting) => setting.trim());
}

/** Shaped glyph in its own font's units. */
type ShapedGlyph = hb.GlyphInfo & hb.GlyphPosition & { face: ShapingFont; run: TextRun };

/** Run of one direction and script, with UTF-16 offsets into the full text. */
interface TextRun {
  text: string;
  start: number;
  end: number;
  isRtl: boolean;
  lang: string;
  script?: string;
}

/** Reopen each contour by removing the closing line and Z command added by HarfBuzz. */
function openPaths(outline: hb.SvgPathCommand[]): hb.SvgPathCommand[] {
  const paths: hb.SvgPathCommand[] = [];
  for (const command of outline) {
    if (command.type === 'Z') paths.pop();
    else paths.push(command);
  }
  return paths;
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

/** HarfBuzz uses a separate font for each combination of features and variations. */
function createFont(face: FontFace) {
  const source = hbFace(face.data);
  const font = new hb.Font(source);
  font.setVariations(splitSettings(face.variationSettings).map((setting) => hb.Variation.fromString(setting)!));
  const features = splitSettings(face.featureSettings).map((setting) => hb.Feature.fromString(setting)!);
  return { font, features, source, upem: source.upem, isSingleLine: face.isSingleLine };
}

type ShapingFont = ReturnType<typeof createFont>;
const instances = new WeakMap<FontFace, ShapingFont>();

function shapingFont(face: FontFace): ShapingFont {
  let instance = instances.get(face);
  if (!instance) {
    instance = createFont(face);
    instances.set(face, instance);
  }
  return instance;
}

// Shaping is synchronous. Copy the glyphs out before reusing the buffer for the next run.
const buffer = new hb.Buffer();

/**
 * Shape each run with the full text as context to keep cluster offsets relative to the original string. Return glyphs
 * in visual order.
 */
function shapeGlyphs(font: FontFamily, text: string, { direction, lang }: TextContext): ShapedGlyph[] {
  const baseLevel = direction === 'inherit' ? undefined : Number(direction === 'rtl');
  const runs = bidiRuns(text, baseLevel);
  const scripts = scriptRuns(text);
  const glyphs: ShapedGlyph[] = [];
  for (let i = 0; i < runs.length; i += 3) {
    const isRtl = runs[i + 2] % 2 === 1;
    // BiDi runs arrive in visual order, so find the first overlapping script run by its logical position.
    let low = 0;
    let high = scripts.length / 3;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (scripts[middle * 3 + 1] <= runs[i]) low = middle + 1;
      else high = middle;
    }
    const parts: TextRun[] = [];
    for (let j = low * 3; j < scripts.length && scripts[j] < runs[i + 1]; j += 3) {
      const tag = scripts[j + 2];
      parts.push({
        text,
        start: Math.max(runs[i], scripts[j]),
        end: Math.min(runs[i + 1], scripts[j + 1]),
        isRtl,
        lang,
        script: String.fromCharCode(tag >>> 24, (tag >>> 16) & 0xff, (tag >>> 8) & 0xff, tag & 0xff),
      });
    }
    if (isRtl) parts.reverse();
    for (const part of parts) glyphs.push(...shapeDigitsApart(part, font));
  }
  return glyphs;
}

/** Use the number font for runs of decimal digits. */
function shapeDigitsApart(run: TextRun, font: FontFamily): ShapedGlyph[] {
  const { numberFont } = font;
  if (!numberFont) return shapeRun(run, font.primary, font.fallbacks, 0);
  const parts = [...run.text.slice(run.start, run.end).matchAll(/\p{Nd}+|\P{Nd}+/gu)].map((part) => {
    const start = run.start + part.index;
    const selected = /\p{Nd}/u.test(part[0]) ? numberFont : font;
    return shapeRun({ ...run, start, end: start + part[0].length }, selected.primary, selected.fallbacks, 0);
  });
  return (run.isRtl ? parts.reverse() : parts).flat();
}

/**
 * Use one font per cluster to keep marks with their base. Pass missing clusters and intervening spaces to the next
 * fallback font. Keep the primary font's .notdef if none can shape the cluster.
 */
function shapeRun(run: TextRun, face: FontFace, fallbacks: readonly FontFace[], index: number): ShapedGlyph[] {
  const glyphs = shapeInFace(run, shapingFont(face));
  const nextFont = fallbacks[index];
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
    return glyphClusters(shapeRun({ ...run, start, end }, nextFont, fallbacks, index + 1), end).flatMap((cluster) =>
      hasNotdef(cluster.glyphs)
        ? partGlyphs.filter((glyph) => glyph.cluster >= cluster.start && glyph.cluster < cluster.end)
        : cluster.glyphs,
    );
  });
}

/** Shape the run without fallback and return glyphs in visual order. */
function shapeInFace(run: TextRun, face: ShapingFont): ShapedGlyph[] {
  const { text, start, end, isRtl, lang, script } = run;
  buffer.reset();
  buffer.addText(text, start, end - start);
  buffer.guessSegmentProperties();
  if (script) buffer.setScript(script);
  buffer.setDirection(isRtl ? hb.Direction.RTL : hb.Direction.LTR);
  if (lang !== 'inherit') buffer.setLanguage(lang);
  hb.shape(face.font, buffer, face.features);
  const positions = buffer.getGlyphPositions();
  return buffer.getGlyphInfos().map((info, i) => ({ ...info, ...positions[i], face, run }));
}

/** Ink bounds with or without glyphs in the font's mark class. */
function inkBox(glyphs: ShapedGlyph[], size: number, upem: number, includesMarks: boolean): Box {
  const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  let x = 0;
  for (const { face, codepoint, xAdvance, xOffset, yOffset } of glyphs) {
    // Convert fallback measurements to the primary font's units.
    const unit = upem / face.upem;
    const extents = face.font.glyphExtents(codepoint);
    const isIncluded = includesMarks || face.source.getGlyphClass(codepoint) !== hb.GlyphClass.MARK;
    // A straight line or dot in a single-line font still has ink when its bounding box has zero width or height.
    const hasInk = face.isSingleLine ? face.font.glyphToJson(codepoint).length > 0 : extents?.width && extents.height;
    if (extents && hasInk && isIncluded) {
      box.left = Math.min(box.left, x + (xOffset + extents.xBearing) * unit);
      box.right = Math.max(box.right, x + (xOffset + extents.xBearing + extents.width) * unit);
      box.top = Math.max(box.top, (yOffset + extents.yBearing) * unit);
      box.bottom = Math.min(box.bottom, (yOffset + extents.yBearing + extents.height) * unit);
    }
    x += xAdvance * unit;
  }
  const scale = size / upem;
  return { left: box.left * scale, right: box.right * scale, bottom: box.bottom * scale, top: box.top * scale };
}

const joinHeights = new WeakMap<ShapingFont, number>();

function singleLineJoinHeight(face: ShapingFont): number {
  if (!joinHeights.has(face)) {
    const [tatweel] = shapeInFace({ text: '\u{640}', start: 0, end: 1, isRtl: true, lang: 'inherit' }, face);
    const path = tatweel?.codepoint ? face.font.glyphToJson(tatweel.codepoint) : [];
    joinHeights.set(face, path[0]?.values[1] ?? 0);
  }
  return joinHeights.get(face)!;
}

/** Returns the text's glyphs in visual order, with their outlines. */
function outlines(glyphs: ShapedGlyph[], size: number, x: number): Glyph[] {
  return glyphs.map(({ face, codepoint, cluster, xAdvance, xOffset, yOffset }) => {
    const scale = size / face.upem;
    const commands = face.font.glyphToJson(codepoint);
    const outline = (face.isSingleLine ? openPaths(commands) : commands).map(({ type, values }) => ({
      type,
      values: values.map((value) => value * scale),
    }));
    const glyph: Glyph = {
      outline,
      x,
      advance: xAdvance * scale,
      dx: xOffset * scale,
      dy: yOffset * scale,
      cluster,
    };
    if (face.isSingleLine) {
      glyph.isSingleLine = true;
      glyph.joinHeight = singleLineJoinHeight(face) * scale;
    }
    x += xAdvance * scale;
    return glyph;
  });
}

/** Shape once so measurements and outlines use the same glyphs even after the context's font changes. */
export function shapeText(
  font: FontFamily,
  text: string,
  size: number,
  context = AUTOMATIC_CONTEXT,
  align: CanvasTextAlign = 'left',
) {
  const glyphs = shapeGlyphs(font, text, context);
  const advance = (items: ShapedGlyph[]) =>
    items.reduce((width, { face, xAdvance }) => width + (xAdvance * size) / face.upem, 0);
  const width = advance(glyphs);
  const left = align === 'left' || align === (context.direction === 'rtl' ? 'end' : 'start');
  const offset = left || !width ? 0 : align === 'center' ? -width / 2 : -width;
  const upem = shapingFont(font.primary).upem;

  function runs(byCluster: boolean): GlyphRun[] {
    let groups = glyphClusters(glyphs, text.length);
    if (!byCluster) {
      // Adjacent clusters belong to the same run if HarfBuzz shaped them together.
      const merged: typeof groups = [];
      for (const group of groups) {
        const last = merged.at(-1);
        if (last && last.glyphs[0].run === group.glyphs[0].run) {
          last.start = Math.min(last.start, group.start);
          last.end = Math.max(last.end, group.end);
          last.glyphs.push(...group.glyphs);
        } else merged.push(group);
      }
      groups = merged;
    }
    let position = offset;
    return groups.map(({ start, end, glyphs }) => {
      const x = position;
      const width = advance(glyphs);
      position += width;
      return { start, end, x, y: 0, width, text: text.slice(start, end), glyphs: () => outlines(glyphs, size, x) };
    });
  }

  return {
    width,
    glyphRuns: () => runs(false),
    glyphClusters: () => runs(true),
    /** Ink in canvas coordinates relative to the alignment point. */
    actualBoundingBox(): Box {
      const box = inkBox(glyphs, size, upem, true);
      if (box.left === Infinity) return { left: 0, right: 0, top: 0, bottom: 0 };
      return { left: box.left + offset, right: box.right + offset, top: -box.top, bottom: -box.bottom };
    },
    /** For placing inscriptions, measure from the left end of the baseline with y pointing up. */
    inkBox: () => inkBox(glyphs, size, upem, true),
    inkBoxWithoutMarks: () => inkBox(glyphs, size, upem, false),
    glyphs: () => outlines(glyphs, size, offset),
  } as const;
}

export type ShapedText = ReturnType<typeof shapeText>;
