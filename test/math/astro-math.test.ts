import assert from 'node:assert/strict';
import { test } from 'vitest';

import * as AstroMath from '../../src/math/astro-math.ts';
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

const ARCSECOND = 1 / 3600;

function near(actual: number, expected: number, tolerance: number, message: string): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: expected ${expected} ± ${tolerance}, got ${actual}`);
}

// The fixtures use the IAU 1980 mean obliquity. The true obliquity includes nutation.
test('functions of the Julian century', () => {
  const names = ['manom', 'angleOfLineOfApsides'] as const;
  for (const row of fixtures.century) {
    for (const name of names) close(AstroMath[name](row.T), row[name], `${name}(${row.T})`);
    near(AstroMath.obliquity(row.T), row.obliquity, 10 * ARCSECOND, `obliquity(${row.T})`);
  }
});

/** The Sun's apparent geocentric ecliptic longitude and declination at 12:00 UT in 2026, from JPL Horizons */
const HORIZONS_SUN = [
  [1, 1, 281.0780104, -22.975908586],
  [2, 1, 312.6320109, -17.015974683],
  [2, 14, 325.7974065, -12.920086532],
  [3, 1, 340.9077641, -7.475546871],
  [4, 1, 11.7692563, 4.653555912],
  [5, 1, 41.1294841, 15.166747576],
  [6, 1, 71.017429, 22.093722062],
  [7, 1, 99.6794651, 23.084706268],
  [8, 1, 129.2671898, 17.935479945],
  [9, 1, 159.0768786, 8.166394114],
  [9, 30, 187.3474891, -2.915607202],
  [10, 1, 188.330157, -3.303386893],
  [11, 1, 219.0769557, -14.520647501],
  [12, 1, 249.2984245, -21.843411376],
];

function centuryAtNoon(month: number, day: number): number {
  return (Date.UTC(2026, month - 1, day, 12) / 86400000 + 2440587.5 - 2451545.0) / 36525.0;
}

test('solar positions match JPL Horizons', () => {
  for (const [month, day, longitude, declination] of HORIZONS_SUN) {
    near(AstroMath.geolong(centuryAtNoon(month, day)), longitude, 2 * ARCSECOND, `geolong on ${month}/${day}`);
    near(
      AstroMath.solarDeclination(centuryAtNoon(month, day)),
      declination,
      2 * ARCSECOND,
      `solarDeclination on ${month}/${day}`,
    );
  }
});

test('solar noon altitude', () => {
  // days on which the altitude at 27°05'N is within seconds of a whole degree, so the label on
  // the equal hours quadrant depends on it
  const latitude = 27 + 5 / 60;
  for (const [dayOfYear, month, day] of [
    [45, 2, 14],
    [182, 7, 1],
    [273, 9, 30],
  ]) {
    const declination = HORIZONS_SUN.find(([m, d]) => m === month && d === day)![3];
    const altitude = AstroMath.solarNoonAltitude(dayOfYear, 2026, latitude);
    near(altitude, 90 - latitude + declination, 2 * ARCSECOND, `solarNoonAltitude on ${month}/${day}`);
    assert.equal(Math.trunc(altitude), Math.trunc(90 - latitude + declination), `whole degrees on ${month}/${day}`);
    assert.equal(
      AstroMath.solarNoonAltitude(month - 1, day, 2026, latitude),
      altitude,
      `month ${month - 1} is zero-based`,
    );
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
    const cos =
      Math.sin(pdec * radians) * Math.sin(p.precessedDec * radians) +
      Math.cos(pdec * radians) * Math.cos(p.precessedDec * radians) * Math.cos((pra - p.precessedRA) * 15 * radians);
    const separation = (Math.acos(Math.min(1, cos)) / radians) * 3600;
    assert.ok(separation < 15, `precess(${ra}, ${dec}) is ${separation.toFixed(1)} arcseconds away`);
  }
});

test('qiblaAngle and getTimeCorrection', () => {
  for (const row of fixtures.locations) {
    const loc = parseLocation(row.text);
    close(AstroMath.qiblaAngle(loc), row.qibla, `qiblaAngle(${row.text})`);
    assert.equal(
      AstroMath.getTimeCorrection(loc.lonDegrees, loc.lonMinutes, loc.lonSeconds, loc.lonHemisphere),
      row.timeCorrection.replace('-', '\u2212'),
    );
  }
});

/**
 * The equation of time in minutes at 12:00 UT on days of 2026, from the Sun's apparent hour angle
 * at Greenwich in JPL Horizons
 */
const HORIZONS_EQUATION_OF_TIME = [
  [0, -3.5636],
  [31, -13.5417],
  [41, -14.1738],
  [59, -12.2909],
  [90, -3.8335],
  [120, 2.9237],
  [133, 3.6744],
  [151, 2.1614],
  [181, -3.8926],
  [206, -6.5648],
  [212, -6.3578],
  [243, -0.0076],
  [273, 10.3445],
  [304, 16.4237],
  [306, 16.4468],
  [334, 10.9918],
];

test('the equation of time matches JPL Horizons', () => {
  assert.equal(fixtures.year, 2026);
  for (const [day, minutes] of HORIZONS_EQUATION_OF_TIME) {
    near(AstroMath.equationOfTime(day, T), minutes, 0.5 / 60, `equationOfTime(${day})`);
  }
});

test('the equation of time graph has one point per day at the corresponding radius', () => {
  const points = AstroMath.equationOfTimePoints(43, 172, T);
  assert.equal(points.length, 366);
  points.forEach((p, i) => {
    near(
      Math.hypot(p.x, p.y),
      (172 + 43) / 2 - (AstroMath.equationOfTime(i, T) * (172 - 43)) / 34,
      1e-9,
      `radius of point ${i}`,
    );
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
