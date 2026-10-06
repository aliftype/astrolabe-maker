import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GraphicsContext } from '../../../../../src/generator/printengines/svg/util/GraphicsContext.ts';
import { loadFont } from '../../../../helpers.ts';

const font = loadFont();

function paths(ctx: GraphicsContext): string[] {
  return [...ctx.toSVG().matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]);
}

test('arc draws a line from the current point', () => {
  const ctx = new GraphicsContext(font);
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 10, 0, Math.PI / 2);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 792L10 792A10 10 0 0 0 0 782']);
});

test('wraps the arc past 360° when the end angle precedes the start angle', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 1.5 * Math.PI, Math.PI / 2);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 802A10 10 0 0 0 0 782']);
});

test('counterclockwise arcs go towards decreasing angles', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, Math.PI / 2, true);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M10 792A10 10 0 1 1 0 782']);
});

test('full circles are written as two arcs', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(100, 100, 10, 0, 2 * Math.PI);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M110 692A10 10 0 0 0 90 692A10 10 0 0 0 110 692']);
});

test('converts negative arc radii to positive radii', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, -10, 0, Math.PI / 2);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M-10 792A10 10 0 0 0 0 802']);
});

test('clip keeps the current path', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 2 * Math.PI);
  ctx.clip();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792"/);
});

test('nested clips are intersected', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 2 * Math.PI);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(5, 0, 10, 0, 2 * Math.PI);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 1);
  ctx.stroke();
  assert.match(ctx.toSVG(), /<clipPath id="clip1" clip-path="url\(#clip0\)">/);
});

test("clip('evenodd') clips to the ring between two circles", () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 2 * Math.PI);
  ctx.moveTo(5, 0);
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.clip('evenodd');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792M5 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792" clip-rule="evenodd"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M0 792L10 792"/);
});

test('restore restores the path and the transformation', () => {
  const ctx = new GraphicsContext(font);
  ctx.save();
  ctx.translate(10, 10);
  ctx.moveTo(0, 0);
  ctx.restore();
  assert.throws(() => ctx.lineTo(1, 1), /No current point/);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 792L1 792']);
});

test('rotations that add up to a whole turn return to the start', () => {
  const ctx = new GraphicsContext(font);
  for (let i = 0; i < 360; i++) ctx.rotate(Math.PI / 180);
  ctx.moveTo(10, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M10 792L20 792']);
});

test('fillText preserves the current path', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '10px serif';
  ctx.moveTo(5, 5);
  ctx.fillText('XII', 0, 0);
  ctx.lineTo(5, 15);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M5 787L5 777']);
  assert.match(ctx.toSVG(), /<text transform="matrix\(1 0 0 1 0 792\)" font-size="10" fill="#000000">XII<\/text>/);
});

test('textAlign anchors the text', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '10px serif';
  ctx.textAlign = 'center';
  ctx.fillText('XII', 100, 100);
  ctx.textAlign = 'right';
  ctx.fillText('XII', 100, 100);
  const anchors = [...ctx.toSVG().matchAll(/text-anchor="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(anchors, ['middle', 'end']);
});

test('font picks the text font or the symbols font', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '10px serif';
  assert.equal(ctx.measureText('XII').width, 13.88);
  ctx.font = '30px Noto Sans Symbols';
  ctx.fillText('\u2648', 0, 0);
  assert.match(ctx.toSVG(), /font-family="'Noto Sans Symbols'[^"]*" font-size="30"/);
  assert.throws(() => {
    ctx.font = '10px Times';
  }, /Unknown font 10px Times/);
  assert.equal(ctx.font, '30px Noto Sans Symbols');
});

test('measureText measures ink relative to the alignment point', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '1000px Noto Sans Symbols';
  ctx.textAlign = 'center';
  const ink = font.symbols!.inkBox('\u2648', 1000);
  const m = ctx.measureText('\u2648');
  assert.equal(m.actualBoundingBoxLeft, m.width / 2 - ink.left);
  assert.equal(m.actualBoundingBoxRight, ink.right - m.width / 2);
  assert.equal(m.actualBoundingBoxAscent, ink.top);
  assert.equal(m.actualBoundingBoxDescent, -ink.bottom);
});

test('rotated text', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '10px serif';
  ctx.rotate(Math.PI / 2);
  ctx.fillText('A&B', 10, 0);
  assert.match(ctx.toSVG(), /<text transform="matrix\(0 -1 1 0 0 782\)" font-size="10" fill="#000000">A&amp;B<\/text>/);
});

test('lineTo without a current point fails', () => {
  assert.throws(() => new GraphicsContext(font).lineTo(1, 1), /No current point/);
});

test('line width and dashes follow the transformation', () => {
  const ctx = new GraphicsContext(font);
  ctx.scale(2, 2);
  ctx.lineWidth = 0.5;
  ctx.setLineDash([4, 4]);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  assert.match(ctx.toSVG(), /stroke-width="1" stroke-dasharray="8 8"/);
});

test('uses stroke style for strokes and fill style for fills and text', () => {
  const ctx = new GraphicsContext(font);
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
  assert.match(svg, /<path d="M0 792L1 792" stroke="#b3b3b3"/);
  assert.match(svg, /<path d="M0 792L1 792" fill="#ff0000"\/>/);
  assert.match(svg, /fill="#ff0000">a<\/text>/);
});

test('stroke and fill keep the path, as in Canvas', () => {
  const ctx = new GraphicsContext(font);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  ctx.lineTo(1, 1);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 792L1 792', 'M0 792L1 792L1 791', 'M0 792L2 792']);
});

test('line widths and dashes are checked as in Canvas', () => {
  const ctx = new GraphicsContext(font);
  ctx.lineWidth = 0.5;
  ctx.lineWidth = 0;
  ctx.lineWidth = -1;
  assert.equal(ctx.lineWidth, 0.5);
  ctx.setLineDash([1, 2, 3]);
  assert.deepEqual(ctx.getLineDash(), [1, 2, 3, 1, 2, 3]);
  ctx.setLineDash([1, -2]);
  assert.deepEqual(ctx.getLineDash(), [1, 2, 3, 1, 2, 3]);
});

test('text is written and measured as given', () => {
  const ctx = new GraphicsContext(font);
  ctx.font = '10px serif';
  ctx.fillText("-2 0' −2 0’", 0, 0);
  const texts = [...ctx.toSVG().matchAll(/>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(texts, ["-2 0' −2 0’"]);
  assert.equal(ctx.measureText('-').width, 3.33);
  assert.equal(ctx.measureText('−').width, 5.64);
});

test('restore goes back to the saved clip', () => {
  const ctx = new GraphicsContext(font);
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
  ctx.moveTo(0, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<g clip-path="url\(#clip1\)">\n<path d="M0 792L1 792"/);
  assert.match(svg, /<\/g>\n<g clip-path="url\(#clip0\)">\n<path d="M0 792L2 792"/);
});
