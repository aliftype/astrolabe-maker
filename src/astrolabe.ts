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
 * Ported from https://github.com/wymarc/astrolabe-generator/blob/c351afa/src/main/java/com/wymarc/astrolabe/Astrolabe.java
 */

import { type AbjadForm, type AbjadVariant, abjad, abjadOnScale } from './abjad.ts';
import type { FontFaceInit } from './graphics/font.ts';
import { MM, PAPER_SIZES, paperDimensions } from './graphics/graphics-context.ts';
import type { InscriptionMessages } from './inscription-messages.ts';
import { DEFAULT_INSCRIPTION_FONTS, defaultSignatureTemplate, formatDigits, inscriptionText } from './inscriptions.ts';
import { Location } from './location.ts';
import { toRadians } from './math/astro-math.ts';

export type ShapeOption = (typeof Astrolabe.SHAPEOPTIONS)[number][0];
export type HourMarkings = (typeof Astrolabe.HOUROPTIONS)[number][0];
export type DegreeScaleType = (typeof Astrolabe.DEGREESCALEOPTIONS)[number][0];
export type LimbNumbering = (typeof Astrolabe.LIMBNUMBERINGOPTIONS)[number][0];
export type WombOption = (typeof Astrolabe.WOMBOPTIONS)[number][0];
export type DegreeInterval = (typeof Astrolabe.ALTITUDEINTERVALOPTIONS)[number][0];
export type AlmucantarNumbers = (typeof Astrolabe.ALMUCANTARNUMBERSOPTIONS)[number][0];
export type HorizonPlateStyle = (typeof Astrolabe.HORIZONPLATESTYLEOPTIONS)[number][0];
export type LabelDetail = (typeof Astrolabe.LABELDETAILOPTIONS)[number][0];
export type PlateMode = (typeof Astrolabe.PLATEMODEOPTIONS)[number][0];
export type PlateSetBy = (typeof Astrolabe.PLATESETBYOPTIONS)[number][0];
export type PaperSize = (typeof Astrolabe.PAPERSIZEOPTIONS)[number][0];
export type TopLeft = (typeof Astrolabe.TOPLEFTOPTIONS)[number][0];
export type TopRight = (typeof Astrolabe.TOPRIGHTOPTIONS)[number][0];
export type BottomLeft = (typeof Astrolabe.BOTTOMLEFTOPTIONS)[number][0];
export type BottomRight = (typeof Astrolabe.BOTTOMRIGHTOPTIONS)[number][0];
export type AltitudeNumbering = (typeof Astrolabe.ALTITUDENUMBERINGOPTIONS)[number][0];
export type BackScaleLayout = (typeof Astrolabe.BACKSCALELAYOUTOPTIONS)[number][0];
export type CotangentScaleLayout = (typeof Astrolabe.COTANGENTSCALELAYOUTOPTIONS)[number][0];
export type UnequalHourNumbers = (typeof Astrolabe.UNEQUALHOURNUMBERSOPTIONS)[number][0];
export type AltitudeQuadrants = (typeof Astrolabe.ALTITUDEQUADRANTSOPTIONS)[number][0];
export type HorizontalShadowUnit = (typeof Astrolabe.HORIZONTALSHADOWUNITOPTIONS)[number][0];
export type ScaleNumerals = (typeof Astrolabe.SCALENUMERALSOPTIONS)[number][0];
export type TextNumerals = (typeof Astrolabe.TEXTNUMERALSOPTIONS)[number][0];
export type ArabicMonths = (typeof Astrolabe.ARABICMONTHSOPTIONS)[number][0];
export type ReteType = (typeof Astrolabe.RETEOPTIONS)[number][0];
export type EclipticDivision = (typeof Astrolabe.ECLIPTICDIVISIONOPTIONS)[number][0];
export type Calendar = (typeof Astrolabe.CALENDAROPTIONS)[number][0];
export type InscriptionLanguage = 'en' | 'ar';

/** The ring surrounds the plate and the limb surrounds the rete. Each pair forms one layer. */
export const MATERIAL_LAYERS = ['alidade', 'mater', 'plate', 'rete', 'rule', 'washer', 'wedge'] as const;
export type MaterialLayer = (typeof MATERIAL_LAYERS)[number];
export type LayerThicknesses = Partial<Record<MaterialLayer, number>>;

const DEFAULT_CLEARANCE = 0.5;

/** Cairo, Egypt. */
export const DEFAULT_LOCATION = '300345N 0311459E';

/**
 * Rete paths in points from the centre, with y increasing downwards. Index star name paths by catalogue key or
 * English name.
 */
export interface ReteDrawing {
  outline: string;
  shapes: string[];
  engravedAreas: string;
  engravedLines: string[];
  nameLines: Map<string, string>;
}

/** Part outline and engravings as SVG paths, in points from the mater's centre with y increasing downwards. */
export interface PartDrawing {
  outline: string;
  engravedAreas: string;
  engravedLines: string[];
  /** Furthest reach of the outline from the pivot on each axis, in drawing points. */
  extent?: { x: number; y: number };
}

/** Abjad form for each scale numbering style. */
const ABJAD_FORMS: Partial<Record<ScaleNumerals, AbjadForm>> = {
  abjad: 'full',
  'abjad-single-letters': 'single-letters',
};

/** Calendar date with a localised month name. */
export interface CalendarDate {
  year: number;
  month: string;
  day: number;
}

/** Use the Unicode calendar ID and the requested locale for the month name. */
function dateIn(calendar: Calendar, date: Date, locale: string): CalendarDate {
  const parts = new Intl.DateTimeFormat(`${locale}-u-ca-${calendar}-nu-latn`, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return { year: Number(part('year')), month: part('month'), day: Number(part('day')) };
}

/**
 * This class exists to serve as a holder for settings and common functions
 */
export class Astrolabe {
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
  ] as const;
  static readonly LIMBNUMBERINGOPTIONS = [
    [5, 'front-limb-numbering-5'],
    [10, 'front-limb-numbering-10'],
  ] as const;
  static readonly WOMBOPTIONS = [
    ['blank', 'front-womb-blank'],
    ['nauticum', 'front-womb-nauticum'],
    ['horizon-plate', 'front-womb-horizon-plate'],
    ['plate', 'front-womb-plate'],
  ] as const;
  static readonly HORIZONPLATESTYLEOPTIONS = [
    ['half', 'plates-horizon-style-half'],
    ['full', 'plates-horizon-style-full'],
  ] as const;
  static readonly LABELDETAILOPTIONS = [
    ['detailed', 'labels-detailed'],
    ['simple', 'labels-simple'],
  ] as const;
  static readonly ALMUCANTARNUMBERSOPTIONS = [
    ['both-sides', 'plates-almucantar-numbers-both-sides'],
    ['meridian', 'plates-almucantar-numbers-meridian'],
  ] as const;
  static readonly ALTITUDEINTERVALOPTIONS = [
    [1, 'plates-altitude-interval-1'],
    [2, 'plates-altitude-interval-2'],
    [3, 'plates-altitude-interval-3'],
    [5, 'plates-altitude-interval-5'],
    [6, 'plates-altitude-interval-6'],
    [10, 'plates-altitude-interval-10'],
  ] as const;
  static readonly PLATEMODEOPTIONS = [
    ['one', 'plates-mode-one'],
    ['set', 'plates-mode-set'],
  ] as const;
  static readonly PLATESETBYOPTIONS = [
    ['latitudes', 'plates-set-by-latitudes'],
    ['places', 'plates-set-by-places'],
  ] as const;
  static readonly PAPERSIZEOPTIONS = [
    ['a4', 'pages-paper-size-a4'],
    ['letter', 'pages-paper-size-letter'],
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
  static readonly UNEQUALHOURNUMBERSOPTIONS = [
    ['quadrants', 'back-unequal-hour-numbers-quadrants'],
    ['lines', 'back-unequal-hour-numbers-lines'],
  ] as const;
  static readonly COTANGENTSCALELAYOUTOPTIONS = [
    ['cells', 'back-cotangent-layout-cells'],
    ['ticks', 'back-cotangent-layout-ticks'],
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
  static readonly HORIZONTALSHADOWUNITOPTIONS = [
    ['gnomon', 'back-horizontal-shadow-unit-gnomon'],
    ['sixth', 'back-horizontal-shadow-unit-sixth'],
  ] as const;
  static readonly SCALENUMERALSOPTIONS = [
    ['arabic', 'inscriptions-scale-numerals-arabic'],
    ['european', 'inscriptions-scale-numerals-european'],
    ['abjad', 'inscriptions-scale-numerals-abjad'],
    ['abjad-single-letters', 'inscriptions-scale-numerals-abjad-single-letters'],
  ] as const;
  static readonly TEXTNUMERALSOPTIONS = [
    ['arabic', 'inscriptions-text-numerals-arabic'],
    ['european', 'inscriptions-text-numerals-european'],
    ['abjad', 'inscriptions-text-numerals-abjad'],
  ] as const;
  static readonly ABJADVARIANTOPTIONS = [
    ['mashriqi', 'inscriptions-abjad-variant-mashriqi'],
    ['maghribi', 'inscriptions-abjad-variant-maghribi'],
  ] as const;
  static readonly ARABICMONTHSOPTIONS = [
    ['syriac', 'back-arabic-months-syriac'],
    ['european', 'back-arabic-months-european'],
  ] as const;
  static readonly RETEOPTIONS = [
    ['traditional-simple', 'rete-style-traditional-simple'],
    ['traditional-ornate', 'rete-style-traditional-ornate'],
    ['modern', 'rete-style-modern'],
  ] as const;
  static readonly ECLIPTICDIVISIONOPTIONS = [
    [3, 'rete-ecliptic-scale-3'],
    [1, 'rete-ecliptic-scale-1'],
  ] as const;
  /** Unicode calendar IDs. Use Umm al-Qurā for Hijri dates. */
  static readonly CALENDAROPTIONS = [
    ['gregory', 'signature-calendar-gregorian'],
    ['islamic-umalqura', 'signature-calendar-hijri'],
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

  /** Zodiac keys in order from Aries. */
  static readonly SIGNS: readonly InscriptionMessages['signs'][] = [
    'aries',
    'taurus',
    'gemini',
    'cancer',
    'leo',
    'virgo',
    'libra',
    'scorpio',
    'sagittarius',
    'capricorn',
    'aquarius',
    'pisces',
  ];

  /** Month keys in order from January. */
  static readonly MONTHS: readonly InscriptionMessages['months'][] = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ];

  static readonly MONTHSDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /** Lunar mansion keys in catalogue order. */
  static readonly LUNAR_MANSIONS: readonly InscriptionMessages['lunar-mansions'][] = [
    'sharatan',
    'butayn',
    'thurayya',
    'dabaran',
    'haqa',
    'hana',
    'dhira',
    'nathra',
    'tarf',
    'jabha',
    'zubra',
    'sarfa',
    'awwa',
    'simak',
    'ghafr',
    'zubana',
    'iklil',
    'qalb',
    'shawla',
    'naaim',
    'balda',
    'sad-dhabih',
    'sad-bula',
    'sad-suud',
    'sad-akhbiya',
    'fargh-muqaddam',
    'fargh-muakhkhar',
    'batn-hut',
  ];

  /** name of user */
  userName: string;
  /** location of astrolabe */
  location: Location;
  epochYear: number;
  calendar: Calendar = 'gregory';
  /** Days to add to the Umm al-Qurā date when local Hijri months begin on different days. */
  hijriAdjustment = 0;
  /**
   * Use today's date with the local Hijri adjustment. For Gregorian dates in Arabic, match the month names on the
   * calendar ring.
   */
  get signatureDate(): CalendarDate {
    const adjustment = this.calendar === 'gregory' ? 0 : this.hijriAdjustment;
    const locale =
      this.inscriptionLanguage === 'ar' && this.arabicMonths === 'syriac' ? 'ar-SY' : this.inscriptionLanguage;
    return dateIn(this.calendar, new Date(Date.now() + adjustment * 24 * 60 * 60 * 1000), locale);
  }
  /** Each signature template accepts name and date placeholders in either inscription language. */
  signatureTemplates: Record<InscriptionLanguage, string> = {
    en: defaultSignatureTemplate('en'),
    ar: defaultSignatureTemplate('ar'),
  };
  /** Stretch each line of Arabic text to the available width. */
  hasStretchedSignature = false;
  /** Signature font size as a percentage of the default font size. */
  signatureFontSize = 100;
  #signatureOffset?: number;
  /** Keep the baseline 11 drawing units inside the shadow squares’ outer corners. */
  get defaultSignatureOffset(): number {
    const diameter = 2 * (this.shadowSquareRadius - 11);
    return (11 / diameter) * 100;
  }
  /** Inward offset as a percentage of the diameter of the last line’s baseline circle. */
  get signatureOffset(): number {
    return this.#signatureOffset ?? this.defaultSignatureOffset;
  }
  set signatureOffset(value: number) {
    this.#signatureOffset = value === this.defaultSignatureOffset ? undefined : value;
  }
  inscriptionLanguage: InscriptionLanguage = 'en';
  /** Use the Arabic layout for any language written in Arabic script. */
  get hasArabicScript(): boolean {
    return new Intl.Locale(this.inscriptionLanguage).maximize().script === 'Arab';
  }
  /** Font lists by language, in the format of DEFAULT_INSCRIPTION_FONTS. */
  inscriptionFonts: Record<InscriptionLanguage, FontFaceInit[]> = structuredClone(DEFAULT_INSCRIPTION_FONTS);
  /** Use single-line variants where available. */
  hasSingleLineFonts = false;
  /** Scale labels can use digits, full abjad or single letters. */
  scaleNumerals: ScaleNumerals = 'european';
  /** Numeral style used in the plate inscription. */
  textNumerals: TextNumerals = 'european';
  /** Numeral style used in the signature. */
  signatureNumerals: TextNumerals = 'european';
  /** Mashriqi or Maghribi letter values. */
  abjadVariant: AbjadVariant = 'mashriqi';

  get hasAbjadScales(): boolean {
    return this.scaleNumerals in ABJAD_FORMS;
  }
  /** Localised zodiac names starting with Aries. */
  get signNames(): string[] {
    return Astrolabe.SIGNS.map((sign) => inscriptionText(this.inscriptionLanguage, 'signs', sign));
  }
  /** Localised month names starting with January. */
  get monthNames(): string[] {
    return Astrolabe.MONTHS.map((month) =>
      inscriptionText(this.inscriptionLanguage, 'months', month, { names: this.arabicMonths }),
    );
  }
  /** Localised lunar mansion names in order. */
  get lunarMansionNames(): string[] {
    return Astrolabe.LUNAR_MANSIONS.map((mansion) =>
      inscriptionText(this.inscriptionLanguage, 'lunar-mansions', mansion),
    );
  }
  /** Some scales always use decimal digits, even when the others use abjad. */
  scaleDigits(value: number | string): string {
    return formatDigits(value, this.scaleNumerals);
  }
  /** Write a scale label in the selected numeral style. */
  scaleNumber(n: number): string {
    const form = ABJAD_FORMS[this.scaleNumerals];
    return form ? abjadOnScale(n, form, this.abjadVariant) : this.scaleDigits(n);
  }
  /** The plate of horizons uses full abjad even when other scales use single letters, as on Oxford 37148. */
  scaleNumberInFull(n: number): string {
    return this.hasAbjadScales ? abjad(n, this.abjadVariant) : this.scaleDigits(n);
  }
  /** Abjad inscriptions omit zero. */
  textNumber(n: number, numerals = this.textNumerals): string {
    if (numerals !== 'abjad') return formatDigits(n, numerals);
    return n === 0 ? '' : abjad(n, this.abjadVariant);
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
  /** Inner radius of the rim on the back. Allow 43 units for deep bands and 30 otherwise. */
  get backRimInnerRadius(): number {
    return this.materRadius - (this.hasDeepBackRings ? 43 : 30);
  }
  /** Allow 31 units for a deep calendar ring and 20 otherwise. */
  get calendarDepth(): number {
    return this.hasDeepBackRings ? 31 : 20;
  }
  /** Outer radius available inside the calendar ring. */
  get backInnerRadius(): number {
    return this.backRimInnerRadius - 17 - this.calendarDepth;
  }
  /** Radius of the circle through the outer corners of the shadow squares. */
  get shadowSquareRadius(): number {
    return this.backInnerRadius - (this.showCotangentScale ? 13 : 0);
  }
  /** Use 10° for 6° or 10° almucantars and 5° for closer intervals. */
  get azimuthInterval(): number {
    return this.degreeInterval === 10 || this.degreeInterval === 6 ? 10 : 5;
  }
  /** in degrees */
  get almucanterInterval(): number {
    return this.degreeInterval;
  }
  /**
   * Leave the area inside the 80° almucantar clear. At 3° or 6° intervals, use 84° because there is no line at 80°.
   */
  get zenithCircleAltitude(): number {
    return this.degreeInterval % 3 === 0 ? 84 : 80;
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
  /** Parsed throne drawing. Save only the filename in settings. */
  throneDrawing?: PartDrawing;
  /** An empty filename means the throne follows the limb shape. */
  throneDrawingName = '';
  /** Use the custom throne when available. Otherwise follow the limb. */
  get throneForm(): ShapeOption | 'custom' {
    return this.throneDrawing ? 'custom' : this.shapeOption;
  }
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
  showCity: boolean;
  showLongitude: boolean;
  /** Print cotangent scale on back */
  showCotangentScale: boolean;
  cotangentScaleLayout: CotangentScaleLayout = 'ticks';
  unequalHourNumbers: UnequalHourNumbers = 'lines';
  shadowSquareNumbers: LabelDetail = 'simple';
  /** use the concentric calendar */
  concentricCalendar: boolean;
  /** Altitude numbering interval in degrees on the back. */
  altitudeNumbering: AltitudeNumbering;
  /** Quadrants with altitude numbers. */
  altitudeQuadrants: AltitudeQuadrants;
  /** Measure horizontal shadows in gnomon lengths or sixths, following al-Khwārizmī. */
  horizontalShadowUnit: HorizontalShadowUnit;
  /** Show the zodiac and calendar rings together. */
  showZodiacAndCalendar: boolean;
  /** Gregorian month names for Arabic inscriptions. */
  arabicMonths: ArabicMonths;
  /** What to engrave on the front of the mater. */
  womb: WombOption;
  /** show horizon plate */
  showHorizonPlate: boolean;
  /** Applies to the separate plate and to the horizons drawn inside the mater. */
  horizonPlateStyle: HorizonPlateStyle = 'full';
  /** Draw one plate for the main location or a set of plates. */
  plateMode: PlateMode;
  get hasSinglePlate(): boolean {
    return this.plateMode === 'one' && !this.showHorizonPlate;
  }
  get hasSeparatePlate(): boolean {
    return this.womb !== 'plate' || !this.hasSinglePlate;
  }
  get hasSeparateLimb(): boolean {
    return this.hasSeparatePlate || this.reteForm !== 'modern';
  }
  /** Whether the plate set covers a latitude range or a list of places. */
  plateSetBy: PlateSetBy;
  /** Additional places in the plate set, after the main location. */
  platePlaces: Location[];
  /** First latitude in whole degrees. */
  plateLatitudeFrom: number;
  /** Last latitude in whole degrees. */
  plateLatitudeTo: number;
  /** Interval in degrees between successive plate latitudes. */
  plateLatitudeStep: number;
  /** show lunar mansions */
  showLunarMansions: boolean;
  /** show Equation of Time scale */
  showEquationOfTime: boolean;

  /** Print registration marks for assembly. */
  showRegistrationMarks: boolean;
  private diameter = 180;
  /** Diameter in millimetres without the throne, measured across opposite sides of an octagonal mater. */
  get materDiameter(): number {
    return this.diameter;
  }
  set materDiameter(value: number) {
    if (Number.isFinite(value) && value > 0) this.diameter = value;
  }
  /** Diameter of the original artwork in millimetres. */
  private get designDiameter(): number {
    return Number(((2 * this.materRadius) / MM).toFixed(9));
  }
  /** Scale the artwork together, leaving the clearance and hardware in millimetres. */
  get drawingScale(): number {
    return this.materDiameter / this.designDiameter;
  }
  /** Pin diameter in millimetres, e.g. for an ISO 2341 clevis pin. */
  pinDiameter: number;
  /** Pin hole radius in points. Add clearance to the diameter before halving it. */
  get pinHoleRadius(): number {
    return ((this.pinDiameter + this.clearance) / 2) * MM;
  }
  /** Default sheet thickness and any exceptions, in millimetres. */
  materialThickness: number;
  layerThicknesses: LayerThicknesses = {};
  /** The thickness of the sheet used for a layer, in points. */
  thicknessOf(layer?: MaterialLayer): number {
    return ((layer && this.layerThicknesses[layer]) ?? this.materialThickness) * MM;
  }
  /** The rete and limb sit directly on the mater when it carries the plate engraving. */
  get reteBase(): number {
    return this.thicknessOf('mater') + (this.hasSeparatePlate ? this.thicknessOf('plate') : 0);
  }
  /** Distance from the back of the mater to the face of the rete and limb, in points. */
  get frontDepth(): number {
    return this.reteBase + this.thicknessOf('rete');
  }
  /** Extra width in millimetres for the womb, pin holes, tab slots and wedge slot. */
  clearance: number;
  /** The clearance, in points. */
  get clearancePoints(): number {
    return this.clearance * MM;
  }
  /** Sheet width in millimetres for combined laser exports. */
  sheetWidth: number;
  /** Right sight hole diameter in millimetres. */
  rightSightHoleDiameter: number;
  /** Link the left sight hole diameter to the right. */
  hasSameSightHoles: boolean;
  #leftSightHoleDiameter = 2;
  /** Left sight hole diameter in millimetres. Use the right diameter while linked. */
  get leftSightHoleDiameter(): number {
    return this.hasSameSightHoles ? this.rightSightHoleDiameter : this.#leftSightHoleDiameter;
  }
  set leftSightHoleDiameter(diameter: number) {
    this.#leftSightHoleDiameter = diameter;
  }
  /** Centre each drawing on the chosen paper size. */
  paperSize: PaperSize;
  /** The assembled model uses the drawing's original pivot, independent of the printed page. */
  fitPaper = true;
  get pageScale(): number {
    if (!this.fitPaper) return 1;
    const { width, height } = PAPER_SIZES[this.paperSize];
    // Keep the pivot centred, leaving 5 mm on each side. A custom throne can rise above the template.
    const throne = this.showThrone ? this.throneDrawing?.extent : undefined;
    const radius = this.materRadius;
    const halfWidth = Math.max(
      radius,
      throne?.x ?? 0,
      this.ruleDrawing?.extent?.x ?? 0,
      this.alidadeDrawing?.extent?.x ?? 0,
    );
    const halfHeight = this.showThrone ? Math.max(radius + 100, throne?.y ?? 0) : radius;
    const span = (radius: number) => 2 * radius * this.drawingScale + 10 * MM;
    return Math.max(1, span(halfWidth) / width, span(halfHeight) / height);
  }
  get paper() {
    return paperDimensions(this.paperSize, this.pageScale);
  }
  /** Fill the metal areas with brass. */
  fillsShapes: boolean;
  showIn3D: boolean;
  /** Separate the layers along the pivot in 3D. */
  showExploded: boolean;

  /** rete type */
  reteType: ReteType;
  /** The smallest division of the rete's ecliptic scale, in degrees. */
  eclipticDivision: EclipticDivision = 1;
  /** Parsed rete drawing. Save only the filename in settings. */
  reteDrawing?: ReteDrawing;
  /** An empty filename selects a built-in rete. */
  reteDrawingName = '';
  /** Use the custom rete when available. Otherwise use the selected style. */
  get reteForm(): ReteType | 'custom' {
    return this.reteDrawing ? 'custom' : this.reteType;
  }
  /** Use symbols for the zodiac signs on the rete. */
  hasSignSymbols: boolean;
  /** Curve star names on the modern rete. Stretch Arabic names to 1.5 times the width of the widest name. */
  hasCurvedStarNames: boolean;
  /** Include a rule above the rete. */
  hasRule: boolean;
  /** A single rule reaches from the centre to the limb. A double rule spans the face. */
  hasSingleRule: boolean;
  /** Parsed rule drawing. Save only the filename in settings. */
  ruleDrawing?: PartDrawing;
  /** An empty filename selects the built-in rule. */
  ruleDrawingName = '';

  /** radius of the tropic of capricorn in points */
  capricornRadius: number;
  /** radius of the equator in points */
  equatorRadius: number;
  /** radius of the tropic of cancer in points */
  cancerRadius: number;
  /** Plate and rete radius in points. */
  get plateRadius(): number {
    return (72 * this.plateDiameter) / 2;
  }
  /** Inner radius of the limb and ring, including clearance for the plate and rete. */
  get innerLimbRadius(): number {
    return this.plateRadius + this.clearancePoints / (2 * this.drawingScale);
  }
  /** The artwork includes the original 0.5 mm clearance. Adjust the opening without moving the outer edge. */
  get materRadius(): number {
    return this.plateRadius + (DEFAULT_CLEARANCE * MM) / 2 + this.limbWidth * 72;
  }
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
  /** print alidadeSheet and ruleSheet counterchanged */
  counterChanged: boolean;
  /** Parsed alidade drawing. Save only the filename in settings. */
  alidadeDrawing?: PartDrawing;
  /** An empty filename selects the built-in alidade. */
  alidadeDrawingName = '';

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
    this.location = Location.at(DEFAULT_LOCATION, 'Cairo, Egypt');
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
    this.pinDiameter = 6;
    this.materialThickness = 1.5;
    this.clearance = DEFAULT_CLEARANCE;
    this.sheetWidth = 600;
    // King records a 2 mm hole on a Spanish alidade (In Synchrony with the Heavens, vol. 2, p. 858). The treatises
    // describe the holes as narrow («ضيقة») or small («صغير») without giving a size.
    this.rightSightHoleDiameter = 2;
    this.hasSameSightHoles = true;
    this.paperSize = 'a4';
    this.fillsShapes = true;
    this.showIn3D = false;
    this.showExploded = false;
    this.showTimeCorrection = true;
    this.showCity = true;
    this.showLongitude = true;
    this.showCotangentScale = true;
    this.concentricCalendar = false;
    this.showLunarMansions = false;
    this.showEquationOfTime = false;
    this.altitudeNumbering = 10;
    this.altitudeQuadrants = 'upper';
    this.horizontalShadowUnit = 'gnomon';
    this.showZodiacAndCalendar = true;
    this.arabicMonths = 'syriac';
    this.womb = 'blank';
    this.showHorizonPlate = false;
    this.plateMode = 'one';
    this.plateSetBy = 'latitudes';
    this.platePlaces = [];
    this.plateLatitudeFrom = 21;
    this.plateLatitudeTo = 36;
    this.plateLatitudeStep = 3;

    this.reteType = 'traditional-simple';
    this.hasSignSymbols = false;
    this.hasCurvedStarNames = false;
    this.hasRule = true;
    this.hasSingleRule = false;

    this.topLeft = 'unequal-hours'; // Unequal hours
    this.topRight = 'unequal-hours'; // Unequal hours
    this.bottomLeft = '7-shadow-square'; // 7 Shadow Square
    this.bottomRight = '10-shadow-square';
    this.printUniversalAstrolabe = false;
    this.counterChanged = true;

    this.capricornRadius = (72 * this.plateDiameter) / 2.0 - this.plateGap;
    this.equatorRadius = this.capricornRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.cancerRadius = this.equatorRadius * Math.tan(toRadians((90 - 23.44) / 2.0));
    this.universalLimbRadius = (72 * (this.plateDiameter + 0.5)) / 2.0;
  }

  /** Returns a shallow copy with the given settings changed. */
  withSettings(settings: Partial<Astrolabe>): Astrolabe {
    const copy = Object.assign(new Astrolabe(), this);
    copy.layerThicknesses = { ...this.layerThicknesses };
    copy.#signatureOffset = this.#signatureOffset;
    // Preserve the stored left size while the holes are linked.
    copy.#leftSightHoleDiameter = this.#leftSightHoleDiameter;
    return Object.assign(copy, settings);
  }
}
