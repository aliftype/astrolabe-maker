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
 * Ported from src/main/java/com/wymarc/astrolabe/Astrolabe.java
 */

import { Location } from './location.ts';
import { toRadians } from './math/astro-math.ts';

/**
 * This class exists to serve as a holder for settings and common functions
 */
export class Astrolabe {
  static readonly SHOWOPTIONS = ['Climate and mater', 'Climate only', 'Mater only', 'Mater and nauticum'];
  static readonly SHAPEOPTIONS = ['Classic', 'Octagonal'];
  static readonly HOUROPTIONS = ['Roman', 'Arabic', 'Alphabet'];
  static readonly DEGREESCALEOPTIONS = ['None', '0-90', '0-360'];
  static readonly ALTITUDEINTERVALOPTIONS = ['1', '2', '5', '10'];
  static readonly TOPLEFTOPTIONS = ['Blank', 'Unequal hours', 'Sine scale', 'Both'];
  static readonly TOPRIGHTOPTIONS = [
    'Blank',
    'Unequal hours',
    'Arcs of the signs (equal)',
    'Arcs of the signs (projected)',
  ];
  static readonly BOTTOMLEFTOPTIONS = [
    'Blank',
    '7 Shadow square',
    '10 Shadow square',
    '12 Shadow square',
    'Horizontal shadow scale',
  ];
  static readonly BOTTOMRIGHTOPTIONS = [
    'Blank',
    '7 shadow square',
    '10 shadow square',
    '12 shadow square',
    'Horizontal shadow scale',
  ];
  static readonly RETEOPTIONS = ['Classic rete', 'Classic rete with zodiac', 'Modern rete'];

  static readonly ROMANHOURS = ['XII', 'XI', 'X', 'IX', 'VIII', 'VII', 'VI', 'V', 'IIII', 'III', 'II', 'I'];
  static readonly S_ROMANHOURS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  static readonly ARABICHOURS = ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1'];
  static readonly S_ARABICHOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

  static readonly ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  static readonly S_ROMAN = ['I', 'XII', 'XI', 'X', 'IX', 'VIII', 'VII', 'VI', 'V', 'IV', 'III', 'II'];

  static readonly SYMBOLLETTERS = [
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
    'H',
    'I',
    'K',
    'L',
    'M',
    'N',
    'O',
    'P',
    'Q',
    'R',
    'S',
    'T',
    'V',
    'X',
    'Y',
    'Z',
  ];

  static readonly ZODIAC = [
    'Aries',
    'Taurus',
    'Gemini',
    'Cancer',
    'Leo',
    'Virgo',
    'Libra',
    'Scorpio',
    'Sagittarius',
    'Capricorn',
    'Aquarius',
    'Pisces',
  ];

  static readonly MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  static readonly MONTHSDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  static readonly LUNARHOUSESNAMES = [
    'Alnath',
    'Allothaim',
    'Achaomazon',
    'Aldebaram',
    'Alchatay',
    'Alhanna',
    'Aldimiach',
    'Alnaza',
    'Archaam',
    'Algelioche',
    'Azobra',
    'Alzarpha',
    'Alhaire',
    'Achureth',
    'Agrapha',
    'Azubene',
    'Alchil',
    'Alchas',
    'Allatha',
    'Abnahaya',
    'Abeda',
    'Sadahacha',
    'Zabadola',
    'Sadabath',
    'Sadalbracha',
    'Alpharg',
    'Alcharya',
    'Albotham',
  ];

  /** name of user */
  userName: string;
  /** location of astrolabe */
  location: Location;
  epochYear: number;

  /** diameter of the plate in inches */
  plateDiameter: number;
  /** width of limb in inches */
  limbWidth: number;
  /** in degrees */
  degreeInterval: number;
  /** in degrees */
  azimuthInterval: number;
  /** in degrees */
  almucanterInterval: number;
  /** show/hide Front degree scale */
  degreeScaleType: number;
  /** show/hide azimuth lines */
  showAzimuthLines: boolean;
  /** show/hide twilight lines */
  showTwilightLines: boolean;
  /** show all three twilight lines */
  showAllTwilightLines: boolean;
  /** show/hide unequal hour lines on plate */
  showUnequalHoursLines: boolean;
  /** show/hide houses lines on plate */
  showHousesofHeavenLines: boolean;
  /** print the mater throne */
  showThrone: boolean;
  /** selects shape of mater and throne */
  shapeOption: number;
  /** Use zodiac symbols on ecliptic instead of labels */
  zodiacSymbols: boolean;
  /** use roman numerals/arabic/alphabet */
  hourMarkings: number;

  /** show the cosine scale on the sine quadrant scale */
  showCosine = false;
  /** show the 100 scale as opposed to the 60 scale */
  use100 = false;
  /** show the grid lines for every degree */
  gridPerDegree = false;
  /** show the 15 degree radial lines */
  showRadials = false;
  /** show 20 degree arcs */
  showArcs = false;
  /** show the obliqity arc */
  showObliqityArc = false;

  /** Print time correction on back */
  showTimeCorrection: boolean;
  /** Print cotangent scale on back */
  showCotangentScale: boolean;
  /** use the concentric calendar */
  concentricCalendar: boolean;
  /** 0 print both, 1 print Mater only, 2 print Climate only */
  frontPrintOption: number;
  /** show horizon plate */
  showHorizonPlate: boolean;
  /** show lunar mansions */
  showLunarMansions: boolean;
  /** show Equation of Time scale */
  showEquationOfTime: boolean;

  /** print registation marks for assembly */
  showRegistrationMarks: boolean;

  /** rete type */
  reteType: number;

  /** radius of the tropic of capricorn in points */
  capricornRadius: number;
  /** radius of the equator in points */
  equatorRadius: number;
  /** radius of the tropic of cancer in points */
  cancerRadius: number;
  /** radius of the tropic of cancer plus limb width in points */
  materRadius: number;
  /** radius of the inner limb edge in points */
  innerLimbRadius: number;
  /** radius of the inner limb edge in points for the universal astrolabe */
  universalLimbRadius: number;
  /** width of the space on the edge of the plates in points */
  plateGap: number;

  /** contents of back */
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;

  /** print Universal Astrolabe sheets */
  printUniversalAstrolabe: boolean;
  /** print alidadeSheet page */
  printAlidadeSheet: boolean;
  /** print ruleSheet page */
  printRuleSheet: boolean;
  /** print alidadeSheet and ruleSheet counterchanged */
  counterChanged: boolean;

  /** print the basic type horary quadrant as an extra */
  printBasicHoraryQuadrant = false;
  /** print the adv type horary quadrant as an extra */
  printAdvancedHoraryQuadrant = false;
  /** print the equal hours type horary quadrant as an extra */
  printEqualHoursHoraryQuadrant = false;
  /** print the sine quadrant as an extra */
  printSineQuadrant = false;
  /** print the colored sine quadrant as an extra */
  printColorSineQuadrant = false;
  /** print the advanced sine quadrant as an extra */
  printAdvancedSineQuadrant = false;

  // rete ecliptic lines
  /** marks between signs */
  LONGL = 20;
  /** 5 degree marks */
  MED = 7;
  /** degree ticks */
  SHORT = 5;
  /** 10 degree marks */
  TENL = 10;

  setDegreeInterval(degreeInterval: number): void {
    this.degreeInterval = degreeInterval;

    if (degreeInterval === 0) {
      this.almucanterInterval = 1;
      this.azimuthInterval = 5;
    } else if (degreeInterval === 1) {
      this.almucanterInterval = 2;
      this.azimuthInterval = 5;
    } else if (degreeInterval === 2) {
      this.almucanterInterval = 5;
      this.azimuthInterval = 5;
    } else {
      this.almucanterInterval = 10;
      this.azimuthInterval = 10;
    }
  }

  constructor() {
    // initialize settings
    this.userName = 'Your Name';
    this.location = new Location('Pennsic War', 40, 58, 35, 'N', 80, 8, 9, 'W');
    this.epochYear = new Date().getFullYear();
    this.plateDiameter = 6;
    this.plateGap = 14; //gap on edge of plate
    this.limbWidth = 0.5;
    this.degreeInterval = 2; // 5 Degrees
    this.azimuthInterval = 5;
    this.almucanterInterval = 5;
    this.degreeScaleType = 0;
    this.showAzimuthLines = true;
    this.showTwilightLines = true;
    this.showAllTwilightLines = false;
    this.showHousesofHeavenLines = true;
    this.showUnequalHoursLines = false;
    this.showThrone = true;
    this.shapeOption = 1;
    this.zodiacSymbols = false;
    this.hourMarkings = 0;

    this.showRegistrationMarks = true;
    this.showTimeCorrection = true;
    this.showCotangentScale = true;
    this.concentricCalendar = false;
    this.showLunarMansions = false;
    this.showEquationOfTime = false;
    this.frontPrintOption = 0; // default to printing both
    this.showHorizonPlate = false;

    this.reteType = 0;

    this.topLeft = 1; // Unequal hours
    this.topRight = 1; // Unequal hours
    this.bottomLeft = 1; // 7 Shadow Square
    this.bottomRight = 2; // 12 Shadow Square
    this.printUniversalAstrolabe = false;
    this.printAlidadeSheet = false;
    this.printRuleSheet = false;
    this.counterChanged = true;

    // todo this needs to have the eps code removed
    this.capricornRadius = (72 * this.plateDiameter) / 2.0 - this.plateGap;
    this.equatorRadius = this.capricornRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.cancerRadius = this.equatorRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.materRadius = (72 * this.plateDiameter) / 2.0 + this.limbWidth * 72;
    this.innerLimbRadius = (72 * this.plateDiameter) / 2.0;
    this.universalLimbRadius = (72 * (this.plateDiameter + 0.5)) / 2.0;
  }
}
