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
 * Ported from src/main/java/com/wymarc/astrolabe/generator/config/AstrolabeExample.java
 */

export interface AstrolabeExample {
  name: string;
  showThrone: boolean;
  shapeOption: number;
  zodiacSymbols: boolean;
  showRegistration: boolean;
  printOption: number;
  showHorizonPlate: boolean;
  printTimeCorrection: boolean;
  hourMarkings: number;
  showCosine: boolean;
  use100: boolean;
  gridPerDegree: boolean;
  showRadials: boolean;
  showArcs: boolean;
  showObliqityArc: boolean;
  almucantarInterval: number;
  showAzimuth: boolean;
  showTwilight: boolean;
  showAllTwilight: boolean;
  degreeScaleType: number;
  showUnequalHours: boolean;
  showHouses: boolean;
  showMansions: boolean;
  backTopLeft: number;
  backTopRight: number;
  backBottomLeft: number;
  backBottomRight: number;
  reteType: number;
  showCotangent: boolean;
  concentricCalendar: boolean;
  showEot: boolean;
}
