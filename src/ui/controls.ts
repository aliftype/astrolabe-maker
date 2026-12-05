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
import { INSCRIPTION_LANGUAGES, SINGLE_LINE_FONTS } from '../inscriptions.ts';
import type { MessageId } from './messages.ts';

/** Use the tooltip for details that the label omits. */
interface Common {
  label: MessageId;
  title?: MessageId;
  enabled?: (a: Astrolabe) => boolean;
  disabledTitle?: MessageId;
}

export interface SelectControl extends Common {
  kind: 'select';
  /** Option values and message IDs for their labels. */
  options: readonly (readonly [value: string | number | boolean, label: MessageId])[];
  get: (a: Astrolabe) => string | number | boolean;
  // Use a method so each control's setter can accept its own option type.
  set(a: Astrolabe, value: string | number | boolean): void;
}

/** A sameAs checkbox has a tooltip in place of a visible label. */
export interface CheckboxControl extends Omit<Common, 'label'> {
  kind: 'checkbox';
  label?: MessageId;
  get: (a: Astrolabe) => boolean;
  set: (a: Astrolabe, checked: boolean) => void;
}

/** A number field from min to max, accepting integers unless tenths are enabled. */
export interface NumberControl extends Common {
  kind: 'number';
  min: number;
  max: number;
  /** Allow tenths and step by 0.1 with Alt. */
  takesTenths?: boolean;
  /** Show a checkbox that restores this value and locks the field. */
  defaultValue?: number;
  get: (a: Astrolabe) => number;
  set: (a: Astrolabe, value: number) => void;
  /** When checked, the field follows another setting. For example, the signature can use the text font. */
  sameAs?: CheckboxControl;
}

export type InputControl = SelectControl | CheckboxControl | NumberControl;

/** The main location comes first. Enable this control to add or edit other locations in the plate set. */
export interface PlacesControl {
  kind: 'places';
  enabled: (a: Astrolabe) => boolean;
}

/** A part that accepts a custom drawing. */
export type DrawingPart = 'rete' | 'throne' | 'alidade' | 'rule';

/**
 * List built-in shapes first, then saved drawings and the option to add a file. The download button exports the
 * current choice as SVG.
 */
export interface DrawingControl {
  kind: 'drawing';
  part: DrawingPart;
  label: MessageId;
  title: MessageId;
  /** Built-in forms use the same names in the menu and in settings files. */
  forms: readonly (readonly [name: string, label: MessageId])[];
  getForm: (a: Astrolabe) => string;
  setForm?(a: Astrolabe, form: string): void;
  /** The selected filename, or an empty string for a built-in shape. */
  get: (a: Astrolabe) => string;
  set: (a: Astrolabe, name: string) => void;
  enabled: (a: Astrolabe) => boolean;
}

/** Controls that share a row. */
export interface RowControl {
  kind: 'row';
  controls: InputControl[];
}

export type Control =
  | InputControl
  | PlacesControl
  | DrawingControl
  | RowControl
  | { kind: 'caption'; label: MessageId }
  | { kind: 'separator' };

export const SIGNATURE_CONTROLS: InputControl[] = [
  {
    kind: 'checkbox',
    label: 'signature-stretch',
    title: 'signature-stretch-tooltip',
    enabled: (a) => a.hasArabicScript,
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

export const FONT_CONTROLS: InputControl[] = [
  {
    kind: 'checkbox',
    label: 'inscriptions-single-line-fonts',
    title: 'inscriptions-single-line-fonts-tooltip',
    // Scales in any language can use Arabic fonts for abjad numerals.
    enabled: (a) =>
      INSCRIPTION_LANGUAGES.some((language) =>
        a.inscriptionFonts[language].some(({ source }) => SINGLE_LINE_FONTS.has(source)),
      ),
    get: (a) => a.hasSingleLineFonts,
    set: (a, v) => (a.hasSingleLineFonts = v),
  },
];

/** Settings shared by all pages. */
export const PAGES_CONTROLS: InputControl[] = [
  {
    kind: 'select',
    label: 'pages-paper-size',
    options: Astrolabe.PAPERSIZEOPTIONS,
    get: (a) => a.paperSize,
    set: (a, value: PaperSize) => (a.paperSize = value),
  },
  {
    kind: 'checkbox',
    label: 'pages-throne',
    get: (a) => a.showThrone,
    set: (a, v) => (a.showThrone = v),
  },
  {
    kind: 'checkbox',
    label: 'pages-registration-marks',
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

const defaults = new Astrolabe();

export const PARTS_CONTROLS: NumberControl[] = [
  {
    kind: 'number',
    label: 'parts-pin-diameter',
    // The smallest pivot is on the universal plate. Its 15-point radius just accommodates a 10 mm hole with
    // clearance.
    min: 3,
    max: 9,
    takesTenths: true,
    defaultValue: defaults.pinDiameter,
    get: (a) => a.pinDiameter,
    set: (a, v) => (a.pinDiameter = v),
  },
  {
    kind: 'number',
    label: 'parts-material-thickness',
    // Leave 0.5 mm of material at the bevelled edge.
    min: 1,
    max: 6,
    takesTenths: true,
    defaultValue: defaults.materialThickness,
    get: (a) => a.materialThickness,
    set: (a, v) => (a.materialThickness = v),
  },
  {
    kind: 'number',
    label: 'parts-clearance',
    title: 'parts-clearance-tooltip',
    min: 0,
    max: 1,
    takesTenths: true,
    defaultValue: defaults.clearance,
    get: (a) => a.clearance,
    set: (a, v) => (a.clearance = v),
  },
  {
    kind: 'number',
    label: 'parts-sheet-width',
    title: 'parts-sheet-width-tooltip',
    min: 100,
    max: 2000,
    defaultValue: defaults.sheetWidth,
    get: (a) => a.sheetWidth,
    set: (a, v) => (a.sheetWidth = v),
  },
];

export const ASTROLABE_CONTROLS: Control[] = [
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
    kind: 'drawing',
    part: 'throne',
    label: 'front-throne-drawing',
    title: 'front-throne-drawing-tooltip',
    forms: [['auto', 'front-throne-drawing-template']],
    getForm: () => 'auto',
    get: (a) => a.throneDrawingName,
    set: (a, name) => (a.throneDrawingName = name),
    enabled: (a) => a.showThrone,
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
    options: Astrolabe.DEGREESCALEOPTIONS,
    get: (a) => a.degreeScaleType,
    set: (a, value: DegreeScaleType) => (a.degreeScaleType = value),
  },
  {
    kind: 'select',
    label: 'front-limb-numbering',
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
    options: Astrolabe.LABELDETAILOPTIONS,
    get: (a) => a.plateLabels,
    set: (a, value: LabelDetail) => (a.plateLabels = value),
  },
  {
    kind: 'select',
    label: 'plates-almucantar-numbers',
    options: Astrolabe.ALMUCANTARNUMBERSOPTIONS,
    get: (a) => a.almucantarNumbers,
    set: (a, value: AlmucantarNumbers) => (a.almucantarNumbers = value),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'plates-azimuth-lines',
    get: (a) => a.showAzimuthLines,
    set: (a, v) => (a.showAzimuthLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-unequal-hours',
    get: (a) => a.showUnequalHoursLines,
    set: (a, v) => (a.showUnequalHoursLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-twilight-line',
    get: (a) => a.showTwilightLines,
    set: (a, v) => (a.showTwilightLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-all-twilight-lines',
    get: (a) => a.showAllTwilightLines,
    set: (a, v) => (a.showAllTwilightLines = v),
    enabled: (a) => a.showTwilightLines,
  },
  {
    kind: 'checkbox',
    label: 'plates-houses-of-heaven',
    get: (a) => a.showHousesofHeavenLines,
    set: (a, v) => (a.showHousesofHeavenLines = v),
  },
  {
    kind: 'checkbox',
    label: 'plates-city',
    get: (a) => a.showCity,
    set: (a, v) => (a.showCity = v),
    enabled: (a) => !hasPlateRange(a),
  },
  {
    kind: 'checkbox',
    label: 'plates-longitude',
    get: (a) => a.showLongitude,
    set: (a, v) => (a.showLongitude = v),
    enabled: (a) => !hasPlateRange(a),
  },
  {
    kind: 'checkbox',
    label: 'plates-time-correction',
    get: (a) => a.showTimeCorrection,
    set: (a, v) => (a.showTimeCorrection = v),
    enabled: (a) => !hasPlateRange(a),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'plates-horizon-plate',
    get: (a) => a.showHorizonPlate,
    set: (a, v) => (a.showHorizonPlate = v),
  },
  {
    kind: 'select',
    label: 'plates-horizon-style',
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
    options: Astrolabe.TOPLEFTOPTIONS,
    get: (a) => a.topLeft,
    set: (a, value: TopLeft) => (a.topLeft = value),
  },
  { kind: 'caption', label: 'back-sine-options' },
  {
    kind: 'checkbox',
    label: 'back-cosine',
    get: (a) => a.showCosine,
    set: (a, v) => (a.showCosine = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-scale-100',
    get: (a) => a.use100,
    set: (a, v) => (a.use100 = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-grid-per-degree',
    get: (a) => a.gridPerDegree,
    set: (a, v) => (a.gridPerDegree = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-radials',
    get: (a) => a.showRadials,
    set: (a, v) => (a.showRadials = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-arcs',
    get: (a) => a.showArcs,
    set: (a, v) => (a.showArcs = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'back-obliquity-arc',
    get: (a) => a.showObliqityArc,
    set: (a, v) => (a.showObliqityArc = v),
    enabled: hasSineScale,
  },
  { kind: 'separator' },
  {
    kind: 'select',
    label: 'back-top-right',
    options: Astrolabe.TOPRIGHTOPTIONS,
    get: (a) => a.topRight,
    set: (a, value: TopRight) => (a.topRight = value),
  },
  {
    kind: 'select',
    label: 'back-unequal-hour-numbers',
    options: Astrolabe.UNEQUALHOURNUMBERSOPTIONS,
    get: (a) => a.unequalHourNumbers,
    set: (a, value: UnequalHourNumbers) => (a.unequalHourNumbers = value),
    enabled: (a) => a.topLeft === 'unequal-hours' || a.topLeft === 'both' || a.topRight === 'unequal-hours',
  },
  {
    kind: 'select',
    label: 'back-bottom-left',
    options: Astrolabe.BOTTOMLEFTOPTIONS,
    get: (a) => a.bottomLeft,
    set: (a, value: BottomLeft) => (a.bottomLeft = value),
  },
  {
    kind: 'select',
    label: 'back-bottom-right',
    options: Astrolabe.BOTTOMRIGHTOPTIONS,
    get: (a) => a.bottomRight,
    set: (a, value: BottomRight) => (a.bottomRight = value),
  },
  {
    kind: 'select',
    label: 'back-shadow-square-numbers',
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
    enabled: (a) => a.showZodiacAndCalendar && a.inscriptionLanguage === 'ar',
  },
  {
    kind: 'checkbox',
    label: 'back-zodiac-and-calendar',
    get: (a) => a.showZodiacAndCalendar,
    set: (a, v) => (a.showZodiacAndCalendar = v),
  },
  {
    kind: 'checkbox',
    label: 'back-zodiac-symbols',
    get: (a) => a.zodiacSymbols,
    set: (a, v) => (a.zodiacSymbols = v),
    enabled: (a) => a.showZodiacAndCalendar,
  },
  {
    kind: 'checkbox',
    label: 'back-lunar-mansions',
    get: (a) => a.showLunarMansions,
    set: (a, v) => (a.showLunarMansions = v),
  },
  {
    kind: 'checkbox',
    label: 'back-cotangent-scale',
    get: (a) => a.showCotangentScale,
    set: (a, v) => (a.showCotangentScale = v),
  },
  {
    kind: 'select',
    label: 'back-cotangent-layout',
    options: Astrolabe.COTANGENTSCALELAYOUTOPTIONS,
    get: (a) => a.cotangentScaleLayout,
    set: (a, value: CotangentScaleLayout) => (a.cotangentScaleLayout = value),
    enabled: (a) => a.showCotangentScale,
  },
  {
    kind: 'checkbox',
    label: 'back-concentric-calendar',
    get: (a) => a.concentricCalendar,
    set: (a, v) => (a.concentricCalendar = v),
    enabled: (a) => a.showZodiacAndCalendar,
  },
  {
    kind: 'checkbox',
    label: 'back-equation-of-time',
    get: (a) => a.showEquationOfTime,
    set: (a, v) => (a.showEquationOfTime = v),
  },
];

export const RETE_CONTROLS: Control[] = [
  {
    kind: 'drawing',
    part: 'rete',
    label: 'rete-style',
    title: 'rete-style-tooltip',
    forms: Astrolabe.RETEOPTIONS,
    getForm: (a) => a.reteType,
    setForm: (a, form: ReteType) => (a.reteType = form),
    get: (a) => a.reteDrawingName,
    set: (a, name) => (a.reteDrawingName = name),
    enabled: () => true,
  },
  {
    kind: 'select',
    label: 'rete-ecliptic-scale',
    options: Astrolabe.ECLIPTICDIVISIONOPTIONS,
    get: (a) => a.eclipticDivision,
    set: (a, value: EclipticDivision) => (a.eclipticDivision = value),
  },
  {
    kind: 'checkbox',
    label: 'rete-sign-symbols',
    title: 'rete-sign-symbols-tooltip',
    get: (a) => a.hasSignSymbols,
    set: (a, v) => (a.hasSignSymbols = v),
  },
  {
    kind: 'checkbox',
    label: 'rete-curved-star-names',
    title: 'rete-curved-star-names-tooltip',
    get: (a) => a.hasCurvedStarNames,
    set: (a, v) => (a.hasCurvedStarNames = v),
    enabled: (a) => a.reteForm === 'modern',
  },
];

export const RULERS_CONTROLS: Control[] = [
  { kind: 'caption', label: 'rulers-alidade' },
  {
    kind: 'drawing',
    part: 'alidade',
    label: 'rulers-alidade-drawing',
    title: 'rulers-alidade-drawing-tooltip',
    forms: [
      ['straight', 'rulers-alidade-drawing-straight'],
      ['counterchanged', 'rulers-alidade-drawing-counterchanged'],
    ],
    getForm: (a) => (a.counterChanged ? 'counterchanged' : 'straight'),
    setForm: (a, form) => (a.counterChanged = form === 'counterchanged'),
    get: (a) => a.alidadeDrawingName,
    set: (a, name) => (a.alidadeDrawingName = name),
    enabled: () => true,
  },
  {
    ...sightHoleDiameterControl('rulers-right-sight-hole-diameter', 'rightSightHoleDiameter'),
    defaultValue: defaults.rightSightHoleDiameter,
  } satisfies NumberControl,
  {
    ...sightHoleDiameterControl('rulers-left-sight-hole-diameter', 'leftSightHoleDiameter'),
    enabled: (a) => !a.hasSameSightHoles,
    sameAs: {
      kind: 'checkbox',
      title: 'rulers-same-sight-holes',
      get: (a) => a.hasSameSightHoles,
      set: (a, v) => {
        // Keep the right sight's diameter as the starting value for the left sight.
        if (!v && a.hasSameSightHoles) a.leftSightHoleDiameter = a.rightSightHoleDiameter;
        a.hasSameSightHoles = v;
      },
    },
  } satisfies NumberControl,
  { kind: 'caption', label: 'rulers-rule' },
  {
    kind: 'checkbox',
    label: 'rulers-add-rule',
    get: (a) => a.hasRule,
    set: (a, v) => (a.hasRule = v),
  },
  {
    kind: 'drawing',
    part: 'rule',
    label: 'rulers-rule-shape',
    title: 'rulers-rule-shape-tooltip',
    forms: [
      ['double', 'rulers-rule-shape-double'],
      ['single', 'rulers-rule-shape-single'],
    ],
    getForm: (a) => (a.hasSingleRule ? 'single' : 'double'),
    setForm: (a, form) => (a.hasSingleRule = form === 'single'),
    get: (a) => a.ruleDrawingName,
    set: (a, name) => (a.ruleDrawingName = name),
    enabled: (a) => a.hasRule,
  },
];

/** Diameter field for one sight hole. */
function sightHoleDiameterControl(
  label: MessageId,
  key: 'leftSightHoleDiameter' | 'rightSightHoleDiameter',
): NumberControl {
  return { kind: 'number', label, min: 1, max: 5, takesTenths: true, get: (a) => a[key], set: (a, v) => (a[key] = v) };
}

export const VARIATIONS_CONTROLS: Control[] = [
  { kind: 'caption', label: 'variations-caption' },
  {
    kind: 'checkbox',
    label: 'variations-universal',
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
    get: (a) => a.printEqualHoursHoraryQuadrant,
    set: (a, v) => (a.printEqualHoursHoraryQuadrant = v),
    enabled: withinLimits,
    disabledTitle: LIMITS,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'quadrants-sine',
    get: (a) => a.printSineQuadrant,
    set: (a, v) => (a.printSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'quadrants-color-sine',
    get: (a) => a.printColorSineQuadrant,
    set: (a, v) => (a.printColorSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'quadrants-vernier-sine',
    get: (a) => a.printAdvancedSineQuadrant,
    set: (a, v) => (a.printAdvancedSineQuadrant = v),
  },
];

/** The controls of the general settings and all tabs, including those in rows. */
const CONTROLS = [
  ...SIGNATURE_CONTROLS,
  ...NUMERALS_CONTROLS,
  ...FONT_CONTROLS,
  ...PARTS_CONTROLS,
  ...PAGES_CONTROLS,
  ...ASTROLABE_CONTROLS,
  ...FRONT_CONTROLS,
  ...BACK_CONTROLS,
  ...PLATES_CONTROLS,
  ...RETE_CONTROLS,
  ...RULERS_CONTROLS,
  ...VARIATIONS_CONTROLS,
  ...QUADRANT_CONTROLS,
].flatMap((control) => (control.kind === 'row' ? control.controls : [control]));

/** Include controls inside rows. */
export const INPUT_CONTROLS: InputControl[] = CONTROLS
  // Apply sameAs first. Unchecking it can reset the field, so restore the saved value afterwards.
  .flatMap((control) => (control.kind === 'number' && control.sameAs ? [control.sameAs, control] : [control]))
  .filter(
    (control): control is InputControl =>
      control.kind === 'select' || control.kind === 'checkbox' || control.kind === 'number',
  );

/** Drawing selectors across all tabs. */
export const DRAWING_CONTROLS = CONTROLS.filter((control): control is DrawingControl => control.kind === 'drawing');
