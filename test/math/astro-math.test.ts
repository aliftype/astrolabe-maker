import { describe, expect, it } from 'vitest';

import * as AstroMath from '../../src/math/astro-math.ts';
import { close, fixtures, parseLocation } from '../helpers.ts';

const T = AstroMath.getT(fixtures.year);

describe('AstroMath', () => {
  it('testNormal', () => {
    expect(AstroMath.normal(377.0), '377 normalizes to 17').to.equal(17.0);
    expect(AstroMath.normal(-377.0), '-377 normalizes to 343').to.equal(343.0);
    expect(AstroMath.normal(270.0), '270 normalizes to 270').to.equal(270.0);
  });

  it('getT', () => close(T, fixtures.getT, 'getT'));

  it('normal, polar', () => {
    for (const [a, r] of fixtures.normal) close(AstroMath.normal(a), r, `normal(${a})`);
    for (const [n, d, r] of fixtures.polar) close(AstroMath.polar(n, d), r, `polar(${n}, ${d})`);
  });

  const ARCSECOND = 1 / 3600;

  function near(actual: number, expected: number, tolerance: number, message: string): void {
    expect(actual, message).to.be.closeTo(expected, tolerance);
  }

  // The fixtures use the IAU 1980 mean obliquity. The true obliquity includes nutation.
  it('functions of the Julian century', () => {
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

  it('solar positions match JPL Horizons', () => {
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

  /**
   * The Sun's apparent geocentric declination in degrees from JPL Horizons
   * at transit times calculated by astronomy-engine for dates in 2026.
   * Horizons gives a local hour angle within 0.14 seconds of zero at each time.
   */
  const HORIZONS_NOON = [
    ['405835N 0800809W', 1, 1, -22.956671856],
    ['405835N 0800809W', 2, 1, -16.949531294],
    ['405835N 0800809W', 2, 14, -12.840704062],
    ['405835N 0800809W', 3, 1, -7.387597117],
    ['405835N 0800809W', 4, 1, 4.740318907],
    ['405835N 0800809W', 5, 1, 15.233077874],
    ['405835N 0800809W', 6, 1, 22.123152196],
    ['405835N 0800809W', 7, 1, 23.06892963],
    ['405835N 0800809W', 8, 1, 17.87791346],
    ['405835N 0800809W', 9, 1, 8.085532541],
    ['405835N 0800809W', 9, 30, -2.999251732],
    ['405835N 0800809W', 10, 1, -3.386832127],
    ['405835N 0800809W', 11, 1, -14.587951355],
    ['405835N 0800809W', 12, 1, -21.876268083],
    ['354100N 1394100E', 3, 1, -7.619735413],
    ['354100N 1394100E', 9, 1, 8.30707419],
  ] as const;

  it('solar noon altitude', () => {
    // Solar noon is about five hours after 12:00 UT at 80°W and nine hours before it at 140°E.
    for (const [text, month, day, declination] of HORIZONS_NOON) {
      const location = parseLocation(text);
      const dayOfYear = (Date.UTC(2026, month - 1, day) - Date.UTC(2026, 0, 0)) / 86400000;
      const altitude = AstroMath.solarNoonAltitude(dayOfYear, 2026, location);
      const label = `solarNoonAltitude at ${text} on ${month}/${day}`;
      near(altitude, 90 - location.latitude + declination, 2 * ARCSECOND, label);
      expect(AstroMath.solarNoonAltitude(month - 1, day, 2026, location), `${label}: month is zero-based`).to.equal(
        altitude,
      );
    }
    for (const [lat, z, r] of fixtures.sunsNoonAltitude) {
      close(AstroMath.sunsNoonAltitude(lat, z), r, `sunsNoonAltitude(${lat}, ${z})`);
    }
  });

  it('isLegalDate', () => {
    for (const [d, m, y, r] of fixtures.isLegalDate) {
      expect(AstroMath.isLegalDate(d, m, y), `isLegalDate(${d}, ${m}, ${y})`).to.equal(r);
    }
  });

  // The fixtures use IAU 1976 mean positions of date. precess also includes nutation.
  it('precess is within 15 arcseconds of the mean positions of date', () => {
    const radians = Math.PI / 180;
    for (const [ra, dec, pra, pdec] of fixtures.precess) {
      const p = AstroMath.precess(ra, dec, T);
      const cos =
        Math.sin(pdec * radians) * Math.sin(p.precessedDec * radians) +
        Math.cos(pdec * radians) * Math.cos(p.precessedDec * radians) * Math.cos((pra - p.precessedRA) * 15 * radians);
      const separation = (Math.acos(Math.min(1, cos)) / radians) * 3600;
      expect(separation, `precess(${ra}, ${dec}) is ${separation.toFixed(1)} arcseconds away`).to.be.lessThan(15);
    }
  });

  it('getTimeCorrection keeps the sign of a correction under a minute', () => {
    // Alexandria at 29°54′57″E has a time correction of −20 seconds.
    expect(AstroMath.getTimeCorrection('en', 29, 54, 57, 'E')).to.equal('Time correction: \u22120 Minutes 20 Seconds');
    expect(AstroMath.getTimeCorrection('en', 74, 50, 10, 'W')).to.equal('Time correction: 0 Minutes 39 Seconds');
    expect(AstroMath.getTimeCorrection('en', 75, 9, 49, 'W')).to.equal('Time correction: \u22120 Minutes 39 Seconds');
  });

  it('computes signed longitude corrections on both sides of the reference meridian', () => {
    // Round city coordinates to whole arcseconds as the city selector does. Every 900 arcseconds east of the
    // reference meridian adds one minute.
    for (const [city, degrees, minutes, seconds, direction, expected] of [
      ['New York City', 74, 0, 22, 'W', 3578 / 900],
      ['Philadelphia', 75, 9, 49, 'W', -589 / 900],
      ['Pittsburgh', 79, 59, 45, 'W', -17985 / 900],
      ['Cairo', 31, 14, 59, 'E', 4499 / 900],
      ['Alexandria', 29, 54, 57, 'E', -303 / 900],
    ] as const) {
      close(AstroMath.timeCorrection(degrees, minutes, seconds, direction), expected, city);
    }
  });

  it('uses the meridian closer to Greenwich for halfway longitudes', () => {
    for (const direction of ['E', 'W']) {
      for (const degrees of [0, 15, 75, 180]) {
        expect(AstroMath.timeCorrection(degrees, 0, 0, direction), `${degrees} ${direction}`).toBe(0);
      }
      for (const degrees of [7, 22, 172]) {
        expect(AstroMath.timeCorrection(degrees, 30, 0, direction), `${degrees}.5 ${direction}`).to.equal(
          direction === 'E' ? 30 : -30,
        );
      }
      close(
        AstroMath.timeCorrection(7, 30, 1, direction),
        (direction === 'E' ? -1 : 1) * (30 - 1 / 900),
        `just beyond 7.5 ${direction}`,
      );
    }
    expect(AstroMath.getTimeCorrection('en', 0, 0, 0, 'W')).to.equal('Time correction: 0 Minutes 0 Seconds');
  });

  it('formats longitude corrections for western and eastern locations', () => {
    for (const [degrees, minutes, seconds, direction, expected] of [
      [74, 0, 22, 'W', 'Time correction: 3 Minutes 58 Seconds'],
      [75, 9, 49, 'W', 'Time correction: \u22120 Minutes 39 Seconds'],
      [31, 14, 59, 'E', 'Time correction: 4 Minutes 59 Seconds'],
      [29, 54, 57, 'E', 'Time correction: \u22120 Minutes 20 Seconds'],
    ] as const) {
      expect(AstroMath.getTimeCorrection('en', degrees, minutes, seconds, direction)).to.equal(expected);
    }
  });

  it('preserves exact whole seconds when formatting longitude corrections', () => {
    for (const [degrees, minutes, seconds, direction, expected] of [
      [139, 41, 30, 'E', 'Time correction: 18 Minutes 46 Seconds'],
      [87, 39, 0, 'W', 'Time correction: 9 Minutes 24 Seconds'],
      [151, 12, 0, 'E', 'Time correction: 4 Minutes 48 Seconds'],
      [79, 59, 45, 'W', 'Time correction: \u221219 Minutes 59 Seconds'],
    ] as const) {
      expect(AstroMath.getTimeCorrection('en', degrees, minutes, seconds, direction)).to.equal(expected);
    }
  });

  it('splits whole seconds correctly on both sides of a minute boundary', () => {
    for (const direction of ['E', 'W']) {
      for (const [degrees, minutes, seconds, signedSeconds] of [
        [30, 0, 15, 1],
        [30, 14, 45, 59],
        [30, 15, 0, 60],
        [30, 15, 15, 61],
        [29, 59, 45, -1],
        [29, 45, 15, -59],
        [29, 45, 0, -60],
        [29, 44, 45, -61],
      ]) {
        const negative = direction === 'W' ? signedSeconds > 0 : signedSeconds < 0;
        const magnitude = Math.abs(signedSeconds);
        const expected = `Time correction: ${negative ? '\u2212' : ''}${Math.trunc(magnitude / 60)} Minutes ${magnitude % 60} Seconds`;
        expect(
          AstroMath.getTimeCorrection('en', degrees, minutes, seconds, direction),
          `${degrees} ${minutes} ${seconds} ${direction}`,
        ).to.equal(expected);
      }
    }
  });

  it('truncates fractional seconds and preserves the sign', () => {
    for (const [degrees, minutes, seconds, direction, expected] of [
      [74, 0, 22, 'W', 'Time correction: 3 Minutes 58 Seconds'],
      [30, 14, 59, 'E', 'Time correction: 0 Minutes 59 Seconds'],
      [30, 15, 1, 'E', 'Time correction: 1 Minutes 0 Seconds'],
      [30, 0, 1, 'E', 'Time correction: 0 Minutes 0 Seconds'],
      [30, 0, 1, 'W', 'Time correction: \u22120 Minutes 0 Seconds'],
    ] as const) {
      expect(AstroMath.getTimeCorrection('en', degrees, minutes, seconds, direction)).to.equal(expected);
    }
  });

  // The ported fixtures reverse the sign for western longitudes. Use the independent cases above for corrections.
  it('computes qibla angles for the fixture locations', () => {
    for (const row of fixtures.locations) {
      const loc = parseLocation(row.text);
      close(AstroMath.qiblaAngle(loc), row.qibla, `qiblaAngle(${row.text})`);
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

  it('the equation of time matches JPL Horizons', () => {
    expect(fixtures.year).to.equal(2026);
    for (const [day, minutes] of HORIZONS_EQUATION_OF_TIME) {
      near(AstroMath.equationOfTime(day, T), minutes, 0.5 / 60, `equationOfTime(${day})`);
    }
  });

  it('the equation of time graph has one point per day at the corresponding radius', () => {
    const points = AstroMath.equationOfTimePoints(43, 172, T);
    expect(points.length).to.equal(366);
    points.forEach((p, i) => {
      near(
        Math.hypot(p.x, p.y),
        (172 + 43) / 2 - (AstroMath.equationOfTime(i, T) * (172 - 43)) / 34,
        1e-9,
        `radius of point ${i}`,
      );
    });
  });

  it('defineAsrLine', () => {
    for (const { interval, multiplier, points } of fixtures.asrLine) {
      const line = AstroMath.defineAsrLine(interval, multiplier);
      expect(line.length).to.equal(points.length);
      line.forEach((p, i) => {
        close(p.x, points[i][0], `defineAsrLine(${interval}, ${multiplier})[${i}].x`);
        close(p.y, points[i][1], `defineAsrLine(${interval}, ${multiplier})[${i}].y`);
      });
    }
  });

  it('getDominicalLetter and isLeapYear', () => {
    for (const [y, letter, leap] of fixtures.dominicalLetter) {
      expect(AstroMath.getDominicalLetter(y), `getDominicalLetter(${y})`).to.equal(letter);
      expect(AstroMath.isLeapYear(y), `isLeapYear(${y})`).to.equal(leap);
    }
  });

  it('longestDay is within a minute of the day lengths engraved on Islamic plates', () => {
    // The obliquity is Sibṭ al-Māridīnī's «كج له», 23;35 (Wellcome MS Arabic 347, fol. 15b). The plates are those in
    // the History of Science Museum, Oxford, catalogue whose Arabic and English hours agree: inventory 41763 (22°,
    // 32°, 33°, 34°, 45°), 54193 (29°, 33°, 34°, 36°, 40°) and 37148 (30°).
    const engraved = [
      [22, 13, 22],
      [32, 14, 6],
      [33, 14, 12],
      [34, 14, 17],
      [45, 15, 27],
      [29, 13, 52],
      [33, 14, 12],
      [34, 14, 16],
      [36, 14, 28],
      [40, 14, 51],
      [30, 13, 58],
    ];
    for (const [latitude, hours, minutes] of engraved) {
      const computed = Math.round(AstroMath.longestDay(latitude, 23 + 35 / 60) * 60);
      expect(computed, `${latitude}°`).to.be.closeTo(hours * 60 + minutes, 1);
    }
  });

  it('longestDay is 12 hours at the equator and 24 beyond the polar circles', () => {
    expect(AstroMath.longestDay(0, 23.44)).to.equal(12);
    expect(AstroMath.longestDay(-70, 23.44)).to.equal(24);
  });
});
