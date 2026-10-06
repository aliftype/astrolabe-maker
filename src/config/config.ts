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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/config/Config.java
 */

import type { AstrolabeExample } from './astrolabe-example.ts';

export class Config {
  defaultLocationName = '';
  defaultLocation = '';
  astrolabeExamples: AstrolabeExample[] = [];

  constructor(doc: Document) {
    // get default location
    const defaultSettings = doc.getElementsByTagName('defaultLocation');
    const defaultSetting = defaultSettings.item(0)!;
    this.defaultLocationName = defaultSetting.getElementsByTagName('name').item(0)!.textContent!;
    this.defaultLocation = defaultSetting.getElementsByTagName('location').item(0)!.textContent!;

    // get example astrolabes
    const astrolabes = doc.getElementsByTagName('astrolabe');
    for (let i = 0; i < astrolabes.length; i++) {
      const eElement = astrolabes.item(i)!;
      const text = (tag: string) => eElement.getElementsByTagName(tag).item(0)!.textContent!;
      this.astrolabeExamples.push({
        name: text('name'),
        showThrone: text('showThrone') === 'true',
        shapeOption: Number.parseInt(text('shapeOption'), 10),
        zodiacSymbols: text('zodiacSymbols') === 'true',
        showRegistration: text('showRegistration') === 'true',
        printOption: Number.parseInt(text('printOption'), 10),
        showHorizonPlate: text('showHorizonPlate') === 'true',
        printTimeCorrection: text('printTimeCorrection') === 'true',
        hourMarkings: Number.parseInt(text('hourMarkings'), 10),
        almucantarInterval: Number.parseInt(text('almucantarInterval'), 10),
        showAzimuth: text('showAzimuth') === 'true',
        showTwilight: text('showTwilight') === 'true',
        showAllTwilight: text('showAllTwilight') === 'true',
        degreeScaleType: Number.parseInt(text('degreeScaleType'), 10),
        showUnequalHours: text('showUnequalHours') === 'true',
        showHouses: text('showHouses') === 'true',
        showMansions: text('showMansions') === 'true',
        showCosine: text('showCosine') === 'true',
        use100: text('use100') === 'true',
        gridPerDegree: text('gridPerDegree') === 'true',
        showRadials: text('showRadials') === 'true',
        showArcs: text('showArcs') === 'true',
        showObliqityArc: text('showObliqityArc') === 'true',
        backTopLeft: Number.parseInt(text('backTopLeft'), 10),
        backTopRight: Number.parseInt(text('backTopRight'), 10),
        backBottomLeft: Number.parseInt(text('backBottomLeft'), 10),
        backBottomRight: Number.parseInt(text('backBottomRight'), 10),
        reteType: Number.parseInt(text('reteType'), 10),
        showCotangent: text('showCotangent') === 'true',
        concentricCalendar: text('concentricCalendar') === 'true',
        showEot: text('showEot') === 'true',
      });
    }
  }
}
