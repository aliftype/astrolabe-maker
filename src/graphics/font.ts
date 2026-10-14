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

export class Font {
  /** Fallback font for missing symbols, such as zodiac signs. */
  readonly symbols: Font | null;
  /** The font for Arabic inscriptions */
  readonly arabic: Font | null;
  private font: hb.Font;
  private upem: number;
  /** Reuse one buffer because harfbuzzjs releases buffers only during garbage collection. */
  private buffer = new hb.Buffer();

  constructor(data: Uint8Array | ArrayBuffer, symbols: Font | null = null, arabic: Font | null = null) {
    const face = new hb.Face(new hb.Blob(data));
    this.upem = face.upem;
    this.font = new hb.Font(face);
    this.symbols = symbols;
    this.arabic = arabic;
  }

  /** Shapes the text with OpenType features given by tag, such as 'ss02'. */
  shape(text: string, size: number, features: string[] = []): Cluster[] {
    const buffer = this.buffer;
    buffer.reset();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(this.font, buffer, parseFeatures(features));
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
  inkBox(text: string, size: number, features: string[] = []): Box {
    const buffer = this.buffer;
    buffer.reset();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(this.font, buffer, parseFeatures(features));
    const positions = buffer.getGlyphPositions();
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    let x = 0;
    buffer.getGlyphInfos().forEach((info, i) => {
      const { xAdvance, xOffset, yOffset } = positions[i];
      const extents = this.font.glyphExtents(info.codepoint);
      if (extents && extents.width && extents.height) {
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

  stringWidth(text: string, size: number, features: string[] = []): number {
    return this.shape(text, size, features).reduce((width, cluster) => width + cluster.advance, 0);
  }
}

/** Converts OpenType feature tags to enabled harfbuzzjs features. */
function parseFeatures(tags: string[]): hb.Feature[] {
  return tags.map((tag) => hb.Feature.fromString(tag)!);
}
