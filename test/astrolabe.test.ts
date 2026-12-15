import { describe, expect, it, vi } from 'vitest';

import { Astrolabe } from '../src/astrolabe.ts';
import { MM } from '../src/graphics/graphics-context.ts';

describe('Astrolabe', () => {
  it('copies separate sight-hole sizes without changing the original settings', () => {
    const original = new Astrolabe();
    original.hasSameSightHoles = false;
    original.leftSightHoleDiameter = 1;
    original.rightSightHoleDiameter = 3;
    const copy = original.withSettings({ paperSize: 'letter', showRegistrationMarks: false });
    expect([copy.leftSightHoleDiameter, copy.rightSightHoleDiameter]).to.deep.equal([1, 3]);
    copy.leftSightHoleDiameter = 1.5;
    copy.rightSightHoleDiameter = 4;
    expect([original.leftSightHoleDiameter, original.rightSightHoleDiameter]).to.deep.equal([1, 3]);
    expect([original.paperSize, original.showRegistrationMarks]).to.deep.equal(['a4', true]);
    expect([copy.paperSize, copy.showRegistrationMarks]).to.deep.equal(['letter', false]);
  });

  it('preserves the stored left sight size while linked and applies explicit overrides afterwards', () => {
    const original = new Astrolabe();
    original.leftSightHoleDiameter = 1;
    original.rightSightHoleDiameter = 3;
    const linked = original.withSettings({});
    expect(linked.leftSightHoleDiameter).to.equal(3);
    linked.hasSameSightHoles = false;
    expect(linked.leftSightHoleDiameter).to.equal(1);
    const overridden = original.withSettings({ hasSameSightHoles: false, leftSightHoleDiameter: 1.5 });
    expect(overridden.leftSightHoleDiameter).to.equal(1.5);
    expect(original.hasSameSightHoles).to.equal(true);
    expect(original.leftSightHoleDiameter).to.equal(3);
    original.hasSameSightHoles = false;
    expect(original.leftSightHoleDiameter).to.equal(1);
  });

  it('uses the current year in the selected calendar after applying the Hijri adjustment', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const a = new Astrolabe();
    // 1 Muḥarram 1448 was on 16 June 2026 in the Umm al-Qurā calendar, and on 17 June in Morocco. The adjustment
    // leaves Gregorian years alone.
    for (const [date, calendar, hijriAdjustment, year] of [
      ['2026-10-26', 'gregory', 0, 2026],
      ['2026-12-31', 'gregory', 1, 2026],
      ['2026-01-01', 'islamic-umalqura', 0, 1447],
      ['2026-10-26', 'islamic-umalqura', 0, 1448],
      ['2026-06-16', 'islamic-umalqura', 0, 1448],
      ['2026-06-16', 'islamic-umalqura', -1, 1447],
      ['2026-06-17', 'islamic-umalqura', -2, 1447],
      ['2026-06-15', 'islamic-umalqura', 1, 1448],
      ['2026-06-14', 'islamic-umalqura', 2, 1448],
    ] as const) {
      vi.setSystemTime(new Date(`${date}T12:00:00Z`));
      a.calendar = calendar;
      a.hijriAdjustment = hijriAdjustment;
      expect(a.signatureDate.year, `${date}, ${calendar}, ${hijriAdjustment} days`).to.equal(year);
    }
    vi.useRealTimers();
  });

  it('uses the inscription language for signature months and matches the ring for Gregorian names', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-26T12:00:00Z') });
    const a = new Astrolabe();
    const dates = (
      [
        ['en', 'syriac', 'gregory'],
        ['en', 'syriac', 'islamic-umalqura'],
        ['ar', 'european', 'gregory'],
        ['ar', 'syriac', 'gregory'],
        ['ar', 'syriac', 'islamic-umalqura'],
      ] as const
    ).map(([inscriptionLanguage, arabicMonths, calendar]) => {
      Object.assign(a, { inscriptionLanguage, arabicMonths, calendar });
      return a.signatureDate;
    });
    vi.useRealTimers();
    expect(dates).to.deep.equal([
      { year: 2026, month: 'October', day: 26 },
      { year: 1448, month: 'Jumada I', day: 15 },
      { year: 2026, month: 'أكتوبر', day: 26 },
      { year: 2026, month: 'تشرين الأول', day: 26 },
      { year: 1448, month: 'جمادى الأولى', day: 15 },
    ]);
  });

  it('detects the script of an inscription language even without a catalogue', () => {
    const a = new Astrolabe();
    for (const [inscriptionLanguage, hasArabicScript] of [
      ['en', false],
      ['ar', true],
      ['fa', true],
    ] as const) {
      Object.assign(a, { inscriptionLanguage });
      expect(a.hasArabicScript, inscriptionLanguage).to.equal(hasArabicScript);
    }
  });

  it('a new astrolabe has the default radii', () => {
    const a = new Astrolabe();
    expect(a.capricornRadius).to.equal(202);
    expect(a.plateRadius).to.equal(216);
    // The clearance stays at 0.5 mm as the artwork scales to the default diameter.
    expect(((a.innerLimbRadius - a.plateRadius) * 2 * a.drawingScale) / MM).to.be.closeTo(0.5, 1e-9);
    expect((2 * a.materRadius * a.drawingScale) / MM).to.be.closeTo(180, 1e-9);
    expect(a.materRadius).to.be.closeTo(252 + 0.25 * MM, 1e-9);
    expect(a.universalLimbRadius).to.equal(234);
    const t = Math.tan(((90 - 23.44) / 2) * 0.017453292519943295);
    expect(a.equatorRadius).to.equal(202 * t);
    expect(a.cancerRadius).to.equal(202 * t * t);
  });

  it('derives the almucantar and azimuth intervals from the degree interval', () => {
    const expected = [
      [1, [1, 5]],
      [2, [2, 5]],
      [3, [3, 5]],
      [5, [5, 5]],
      [6, [6, 10]],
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
      const a = new Astrolabe();
      a.inscriptionLanguage = 'ar';
      a.arabicMonths = arabicMonths;
      expect(a.monthNames, locale).to.deep.equal(names);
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
