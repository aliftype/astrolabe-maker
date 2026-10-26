import { describe, expect, it } from 'vitest';

import { Location } from '../src/location.ts';
import { close, fixtures, parseLocation } from './helpers.ts';

describe('Location', () => {
  it('takes the city name up to the first English or Arabic comma', () => {
    const location = new Location('Cairo, Egypt', 30, 3, 45, 'N', 31, 14, 59, 'E');
    expect(location.city).to.equal('Cairo');
    location.locationName = 'القاهرة، مصر';
    expect(location.city).to.equal('القاهرة');
    location.locationName = 'Springfield, Illinois, United States';
    expect(location.city).to.equal('Springfield');
    location.locationName = 'Toledo';
    expect(location.city).to.equal('Toledo');
  });

  it('setLocation matches the fixtures and getDisplayString preserves the input', () => {
    for (const row of fixtures.locations) {
      const loc = parseLocation(row.text);
      close(loc.latitude, row.latitude, `latitude(${row.text})`);
      close(loc.longitude, row.longitude, `longitude(${row.text})`);
      expect(loc.getDisplayString(), `getDisplayString(${row.text})`).to.equal(row.text);
      expect(Location.isValidLocation(row.text), `isValidLocation(${row.text})`).to.equal(row.valid);
    }
  });

  it('locations specified in whole seconds preserve their coordinates when displayed', () => {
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
            expect(parseLocation(`${lat}${ns} ${lon}${ew}`).getDisplayString()).to.equal(expected);
          }
        }
      }
    }
  });

  it('isValidLocation matches the fixtures', () => {
    for (const [text, valid] of fixtures.isValidLocation) {
      expect(Location.isValidLocation(text), `isValidLocation(${JSON.stringify(text)})`).to.equal(valid);
    }
  });

  it('constructor', () => {
    const dms = new Location('Sydney', 33, 52, 0, 's', 151, 12, 0, 'e');
    expect(dms.locationName).to.equal('Sydney');
    expect(dms.latHemisphere).to.equal('S');
    expect(dms.latitude).to.be.lessThan(0);
    expect(dms.longitude).to.be.greaterThan(0);
  });

  it('toDisplayString rounds decimal degrees to whole seconds', () => {
    expect(Location.toDisplayString(30.06263, 31.24967)).to.equal('300345N 0311459E');
    expect(Location.toDisplayString(-33.8678, 151.2073)).to.equal('335204S 1511226E');
    expect(Location.toDisplayString(40.9764, -80.1358)).to.equal('405835N 0800809W');
  });

  it('toDisplayString matches getDisplayString', () => {
    for (const row of fixtures.locations) {
      const loc = parseLocation(row.text);
      expect(Location.toDisplayString(loc.latitude, loc.longitude), row.text).to.equal(loc.getDisplayString());
    }
  });
});
