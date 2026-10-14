import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as EqualHours from '../../src/pages/equal-hours.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

describe('EqualHours', () => {
  it('draws the back in leap years', () => {
    const a = new Astrolabe();
    a.epochYear = 2028;
    expect(() => EqualHours.createQuadrantBack(fonts, a, false, false)).to.not.throw();
  });
});
