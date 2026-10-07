import assert from 'node:assert/strict';
import { test } from 'vitest';

import { Location } from '../src/location.ts';
import { close, fixtures, parseLocation } from './helpers.ts';

test('setLocation matches the fixtures and getDisplayString preserves the input', () => {
  for (const row of fixtures.locations) {
    const loc = parseLocation(row.text);
    close(loc.latitude, row.latitude, `latitude(${row.text})`);
    close(loc.longitude, row.longitude, `longitude(${row.text})`);
    assert.equal(loc.getDisplayString(), row.text, `getDisplayString(${row.text})`);
    assert.equal(Location.isValidLocation(row.text), row.valid, `isValidLocation(${row.text})`);
  }
});

test('locations specified in whole seconds preserve their coordinates when displayed', () => {
  const padTwoDigits = (n: number) => String(n).padStart(2, '0');
  for (const [deg, lonDeg] of [
    [0, 0],
    [12, 80],
    [33, 151],
    [45, 120],
    [89, 179],
  ]) {
    for (let min = 0; min < 60; min++) {
      for (let sec = 0; sec < 60; sec++) {
        for (const [ns, ew] of [
          ['N', 'E'],
          ['N', 'W'],
          ['S', 'E'],
          ['S', 'W'],
        ]) {
          const lat = `${padTwoDigits(deg)}${padTwoDigits(min)}${padTwoDigits(sec)}`;
          const lon = `${String(lonDeg).padStart(3, '0')}${padTwoDigits(min)}${padTwoDigits(sec)}`;
          // Use N and E at zero latitude and longitude.
          const zero = deg === 0 && min === 0 && sec === 0;
          const expected = `${lat}${zero ? 'N' : ns} ${lon}${lonDeg === 0 && zero ? 'E' : ew}`;
          assert.equal(parseLocation(`${lat}${ns} ${lon}${ew}`).getDisplayString(), expected);
        }
      }
    }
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
