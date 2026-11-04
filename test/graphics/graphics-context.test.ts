import { describe, expect, it } from 'vitest';

import { FontFace, FontFaceSet } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { drawnTexts, loadFonts } from '../helpers.ts';

const fonts = loadFonts();

function paths(ctx: GraphicsContext): string[] {
  return [...ctx.toSVG().matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]);
}

/** Path data for text drawn on this context. */
function outlines(ctx: GraphicsContext): string[] {
  return [...ctx.toSVG().matchAll(/<path aria-label="[^"]*" transform="[^"]*" d="([^"]*)"/g)].map((m) => m[1]);
}

describe('GraphicsContext', () => {
  it('arc draws a line from the current point', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 10, 0, Math.PI / 2);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M0 0L10 0A10 10 0 0 1 0 10']);
  });

  it('wraps the arc past 360° when the end angle precedes the start angle', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 1.5 * Math.PI, Math.PI / 2);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M0 -10A10 10 0 0 1 0 10']);
  });

  it('counterclockwise arcs go towards decreasing angles', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, Math.PI / 2, true);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M10 0A10 10 0 1 0 0 10']);
  });

  it('curves follow the transformation', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.translate(10, 0);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(1, 2, 3, 4);
    ctx.bezierCurveTo(5, 6, 7, 8, 9, 10);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M10 0Q11 2 13 4C15 6 17 8 19 10']);
  });

  it('full circles are written as two arcs', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(100, 100, 10, 0, 2 * Math.PI);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M110 100A10 10 0 0 1 90 100A10 10 0 0 1 110 100']);
  });

  it('converts negative arc radii to positive radii', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, -10, 0, Math.PI / 2);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M-10 0A10 10 0 0 1 0 -10']);
  });

  it('clip keeps the current path', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.stroke();
    const svg = ctx.toSVG();
    expect(svg).to.match(/<clipPath id="clip0"><path d="M10 0A10 10 0 0 1 -10 0A10 10 0 0 1 10 0"\/><\/clipPath>/);
    expect(svg).to.match(
      /<g clip-path="url\(#clip0\)">\n<path d="M10 0A10 10 0 0 1 -10 0A10 10 0 0 1 10 0L5 0A5 5 0 0 1 -5 0A5 5 0 0 1 5 0"/,
    );
  });

  it('nested clips are intersected', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(5, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 1);
    ctx.stroke();
    expect(ctx.toSVG()).to.match(/<clipPath id="clip1" clip-path="url\(#clip0\)">/);
  });

  it("clip('evenodd') clips to the ring between two circles", () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.moveTo(5, 0);
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.clip('evenodd');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    const svg = ctx.toSVG();
    expect(svg).to.match(
      /<clipPath id="clip0"><path d="M10 0A10 10 0 0 1 -10 0A10 10 0 0 1 10 0M5 0L5 0A5 5 0 0 1 -5 0A5 5 0 0 1 5 0" clip-rule="evenodd"\/><\/clipPath>/,
    );
    expect(svg).to.match(/<g clip-path="url\(#clip0\)">\n<path d="M0 0L10 0"/);
  });

  it('groups drawing items under their assigned class', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.className = 'marks';
    ctx.moveTo(0, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.className = null;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 10);
    ctx.stroke();
    expect(ctx.toSVG()).to.include(
      '<g class="marks">\n<path d="M0 0L10 0" stroke="#000000" stroke-width="1"/>\n</g>\n' +
        '<path d="M0 0L0 10" stroke="#000000" stroke-width="1"/>',
    );
  });

  it("fill('evenodd') fills the ring between two circles", () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.moveTo(5, 0);
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.fill('evenodd');
    ctx.fill();
    expect(ctx.toSVG()).to.include(
      '<path d="M10 0A10 10 0 0 1 -10 0A10 10 0 0 1 10 0M5 0L5 0A5 5 0 0 1 -5 0A5 5 0 0 1 5 0" fill="#000000" fill-rule="evenodd"/>\n' +
        '<path d="M10 0A10 10 0 0 1 -10 0A10 10 0 0 1 10 0M5 0L5 0A5 5 0 0 1 -5 0A5 5 0 0 1 5 0" fill="#000000"/>',
    );
  });

  it('restore resets the transform and preserves the current path', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.save();
    ctx.translate(10, 10);
    ctx.moveTo(0, 0);
    ctx.restore();
    ctx.lineTo(1, 0);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M10 10L1 0']);
  });

  it('rotations that add up to a whole turn return to the start', () => {
    const ctx = new GraphicsContext(fonts);
    for (let i = 0; i < 360; i++) ctx.rotate(Math.PI / 180);
    ctx.moveTo(10, 0);
    ctx.lineTo(20, 0);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M10 0L20 0']);
  });

  it('fillText preserves the current path', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.moveTo(5, 5);
    ctx.fillText('XII', 0, 0);
    ctx.lineTo(5, 15);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M5 5L5 15']);
    expect(ctx.toSVG()).to.match(
      /<path aria-label="XII" transform="matrix\(1 0 0 1 0 0\)" d="M[^"]+" fill="#000000"\/>/,
    );
  });

  it('fillText draws the outlines of the glyphs, with y down', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.fillText('I', 0, 0);
    const [{ outline, dx, dy }] = fonts.get('serif')!.glyphs('I', 10);
    const written = (value: number) => String(Number(value.toFixed(3)) + 0);
    const expected = outline.map(
      ({ type, values }) => type + values.map((value, i) => written(i % 2 ? -dy - value : dx + value)).join(' '),
    );
    expect(outlines(ctx)).to.deep.equal([expected.join('')]);
  });

  it('addSvg adds an element in the current coordinates', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.translate(10, 20);
    ctx.addSvg('<circle r="1"/>');
    expect(ctx.toSVG()).to.include('<g transform="matrix(1 0 0 1 10 20)"><circle r="1"/></g>');
  });

  it('fillText draws nothing for text with no ink', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.fillText(' ', 0, 0);
    expect(outlines(ctx)).to.deep.equal([]);
  });

  it('textAlign respects the direction at the alignment point', () => {
    const start = (textAlign: CanvasTextAlign, direction: 'ltr' | 'rtl') => {
      const ctx = new GraphicsContext(fonts);
      ctx.font = '10px serif';
      ctx.textAlign = textAlign;
      ctx.direction = direction;
      ctx.fillText('XII', 100, 100);
      return Number(outlines(ctx)[0].match(/^M(-?[\d.]+)/)![1]);
    };
    const left = start('left', 'ltr');
    const width = fonts.get('serif')!.stringWidth('XII', 10);
    expect(start('center', 'ltr')).to.be.closeTo(left - width / 2, 0.001);
    expect(start('right', 'ltr')).to.be.closeTo(left - width, 0.001);
    expect(start('start', 'ltr')).to.equal(left);
    expect(start('end', 'ltr')).to.be.closeTo(left - width, 0.001);
    expect(start('left', 'rtl')).to.equal(left);
    expect(start('start', 'rtl')).to.be.closeTo(left - width, 0.001);
    expect(start('end', 'rtl')).to.equal(left);
  });

  it('font picks the text font or the symbols font', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    expect(ctx.measureText('XII').width).to.equal(13.88);
    ctx.font = '30px Noto Sans Symbols';
    const [drawn] = drawnTexts(() => ctx.fillText('\u2648', 0, 0));
    expect(drawn.face.family).to.equal('Noto Sans Symbols');
    expect(drawn.size).to.equal(30);
    expect(() => {
      ctx.font = '10px Times';
    }).to.throw(/Unknown font 10px Times/);
    expect(ctx.font).to.equal('30px Noto Sans Symbols');
  });

  it("measures and draws text using the selected font face's settings", () => {
    const faces = new FontFaceSet(fonts);
    const ctx = new GraphicsContext(faces);
    ctx.font = '10px Astrolabe';
    const width = ctx.measureText('بـا').width;
    ctx.fillText('بـا', 0, 0);
    const settings = { featureSettings: "'ss01', 'ss02'", variationSettings: "'MSHQ' 200" };
    ctx.setFont(new FontFace('Astrolabe', fonts.get('Astrolabe')!.data, settings));
    expect(ctx.measureText('بـا').width).to.be.greaterThan(width);
    ctx.fillText('بـا', 0, 0);
    const [before, after] = outlines(ctx);
    expect(after).to.not.equal(before);
  });

  it('draws digits using number features', () => {
    const data = fonts.get('Astrolabe')!.data;
    const draw = (numberFeatureSettings: string) => {
      const ctx = new GraphicsContext(new FontFaceSet([new FontFace('Astrolabe', data, { numberFeatureSettings })]));
      ctx.font = '10px Astrolabe';
      ctx.fillText('ب ١٢', 0, 0);
      return outlines(ctx);
    };
    expect(draw("'tnum'")).to.not.deep.equal(draw('normal'));
  });

  it('measures right-to-left text from the right', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px Astrolabe';
    ctx.direction = 'rtl';
    ctx.lang = 'ar';
    const { width, actualBoundingBoxRight } = ctx.measureText('عرض');
    expect(actualBoundingBoxRight).to.equal(fonts.get('Astrolabe')!.inkBox('عرض', 10).right - width);
  });

  it('lays text out in its direction', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.textAlign = 'left';
    ctx.fillText('ABC אבג DEF', 0, 0);
    ctx.direction = 'ltr';
    ctx.fillText('ABC אבג DEF', 0, 0);
    ctx.direction = 'rtl';
    ctx.fillText('ABC אבג DEF', 0, 0);
    const [fromFirstStrong, leftToRight, rightToLeft] = outlines(ctx);
    expect(fromFirstStrong).to.equal(leftToRight);
    expect(rightToLeft).to.not.equal(leftToRight);
  });

  it('measureText measures ink relative to the alignment point', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '1000px Noto Sans Symbols';
    ctx.textAlign = 'center';
    const ink = fonts.get('Noto Sans Symbols')!.inkBox('\u2648', 1000);
    const m = ctx.measureText('\u2648');
    expect(m.actualBoundingBoxLeft).to.equal(m.width / 2 - ink.left);
    expect(m.actualBoundingBoxRight).to.equal(ink.right - m.width / 2);
    expect(m.actualBoundingBoxAscent).to.equal(ink.top);
    expect(m.actualBoundingBoxDescent).to.equal(-ink.bottom);
  });

  it('rotated text', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.rotate(Math.PI / 2);
    ctx.fillText('A&B"', 10, 0);
    expect(ctx.toSVG()).to.match(
      /<path aria-label="A&amp;B&quot;" transform="matrix\(0 1 -1 0 0 10\)" d="M[^"]+" fill="#000000"\/>/,
    );
  });

  it('lineTo without a current point fails', () => {
    expect(() => new GraphicsContext(fonts).lineTo(1, 1)).to.throw(/No current point/);
  });

  it('line width and dashes follow the transformation', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.scale(2, 2);
    ctx.lineWidth = 0.5;
    ctx.setLineDash([4, 4]);
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();
    expect(ctx.toSVG()).to.match(/stroke-width="1" stroke-dasharray="8 8"/);
  });

  it('uses stroke style for strokes and fill style for fills and text', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.strokeStyle = '#b3b3b3';
    ctx.fillStyle = '#ff0000';
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.fill();
    ctx.font = '10px serif';
    ctx.fillText('a', 0, 0);
    const svg = ctx.toSVG();
    expect(svg).to.match(/<path d="M0 0L1 0" stroke="#b3b3b3"/);
    expect(svg).to.match(/<path d="M0 0L1 0" fill="#ff0000"\/>/);
    expect(svg).to.match(/<path aria-label="a" [^>]* fill="#ff0000"\/>/);
  });

  it('stroke and fill keep the path', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();
    ctx.lineTo(1, 1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();
    expect(paths(ctx)).to.deep.equal(['M0 0L1 0', 'M0 0L1 0L1 1', 'M0 0L2 0']);
  });

  it('invalid line widths and dashes are ignored', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.lineWidth = 0.5;
    ctx.lineWidth = 0;
    ctx.lineWidth = -1;
    expect(ctx.lineWidth).to.equal(0.5);
    ctx.setLineDash([1, 2, 3]);
    expect(ctx.getLineDash()).to.deep.equal([1, 2, 3, 1, 2, 3]);
    ctx.setLineDash([1, -2]);
    expect(ctx.getLineDash()).to.deep.equal([1, 2, 3, 1, 2, 3]);
  });

  it('text is written and measured as given', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px serif';
    ctx.fillText("-2 0' −2 0’", 0, 0);
    const texts = [...ctx.toSVG().matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(texts).to.deep.equal(["-2 0' −2 0’"]);
    expect(ctx.measureText('-').width).to.equal(3.33);
    expect(ctx.measureText('−').width).to.equal(5.64);
  });

  it('restore goes back to the saved clip', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.beginPath();
    ctx.save();
    ctx.arc(5, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 0);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();
    const svg = ctx.toSVG();
    expect(svg).to.match(/<g clip-path="url\(#clip1\)">\n<path d="M0 0L1 0"/);
    expect(svg).to.match(/<\/g>\n<g clip-path="url\(#clip0\)">\n<path d="M0 0L2 0"/);
  });

  it('centres the Letter layout on the selected paper', () => {
    const a4 = new GraphicsContext(fonts, { paperSize: 'a4' }).toSVG();
    expect(a4).to.include('width="210mm" height="297mm" viewBox="0 0 595.276 841.89"');
    // (595.276 - 612) / 2 and (841.89 - 792) / 2
    expect(a4).to.include('transform="translate(-8.362 24.945)"');
    const letter = new GraphicsContext(fonts, { paperSize: 'letter' }).toSVG();
    expect(letter).to.include('width="8.5in" height="11in" viewBox="0 0 612 792"');
    expect(letter).not.to.include('transform=');
  });

  it('replaces white fills with grey for parts while preserving other colours', () => {
    const ctx = new GraphicsContext(fonts, { paperSize: 'letter', fillsShapes: true });
    ctx.moveTo(0, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(10, 10);
    for (const color of ['#ffffff', '#000000']) {
      ctx.fillStyle = color;
      ctx.fill();
    }
    expect(ctx.toSVG()).to.include(
      '<path d="M0 0L10 0L10 10" fill="#b3b3b3"/>\n<path d="M0 0L10 0L10 10" fill="#000000"/>',
    );
  });
});
