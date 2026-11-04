import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as EqualHours from '../../src/pages/equal-hours.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

describe('EqualHours', () => {
  it('uses the scale digits for the calendar, latitude and time correction', () => {
    const a = new Astrolabe();
    a.epochYear = 2028;
    a.scaleNumerals = 'arabic';
    const svg = EqualHours.createQuadrantBack(fonts, a, false, false);
    expect(svg).to.include('aria-label="٢٠٢٨"');
    expect(svg).to.include('aria-label="٣٠° ٠٣′N"');
    expect(svg).to.include('aria-label="Time correction: ٤ Minutes ٥٩ Seconds"');
    expect(svg).to.not.match(/aria-label="[^"]*[0-9]/);
  });

  it('draws the back in leap years', () => {
    const a = new Astrolabe();
    a.epochYear = 2028;
    expect(() => EqualHours.createQuadrantBack(fonts, a, false, false)).to.not.throw();
  });
});
