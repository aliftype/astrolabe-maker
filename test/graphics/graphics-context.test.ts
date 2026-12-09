import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import { FontFace, FontFaceSet, findFace, fontFor, withVariations } from '../../src/graphics/font.ts';
import { GraphicsContext } from '../../src/graphics/graphics-context.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { drawnTexts, loadFonts } from '../helpers.ts';

const fonts = loadFonts();

function paths(ctx: GraphicsContext): string[] {
  return [...ctx.toSVG().matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]);
}

/** Collect the first path's segment endpoints and the midpoint of each cubic. */
function points(ctx: GraphicsContext): number[][] {
  const result: number[][] = [];
  svgpath(paths(ctx)[0]).iterate(([command, ...values], _, x, y) => {
    const [x1, y1, x2, y2, x3, y3] = values as number[];
    if (command === 'C') result.push([(x + 3 * x1 + 3 * x2 + x3) / 8, (y + 3 * y1 + 3 * y2 + y3) / 8]);
    result.push(values.slice(-2) as number[]);
  });
  return result;
}

function areOnCircle(points: number[][], radius: number, [cx, cy] = [0, 0]): boolean {
  return points.every(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - radius) < 0.001);
}

function circle(radius: number): string {
  const ctx = new GraphicsContext(fonts);
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.stroke();
  return paths(ctx)[0];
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
    expect(paths(ctx)[0]).to.match(/^M0 0L10 0C.* 0 10$/);
    expect(areOnCircle(points(ctx).slice(1), 10)).to.equal(true);
  });

  it('wraps the arc past 360° when the end angle precedes the start angle', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 1.5 * Math.PI, Math.PI / 2);
    ctx.stroke();
    // Clockwise along the right semicircle.
    const arc = points(ctx);
    expect([arc[0], arc.at(-1)].join(' ')).to.equal('0,-10 0,10');
    expect(areOnCircle(arc, 10) && arc.every(([x]) => x >= 0)).to.equal(true);
  });

  it('counterclockwise arcs go towards decreasing angles', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, Math.PI / 2, true);
    ctx.stroke();
    // From right to bottom via the top and left.
    const arc = points(ctx);
    expect([arc[0], arc.at(-1)].join(' ')).to.equal('10,0 0,10');
    expect(areOnCircle(arc, 10) && arc.every(([x, y]) => x < 0.001 || y < 0.001)).to.equal(true);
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

  it('closes full circles at their starting point', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(100, 100, 10, 0, 2 * Math.PI);
    ctx.stroke();
    const arc = points(ctx);
    expect([arc[0], arc.at(-1)].join(' ')).to.equal('110,100 110,100');
    expect(areOnCircle(arc, 10, [100, 100])).to.equal(true);
    expect(arc.map(String)).to.include.members(['100,110', '90,100', '100,90']);
  });

  it('arcs with a negative radius are on the other side of the centre', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, -10, 0, Math.PI / 2);
    ctx.stroke();
    // From the left to the top.
    const arc = points(ctx);
    expect([arc[0], arc.at(-1)].join(' ')).to.equal('-10,0 0,-10');
    expect(areOnCircle(arc, 10) && arc.every(([x, y]) => x < 0.001 && y < 0.001)).to.equal(true);
  });

  it('clip keeps the current path', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.clip();
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
    ctx.stroke();
    const svg = ctx.toSVG();
    expect(svg).to.include(`<clipPath id="clip0"><path d="${circle(10)}"/></clipPath>`);
    expect(svg).to.include(`<g clip-path="url(#clip0)">\n<path d="${circle(10)}${circle(5).replace('M', 'L')}"`);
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
    const ring = `${circle(10)}M5 0${circle(5).replace('M', 'L')}`;
    expect(svg).to.include(`<clipPath id="clip0"><path d="${ring}" clip-rule="evenodd"/></clipPath>`);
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
    const ring = `${circle(10)}M5 0${circle(5).replace('M', 'L')}`;
    expect(ctx.toSVG()).to.include(
      `<path d="${ring}" fill="#000000" fill-rule="evenodd"/>\n<path d="${ring}" fill="#000000"/>`,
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
    const [{ outline, dx, dy }] = shapeText(fontFor(fonts, 'serif', 'en')!, 'I', 10).glyphs();
    const written = (value: number) => String(Number(value.toFixed(3)) + 0);
    const expected = outline.map(
      ({ type, values }) => type + values.map((value, i) => written(i % 2 ? -dy - value : dx + value)).join(' '),
    );
    expect(outlines(ctx)).to.deep.equal([expected.join('')]);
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
    const width = shapeText(fontFor(fonts, 'serif', 'en')!, 'XII', 10).width;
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
    expect(drawn.face.primary.family).to.equal('Noto Sans Symbols');
    expect(drawn.size).to.equal(30);
    expect(() => {
      ctx.font = '10px Times';
    }).to.throw(/Unknown font 10px Times/);
    expect(ctx.font).to.equal('30px Noto Sans Symbols');
  });

  it("measures and draws text using the selected font face's settings", () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px Astrolabe';
    const width = ctx.measureText('بـا').width;
    ctx.fillText('بـا', 0, 0);
    const settings = { featureSettings: "'ss01', 'ss02'", variationSettings: "'MSHQ' 200" };
    ctx.setFont({ primary: new FontFace('Astrolabe', ctx.currentFont().primary.data, settings), fallbacks: [] }, 10);
    expect(ctx.measureText('بـا').width).to.be.greaterThan(width);
    ctx.fillText('بـا', 0, 0);
    const [before, after] = outlines(ctx);
    expect(after).to.not.equal(before);
  });

  it('keeps an elongated label local to the saved drawing state', () => {
    const ctx = new GraphicsContext(fonts);
    const other = new GraphicsContext(fonts);
    for (const c of [ctx, other]) {
      c.lang = 'ar';
      c.font = '12px serif';
    }
    const original = ctx.currentFont();
    const text = 'خط الـزوال';
    const width = ctx.measureText(text).width;
    const stretched = withVariations(original, "'MSHQ' 45.4");
    ctx.save();
    ctx.setFont(stretched, 12);
    expect(ctx.measureText(text).width).to.be.greaterThan(width);
    expect(other.measureText(text).width).to.equal(width);
    expect(fonts.has(stretched.primary)).to.equal(false);
    ctx.save();
    ctx.font = '10px numbers';
    ctx.restore();
    expect(ctx.currentFont()).to.equal(stretched);
    ctx.restore();
    expect(ctx.currentFont()).to.equal(original);
    expect(ctx.measureText(text).width).to.equal(width);
  });

  it('draws digits in the number font', () => {
    const data = findFace(fonts, 'Astrolabe')!.data;
    const draw = (featureSettings: string) => {
      const numberFont = new FontFace('ar numbers', data, { featureSettings });
      const ctx = new GraphicsContext(new FontFaceSet([new FontFace('ar serif', data), numberFont]));
      ctx.lang = 'ar';
      ctx.font = '10px serif';
      ctx.fillText('ب ١٢', 0, 0);
      return outlines(ctx);
    };
    expect(draw("'tnum'")).to.not.deep.equal(draw('normal'));
  });

  it('selects the font family by text language, defaulting to the inscription language', () => {
    const faceIn = (inscriptionLanguage: string, lang?: string) => {
      const ctx = new GraphicsContext(fonts, { paperSize: 'letter', inscriptionLanguage });
      if (lang) ctx.lang = lang;
      ctx.font = '10px serif';
      return ctx.currentFont().primary;
    };
    expect(faceIn('en').family).to.equal('en serif');
    expect(faceIn('ar').family).to.equal('ar serif');
    expect(faceIn('en', 'ar').family, 'set').to.equal('ar serif');
  });

  it('measures right-to-left text from the right', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '10px Astrolabe';
    ctx.direction = 'rtl';
    ctx.lang = 'ar';
    const { width, actualBoundingBoxRight } = ctx.measureText('عرض');
    expect(actualBoundingBoxRight).to.equal(shapeText(fontFor(fonts, 'Astrolabe')!, 'عرض', 10).inkBox().right - width);
  });

  it('preserves Arabic joining and alignment when drawing clusters separately', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.lang = 'ar';
    ctx.direction = 'rtl';
    ctx.font = '12px serif';
    const text = 'خط الزوال';
    const shaped = ctx.shapeText(text);
    const clusters = shaped.glyphClusters();
    expect(clusters[0].x).to.equal(-shaped.width);
    expect(clusters[0].end).to.equal(text.length);
    expect(clusters.at(-1)!.start).to.equal(0);
    ctx.fillText(text, 10, 20);
    ctx.font = '10px Noto Sans Symbols';
    ctx.textAlign = 'left';
    for (const cluster of clusters) ctx.fillGlyphRun(cluster, 10, 20);
    const [whole, ...parts] = outlines(ctx);
    expect(parts.join('')).to.equal(whole);
  });

  it('gives spaces an advance and an empty ink rectangle', () => {
    const ctx = new GraphicsContext(fonts);
    ctx.font = '12px serif';
    const shaped = ctx.shapeText(' ');
    expect(shaped.width).to.be.greaterThan(0);
    expect(shaped.actualBoundingBox()).to.deep.equal({ left: 0, right: 0, top: 0, bottom: 0 });
    expect(ctx.shapeText('').glyphRuns()).to.deep.equal([]);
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
    const ink = shapeText(fontFor(fonts, 'Noto Sans Symbols')!, '\u2648', 1000).inkBox();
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
      ctx.fillPart();
    }
    expect(ctx.toSVG()).to.include(
      '<path d="M0 0L10 0L10 10" fill="#b3b3b3"/>\n<path d="M0 0L10 0L10 10" fill="#000000"/>',
    );
  });
});
