import { describe, expect, it } from 'vitest';

import * as SVGToolKit from '../../src/graphics/svg-tool-kit.ts';

describe('SVGToolKit', () => {
  it('formatNumber writes negative numbers with a minus sign', () => {
    expect(SVGToolKit.formatNumber(-20)).to.equal('−20');
    expect(SVGToolKit.formatNumber(15)).to.equal('15');
    expect(SVGToolKit.formatNumber(-0)).to.equal('0');
  });
});
