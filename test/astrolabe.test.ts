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
});
