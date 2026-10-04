import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Location } from '../src/Location.ts';
import { fixtures, close } from './helpers.ts';

test('setLocation and getDisplayString match Java', () => {
  for (const row of fixtures.locations) {
    const loc = new Location();
    loc.setLocation(row.text);
    close(loc.latitude, row.latitude, `latitude(${row.text})`);
    close(loc.longitude, row.longitude, `longitude(${row.text})`);
    assert.equal(loc.getDisplayString(), row.display, `getDisplayString(${row.text})`);
    assert.equal(Location.isValidLocation(row.text), row.valid, `isValidLocation(${row.text})`);
  }
});

test('isValidLocation matches Java', () => {
  for (const [text, valid] of fixtures.isValidLocation) {
    assert.equal(Location.isValidLocation(text), valid, `isValidLocation(${JSON.stringify(text)})`);
  }
});

test('constructors', () => {
  const dms = new Location('Sydney', 33, 52, 0, 's', 151, 12, 0, 'e');
  assert.equal(dms.locationName, 'Sydney');
  assert.equal(dms.latHemisphere, 'S');
  assert.ok(dms.latitude < 0 && dms.longitude > 0);

  const decimal = new Location(null, 12.5, -3.25);
  assert.equal(decimal.locationName, '');
  assert.equal(decimal.latitude, 12.5);
  assert.equal(decimal.longitude, -3.25);
});
