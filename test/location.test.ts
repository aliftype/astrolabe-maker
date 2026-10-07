import assert from 'node:assert/strict';
import { test } from 'vitest';

import { Location } from '../src/location.ts';
import { close, fixtures, parseLocation } from './helpers.ts';

test('setLocation and getDisplayString match the fixtures', () => {
  for (const row of fixtures.locations) {
    const loc = parseLocation(row.text);
    close(loc.latitude, row.latitude, `latitude(${row.text})`);
    close(loc.longitude, row.longitude, `longitude(${row.text})`);
    assert.equal(loc.getDisplayString(), row.display, `getDisplayString(${row.text})`);
    assert.equal(Location.isValidLocation(row.text), row.valid, `isValidLocation(${row.text})`);
  }
});

test('isValidLocation matches the fixtures', () => {
  for (const [text, valid] of fixtures.isValidLocation) {
    assert.equal(Location.isValidLocation(text), valid, `isValidLocation(${JSON.stringify(text)})`);
  }
});

test('constructor', () => {
  const dms = new Location('Sydney', 33, 52, 0, 's', 151, 12, 0, 'e');
  assert.equal(dms.locationName, 'Sydney');
  assert.equal(dms.latHemisphere, 'S');
  assert.ok(dms.latitude < 0 && dms.longitude > 0);
});
