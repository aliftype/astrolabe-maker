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
  ctx.arc(0, 0, 10, 0, 90);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 792L10 792A10 10 0 0 0 0 782']);
});

test('arc goes counterclockwise when angle2 is smaller than angle1', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 270, 90);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 802A10 10 0 0 0 0 782']);
});

test('full circles are written as two arcs', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(100, 100, 10, 0, 360);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M110 692A10 10 0 0 0 90 692A10 10 0 0 0 110 692']);
});

test('converts negative arc radii to positive radii', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, -10, 0, 90);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M-10 792A10 10 0 0 0 0 802']);
});

test('clip keeps the current path', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 360);
  ctx.clip();
  ctx.arc(0, 0, 5, 0, 360);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792"/);
});

test('nested clips are intersected', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 360);
  ctx.clip();
  ctx.newPath();
  ctx.arc(5, 0, 10, 0, 360);
  ctx.clip();
  ctx.newPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 1);
  ctx.stroke();
  assert.match(ctx.toSVG(), /<clipPath id="clip1" clip-path="url\(#clip0\)">/);
});

test('eoClip clips to the ring between two circles', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 360);
  ctx.moveTo(5, 0);
  ctx.arc(0, 0, 5, 0, 360);
  ctx.eoClip();
  ctx.newPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792M5 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792" clip-rule="evenodd"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M0 792L10 792"/);
});

test('gRestore restores the path and the transformation', () => {
  const ctx = new GraphicsContext(font);
  ctx.gSave();
  ctx.translate(10, 10);
  ctx.moveTo(0, 0);
  ctx.gRestore();
  assert.throws(() => ctx.lineTo(1, 1), /nocurrentpoint/);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M0 792L1 792']);
});

test('rotations that add up to 360 degrees return to the start', () => {
  const ctx = new GraphicsContext(font);
  for (let i = 0; i < 360; i++) ctx.rotate(1);
  ctx.moveTo(10, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M10 792L20 792']);
});

test('show advances the current point by the text width', () => {
  const ctx = new GraphicsContext(font);
  ctx.setFont(10);
  ctx.moveTo(0, 0);
  ctx.show('XII');
  ctx.rLineTo(0, 10);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M13.88 792L13.88 782']);
  assert.match(ctx.toSVG(), /<text transform="matrix\(1 0 0 1 0 792\)" font-size="10" fill="#000000">XII<\/text>/);
});

test('centered text is anchored in the middle', () => {
  const ctx = new GraphicsContext(font);
  ctx.setFont(10);
  ctx.moveTo(100, 100);
  ctx.show('XII', 'middle');
  ctx.rLineTo(0, 10);
  ctx.stroke();
  assert.deepEqual(paths(ctx), ['M106.94 692L106.94 682']);
  assert.match(ctx.toSVG(), /text-anchor="middle"/);
});

test('rotated text', () => {
  const ctx = new GraphicsContext(font);
  ctx.setFont(10);
  ctx.rotate(90);
  ctx.moveTo(10, 0);
  ctx.show('A&B');
  assert.match(ctx.toSVG(), /<text transform="matrix\(0 -1 1 0 0 782\)" font-size="10" fill="#000000">A&amp;B<\/text>/);
});

test('lineTo without a current point fails', () => {
  assert.throws(() => new GraphicsContext(font).lineTo(1, 1), /nocurrentpoint/);
});

test('line width and dashes follow the transformation', () => {
  const ctx = new GraphicsContext(font);
  ctx.scale(2, 2);
  ctx.setLineWidth(0.5);
  ctx.setDash([4, 4], 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  assert.match(ctx.toSVG(), /stroke-width="1" stroke-dasharray="8 8"/);
});

test('colors', () => {
  const ctx = new GraphicsContext(font);
  ctx.setGray(0.7);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  ctx.setRGBColor(1, 0, 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.fill();
  const svg = ctx.toSVG();
  assert.match(svg, /stroke="#b3b3b3"/);
  assert.match(svg, /fill="#ff0000"/);
});

test('text goes through the PostScript font encoding', () => {
  const ctx = new GraphicsContext(font);
  ctx.setFont(10);
  ctx.moveTo(0, 0);
  ctx.show("-2 0' `x`");
  ctx.setFont(10, 'StandardEncoding');
  ctx.moveTo(0, 20);
  ctx.show("-2 0'");
  const texts = [...ctx.toSVG().matchAll(/>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(texts, ['−2 0’ ‘x‘', '-2 0’']);
  ctx.setFont(10);
  assert.equal(ctx.stringWidth('-'), 5.64);
  ctx.setFont(10, 'StandardEncoding');
  assert.equal(ctx.stringWidth('-'), 3.33);
});

test('cliprestore goes back to the clip saved by clipsave', () => {
  const ctx = new GraphicsContext(font);
  ctx.arc(0, 0, 10, 0, 360);
  ctx.clip();
  ctx.newPath();
  ctx.clipSave();
  ctx.arc(5, 0, 10, 0, 360);
  ctx.clip();
  ctx.newPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1, 0);
  ctx.stroke();
  ctx.clipRestore();
  ctx.moveTo(0, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  const svg = ctx.toSVG();
  assert.match(svg, /<g clip-path="url\(#clip1\)">\n<path d="M0 792L1 792"/);
  assert.match(svg, /<\/g>\n<g clip-path="url\(#clip0\)">\n<path d="M0 792L2 792"/);
});
