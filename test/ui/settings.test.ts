import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { applySettings } from '../../src/ui/settings.ts';

const invalidCoordinates = [
  '306045N 0311459E',
  '300360N 0311459E',
  '300345N 0316059E',
  '300345N 0311460E',
  '300345N 1890000E',
];

describe('Saved place validation', () => {
  it('keeps the current location when saved coordinates are out of range', () => {
    const a = new Astrolabe();
    const current = a.location.getDisplayString();
    for (const location of invalidCoordinates) {
      applySettings(a, { location });
      expect(a.location.getDisplayString(), location).to.equal(current);
    }
  });

  it('keeps valid plate places and rejects those with out-of-range coordinates', () => {
    const a = new Astrolabe();
    const tokyo = { name: 'Tokyo, Japan', location: '354122N 1394130E' };
    applySettings(a, {
      platePlaces: [...invalidCoordinates.map((location) => ({ name: 'Invalid place', location })), tokyo],
    });
    expect(
      a.platePlaces.map((place) => ({ name: place.locationName, location: place.getDisplayString() })),
    ).to.deep.equal([tokyo]);
  });

  it('trims and uppercases a valid primary location before accepting it', () => {
    const a = new Astrolabe();
    applySettings(a, { location: ' 354122n 1394130e ' });
    expect(a.location.getDisplayString()).to.equal('354122N 1394130E');
  });
});
