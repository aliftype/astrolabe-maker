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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/Star.java
 */

import type { InscriptionMessages } from './inscription-messages.ts';

/**
 * provides a source of star position data
 */
export class Star {
  /** Catalogue key for the star's name. */
  key: InscriptionMessages['stars'];
  ra: number;
  dec: number;

  /**
   * Generates an array of Star objects
   * A Star object consists of:
   *      key (String) The star's key in the inscription catalogues
   *      ra (double) right ascension
   *      dec (double) declination
   *
   * @param hemiSphere N or S
   * @returns Filled array of Star objects
   */
  static getStarsList(hemiSphere: string | null): Star[] {
    const starsList: Star[] = [];

    if (hemiSphere === 'S') {
      // show southern star set - Note Declination is reversed for the southern projection
      starsList[0] = new Star('alpha-centaurus', 14.75055556, -60.85277778);
      starsList[1] = new Star('canopus', 6.542222222, -52.80555556);
      starsList[2] = new Star('achernar', 1.735833333, -57.26666667);
      starsList[3] = new Star('altair', 19.84636111, 8.868333333);
      starsList[4] = new Star('hamal', 2.119527778, 23.4625);
      starsList[5] = new Star('arcturus', 14.261, 19.1825);
      starsList[6] = new Star('sirius', 6.752472222, -16.71611111);
      starsList[7] = new Star('procyon', 7.655027778, 5.225);
      starsList[8] = new Star('regulus', 10.1395, 11.96722222);
      starsList[9] = new Star('betelgeuse', 5.919527778, 7.406944444);
      starsList[10] = new Star('rigel', 5.242277778, -8.201666667);
      starsList[11] = new Star('bellatrix', 5.418833333, 6.349722222);
      starsList[12] = new Star('markab', 23.07936111, 15.20525);
      starsList[13] = new Star('aldebaran', 4.598666667, 16.50916667);
      starsList[14] = new Star('spica', 13.41986111, -11.16138889);
      starsList[15] = new Star('aliphard', 9.459788889, -8.658602778);
      starsList[16] = new Star('rosalhague', 17.58225, 12.56);
    } else {
      //show northern star set
      starsList[0] = new Star('altair', 19.84636111, 8.868333333);
      starsList[1] = new Star('capella', 5.278138889, 45.99805556);
      starsList[2] = new Star('arcturus', 14.261, 19.1825);
      starsList[3] = new Star('sirius', 6.752472222, -16.71611111);
      starsList[4] = new Star('procyon', 7.655027778, 5.225);
      starsList[5] = new Star('deneb', 20.6905, 45.28027778);
      starsList[6] = new Star('vega', 18.61561111, 38.78361111);
      starsList[7] = new Star('betelg', 5.919527778, 7.406944444);
      starsList[8] = new Star('rigel', 5.242277778, -8.201666667);
      starsList[9] = new Star('bellatrix', 5.418833333, 6.349722222);
      starsList[10] = new Star('markab', 23.07936111, 15.20525);
      starsList[11] = new Star('aldeb', 4.598666667, 16.50916667);
      starsList[12] = new Star('spica', 13.41986111, -11.16138889);
      starsList[13] = new Star('alioth', 12.90044444, 55.95983333);
      starsList[14] = new Star('aliphard', 9.459788889, -8.658602778);
      starsList[15] = new Star('alpheca', 15.57813889, 26.71472222);
      starsList[16] = new Star('rosalhague', 17.58225, 12.56);
    }
    return starsList;
  }

  /**
   * Constructor for the Star object
   *
   * @param key Key of the star in the inscription catalogues
   * @param ra Right ascension
   * @param dec Declination
   */
  constructor(key: InscriptionMessages['stars'], ra: number, dec: number) {
    this.key = key;
    this.ra = ra;
    this.dec = dec;
  }
}
