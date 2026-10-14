import { describe, expect, it } from 'vitest';

import { abjad, abjadOnLimb, abjadOnScale } from '../src/abjad.ts';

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
  });

  it('rejects non-integers and numbers outside 1–1999', () => {
    for (const n of [0, 2000, 1.5, -3]) expect(() => abjad(n), String(n)).to.throw(RangeError);
  });
});

describe('abjadOnScale', () => {
  it('writes scale numbers ending in 5 as ه', () => {
    expect([5, 10, 15, 35, 40, 85].map((n) => abjadOnScale(n))).to.deep.equal(['ه', 'ي', 'ه', 'ه', 'م', 'ه']);
  });
});

describe('abjadOnLimb', () => {
  const numbers = [5, 10, 95, 100, 105, 110, 200, 300, 355, 360];

  it('writes limb numbers in full', () => {
    expect(
      numbers.map((n) => abjadOnLimb(n, 'full')),
      'Oxford 55331',
    ).to.deep.equal(['ه', 'ي', 'صه', 'ق', 'قه', 'قي', 'ر', 'ش', 'شنه', 'شس']);
  });

  it('writes limb numbers without hundreds', () => {
    expect(
      numbers.map((n) => abjadOnLimb(n, 'without-hundreds')),
      'Oxford 47632',
    ).to.deep.equal(['ه', 'ي', 'صه', 'ق', 'ه', 'ي', 'ر', 'ش', 'نه', 'س']);
  });

  it('writes limb numbers with a single letter', () => {
    expect(
      numbers.map((n) => abjadOnLimb(n, 'single-letters')),
      'Oxford 37148',
    ).to.deep.equal(['ه', 'ي', 'ه', 'ق', 'ه', 'ي', 'ر', 'ش', 'ه', 'س']);
  });
});
