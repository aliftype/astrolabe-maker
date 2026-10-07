import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as EqualHours from '../../src/pages/equal-hours.ts';
import { loadFont } from '../helpers.ts';

const font = loadFont();

describe('EqualHours', () => {
  it('draws the back in leap years', () => {
    const a = new Astrolabe();
    a.epochYear = 2028;
    expect(() => EqualHours.createQuadrantBack(font, a, false, false)).to.not.throw();
  });
});
