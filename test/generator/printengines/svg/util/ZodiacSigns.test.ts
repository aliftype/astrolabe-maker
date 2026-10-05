import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PostScript } from '../../../../../src/generator/printengines/svg/util/PostScript.ts';
import { placeSignAt, placeSignNumAt } from '../../../../../src/generator/printengines/svg/util/ZodiacSigns.ts';
import { loadFont } from '../../../../helpers.ts';

const font = loadFont();

function texts(ps: PostScript): { matrix: number[]; family: string; size: number; text: string }[] {
  return [...ps.toSVG().matchAll(/<text transform="matrix\(([^)]*)\)" font-family="([^"]*)" font-size="([^"]*)" text-anchor="middle" fill="#000000">([^<]*)<\/text>/g)]
    .map((m) => ({ matrix: m[1].split(' ').map(Number), family: m[2], size: Number(m[3]), text: m[4] }));
}

test('centres each zodiac glyph at the requested position', () => {
  for (let sign = 1; sign <= 12; sign++) {
    const ps = new PostScript(font);
    placeSignNumAt(ps, sign, 100, 200, 0.4, 0.4);
    const [item] = texts(ps);
    const text = String.fromCodePoint(0x2647 + sign) + '︎';
    assert.equal(item.text, text, `sign ${sign}`);
    assert.match(item.family, /^'Noto Sans Symbols'/);
    assert.deepEqual(item.matrix.slice(0, 5), [0.4, 0, 0, 0.4, 100]);
    const { bottom, top } = font.symbols!.inkBox(text, item.size * 0.4);
    assert.ok(Math.abs(792 - item.matrix[5] + (bottom + top) / 2 - 200) < 0.001, `sign ${sign} is centred`);
  }
});

test('signs can be named', () => {
  const ps = new PostScript(font);
  placeSignAt(ps, 'Leo', { x: 0, y: 0 }, 1, 1);
  placeSignAt(ps, 'Pisces', { x: 0, y: 0 }, 1, 1);
  assert.deepEqual(texts(ps).map((item) => item.text), ['♌︎', '♓︎']);
});

test('an unknown sign draws nothing', () => {
  const ps = new PostScript(font);
  placeSignAt(ps, 'Ophiuchus', { x: 0, y: 0 }, 1, 1);
  placeSignNumAt(ps, 13, { x: 0, y: 0 }, 1, 1);
  assert.doesNotMatch(ps.toSVG(), /<text/);
});
