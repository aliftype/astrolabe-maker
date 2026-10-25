import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../src/astrolabe.ts';

describe('Astrolabe', () => {
  it('a new astrolabe has the default radii', () => {
    const a = new Astrolabe();
    expect(a.capricornRadius).to.equal(202);
    expect(a.materRadius).to.equal(252);
    expect(a.innerLimbRadius).to.equal(216);
    expect(a.universalLimbRadius).to.equal(234);
    const t = Math.tan(((90 - 23.44) / 2) * 0.017453292519943295);
    expect(a.equatorRadius).to.equal(202 * t);
    expect(a.cancerRadius).to.equal(202 * t * t);
  });

  it('derives the almucantar and azimuth intervals from the degree interval', () => {
    const expected = [
      [1, [1, 5]],
      [2, [2, 5]],
      [5, [5, 5]],
      [10, [10, 10]],
    ] as const;
    const a = new Astrolabe();
    for (const [degreeInterval, intervals] of expected) {
      a.degreeInterval = degreeInterval;
      expect(a.degreeInterval).to.equal(degreeInterval);
      expect([a.almucanterInterval, a.azimuthInterval]).to.deep.equal(intervals);
    }
  });

  it('spells the Arabic month names as CLDR does for ar-SY and ar', () => {
    for (const [arabicMonths, locale] of [
      ['syriac', 'ar-SY'],
      ['european', 'ar'],
    ] as const) {
      const format = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
      const names = Array.from({ length: 12 }, (_, month) => format.format(Date.UTC(2026, month, 15)));
      expect(Astrolabe.ARABIC_MONTHS[arabicMonths], locale).to.deep.equal(names);
    }
  });

  it('formats scale labels and plate text independently before drawing', () => {
    const a = new Astrolabe();
    expect(a.scaleDigits(-20)).to.equal('−20');
    expect(a.scaleDigits(15)).to.equal('15');
    expect(a.scaleDigits(-0)).to.equal('0');
    a.scaleNumerals = 'arabic';
    expect(a.scaleDigits('0123456789 30°')).to.equal('٠١٢٣٤٥٦٧٨٩ ٣٠°');
    expect(a.scaleDigits(-20)).to.equal('−٢٠');
    expect(a.scaleNumber(60)).to.equal('٦٠');
    expect(a.scaleNumberInFull(60)).to.equal('٦٠');
    expect(a.textNumber(60)).to.equal('60');
    a.scaleNumerals = 'abjad';
    a.textNumerals = 'arabic';
    expect(a.scaleDigits(60)).to.equal('60');
    expect(a.textNumber(60)).to.equal('٦٠');
  });

  it('applies the abjad variant to scales and text', () => {
    const a = new Astrolabe();
    a.scaleNumerals = 'abjad';
    a.textNumerals = 'abjad';
    expect([a.scaleNumber(60), a.textNumber(360)]).to.deep.equal(['س', 'شس']);
    a.abjadVariant = 'maghribi';
    expect([a.scaleNumber(60), a.textNumber(360)]).to.deep.equal(['ص', 'سص']);
  });
});
