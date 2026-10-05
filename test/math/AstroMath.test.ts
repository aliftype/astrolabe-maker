import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as AstroMath from '../../src/math/AstroMath.ts';
import { close, fixtures, parseLocation } from '../helpers.ts';

const T = AstroMath.getT(fixtures.year);

test('testNormal', () => {
  assert.equal(AstroMath.normal(377.0), 17.0, '377 normalizes to 17');
  assert.equal(AstroMath.normal(-377.0), 343.0, '-377 normalizes to 343');
  assert.equal(AstroMath.normal(270.0), 270.0, '270 normalizes to 270');
});

test('testIntegerPart', () => {
  assert.equal(AstroMath.integerPart(377.0), 377.0, '377.0 returns 377.0');
  assert.equal(AstroMath.integerPart(481.43), 481.0, '481.43 normalizes to 481');
  assert.equal(AstroMath.integerPart(481.53), 481.0, '481.53 normalizes to 481');
});

test('getT', () => close(T, fixtures.getT, 'getT'));

test('normal, integerPart, polar', () => {
  for (const [a, r] of fixtures.normal) close(AstroMath.normal(a), r, `normal(${a})`);
  for (const [x, r] of fixtures.integerPart) close(AstroMath.integerPart(x), r, `integerPart(${x})`);
  for (const [n, d, r] of fixtures.polar) close(AstroMath.polar(n, d), r, `polar(${n}, ${d})`);
});

test('julianDay', () => {
  for (const [m, d, y, ut, r] of fixtures.julianDay) {
    close(AstroMath.julianDay(m, d, y, ut), r, `julianDay(${m}, ${d}, ${y}, ${ut})`);
  }
});

test('functions of the Julian century', () => {
  const names = ['ecc', 'kepler', 'tanom', 'manom', 'mlong', 'geolong', 'obliquity', 'solarDeclination', 'angleOfLineOfApsides'] as const;
  for (const row of fixtures.century) {
    for (const name of names) close(AstroMath[name](row.T), row[name], `${name}(${row.T})`);
  }
});

test('solar noon altitude', () => {
  for (const [m, d, y, lat, r] of fixtures.solarNoonAltitude) {
    close(AstroMath.solarNoonAltitude(m, d, y, lat), r, `solarNoonAltitude(${m}, ${d}, ${y}, ${lat})`);
  }
  for (const [day, y, lat, r] of fixtures.solarNoonAltitudeForDay) {
    close(AstroMath.solarNoonAltitude(day, y, lat), r, `solarNoonAltitude(${day}, ${y}, ${lat})`);
  }
  for (const [lat, z, r] of fixtures.sunsNoonAltitude) {
    close(AstroMath.sunsNoonAltitude(lat, z), r, `sunsNoonAltitude(${lat}, ${z})`);
  }
});

test('isLegalDate', () => {
  for (const [d, m, y, r] of fixtures.isLegalDate) {
    assert.equal(AstroMath.isLegalDate(d, m, y), r, `isLegalDate(${d}, ${m}, ${y})`);
  }
});

// The fixtures use IAU 1976 mean positions of date. precess also includes nutation.
test('precess is within 15 arcseconds of the mean positions of date', () => {
  const radians = Math.PI / 180;
  for (const [ra, dec, pra, pdec] of fixtures.precess) {
    const p = AstroMath.precess(ra, dec, T);
    const cos = Math.sin(pdec * radians) * Math.sin(p.precessedDec * radians) +
      Math.cos(pdec * radians) * Math.cos(p.precessedDec * radians) * Math.cos((pra - p.precessedRA) * 15 * radians);
    const separation = Math.acos(Math.min(1, cos)) / radians * 3600;
    assert.ok(separation < 15, `precess(${ra}, ${dec}) is ${separation.toFixed(1)} arcseconds away`);
  }
});

test('qiblaAngle and getTimeCorrection', () => {
  for (const row of fixtures.locations) {
    const loc = parseLocation(row.text);
    close(AstroMath.qiblaAngle(loc), row.qibla, `qiblaAngle(${row.text})`);
    assert.equal(AstroMath.getTimeCorrection(loc.lonDegrees, loc.lonMinutes, loc.lonSeconds, loc.lonHemisphere), row.timeCorrection);
  }
});

test('equationOfTime', () => {
  fixtures.equationOfTime.forEach((r: number, day: number) => close(AstroMath.equationOfTime(day, T), r, `equationOfTime(${day})`));
  const points = AstroMath.equationOfTimePoints(43, 172, T);
  assert.equal(points.length, fixtures.equationOfTimePoints.length);
  points.forEach((p, i) => {
    close(p.x, fixtures.equationOfTimePoints[i][0], `equationOfTimePoints[${i}].x`);
    close(p.y, fixtures.equationOfTimePoints[i][1], `equationOfTimePoints[${i}].y`);
  });
});

test('defineAsrLine', () => {
  for (const { interval, multiplier, points } of fixtures.asrLine) {
    const line = AstroMath.defineAsrLine(interval, multiplier);
    assert.equal(line.length, points.length);
    line.forEach((p, i) => {
      close(p.x, points[i][0], `defineAsrLine(${interval}, ${multiplier})[${i}].x`);
      close(p.y, points[i][1], `defineAsrLine(${interval}, ${multiplier})[${i}].y`);
    });
  }
});

test('getDominicalLetter and isLeapYear', () => {
  for (const [y, letter, leap] of fixtures.dominicalLetter) {
    assert.equal(AstroMath.getDominicalLetter(y), letter, `getDominicalLetter(${y})`);
    assert.equal(AstroMath.isLeapYear(y), leap, `isLeapYear(${y})`);
  }
});
