import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PostScript } from '../../../../../src/generator/printengines/svg/util/PostScript.ts';
import { loadFont } from '../../../../helpers.ts';

const font = loadFont();

function paths(ps: PostScript): string[] {
  return [...ps.toSVG().matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]);
}

test('arc draws a line from the current point', () => {
  const ps = new PostScript(font);
  ps.moveTo(0, 0);
  ps.arc(0, 0, 10, 0, 90);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M0 792L10 792A10 10 0 0 0 0 782']);
});

test('arc goes counterclockwise when angle2 is smaller than angle1', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, 10, 270, 90);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M0 802A10 10 0 0 0 0 782']);
});

test('full circles are written as two arcs', () => {
  const ps = new PostScript(font);
  ps.arc(100, 100, 10, 0, 360);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M110 692A10 10 0 0 0 90 692A10 10 0 0 0 110 692']);
});

test('converts negative arc radii to positive radii', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, -10, 0, 90);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M-10 792A10 10 0 0 0 0 802']);
});

test('clip keeps the current path', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, 10, 0, 360);
  ps.clip();
  ps.arc(0, 0, 5, 0, 360);
  ps.stroke();
  const svg = ps.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792"/);
});

test('nested clips are intersected', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, 10, 0, 360);
  ps.clip();
  ps.newPath();
  ps.arc(5, 0, 10, 0, 360);
  ps.clip();
  ps.newPath();
  ps.moveTo(0, 0);
  ps.lineTo(1, 1);
  ps.stroke();
  assert.match(ps.toSVG(), /<clipPath id="clip1" clip-path="url\(#clip0\)">/);
});

test('eoClip clips to the ring between two circles', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, 10, 0, 360);
  ps.moveTo(5, 0);
  ps.arc(0, 0, 5, 0, 360);
  ps.eoClip();
  ps.newPath();
  ps.moveTo(0, 0);
  ps.lineTo(10, 0);
  ps.stroke();
  const svg = ps.toSVG();
  assert.match(svg, /<clipPath id="clip0"><path d="M10 792A10 10 0 0 0 -10 792A10 10 0 0 0 10 792M5 792L5 792A5 5 0 0 0 -5 792A5 5 0 0 0 5 792" clip-rule="evenodd"\/><\/clipPath>/);
  assert.match(svg, /<g clip-path="url\(#clip0\)">\n<path d="M0 792L10 792"/);
});

test('gRestore restores the path and the transformation', () => {
  const ps = new PostScript(font);
  ps.gSave();
  ps.translate(10, 10);
  ps.moveTo(0, 0);
  ps.gRestore();
  assert.throws(() => ps.lineTo(1, 1), /nocurrentpoint/);
  ps.moveTo(0, 0);
  ps.lineTo(1, 0);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M0 792L1 792']);
});

test('rotations that add up to 360 degrees return to the start', () => {
  const ps = new PostScript(font);
  for (let i = 0; i < 360; i++) ps.rotate(1);
  ps.moveTo(10, 0);
  ps.lineTo(20, 0);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M10 792L20 792']);
});

test('show advances the current point by the text width', () => {
  const ps = new PostScript(font);
  ps.setFont(10);
  ps.moveTo(0, 0);
  ps.show('XII');
  ps.rLineTo(0, 10);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M13.88 792L13.88 782']);
  assert.match(ps.toSVG(), /<text transform="matrix\(1 0 0 1 0 792\)" font-size="10" fill="#000000">XII<\/text>/);
});

test('centered text is anchored in the middle', () => {
  const ps = new PostScript(font);
  ps.setFont(10);
  ps.moveTo(100, 100);
  ps.show('XII', 'middle');
  ps.rLineTo(0, 10);
  ps.stroke();
  assert.deepEqual(paths(ps), ['M106.94 692L106.94 682']);
  assert.match(ps.toSVG(), /text-anchor="middle"/);
});

test('rotated text', () => {
  const ps = new PostScript(font);
  ps.setFont(10);
  ps.rotate(90);
  ps.moveTo(10, 0);
  ps.show('A&B');
  assert.match(ps.toSVG(), /<text transform="matrix\(0 -1 1 0 0 782\)" font-size="10" fill="#000000">A&amp;B<\/text>/);
});

test('lineTo without a current point fails', () => {
  assert.throws(() => new PostScript(font).lineTo(1, 1), /nocurrentpoint/);
});

test('line width and dashes follow the transformation', () => {
  const ps = new PostScript(font);
  ps.scale(2, 2);
  ps.setLineWidth(0.5);
  ps.setDash([4, 4], 0);
  ps.moveTo(0, 0);
  ps.lineTo(1, 0);
  ps.stroke();
  assert.match(ps.toSVG(), /stroke-width="1" stroke-dasharray="8 8"/);
});

test('colors', () => {
  const ps = new PostScript(font);
  ps.setGray(0.7);
  ps.moveTo(0, 0);
  ps.lineTo(1, 0);
  ps.stroke();
  ps.setRGBColor(1, 0, 0);
  ps.moveTo(0, 0);
  ps.lineTo(1, 0);
  ps.fill();
  const svg = ps.toSVG();
  assert.match(svg, /stroke="#b3b3b3"/);
  assert.match(svg, /fill="#ff0000"/);
});

test('text goes through the PostScript font encoding', () => {
  const ps = new PostScript(font);
  ps.setFont(10);
  ps.moveTo(0, 0);
  ps.show("-2 0' `x`");
  ps.setFont(10, 'StandardEncoding');
  ps.moveTo(0, 20);
  ps.show("-2 0'");
  const texts = [...ps.toSVG().matchAll(/>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.deepEqual(texts, ['−2 0’ ‘x‘', '-2 0’']);
  ps.setFont(10);
  assert.equal(ps.stringWidth('-'), 5.64);
  ps.setFont(10, 'StandardEncoding');
  assert.equal(ps.stringWidth('-'), 3.33);
});

test('cliprestore restores the clipping path saved by clipsave', () => {
  const ps = new PostScript(font);
  ps.arc(0, 0, 10, 0, 360);
  ps.clip();
  ps.newPath();
  ps.clipSave();
  ps.arc(5, 0, 10, 0, 360);
  ps.clip();
  ps.newPath();
  ps.moveTo(0, 0);
  ps.lineTo(1, 0);
  ps.stroke();
  ps.clipRestore();
  ps.moveTo(0, 0);
  ps.lineTo(2, 0);
  ps.stroke();
  const svg = ps.toSVG();
  assert.match(svg, /<g clip-path="url\(#clip1\)">\n<path d="M0 792L1 792"/);
  assert.match(svg, /<\/g>\n<g clip-path="url\(#clip0\)">\n<path d="M0 792L2 792"/);
});
