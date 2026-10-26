import { describe, expect, it } from 'vitest';

import { abjad, abjadOnScale } from '../src/abjad.ts';

describe('abjad', () => {
  it('writes hundreds, then tens, then units', () => {
    expect(abjad(115), "al-Bīrūnī's example, Tafhīm §118").to.equal('قيه');
    expect(abjad(5)).to.equal('ه');
    expect(abjad(40)).to.equal('م');
    expect(abjad(200)).to.equal('ر');
  });

  it('writes the numbers engraved on astrolabes', () => {
    expect(abjad(374), "al-Khujandī's date, King 2005 p. 515").to.equal('شعد');
    expect(abjad(625), "ʿAbd al-Karīm al-Miṣrī's date, Oxford 37148").to.equal('خكه');
    expect(abjad(724), "al-Jazzār's date, Oxford 50853").to.equal('ذكد');
    expect(abjad(734), "al-Mizzī's date, King 2005 p. 705").to.equal('ذلد');
    expect(abjad(36), "the latitude on Najm al-Dīn's plate").to.equal('لو');
    expect(abjad(13) + ' ' + abjad(58), 'the longest day on the Cairo plate of Oxford 37148').to.equal('يج نح');
  });

  it('gives ص, ض, س, ظ, غ and ش their Maghribi values', () => {
    const values = [60, 90, 300, 800, 900, 1000];
    expect(values.map((n) => abjad(n))).to.deep.equal(['س', 'ص', 'ش', 'ض', 'ظ', 'غ']);
    expect(values.map((n) => abjad(n, 'maghribi'))).to.deep.equal(['ص', 'ض', 'س', 'ظ', 'غ', 'ش']);
    expect(abjad(360)).to.equal('شس');
    expect(abjad(360, 'maghribi')).to.equal('سص');
  });

  it('writes the thousand first', () => {
    expect(abjad(1446)).to.equal('غتمو');
    expect(abjad(1002), "al-Bīrūnī's example, Tafhīm §118").to.equal('غب');
  });

  it('puts the multiplier before the thousands symbol from 2000 onwards', () => {
    expect(abjad(2000), "al-Bīrūnī's example, Tafhīm §118").to.equal('بغ');
    expect(abjad(2026)).to.equal('بغكو');
  });

  it('rejects non-integers and numbers outside 1–9999', () => {
    for (const n of [0, 10000, 1.5, -3]) expect(() => abjad(n), String(n)).to.throw(RangeError);
  });
});

describe('abjadOnScale', () => {
  const numbers = [5, 10, 95, 100, 105, 110, 200, 300, 355, 360];

  it('writes scale numbers in full', () => {
    expect(
      numbers.map((n) => abjadOnScale(n, 'full')),
      'Oxford 55331',
    ).to.deep.equal(['ه', 'ي', 'صه', 'ق', 'قه', 'قي', 'ر', 'ش', 'شنه', 'شس']);
  });

  it('writes scale numbers with a single letter', () => {
    expect(
      numbers.map((n) => abjadOnScale(n, 'single-letters')),
      'Oxford 37148 and 47632',
    ).to.deep.equal(['ه', 'ي', 'ه', 'ق', 'ه', 'ي', 'ر', 'ش', 'ه', 'س']);
  });

  it('uses two letters for values ending in 1–4 or 6–9 in single-letter mode', () => {
    expect(
      [52, 54].map((n) => abjadOnScale(n, 'single-letters')),
      "Oxford 37148's almucantars",
    ).to.deep.equal(['نب', 'ند']);
  });
});
