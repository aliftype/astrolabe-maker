/**
 * The Astrolabe Generator is free software; you can redistribute it
 * and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation; either version 3 of
 * the License, or(at your option) any later version.
 *
 * The Astrolabe Generator is distributed in the hope that it will be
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
 * Ported from src/main/java/com/wymarc/astrolabe/Location.java
 */

type LocationParts = [
  nameIn: string | null,
  latDeg: number,
  latMin: number,
  latSec: number,
  latDir: string,
  lonDeg: number,
  lonMin: number,
  lonSec: number,
  lonDir: string,
];

/**
 * provides a object for describing locations
 */
export class Location {
  latitude = 0.0;
  longitude = 0.0;
  locationName = '';

  latDegrees = 0;
  latMinutes = 0;
  latSeconds = 0;
  latHemisphere: string | null = null;
  lonDegrees = 0;
  lonMinutes = 0;
  lonSeconds = 0;
  lonHemisphere: string | null = null;

  /**
   * constructor
   *
   * @param nameIn String Location name
   * @param lat double decimal latitude
   * @param lon double decimal longitude
   */
  constructor(nameIn: string | null, lat: number, lon: number);
  /**
   * constructor
   *
   * @param nameIn String Location name
   * @param latDeg int latitude degrees
   * @param latMin int latitude minutes
   * @param latSec int latitude seconds
   * @param latDir String latitude direction (N/S)
   * @param lonDeg int longitude degrees
   * @param lonMin int longitude minutes
   * @param lonSec int longitude seconds
   * @param lonDir String longitude direction (N/S)
   */
  constructor(...args: LocationParts);
  constructor();
  constructor(...args: [] | [nameIn: string | null, lat: number, lon: number] | LocationParts) {
    if (args.length === 3) {
      const [nameIn, lat, lon] = args;
      this.latitude = lat;
      this.longitude = lon;

      if (nameIn == null) {
        this.locationName = '';
      } else {
        this.locationName = nameIn;
      }
    } else if (args.length === 9) {
      this.setLocation(...args);
    }
  }

  setLocation(...args: LocationParts): void;
  setLocation(locationIn: string): void;
  setLocation(...args: LocationParts | [locationIn: string]): void {
    if (args.length === 1) {
      const [locationIn] = args;
      // assumes the location string has been tested for validity (format: ddmmssh dddmmssh)
      this.latDegrees = Number(locationIn.substring(0, 2));
      this.latMinutes = Number(locationIn.substring(2, 4));
      this.latSeconds = Number(locationIn.substring(4, 6));
      this.latHemisphere = locationIn.substring(6, 7);

      this.lonDegrees = Number(locationIn.substring(8, 11));
      this.lonMinutes = Number(locationIn.substring(11, 13));
      this.lonSeconds = Number(locationIn.substring(13, 15));
      this.lonHemisphere = locationIn.substring(15, 16);

      this.latitude = this.latDegrees + this.latMinutes / 60 + this.latSeconds / 3600;
      this.longitude = this.lonDegrees + this.lonMinutes / 60 + this.lonSeconds / 3600;

      // Note: This current defaults to North and East
      if (this.latHemisphere.toUpperCase() === 'S') {
        this.latitude = -this.latitude;
      }
      if (this.lonHemisphere.toUpperCase() === 'W') {
        this.longitude = -this.longitude;
      }
      return;
    }

    const [nameIn, latDeg, latMin, latSec, latDir, lonDeg, lonMin, lonSec, lonDir] = args;
    this.latDegrees = latDeg;
    this.latMinutes = latMin;
    this.latSeconds = latSec;
    this.latHemisphere = latDir.toUpperCase();
    this.lonDegrees = lonDeg;
    this.lonMinutes = lonMin;
    this.lonSeconds = lonSec;
    this.lonHemisphere = lonDir.toUpperCase();

    this.latitude = latDeg + latMin / 60 + latSec / 3600;
    this.longitude = lonDeg + lonMin / 60 + lonSec / 3600;

    // Note: This current defaults to North and East
    if (latDir.toUpperCase() === 'S') {
      this.latitude = -this.latitude;
    }
    if (lonDir.toUpperCase() === 'W') {
      this.longitude = -this.longitude;
    }

    if (nameIn == null) {
      this.locationName = '';
    } else {
      this.locationName = nameIn;
    }
  }

  getDisplayString(): string {
    return this.convertLatitudeToString(this.latitude) + ' ' + this.convertLongitudeToString(this.longitude);
  }

  private convertLatitudeToString(latIn: number): string {
    let direction = 'N';
    if (latIn < 0) {
      direction = 'S';
    }
    return this.convertToDMS(latIn) + direction;
  }

  private convertLongitudeToString(lonIn: number): string {
    let direction = 'E';
    if (lonIn < 0) {
      direction = 'W';
    }
    let lon = this.convertToDMS(lonIn) + direction;
    if (lon.length < 7) { //1202020W
      lon = '00' + lon;
    } else if (lon.length < 8) {
      lon = '0' + lon;
    }
    return lon;
  }

  private convertToDMS(d: number): string {
    let deg = '';
    let min = '';
    let sec = '';

    d = Math.abs(d);

    //degrees
    let i = Math.floor(d);
    if (i < 10) {
      deg = '0';
    }
    deg = deg + i;

    //minutes
    d = d - i;
    d = d * 60;
    i = Math.floor(d);
    if (i < 10) {
      min = '0';
    }
    min = min + i;

    //seconds
    d = d - i;
    d = d * 60;
    i = Math.floor(d);
    if (i < 10) {
      sec = '0';
    }
    sec = sec + i;

    return deg + min + sec;
  }

  static isValidLocation(locationIn: string): boolean {
    const regex = /^([0-8][0-9]|[9][0])([0-5][0-9]|[6][0])([0-5][0-9]|[6][0])[NS] ([0][0-9][0-9]|[0-1][0-8][0-9]|[1][8][0])([0-5][0-9]|[6][0])([0-5][0-9]|[6][0])[EW]$/;
    // first check format
    if (!regex.test(locationIn)) {
      return false;
    }
    // the regex does no filter out locations like: 904545N 1804545E so parse and test
    // from the regex we know the format is ddmmssh dddmmssh
    const latDeg = Number(locationIn.substring(0, 2));
    const latMin = Number(locationIn.substring(2, 4));
    const latSec = Number(locationIn.substring(4, 6));

    const lonDeg = Number(locationIn.substring(8, 11));
    const lonMin = Number(locationIn.substring(11, 13));
    const lonSec = Number(locationIn.substring(13, 15));

    if (latDeg === 90 && (latMin > 0 || latSec > 0)) {
      return false;
    }

    return !(lonDeg === 180 && (lonMin > 0 || lonSec > 0));
  }
}
