import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PostScript } from '../../../../../src/generator/printengines/svg/util/PostScript.ts';
import { placeSignAt, placeSignNumAt } from '../../../../../src/generator/printengines/svg/util/ZodiacSigns.ts';
import { loadFont } from '../../../../helpers.ts';

const font = loadFont();

function fills(svg: string): { color: string; points: number[][] }[] {
  return [...svg.matchAll(/<path d="([^"]*)" fill="(#[0-9a-f]{6})"\/>/g)].map((m) => ({
    color: m[2],
    points: [...m[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])]),
  }));
}

test('every sign decodes into gray layers within its 36 by 28 box', () => {
  for (let sign = 1; sign <= 12; sign++) {
    const ps = new PostScript(font);
    placeSignNumAt(ps, sign, 100, 100, 1, 1);
    const layers = fills(ps.toSVG());
    assert.ok(layers.length >= 10, `sign ${sign}: ${layers.length} layers`);
    assert.equal(layers[0].color, '#000000', `sign ${sign}`);
    for (const { points } of layers) {
      for (const [x, y] of points) {
        assert.ok(x >= 82 && x <= 118, `sign ${sign}: x ${x}`);
        assert.ok(792 - y >= 86 && 792 - y <= 114, `sign ${sign}: y ${792 - y}`);
      }
    }
  }
});

test('signs by name and number are the same', () => {
  const byName = new PostScript(font);
  placeSignAt(byName, 'Gemini', { x: 0, y: 0 }, 0.4, 0.4);
  const byNumber = new PostScript(font);
  placeSignNumAt(byNumber, 3, 0, 0, 0.4, 0.4);
  assert.equal(byName.toSVG(), byNumber.toSVG());
  assert.equal(fills(byName.toSVG()).length, 13);
});

test('imageMask paints the bits that match the polarity', () => {
  const ps = new PostScript(font);
  // 2x2 mask, first row "0 1", second row "1 1"; with polarity false only the 0 bit is painted.
  ps.imageMask(2, 2, false, [1, 0, 0, -1, 0, 2], Uint8Array.from([0b01000000, 0b11000000]));
  assert.match(ps.toSVG(), /<path d="M0 790L1 790L1 791L0 791Z" fill="#000000"\/>/);
});
