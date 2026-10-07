import { describe, expect, it } from 'vitest';

import { ThreePointCenter } from '../../src/math/three-point-center.ts';
import { fixtures, close } from '../helpers.ts';

describe('ThreePointCenter', () => {
  it('testIsCircle', () => {
    const linePoint1 = { x: -10.0, y: 0.0 };
    const linePoint2 = { x: 0.0, y: 0.0 };
    const linePoint3 = { x: 10.0, y: 0.0 };
    expect(new ThreePointCenter(linePoint1, linePoint2, linePoint3).isCircle).to.equal(false);
  });

  it('matches the fixtures', () => {
    for (const row of fixtures.threePointCircle) {
      const [x1, y1, x2, y2, x3, y3] = row.in;
      const c = new ThreePointCenter({ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 });
      const label = `ThreePointCenter(${row.in.join(', ')})`;
      expect(c.isCircle, label).to.equal(row.isCircle);
      close(c.center.x, row.x, `${label}.center.x`);
      close(c.center.y, row.y, `${label}.center.y`);
      close(c.radius, row.radius, `${label}.radius`);
    }
  });
});
