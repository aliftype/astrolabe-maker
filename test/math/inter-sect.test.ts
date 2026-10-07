import assert from 'node:assert/strict';
import { test } from 'vitest';

import { InterSect } from '../../src/math/inter-sect.ts';
import { fixtures, close } from '../helpers.ts';

test('testGetIntersection', () => {
  const intersects = new InterSect(0.0, 0.0, 10.0, 10.0, 0.0, 10.0);
  const noIntersection = new InterSect(0.0, 0.0, 10.0, 25.0, 0.0, 10.0);
  assert.ok(intersects.intersection && !noIntersection.intersection);
});

test('matches the fixtures', () => {
  for (const row of fixtures.intersect) {
    const [x0, y0, r0, x1, y1, r1] = row.in;
    const s = new InterSect(x0, y0, r0, x1, y1, r1);
    const label = `InterSect(${row.in.join(', ')})`;
    assert.equal(s.intersection, row.intersection, label);
    for (const key of ['xi', 'yi', 'xiPrime', 'yiPrime'] as const) close(s[key], row[key], `${label}.${key}`);
    close(s.getAngle1(), row.angle1, `${label}.getAngle1()`);
    close(s.getAngle2(), row.angle2, `${label}.getAngle2()`);
  }
});
