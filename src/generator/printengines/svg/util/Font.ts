import * as hb from 'harfbuzzjs';

// PostScript show skips kerning and ligatures.
const FEATURES = [new hb.Feature('kern', 0), new hb.Feature('liga', 0)];

export interface Cluster {
  text: string;
  advance: number;
}

export class Font {
  private font: hb.Font;
  private upem: number;
  // Reuse one buffer because harfbuzzjs releases buffers only during garbage collection.
  private buffer = new hb.Buffer();

  constructor(data: Uint8Array | ArrayBuffer) {
    const face = new hb.Face(new hb.Blob(data));
    this.upem = face.upem;
    this.font = new hb.Font(face);
  }

  shape(text: string, size: number): Cluster[] {
    const buffer = this.buffer;
    buffer.reset();
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(this.font, buffer, FEATURES);
    const infos = buffer.getGlyphInfos();
    const positions = buffer.getGlyphPositions();

    const starts = [...new Set(infos.map((info) => info.cluster))];
    const ends = new Map([...starts].sort((a, b) => a - b).map((start, i, sorted) => [start, sorted[i + 1] ?? text.length]));
    const clusters = new Map<number, Cluster>(starts.map((start) => [start, { text: text.slice(start, ends.get(start)), advance: 0 }]));
    infos.forEach((info, i) => {
      clusters.get(info.cluster)!.advance += (positions[i].xAdvance * size) / this.upem;
    });
    return [...clusters.values()];
  }

  stringWidth(text: string, size: number): number {
    return this.shape(text, size).reduce((width, cluster) => width + cluster.advance, 0);
  }
}
