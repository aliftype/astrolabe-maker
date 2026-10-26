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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/Star.java
 */

/**
 * provides a source of star position data
 */
export class Star {
  name: string;
  ra: number;
  dec: number;

  /** Arabic star names from Wikidata and the Arabic Wikipedia, keyed by display name. */
  static readonly ARABIC_NAMES: Record<string, string> = {
    Achernar: 'السلبار',
    Aldeb: 'الدبران',
    Aldebaran: 'الدبران',
    Alioth: 'الإلية',
    Aliphard: 'الفرد',
    'Alpha Centaurus': 'رجل قنطورس',
    Alpheca: 'نير الفكة',
    Altair: 'النسر الطائر',
    Arcturus: 'السماك الرامح',
    Bellatrix: 'المرزم',
    Betelg: 'منكب الجوزاء',
    Betelgeuse: 'منكب الجوزاء',
    Canopus: 'سهيل',
    Capella: 'العيوق',
    Deneb: 'ذنب الدجاجة',
    Hamal: 'الناطح',
    Markab: 'منكب الفرس',
    Procyon: 'الشعرى الشامية',
    Regulus: 'قلب الأسد',
    Rigel: 'رجل الجبار',
    Rosalhague: 'رأس الحواء',
    Sirius: 'الشعرى اليمانية',
    Spica: 'السماك الأعزل',
    Vega: 'النسر الواقع',
  };

  /**
   * Generates an array of Star objects
   * A Star object consists of:
   *      name (String) The star's display name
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
      starsList[0] = new Star('Alpha Centaurus', 14.75055556, -60.85277778);
      starsList[1] = new Star('Canopus', 6.542222222, -52.80555556);
      starsList[2] = new Star('Achernar', 1.735833333, -57.26666667);
      starsList[3] = new Star('Altair', 19.84636111, 8.868333333);
      starsList[4] = new Star('Hamal', 2.119527778, 23.4625);
      starsList[5] = new Star('Arcturus', 14.261, 19.1825);
      starsList[6] = new Star('Sirius', 6.752472222, -16.71611111);
      starsList[7] = new Star('Procyon', 7.655027778, 5.225);
      starsList[8] = new Star('Regulus', 10.1395, 11.96722222);
      starsList[9] = new Star('Betelgeuse', 5.919527778, 7.406944444);
      starsList[10] = new Star('Rigel', 5.242277778, -8.201666667);
      starsList[11] = new Star('Bellatrix', 5.418833333, 6.349722222);
      starsList[12] = new Star('Markab', 23.07936111, 15.20525);
      starsList[13] = new Star('Aldebaran', 4.598666667, 16.50916667);
      starsList[14] = new Star('Spica', 13.41986111, -11.16138889);
      starsList[15] = new Star('Aliphard', 9.459788889, -8.658602778);
      starsList[16] = new Star('Rosalhague', 17.58225, 12.56);
    } else {
      //show northern star set
      starsList[0] = new Star('Altair', 19.84636111, 8.868333333);
      starsList[1] = new Star('Capella', 5.278138889, 45.99805556);
      starsList[2] = new Star('Arcturus', 14.261, 19.1825);
      starsList[3] = new Star('Sirius', 6.752472222, -16.71611111);
      starsList[4] = new Star('Procyon', 7.655027778, 5.225);
      starsList[5] = new Star('Deneb', 20.6905, 45.28027778);
      starsList[6] = new Star('Vega', 18.61561111, 38.78361111);
      starsList[7] = new Star('Betelg', 5.919527778, 7.406944444);
      starsList[8] = new Star('Rigel', 5.242277778, -8.201666667);
      starsList[9] = new Star('Bellatrix', 5.418833333, 6.349722222);
      starsList[10] = new Star('Markab', 23.07936111, 15.20525);
      starsList[11] = new Star('Aldeb', 4.598666667, 16.50916667);
      starsList[12] = new Star('Spica', 13.41986111, -11.16138889);
      starsList[13] = new Star('Alioth', 12.90044444, 55.95983333);
      starsList[14] = new Star('Aliphard', 9.459788889, -8.658602778);
      starsList[15] = new Star('Alpheca', 15.57813889, 26.71472222);
      starsList[16] = new Star('Rosalhague', 17.58225, 12.56);
    }
    return starsList;
  }

  /**
   * Constructor for the Star object
   *
   * @param name Name of the star
   * @param ra Right ascension
   * @param dec Declination
   */
  constructor(name: string, ra: number, dec: number) {
    this.name = name;
    this.ra = ra;
    this.dec = dec;
  }
}
