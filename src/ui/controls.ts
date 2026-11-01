import type { AbjadVariant } from '../abjad.ts';
import {
  type AlmucantarNumbers,
  type AltitudeNumbering,
  type AltitudeQuadrants,
  type ArabicMonths,
  Astrolabe,
  type BackScaleLayout,
  type BottomLeft,
  type BottomRight,
  type Calendar,
  type CotangentScaleLayout,
  type DegreeInterval,
  type DegreeScaleType,
  type EclipticDivision,
  type HorizontalShadowUnit,
  type HorizonPlateStyle,
  type HourMarkings,
  type LabelDetail,
  type LimbNumbering,
  type PaperSize,
  type PlateMode,
  type PlateSetBy,
  type ReteType,
  type ScaleNumerals,
  type ShapeOption,
  type TextNumerals,
  type TopLeft,
  type TopRight,
  type UnequalHourNumbers,
  type WombOption,
} from '../astrolabe.ts';
import type { MessageId } from './messages.ts';

/** Message IDs for the label and tooltip. The tooltip message sets only the title attribute. */
interface Common {
  label: MessageId;
  title: MessageId;
  enabled?: (a: Astrolabe) => boolean;
  disabledTitle?: MessageId;
}

export interface SelectControl extends Common {
  kind: 'select';
  /** Option values and message IDs for their labels. */
  options: readonly (readonly [value: string | number, label: MessageId])[];
  get: (a: Astrolabe) => string | number;
  // Use a method so each control's setter can accept its own option type.
  set(a: Astrolabe, value: string | number): void;
}

export interface CheckboxControl extends Common {
  kind: 'checkbox';
  get: (a: Astrolabe) => boolean;
  set: (a: Astrolabe, checked: boolean) => void;
}

/** Integer input with inclusive bounds. */
export interface NumberControl extends Common {
  kind: 'number';
  min: number;
  max: number;
  get: (a: Astrolabe) => number;
  set: (a: Astrolabe, value: number) => void;
}

export type InputControl = SelectControl | CheckboxControl | NumberControl;

/** The main location comes first. Enable this control to add or edit other locations in the plate set. */
export interface PlacesControl {
  kind: 'places';
  enabled: (a: Astrolabe) => boolean;
}

/** Controls that share a row. */
export interface RowControl {
  kind: 'row';
  controls: InputControl[];
}

export type Control =
  InputControl | PlacesControl | RowControl | { kind: 'caption'; label: MessageId } | { kind: 'separator' };

export const SIGNATURE_CONTROLS: InputControl[] = [
  {
    kind: 'checkbox',
    label: 'signature-stretch',
    title: 'signature-stretch-tooltip',
    enabled: (a) => a.inscriptionLanguage === 'arabic',
    get: (a) => a.hasStretchedSignature,
    set: (a, v) => (a.hasStretchedSignature = v),
  },
  {
    kind: 'select',
    label: 'signature-calendar',
    title: 'signature-calendar-tooltip',
    options: Astrolabe.CALENDAROPTIONS,
    get: (a) => a.calendar,
    set: (a, value: Calendar) => (a.calendar = value),
  },
];

/** Numeral styles for scales and inscriptions. */
export const NUMERALS_CONTROLS: SelectControl[] = [
  {
    kind: 'select',
    label: 'inscriptions-scale-numerals',
    title: 'inscriptions-scale-numerals-tooltip',
    options: Astrolabe.SCALENUMERALSOPTIONS,
    get: (a) => a.scaleNumerals,
    set: (a, value: ScaleNumerals) => (a.scaleNumerals = value),
  },
  {
    kind: 'select',
    label: 'inscriptions-text-numerals',
    title: 'inscriptions-text-numerals-tooltip',
    options: Astrolabe.TEXTNUMERALSOPTIONS,
    get: (a) => a.textNumerals,
    set: (a, value: TextNumerals) => (a.textNumerals = value),
  },
  {
    kind: 'select',
    label: 'inscriptions-abjad-variant',
    title: 'inscriptions-abjad-variant-tooltip',
    options: Astrolabe.ABJADVARIANTOPTIONS,
    enabled: (a) => a.hasAbjadScales || a.textNumerals === 'abjad',
    get: (a) => a.abjadVariant,
    set: (a, value: AbjadVariant) => (a.abjadVariant = value),
  },
];

/** Settings shared by all pages. */
export const PAGES_CONTROLS: InputControl[] = [
  {
    kind: 'select',
    label: 'pages-paper-size',
    title: 'pages-paper-size-tooltip',
    options: Astrolabe.PAPERSIZEOPTIONS,
    get: (a) => a.paperSize,
    set: (a, value: PaperSize) => (a.paperSize = value),
  },
  {
    kind: 'checkbox',
    label: 'pages-throne',
    title: 'pages-throne-tooltip',
    get: (a) => a.showThrone,
    set: (a, v) => (a.showThrone = v),
  },
  {
    kind: 'checkbox',
    label: 'pages-registration-marks',
    title: 'pages-registration-marks-tooltip',
    get: (a) => a.showRegistrationMarks,
    set: (a, v) => (a.showRegistrationMarks = v),
  },
  {
    kind: 'checkbox',
    label: 'pages-fill-shapes',
    title: 'pages-fill-shapes-tooltip',
    get: (a) => a.fillsShapes,
    set: (a, v) => (a.fillsShapes = v),
  },
];

export const ASTROLABE_CONTROLS: Control[] = [
  {
    kind: 'checkbox',
    label: 'astrolabe-3d',
    title: 'astrolabe-3d-tooltip',
    get: (a) => a.showIn3D,
    set: (a, v) => (a.showIn3D = v),
  },
  {
    kind: 'checkbox',
    label: 'astrolabe-exploded',
    title: 'astrolabe-exploded-tooltip',
    enabled: (a) => a.showIn3D,
    get: (a) => a.showExploded,
    set: (a, v) => (a.showExploded = v),
  },
];

export const FRONT_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'front-limb-shape',
    title: 'front-limb-shape-tooltip',
    options: Astrolabe.SHAPEOPTIONS,
    get: (a) => a.shapeOption,
    set: (a, value: ShapeOption) => (a.shapeOption = value),
  },
  {
    kind: 'select',
    label: 'front-hour-scale',
    title: 'front-hour-scale-tooltip',
    options: Astrolabe.HOUROPTIONS,
    get: (a) => a.hourMarkings,
    set: (a, value: HourMarkings) => (a.hourMarkings = value),
  },
  {
    kind: 'select',
    label: 'front-degree-scale',
    title: 'front-degree-scale-tooltip',
    options: Astrolabe.DEGREESCALEOPTIONS,
    get: (a) => a.degreeScaleType,
    set: (a, value: DegreeScaleType) => (a.degreeScaleType = value),
  },
  {
    kind: 'select',
    label: 'front-limb-numbering',
    title: 'front-limb-numbering-tooltip',
    options: Astrolabe.LIMBNUMBERINGOPTIONS,
    get: (a) => a.limbNumbering,
    set: (a, value: LimbNumbering) => (a.limbNumbering = value),
    enabled: (a) => a.degreeScaleType !== 'none',
  },
  {
    kind: 'select',
    label: 'front-womb',
    title: 'front-womb-tooltip',
    options: Astrolabe.WOMBOPTIONS,
    get: (a) => a.womb,
    set: (a, value: WombOption) => (a.womb = value),
  },
];

const hasPlateSet = (a: Astrolabe) => a.plateMode === 'set';
const hasPlateRange = (a: Astrolabe) => hasPlateSet(a) && a.plateSetBy === 'latitudes';

export const PLATES_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'plates-mode',
    title: 'plates-mode-tooltip',
    options: Astrolabe.PLATEMODEOPTIONS,
    get: (a) => a.plateMode,
    set: (a, value: PlateMode) => (a.plateMode = value),
  },
  {
    kind: 'select',
    label: 'plates-set-by',
    title: 'plates-set-by-tooltip',
    options: Astrolabe.PLATESETBYOPTIONS,
    get: (a) => a.plateSetBy,
    set: (a, value: PlateSetBy) => (a.plateSetBy = value),
    enabled: hasPlateSet,
  },
  { kind: 'places', enabled: (a) => hasPlateSet(a) && a.plateSetBy === 'places' },
  {
    kind: 'row',
    controls: [
      {
        kind: 'number',
        label: 'plates-latitude-from',
        title: 'plates-latitude-from-tooltip',
        min: 0,
        max: 90,
        get: (a) => a.plateLatitudeFrom,
        set: (a, value) => (a.plateLatitudeFrom = value),
        enabled: hasPlateRange,
      },
      {
        kind: 'number',
        label: 'plates-latitude-to',
        title: 'plates-latitude-to-tooltip',
        min: 0,
        max: 90,
        get: (a) => a.plateLatitudeTo,
        set: (a, value) => (a.plateLatitudeTo = value),
        enabled: hasPlateRange,
      },
      {
        kind: 'number',
        label: 'plates-latitude-step',
        title: 'plates-latitude-step-tooltip',
        min: 1,
        max: 90,
        get: (a) => a.plateLatitudeStep,
        set: (a, value) => (a.plateLatitudeStep = value),
        enabled: hasPlateRange,
      },
    ],
  },
  { kind: 'separator' },
  {
    kind: 'select',
    label: 'plates-altitude-interval',
    title: 'plates-altitude-interval-tooltip',
    options: Astrolabe.ALTITUDEINTERVALOPTIONS,
    get: (a) => a.degreeInterval,
    set: (a, value: DegreeInterval) => (a.degreeInterval = value),
  },
  {
    kind: 'select',
    label: 'plates-labels',
    title: 'plates-labels-tooltip',
    options: Astrolabe.LABELDETAILOPTIONS,
    get: (a) => a.plateLabels,
    set: (a, value: LabelDetail) => (a.plateLabels = value),
  },
  {
    kind: 'select',
    label: 'plates-almucantar-numbers',
    title: 'plates-almucantar-numbers-tooltip',
    options: Astrolabe.ALMUCANTARNUMBERSOPTIONS,
    get: (a) => a.almucantarNumbers,
    set: (a, value: AlmucantarNumbers) => (a.almucantarNumbers = value),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'plates-azimuth-lines',
    title: 'plates-azimuth-lines-tooltip',
    get: (a) => a.showAzimuthLines,
    set: (a, v) => (a.showAzimuthLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-unequal-hours',
    title: 'plates-unequal-hours-tooltip',
    get: (a) => a.showUnequalHoursLines,
    set: (a, v) => (a.showUnequalHoursLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-twilight-line',
    title: 'plates-twilight-line-tooltip',
    get: (a) => a.showTwilightLines,
    set: (a, v) => (a.showTwilightLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-all-twilight-lines',
    title: 'plates-all-twilight-lines-tooltip',
    get: (a) => a.showAllTwilightLines,
    set: (a, v) => (a.showAllTwilightLines = v),
    enabled: (a) => a.showTwilightLines,
  },
  {
    kind: 'checkbox',
    label: 'plates-houses-of-heaven',
    title: 'plates-houses-of-heaven-tooltip',
    get: (a) => a.showHousesofHeavenLines,
    set: (a, v) => (a.showHousesofHeavenLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-longitude',
    title: 'plates-longitude-tooltip',
    get: (a) => a.showLongitude,
    set: (a, v) => (a.showLongitude = v),
    enabled: (a) => !hasPlateRange(a),
  },
  {
    kind: 'checkbox',
    label: 'plates-time-correction',
    title: 'plates-time-correction-tooltip',
    get: (a) => a.showTimeCorrection,
    set: (a, v) => (a.showTimeCorrection = v),
    enabled: (a) => !hasPlateRange(a),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'plates-horizon-plate',
    title: 'plates-horizon-plate-tooltip',
    get: (a) => a.showHorizonPlate,
    set: (a, v) => (a.showHorizonPlate = v),
  },
  {
    kind: 'select',
    label: 'plates-horizon-style',
    title: 'plates-horizon-style-tooltip',
    options: Astrolabe.HORIZONPLATESTYLEOPTIONS,
    get: (a) => a.horizonPlateStyle,
    set: (a, value: HorizonPlateStyle) => (a.horizonPlateStyle = value),
    enabled: (a) => a.showHorizonPlate || a.womb === 'horizon-plate',
  },
];

const hasSineScale = (a: Astrolabe) => a.topLeft === 'sine-scale' || a.topLeft === 'both';

export const BACK_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'back-top-left',
    title: 'back-top-left-tooltip',
    options: Astrolabe.TOPLEFTOPTIONS,
    get: (a) => a.topLeft,
    set: (a, value: TopLeft) => (a.topLeft = value),
  },
  { kind: 'caption', label: 'back-sine-options' },
  {
    kind: 'checkbox',
    label: 'back-cosine',
    title: 'back-cosine-tooltip',
    get: (a) => a.showCosine,
    set: (a, v) => (a.showCosine = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-scale-100',
    title: 'back-scale-100-tooltip',
    get: (a) => a.use100,
    set: (a, v) => (a.use100 = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-grid-per-degree',
    title: 'back-grid-per-degree-tooltip',
    get: (a) => a.gridPerDegree,
    set: (a, v) => (a.gridPerDegree = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-radials',
    title: 'back-radials-tooltip',
    get: (a) => a.showRadials,
    set: (a, v) => (a.showRadials = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-arcs',
    title: 'back-arcs-tooltip',
    get: (a) => a.showArcs,
    set: (a, v) => (a.showArcs = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-obliquity-arc',
    title: 'back-obliquity-arc-tooltip',
    get: (a) => a.showObliqityArc,
    set: (a, v) => (a.showObliqityArc = v),
    enabled: hasSineScale,
  },
  { kind: 'separator' },
  {
    kind: 'select',
    label: 'back-top-right',
    title: 'back-top-right-tooltip',
    options: Astrolabe.TOPRIGHTOPTIONS,
    get: (a) => a.topRight,
    set: (a, value: TopRight) => (a.topRight = value),
  },
  {
    kind: 'select',
    label: 'back-unequal-hour-numbers',
    title: 'back-unequal-hour-numbers-tooltip',
    options: Astrolabe.UNEQUALHOURNUMBERSOPTIONS,
    get: (a) => a.unequalHourNumbers,
    set: (a, value: UnequalHourNumbers) => (a.unequalHourNumbers = value),
    enabled: (a) => a.topLeft === 'unequal-hours' || a.topLeft === 'both' || a.topRight === 'unequal-hours',
  },
  {
    kind: 'select',
    label: 'back-bottom-left',
    title: 'back-bottom-left-tooltip',
    options: Astrolabe.BOTTOMLEFTOPTIONS,
    get: (a) => a.bottomLeft,
    set: (a, value: BottomLeft) => (a.bottomLeft = value),
  },
  {
    kind: 'select',
    label: 'back-bottom-right',
    title: 'back-bottom-right-tooltip',
    options: Astrolabe.BOTTOMRIGHTOPTIONS,
    get: (a) => a.bottomRight,
    set: (a, value: BottomRight) => (a.bottomRight = value),
  },
  {
    kind: 'select',
    label: 'back-shadow-square-numbers',
    title: 'back-shadow-square-numbers-tooltip',
    options: Astrolabe.LABELDETAILOPTIONS,
    get: (a) => a.shadowSquareNumbers,
    set: (a, value: LabelDetail) => (a.shadowSquareNumbers = value),
    enabled: (a) => a.bottomLeft.endsWith('-shadow-square') || a.bottomRight.endsWith('-shadow-square'),
  },
  {
    kind: 'select',
    label: 'back-horizontal-shadow-unit',
    title: 'back-horizontal-shadow-unit-tooltip',
    options: Astrolabe.HORIZONTALSHADOWUNITOPTIONS,
    enabled: (a) => a.bottomLeft === 'horizontal-shadow-scale' || a.bottomRight === 'horizontal-shadow-scale',
    get: (a) => a.horizontalShadowUnit,
    set: (a, value: HorizontalShadowUnit) => (a.horizontalShadowUnit = value),
  },
  { kind: 'separator' },
  {
    kind: 'select',
    label: 'back-scale-layout',
    title: 'back-scale-layout-tooltip',
    options: Astrolabe.BACKSCALELAYOUTOPTIONS,
    get: (a) => a.backScaleLayout,
    set: (a, value: BackScaleLayout) => (a.backScaleLayout = value),
  },
  {
    kind: 'select',
    label: 'back-altitude-numbering',
    title: 'back-altitude-numbering-tooltip',
    options: Astrolabe.ALTITUDENUMBERINGOPTIONS,
    get: (a) => a.altitudeNumbering,
    set: (a, value: AltitudeNumbering) => (a.altitudeNumbering = value),
  },
  {
    kind: 'select',
    label: 'back-altitude-quadrants',
    title: 'back-altitude-quadrants-tooltip',
    options: Astrolabe.ALTITUDEQUADRANTSOPTIONS,
    get: (a) => a.altitudeQuadrants,
    set: (a, value: AltitudeQuadrants) => (a.altitudeQuadrants = value),
  },
  {
    kind: 'select',
    label: 'back-arabic-months',
    title: 'back-arabic-months-tooltip',
    options: Astrolabe.ARABICMONTHSOPTIONS,
    get: (a) => a.arabicMonths,
    set: (a, value: ArabicMonths) => (a.arabicMonths = value),
    enabled: (a) => a.showZodiacAndCalendar && a.inscriptionLanguage === 'arabic',
  },
  {
    kind: 'checkbox',
    label: 'back-zodiac-and-calendar',
    title: 'back-zodiac-and-calendar-tooltip',
    get: (a) => a.showZodiacAndCalendar,
    set: (a, v) => (a.showZodiacAndCalendar = v),
  },
  {
    kind: 'checkbox',
    label: 'back-zodiac-symbols',
    title: 'back-zodiac-symbols-tooltip',
    get: (a) => a.zodiacSymbols,
    set: (a, v) => (a.zodiacSymbols = v),
    enabled: (a) => a.showZodiacAndCalendar,
  },
  {
    kind: 'checkbox',
    label: 'back-lunar-mansions',
    title: 'back-lunar-mansions-tooltip',
    get: (a) => a.showLunarMansions,
    set: (a, v) => (a.showLunarMansions = v),
  },
  {
    kind: 'checkbox',
    label: 'back-cotangent-scale',
    title: 'back-cotangent-scale-tooltip',
    get: (a) => a.showCotangentScale,
    set: (a, v) => (a.showCotangentScale = v),
  },
  {
    kind: 'select',
    label: 'back-cotangent-layout',
    title: 'back-cotangent-layout-tooltip',
    options: Astrolabe.COTANGENTSCALELAYOUTOPTIONS,
    get: (a) => a.cotangentScaleLayout,
    set: (a, value: CotangentScaleLayout) => (a.cotangentScaleLayout = value),
    enabled: (a) => a.showCotangentScale,
  },
  {
    kind: 'checkbox',
    label: 'back-concentric-calendar',
    title: 'back-concentric-calendar-tooltip',
    get: (a) => a.concentricCalendar,
    set: (a, v) => (a.concentricCalendar = v),
    enabled: (a) => a.showZodiacAndCalendar,
  },
  {
    kind: 'checkbox',
    label: 'back-equation-of-time',
    title: 'back-equation-of-time-tooltip',
    get: (a) => a.showEquationOfTime,
    set: (a, v) => (a.showEquationOfTime = v),
  },
];

export const RETE_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'rete-style',
    title: 'rete-style-tooltip',
    options: Astrolabe.RETEOPTIONS,
    get: (a) => a.reteType,
    set: (a, value: ReteType) => (a.reteType = value),
  },
  {
    kind: 'select',
    label: 'rete-ecliptic-scale',
    title: 'rete-ecliptic-scale-tooltip',
    options: Astrolabe.ECLIPTICDIVISIONOPTIONS,
    get: (a) => a.eclipticDivision,
    set: (a, value: EclipticDivision) => (a.eclipticDivision = value),
  },
  {
    kind: 'checkbox',
    label: 'rete-curved-star-names',
    title: 'rete-curved-star-names-tooltip',
    get: (a) => a.hasCurvedStarNames,
    set: (a, v) => (a.hasCurvedStarNames = v),
    enabled: (a) => a.reteType === 'modern',
  },
];

export const RULERS_CONTROLS: Control[] = [
  {
    kind: 'checkbox',
    label: 'rulers-single-rule',
    title: 'rulers-single-rule-tooltip',
    get: (a) => a.hasSingleRule,
    set: (a, v) => (a.hasSingleRule = v),
  },
  {
    kind: 'checkbox',
    label: 'rulers-signed-declinations',
    title: 'rulers-signed-declinations-tooltip',
    get: (a) => a.hasSignedDeclinations,
    set: (a, v) => (a.hasSignedDeclinations = v),
    enabled: (a) => !a.hasAbjadScales,
  },
  {
    kind: 'checkbox',
    label: 'rulers-counterchange',
    title: 'rulers-counterchange-tooltip',
    get: (a) => a.counterChanged,
    set: (a, v) => (a.counterChanged = v),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'rulers-sheets-of-ten',
    title: 'rulers-sheets-of-ten-tooltip',
    get: (a) => a.hasRulerSheetsOfTen,
    set: (a, v) => (a.hasRulerSheetsOfTen = v),
  },
];

export const VARIATIONS_CONTROLS: Control[] = [
  { kind: 'caption', label: 'variations-caption' },
  {
    kind: 'checkbox',
    label: 'variations-universal',
    title: 'variations-universal-tooltip',
    get: (a) => a.printUniversalAstrolabe,
    set: (a, v) => (a.printUniversalAstrolabe = v),
  },
];

/** The advanced and equal-hours quadrants support latitudes from 25°N to 65°N. */
export const withinLimits = (a: Astrolabe) =>
  a.location.latHemisphere === 'N' && a.location.latitude >= 25.0 && a.location.latitude <= 65.0;
const LIMITS = 'quadrants-limits-tooltip';

export const QUADRANT_CONTROLS: Control[] = [
  { kind: 'caption', label: 'quadrants-caption' },
  {
    kind: 'checkbox',
    label: 'quadrants-basic-horary',
    title: 'quadrants-basic-horary-tooltip',
    get: (a) => a.printBasicHoraryQuadrant,
    set: (a, v) => (a.printBasicHoraryQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'quadrants-advanced-horary',
    title: 'quadrants-advanced-horary-tooltip',
    get: (a) => a.printAdvancedHoraryQuadrant,
    set: (a, v) => (a.printAdvancedHoraryQuadrant = v),
    enabled: withinLimits,
    disabledTitle: LIMITS,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'quadrants-equal-hours',
    title: 'quadrants-equal-hours-tooltip',
    get: (a) => a.printEqualHoursHoraryQuadrant,
    set: (a, v) => (a.printEqualHoursHoraryQuadrant = v),
    enabled: withinLimits,
    disabledTitle: LIMITS,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'quadrants-sine',
    title: 'quadrants-sine-tooltip',
    get: (a) => a.printSineQuadrant,
    set: (a, v) => (a.printSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'quadrants-color-sine',
    title: 'quadrants-color-sine-tooltip',
    get: (a) => a.printColorSineQuadrant,
    set: (a, v) => (a.printColorSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'quadrants-vernier-sine',
    title: 'quadrants-vernier-sine-tooltip',
    get: (a) => a.printAdvancedSineQuadrant,
    set: (a, v) => (a.printAdvancedSineQuadrant = v),
  },
];

/** Select, checkbox and number controls from the general settings and all tabs, including those in rows */
export const INPUT_CONTROLS: InputControl[] = [
  ...SIGNATURE_CONTROLS,
  ...NUMERALS_CONTROLS,
  ...PAGES_CONTROLS,
  ...ASTROLABE_CONTROLS,
  ...FRONT_CONTROLS,
  ...BACK_CONTROLS,
  ...PLATES_CONTROLS,
  ...RETE_CONTROLS,
  ...RULERS_CONTROLS,
  ...VARIATIONS_CONTROLS,
  ...QUADRANT_CONTROLS,
]
  .flatMap((control) => (control.kind === 'row' ? control.controls : [control]))
  .filter(
    (control): control is InputControl =>
      control.kind === 'select' || control.kind === 'checkbox' || control.kind === 'number',
  );
