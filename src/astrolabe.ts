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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/Astrolabe.java
 */

import { INSCRIPTION_FEATURES, INSCRIPTION_NUMBER_FEATURES, formatDigits } from './inscriptions.ts';
import { Location } from './location.ts';
import { toRadians } from './math/astro-math.ts';

export type FrontPrintOption = (typeof Astrolabe.SHOWOPTIONS)[number][0];
export type ShapeOption = (typeof Astrolabe.SHAPEOPTIONS)[number][0];
export type HourMarkings = (typeof Astrolabe.HOUROPTIONS)[number][0];
export type DegreeScaleType = (typeof Astrolabe.DEGREESCALEOPTIONS)[number][0];
export type LimbNumbering = (typeof Astrolabe.LIMBNUMBERINGOPTIONS)[number][0];
export type DegreeInterval = (typeof Astrolabe.ALTITUDEINTERVALOPTIONS)[number][0];
export type AlmucantarNumbers = (typeof Astrolabe.ALMUCANTARNUMBERSOPTIONS)[number][0];
export type LabelDetail = (typeof Astrolabe.LABELDETAILOPTIONS)[number][0];
export type TopLeft = (typeof Astrolabe.TOPLEFTOPTIONS)[number][0];
export type TopRight = (typeof Astrolabe.TOPRIGHTOPTIONS)[number][0];
export type BottomLeft = (typeof Astrolabe.BOTTOMLEFTOPTIONS)[number][0];
export type BottomRight = (typeof Astrolabe.BOTTOMRIGHTOPTIONS)[number][0];
export type AltitudeNumbering = (typeof Astrolabe.ALTITUDENUMBERINGOPTIONS)[number][0];
export type BackScaleLayout = (typeof Astrolabe.BACKSCALELAYOUTOPTIONS)[number][0];
export type AltitudeQuadrants = (typeof Astrolabe.ALTITUDEQUADRANTSOPTIONS)[number][0];
export type AltitudeNumerals = (typeof Astrolabe.ALTITUDENUMERALSOPTIONS)[number][0];
export type ArabicMonths = (typeof Astrolabe.ARABICMONTHSOPTIONS)[number][0];
export type ReteType = (typeof Astrolabe.RETEOPTIONS)[number][0];
export type InscriptionLanguage = 'english' | 'arabic';

/**
 * This class exists to serve as a holder for settings and common functions
 */
export class Astrolabe {
  static readonly SHOWOPTIONS = [
    ['climate-and-mater', 'front-show-climate-and-mater'],
    ['climate-only', 'front-show-climate-only'],
    ['mater-only', 'front-show-mater-only'],
    ['mater-and-nauticum', 'front-show-mater-and-nauticum'],
  ] as const;
  static readonly SHAPEOPTIONS = [
    ['classic', 'front-limb-shape-classic'],
    ['octagonal', 'front-limb-shape-octagonal'],
  ] as const;
  static readonly HOUROPTIONS = [
    ['none', 'front-hour-scale-none'],
    ['roman', 'front-hour-scale-roman'],
    ['digits', 'front-hour-scale-digits'],
    ['alphabet', 'front-hour-scale-alphabet'],
  ] as const;
  static readonly DEGREESCALEOPTIONS = [
    ['none', 'front-degree-scale-none'],
    ['0-90', 'front-degree-scale-0-90'],
    ['0-360', 'front-degree-scale-0-360'],
    ['abjad', 'front-degree-scale-abjad'],
    ['abjad-without-hundreds', 'front-degree-scale-abjad-without-hundreds'],
    ['abjad-single-letters', 'front-degree-scale-abjad-single-letters'],
  ] as const;
  static readonly LIMBNUMBERINGOPTIONS = [
    [5, 'front-limb-numbering-5'],
    [10, 'front-limb-numbering-10'],
  ] as const;
  static readonly LABELDETAILOPTIONS = [
    ['detailed', 'labels-detailed'],
    ['simple', 'labels-simple'],
  ] as const;
  static readonly ALMUCANTARNUMBERSOPTIONS = [
    ['both-sides', 'front-almucantar-numbers-both-sides'],
    ['meridian', 'front-almucantar-numbers-meridian'],
  ] as const;
  static readonly ALTITUDEINTERVALOPTIONS = [
    [1, 'front-altitude-interval-1'],
    [2, 'front-altitude-interval-2'],
    [5, 'front-altitude-interval-5'],
    [10, 'front-altitude-interval-10'],
  ] as const;
  static readonly TOPLEFTOPTIONS = [
    ['blank', 'back-top-left-blank'],
    ['unequal-hours', 'back-top-left-unequal-hours'],
    ['sine-scale', 'back-top-left-sine-scale'],
    ['both', 'back-top-left-both'],
  ] as const;
  static readonly TOPRIGHTOPTIONS = [
    ['blank', 'back-top-right-blank'],
    ['unequal-hours', 'back-top-right-unequal-hours'],
    ['arcs-of-the-signs-equal', 'back-top-right-arcs-of-the-signs-equal'],
    ['arcs-of-the-signs-projected', 'back-top-right-arcs-of-the-signs-projected'],
  ] as const;
  static readonly BOTTOMLEFTOPTIONS = [
    ['blank', 'back-bottom-left-blank'],
    ['7-shadow-square', 'back-bottom-left-7-shadow-square'],
    ['10-shadow-square', 'back-bottom-left-10-shadow-square'],
    ['12-shadow-square', 'back-bottom-left-12-shadow-square'],
    ['horizontal-shadow-scale', 'back-bottom-left-horizontal-shadow-scale'],
  ] as const;
  static readonly BOTTOMRIGHTOPTIONS = [
    ['blank', 'back-bottom-right-blank'],
    ['7-shadow-square', 'back-bottom-right-7-shadow-square'],
    ['10-shadow-square', 'back-bottom-right-10-shadow-square'],
    ['12-shadow-square', 'back-bottom-right-12-shadow-square'],
    ['horizontal-shadow-scale', 'back-bottom-right-horizontal-shadow-scale'],
  ] as const;
  static readonly BACKSCALELAYOUTOPTIONS = [
    ['cells', 'back-scale-layout-cells'],
    ['ticks', 'back-scale-layout-ticks'],
  ] as const;
  static readonly ALTITUDENUMBERINGOPTIONS = [
    [5, 'back-altitude-numbering-5'],
    [10, 'back-altitude-numbering-10'],
  ] as const;
  static readonly ALTITUDEQUADRANTSOPTIONS = [
    ['upper', 'back-altitude-quadrants-upper'],
    ['all', 'back-altitude-quadrants-all'],
  ] as const;
  static readonly ALTITUDENUMERALSOPTIONS = [
    ['digits', 'back-altitude-numerals-digits'],
    ['abjad', 'back-altitude-numerals-abjad'],
    ['abjad-single-letters', 'back-altitude-numerals-abjad-single-letters'],
  ] as const;
  static readonly ARABICMONTHSOPTIONS = [
    ['syriac', 'back-arabic-months-syriac'],
    ['european', 'back-arabic-months-european'],
  ] as const;
  static readonly RETEOPTIONS = [
    ['classic', 'rete-style-classic'],
    ['classic-with-zodiac', 'rete-style-classic-with-zodiac'],
    ['modern', 'rete-style-modern'],
  ] as const;

  static readonly ROMANHOURS = ['XII', 'XI', 'X', 'IX', 'VIII', 'VII', 'VI', 'V', 'IIII', 'III', 'II', 'I'];
  static readonly S_ROMANHOURS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  static readonly DIGITHOURS = ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1'];
  static readonly S_DIGITHOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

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
  /** The signs in Arabic, without the final hamza of الجوزاء, as on the zodiac rings in the Oxford catalogue. */
  static readonly ARABIC_ZODIAC = [
    'الحمل',
    'الثور',
    'الجوزا',
    'السرطان',
    'الأسد',
    'السنبلة',
    'الميزان',
    'العقرب',
    'القوس',
    'الجدي',
    'الدلو',
    'الحوت',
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
  /**
   * The month names for Arabic inscriptions: the Syriac names, which the calendars of Eastern instruments use, and the
   * names taken from the European languages. Both are spelled as in CLDR, for ar-SY and for ar.
   */
  static readonly ARABIC_MONTHS: Record<ArabicMonths, string[]> = {
    syriac: [
      'كانون الثاني',
      'شباط',
      'آذار',
      'نيسان',
      'أيار',
      'حزيران',
      'تموز',
      'آب',
      'أيلول',
      'تشرين الأول',
      'تشرين الثاني',
      'كانون الأول',
    ],
    european: [
      'يناير',
      'فبراير',
      'مارس',
      'أبريل',
      'مايو',
      'يونيو',
      'يوليو',
      'أغسطس',
      'سبتمبر',
      'أكتوبر',
      'نوفمبر',
      'ديسمبر',
    ],
  };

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
  /**
   * The lunar mansions in Arabic, in al-Bīrūnī's order in al-Tafhīm, §164: with الفرغ المقدم and الفرغ المؤخر for the
   * 26th and 27th, which he also gives, بطن الحوت for the 28th, and العواء without its final hamza.
   */
  static readonly ARABIC_LUNAR_MANSIONS = [
    'الشرطان',
    'البطين',
    'الثريا',
    'الدبران',
    'الهقعة',
    'الهنعة',
    'الذراع',
    'النثرة',
    'الطرف',
    'الجبهة',
    'الزبرة',
    'الصرفة',
    'العوا',
    'السماك',
    'الغفر',
    'الزبانى',
    'الإكليل',
    'القلب',
    'الشولة',
    'النعائم',
    'البلدة',
    'سعد الذابح',
    'سعد بلع',
    'سعد السعود',
    'سعد الأخبية',
    'الفرغ المقدم',
    'الفرغ المؤخر',
    'بطن الحوت',
  ];

  /** name of user */
  userName: string;
  /** location of astrolabe */
  location: Location;
  epochYear: number;
  inscriptionLanguage: InscriptionLanguage = 'english';
  /** Font family for inscriptions in each language. */
  inscriptionFonts: Record<InscriptionLanguage, string> = { english: 'Nimbus Roman', arabic: 'Astrolabe' };
  /** OpenType features enabled for text other than numbers in each inscription language, such as 'ss01'. */
  inscriptionFeatures: Record<InscriptionLanguage, string[]> = {
    english: [],
    arabic: [...INSCRIPTION_FEATURES.Astrolabe],
  };
  /** OpenType features enabled for numbers in each inscription language, such as 'ss02'. */
  inscriptionNumberFeatures: Record<InscriptionLanguage, string[]> = {
    english: [],
    arabic: [...INSCRIPTION_NUMBER_FEATURES.Astrolabe],
  };
  /** Digit style used in inscriptions. */
  inscriptionDigits: 'arabic' | 'european' = 'european';
  scaleDigits(value: number | string): string {
    return formatDigits(value, this.inscriptionDigits);
  }

  /** diameter of the plate in inches */
  plateDiameter: number;
  /** width of limb in inches */
  limbWidth: number;
  /** in degrees */
  degreeInterval: DegreeInterval;
  plateLabels: LabelDetail = 'simple';
  /** Position of altitude numbers relative to the meridian. */
  almucantarNumbers: AlmucantarNumbers = 'meridian';
  /** The altitude, zodiac and calendar scales on the back share a layout. */
  backScaleLayout: BackScaleLayout = 'ticks';
  /** The zodiac and calendar rings need deeper bands for numbered cells. */
  get hasDeepBackRings(): boolean {
    return this.backScaleLayout === 'cells' && this.showZodiacAndCalendar;
  }
  /**
   * The radius of the inner edge of the back's rim, which holds the altitude scale and the zodiac ring. With deep
   * rings, the rim is 41 units deep instead of 30.
   */
  get backRimInnerRadius(): number {
    return this.materRadius - (this.hasDeepBackRings ? 41 : 30);
  }
  /** The depth of the back's calendar ring: 29 units with deep rings instead of 20. */
  get calendarDepth(): number {
    return this.hasDeepBackRings ? 29 : 20;
  }
  /** Outer radius available inside the calendar ring. */
  get backInnerRadius(): number {
    return this.backRimInnerRadius - 17 - this.calendarDepth;
  }
  /** in degrees */
  get azimuthInterval(): number {
    return this.degreeInterval === 10 ? 10 : 5;
  }
  /** in degrees */
  get almucanterInterval(): number {
    return this.degreeInterval;
  }
  /** show/hide Front degree scale */
  degreeScaleType: DegreeScaleType;
  /** Limb numbering interval in degrees. */
  limbNumbering: LimbNumbering = 10;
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
  shapeOption: ShapeOption;
  /** Use zodiac symbols on ecliptic instead of labels */
  zodiacSymbols: boolean;
  /** Limb hour markings: Roman numerals, digits, Latin letters, or none. */
  hourMarkings: HourMarkings;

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

  /** Print time correction on the plate */
  showTimeCorrection: boolean;
  showLongitude: boolean;
  /** Print cotangent scale on back */
  showCotangentScale: boolean;
  shadowSquareNumbers: LabelDetail = 'simple';
  /** use the concentric calendar */
  concentricCalendar: boolean;
  /** Altitude numbering interval in degrees on the back. */
  altitudeNumbering: AltitudeNumbering;
  /** Quadrants with altitude numbers. */
  altitudeQuadrants: AltitudeQuadrants;
  /** Numerals used on the back's altitude scale: digits, full abjad, or single letters. */
  altitudeNumerals: AltitudeNumerals;
  /** Show the zodiac and calendar rings together. */
  showZodiacAndCalendar: boolean;
  /** Gregorian month names for Arabic inscriptions. */
  arabicMonths: ArabicMonths;
  frontPrintOption: FrontPrintOption;
  /** show horizon plate */
  showHorizonPlate: boolean;
  /** show lunar mansions */
  showLunarMansions: boolean;
  /** show Equation of Time scale */
  showEquationOfTime: boolean;

  /** print registation marks for assembly */
  showRegistrationMarks: boolean;

  /** rete type */
  reteType: ReteType;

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
  topLeft: TopLeft;
  topRight: TopRight;
  bottomLeft: BottomLeft;
  bottomRight: BottomRight;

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

  constructor() {
    // initialize settings
    this.userName = 'Your Name';
    this.location = new Location('Cairo, Egypt', 30, 3, 45, 'N', 31, 14, 59, 'E');
    this.epochYear = new Date().getFullYear();
    this.plateDiameter = 6;
    this.plateGap = 14; //gap on edge of plate
    this.limbWidth = 0.5;
    this.degreeInterval = 5; // 5 Degrees
    this.degreeScaleType = 'none';
    this.showAzimuthLines = true;
    this.showTwilightLines = true;
    this.showAllTwilightLines = false;
    this.showHousesofHeavenLines = true;
    this.showUnequalHoursLines = false;
    this.showThrone = true;
    this.shapeOption = 'octagonal';
    this.zodiacSymbols = false;
    this.hourMarkings = 'roman';

    this.showRegistrationMarks = true;
    this.showTimeCorrection = true;
    this.showLongitude = true;
    this.showCotangentScale = true;
    this.concentricCalendar = false;
    this.showLunarMansions = false;
    this.showEquationOfTime = false;
    this.altitudeNumbering = 10;
    this.altitudeQuadrants = 'upper';
    this.altitudeNumerals = 'digits';
    this.showZodiacAndCalendar = true;
    this.arabicMonths = 'syriac';
    this.frontPrintOption = 'climate-and-mater'; // default to printing both
    this.showHorizonPlate = false;

    this.reteType = 'classic';

    this.topLeft = 'unequal-hours'; // Unequal hours
    this.topRight = 'unequal-hours'; // Unequal hours
    this.bottomLeft = '7-shadow-square'; // 7 Shadow Square
    this.bottomRight = '10-shadow-square';
    this.printUniversalAstrolabe = false;
    this.printAlidadeSheet = false;
    this.printRuleSheet = false;
    this.counterChanged = true;

    this.capricornRadius = (72 * this.plateDiameter) / 2.0 - this.plateGap;
    this.equatorRadius = this.capricornRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.cancerRadius = this.equatorRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.materRadius = (72 * this.plateDiameter) / 2.0 + this.limbWidth * 72;
    this.innerLimbRadius = (72 * this.plateDiameter) / 2.0;
    this.universalLimbRadius = (72 * (this.plateDiameter + 0.5)) / 2.0;
  }
}
