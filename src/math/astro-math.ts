/**
 * The Astrolabe Maker is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Maker is distributed in the hope that it will be
 * useful, but WITHOUT ANY WARRANTY; without even the implied warranty
 * of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
 *
 * Copyright (c) 2017 Timothy J. Mitchell
 *
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/math/AstroMath.java
 */

import * as Astronomy from 'astronomy-engine';

import type { InscriptionLanguage } from '../astrolabe.ts';
import { inscriptionText } from '../inscriptions.ts';
import { Location } from '../location.ts';

const DEGREES_TO_RADIANS = 0.017453292519943295;
const RADIANS_TO_DEGREES = 57.29577951308232;

export const toRadians = (angdeg: number): number => angdeg * DEGREES_TO_RADIANS;
export const toDegrees = (angrad: number): number => angrad * RADIANS_TO_DEGREES;

/**
 * normalizes angle to 0 - 360
 * ex: 405 becomes 45
 *
 * modified from Morrison
 *
 * @param angle double decimal angle to be normalized
 * @returns normalized angle
 */
export function normal(angle: number): number {
  while (angle < 0) {
    angle += 360.0;
  }
  return ((angle % 360.0) / 360.0) * 360.0;
}

/**
 * Returns the angle of the line of apsides
 * @param t Julian Century
 * @returns angle of the line of apsides
 */
export function angleOfLineOfApsides(t: number): number {
  return 180 - (102.937348 + 1.7195269 * t + 0.00045962 * (t * t) + 0.000000499 * (t * t * t));
}

/**
 * Computes Julian century (T) from current date
 *
 * modified from Morrison
 *
 * @returns Julian century
 */
export function getT(year: number): number {
  const calMidniteJan1 = Date.UTC(year, 0, 1); // remember January is 0
  const calEpoch = Date.UTC(2000, 0, 1);

  const julianDay = 2451544.5 + (calMidniteJan1 - calEpoch) / (1000.0 * 60.0 * 60.0 * 24.0);
  return (julianDay - 2451545.0) / 36525.0;
}

/**
 * Computes Sun's mean anomaly from T (degrees)
 * todo change to radians
 * todo check what is input
 * modified from Morrison
 *
 * @param T double Julian century
 * @returns Sun's mean anomaly angle in degrees
 */
export function manom(T: number): number {
  return normal(((-4.8e-7 * T - 0.0001559) * T + 35999.0503) * T + 357.5291);
}

/**
 * Computes the Sun's apparent ecliptic longitude
 *
 * @param T the date, in Julian centuries from J2000.0
 * @returns the longitude in degrees, from the true equinox of date
 */
export function geolong(T: number): number {
  return Astronomy.SunPosition(Astronomy.MakeTime(T * 36525)).elon;
}

/**
 * Computes the Sun's apparent declination
 *
 * @param T the date, in Julian centuries from J2000.0
 * @returns the declination in degrees
 */
export function solarDeclination(T: number): number {
  return apparentSun(Astronomy.MakeTime(T * 36525)).dec;
}

/** The Sun's apparent geocentric position relative to the true equator of the given date. */
function apparentSun(time: Astronomy.AstroTime): Astronomy.EquatorialCoordinates {
  return Astronomy.EquatorFromVector(
    Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(time), Astronomy.GeoVector(Astronomy.Body.Sun, time, true)),
  );
}

/**
 * Computes Sun's altitude at local noon for a given date and location
 *
 * @param month int month number (0-11)
 * @param day int day of month number (1-31)
 * @param year int 4 digit year
 * @param location observer's location
 * @returns solar altitude at noon in decimal degrees
 */
export function solarNoonAltitude(month: number, day: number, year: number, location: Location): number;
/**
 * Computes Sun's altitude at local noon for a given date and location
 *
 * @param dayOfYear int day of year number (0-365)
 * @param year int 4 digit year
 * @param location observer's location
 * @returns solar altitude at noon in decimal degrees
 */
export function solarNoonAltitude(dayOfYear: number, year: number, location: Location): number;
export function solarNoonAltitude(
  ...args:
    | [month: number, day: number, year: number, location: Location]
    | [dayOfYear: number, year: number, location: Location]
): number {
  if (args.length === 3) {
    const [dayOfYear, year, location] = args;
    const gc = new Date(Date.UTC(year, 0, dayOfYear));
    return solarNoonAltitude(gc.getUTCMonth(), gc.getUTCDate(), year, location);
  }

  const [month, day, year, location] = args;
  // Search for the Sun's meridian crossing, starting at local mean midnight.
  const midnight = Date.UTC(year, month, day) - (location.longitude / 15) * 3600000;
  const observer = new Astronomy.Observer(location.latitude, location.longitude, 0);
  const noon = Astronomy.SearchHourAngle(Astronomy.Body.Sun, observer, 0, new Date(midnight)).time;
  //Sun's max altitude for day (in degrees)
  return 90 - location.latitude + solarDeclination(noon.ut / 36525);
}

/**
 * Tests the numbers given and returns true if it is a legal date.
 * Example: 2004-02-15 is legal, 2004-02-31 is not.
 *
 * @param day day of month (1-31)
 * @param month month (1-12)
 * @param year (4 digit)
 * @returns validity of date
 */
export function isLegalDate(day: number, month: number, year: number): boolean {
  const dateDay = day + 1;
  if (month < 1 || month > 12) {
    return false;
  }
  return dateDay >= 1 && dateDay <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Polar arctangent todo */
export function polar(num: number, den: number): number {
  let ang = Math.atan2(num, den);
  if (ang < 0.0) {
    ang = ang + 2.0 * Math.PI;
  }
  return ang;
}

/**
 * Computes the true obliquity of the ecliptic, including nutation.
 *
 * @param T the date, in Julian centuries from J2000.0
 * @returns the obliquity in degrees
 */
export function obliquity(T: number): number {
  return Astronomy.e_tilt(Astronomy.MakeTime(T * 36525)).tobl;
}

/**
 * Precesses a star's J2000 position to the true equator of the given date, including nutation.
 *
 * @param ra right ascension in hours
 * @param decl declination in degrees
 * @param T the date, in Julian centuries from J2000.0
 * @returns right ascension in hours and declination in degrees for the given date
 */
export function precess(ra: number, decl: number, T: number): { precessedRA: number; precessedDec: number } {
  const time = Astronomy.MakeTime(T * 36525);
  const j2000 = Astronomy.VectorFromSphere(new Astronomy.Spherical(decl, ra * 15, 1), time);
  const ofDate = Astronomy.EquatorFromVector(Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(time), j2000));
  return { precessedRA: ofDate.ra, precessedDec: ofDate.dec };
}

/**
 * Computes the angle of the sun at local noon for a given location and date
 * and then returns it
 *
 * @param latitude The latitude of the observer
 * @param zodiacAngle the location of the sum on the zodiac rel to Aries 0
 *
 * @returns angle
 */
export function sunsNoonAltitude(latitude: number, zodiacAngle: number): number {
  const declination = toDegrees(Math.asin(Math.sin(toRadians(23.44)) * Math.sin(toRadians(zodiacAngle))));
  return 90 - latitude + declination;
}

/**
 * Computes the qibla azimuth along a great circle to Mecca.
 *
 * @param observer a Location defining the given location
 * @returns Qibla azimuth in degrees from south, or NaN at the Kaaba
 */
export function qiblaAngle(observer: Location): number {
  //Equation taken from page 141 of Morrison's The Astrolabe:
  //
  //						sin(lonQ -lon1)
  //	tan q = ------------------------------------------------
  //			cos lat1 * tan latQ - sin lat1 * cos(lonQ -lon1)
  //
  // where Mecca is (latQ,lonQ) and the observer is (lat1,lon1)
  // q is measured from north toward east.
  //

  //Compute Direction to Mecca(qibla)
  const mecca = new Location('Mecca', 21, 25, 24, 'N', 39, 49, 24, 'E'); //212524N0394924E Kaaba Location
  const lonDiff = mecca.longitude - observer.longitude;

  const a = Math.sin(toRadians(lonDiff));
  const b = Math.cos(toRadians(observer.latitude)) * Math.tan(toRadians(mecca.latitude));
  const c = Math.sin(toRadians(observer.latitude)) * Math.cos(toRadians(lonDiff));

  // The direction is undefined at the Kaaba.
  if (a === 0 && b === c) return NaN;
  // Add 180° to measure the azimuth from south.
  return normal(toDegrees(Math.atan2(a, b - c)) + 180);
}

/**
 * Returns the length of the longest day in hours at a given latitude.
 * Uses the arc of the summer tropic above the horizon, as the plate draws it, with no refraction.
 * Above the polar circles it is 24.
 *
 * @param latitude in degrees, north or south
 * @param obliquity of the ecliptic, in degrees
 */
export function longestDay(latitude: number, obliquity: number): number {
  const cosine = -Math.tan(toRadians(Math.abs(latitude))) * Math.tan(toRadians(obliquity));
  return (2 * toDegrees(Math.acos(Math.max(-1, Math.min(1, cosine))))) / 15;
}

/**
 * Returns the signed longitude from the nearest fifteen-degree meridian, in arcseconds.
 * Integer DMS coordinates remain exact until the final conversion to time.
 */
function timeMeridianOffset(lonDegree: number, lonMin: number, lonSec: number, lonDir: string | null): number {
  const longitude = (lonDegree * 3600 + lonMin * 60 + lonSec) * (lonDir === 'W' ? -1 : 1);
  const absoluteLongitude = Math.abs(longitude);
  let timeZone = Math.trunc(absoluteLongitude / 54000);
  if (absoluteLongitude - timeZone * 54000 > 27000) timeZone++;
  return longitude - Math.sign(longitude) * timeZone * 54000;
}

/**
 * Computes time correction for location within time zone. time zones are 1 hour wide so the difference
 * between the suns positon and therefore local solar time will vary 60 minutes across a timezone
 *
 * @param lonDegree double longitude degrees
 * @param lonMin double longitude minutes
 * @param lonSec double longitude seconds
 * @param lonDir String longitude direction (E/W)
 * @returns time correction in minutes
 */
export function timeCorrection(lonDegree: number, lonMin: number, lonSec: number, lonDir: string | null): number {
  return timeMeridianOffset(lonDegree, lonMin, lonSec, lonDir) / 900;
}

/** Returns the sign and truncated whole minutes and seconds of a longitude correction. */
export function timeCorrectionParts(
  lonDegree: number,
  lonMin: number,
  lonSec: number,
  lonDir: string | null,
): { negative: boolean; minutes: number; seconds: number } {
  const correction = timeMeridianOffset(lonDegree, lonMin, lonSec, lonDir);
  const totalSeconds = Math.trunc(Math.abs(correction) / 15);
  return { negative: correction < 0, minutes: Math.trunc(totalSeconds / 60), seconds: totalSeconds % 60 };
}

/** Keep each unit with its number and put the sign on the first number shown. */
export function timeCorrectionWords(
  language: InscriptionLanguage,
  { negative, minutes, seconds }: ReturnType<typeof timeCorrectionParts>,
  writeNumber: (n: number) => string,
): string[] {
  const words: string[] = [];
  for (const [unit, count] of [
    ['minutes', minutes],
    ['seconds', seconds],
  ] as const) {
    const number = writeNumber(count);
    if (number) words.push(number, inscriptionText(language, 'plate', unit, { count }));
  }
  if (negative && words.length) words[0] = '−' + words[0];
  return words;
}

/**
 * Returns the time correction for location within time zone, in minutes and seconds, with the words of the plate in an
 * inscription language
 *
 * @param language the inscription language
 * @param lonDegree double longitude degrees
 * @param lonMin double longitude minutes
 * @param lonSec double longitude seconds
 * @param lonDir String longitude direction (E/W)
 * @param writeNumber writes the minutes and seconds, in European digits by default
 * @returns time correct string
 */
export function getTimeCorrection(
  language: InscriptionLanguage,
  lonDegree: number,
  lonMin: number,
  lonSec: number,
  lonDir: string | null,
  writeNumber: (n: number) => string = String,
): string {
  const parts = timeCorrectionParts(lonDegree, lonMin, lonSec, lonDir);
  const words = timeCorrectionWords(language, parts, writeNumber);
  return words.length ? `${inscriptionText(language, 'plate', 'time-correction')}: ${words.join(' ')}` : '';
}

/**
 * Computes the equation of time, apparent minus mean solar time, at 12:00 UT on a day of the year
 *
 * @param day the day of the year, 0 being January 1
 * @param T January 1 of the year, in Julian centuries from J2000.0
 * @returns the equation of time in minutes
 */
export function equationOfTime(day: number, T: number): number {
  const time = Astronomy.MakeTime(T * 36525 + day + 0.5);
  // At 12:00 UT the mean Sun is on the Greenwich meridian, so the apparent Sun's hour angle there is the equation of time
  const hours = Astronomy.SiderealTime(time) - apparentSun(time).ra;
  return 60 * (hours - 24 * Math.round(hours / 24));
}

/**
 * Returns an array with the points for a circular graph representing the Equation of time
 *
 * @param innerLimit Innermost limit of the graph from the center
 * @param outerlimit Outermost limit of the graph from the center
 * @param angleOfDay the angle of a day's calendar tick from the pivot, in degrees
 * @param daysInYear the number of calendar days, 365 by default
 * @returns An ArrayList of Point2D
 */
export function equationOfTimePoints(
  innerLimit: number,
  outerlimit: number,
  T: number,
  angleOfDay: (day: number) => number = (day) => geolong(T + day / 36525),
  daysInYear = 365,
): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  const scaling = (outerlimit - innerLimit) / 34.0; //-17 to 17

  for (let i = 0; i <= daysInYear; i++) {
    //for each day of the current year, compute the eot adjustment in minutes
    const minutes = equationOfTime(i, T);
    const degrees = normal(angleOfDay(i));
    const r = (outerlimit + innerLimit) / 2.0 - minutes * scaling;
    const x = r * Math.cos(toRadians(degrees));
    const y = r * Math.sin(toRadians(degrees));
    points.push({ x, y });
  }

  return points;
}

/**
 * Defines the Asr line for a sine quadrant.
 * plots one point for each of 90 degrees.
 *
 * Based on the Asr definition from the Maliki, Shafi'i, and Hanbali schools:
 * Asr begins when the length of any vertical gnomon's shadow equals the length
 * of the gnomon itself plus the length of that gnomon's shadow at noon.
 *
 * @param interval double
 *
 * @param multiplier 1 gives the start of Asr (+ the gnomon length), 2 gives the end (+ twice the gnomon length)
 *
 * @returns Array of Point2d objects defining the Asr line
 */
export function defineAsrLine(interval: number, multiplier: number): { x: number; y: number }[] {
  const lineDef: { x: number; y: number }[] = [];
  for (let i = 0; i <= 90; i++) {
    const angle = i;
    lineDef[i] = asrPoint(angle, interval, multiplier);
  }

  return lineDef;
}

function asrPoint(meridianAlt: number, interval: number, multiplier: number): { x: number; y: number } {
  const meridianAltRadians = toRadians(meridianAlt);
  const meridianX = (12.0 / Math.sin(meridianAltRadians)) * Math.cos(meridianAltRadians);
  const asrX = meridianX + 12.0 * multiplier;
  const asrAltRadians = Math.atan(12 / asrX);

  const y = Math.sin(asrAltRadians) * 60.0;
  let x = y / Math.tan(meridianAltRadians);

  if (!(x > 0.0)) {
    x = 60.0;
  }

  return { x: x * interval, y: y * interval };
}

/**
 * Given the year, returns the Dominical letter for the that year
 * @param year an integer representing the year
 * @returns The Dominical letter or letters for the year
 */
export function getDominicalLetter(year: number): string {
  const century = Math.trunc(year / 100);
  const yearOfCentury = year % 100;
  let sum = 2 * century - Math.trunc(century / 4) - yearOfCentury - Math.trunc(yearOfCentury / 4);
  while (sum < 0) sum = sum + 7;
  let letter = String.fromCharCode((sum % 7) + 'A'.charCodeAt(0));
  if (isLeapYear(year)) letter = String.fromCharCode(((sum + 1) % 7) + 'A'.charCodeAt(0)) + letter;
  return letter;
}

/**
 * Determines if a given year is a leap year
 *
 * @param year an integer representing the year
 * @returns true if a leap teat, false if not
 */
export function isLeapYear(year: number): boolean {
  // The year is a leap year if:
  // The year is divisible by 4 but not by 100
  // If the year is divisible by 400

  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}
