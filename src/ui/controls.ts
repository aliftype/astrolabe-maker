import {
  Astrolabe,
  type BottomLeft,
  type BottomRight,
  type DegreeInterval,
  type DegreeScaleType,
  type FrontPrintOption,
  type HourMarkings,
  type ReteType,
  type ShapeOption,
  type TopLeft,
  type TopRight,
} from '../astrolabe.ts';

interface Common {
  label: string;
  title: string;
  enabled?: (a: Astrolabe) => boolean;
  disabledTitle?: string;
}

export interface SelectControl extends Common {
  kind: 'select';
  /** the values and labels of the options */
  options: readonly (readonly [value: string | number, label: string])[];
  get: (a: Astrolabe) => string | number;
  // Use a method so each control's setter can accept its own option type.
  set(a: Astrolabe, value: string | number): void;
}

export interface CheckboxControl extends Common {
  kind: 'checkbox';
  get: (a: Astrolabe) => boolean;
  set: (a: Astrolabe, checked: boolean) => void;
}

export type InputControl = SelectControl | CheckboxControl;

export type Control = InputControl | { kind: 'caption'; label: string } | { kind: 'separator' };

const climateOnly = (a: Astrolabe) => a.frontPrintOption === 'climate-only';
const hasPlate = (a: Astrolabe) => a.frontPrintOption === 'climate-and-mater' || a.frontPrintOption === 'climate-only';
const hasClimatePlate = (a: Astrolabe) => hasPlate(a) && !a.showHorizonPlate;

export const FRONT_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'Show',
    title: 'Select what parts to print',
    options: Astrolabe.SHOWOPTIONS,
    get: (a) => a.frontPrintOption,
    set: (a, value: FrontPrintOption) => (a.frontPrintOption = value),
  },
  {
    kind: 'select',
    label: 'Limb shape',
    title: 'Select shape of astrolabe',
    options: Astrolabe.SHAPEOPTIONS,
    get: (a) => a.shapeOption,
    set: (a, value: ShapeOption) => (a.shapeOption = value),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Limb hour scale',
    title: 'Select hour markings',
    options: Astrolabe.HOUROPTIONS,
    get: (a) => a.hourMarkings,
    set: (a, value: HourMarkings) => (a.hourMarkings = value),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Limb degree scale',
    title: 'Show degree scale',
    options: Astrolabe.DEGREESCALEOPTIONS,
    get: (a) => a.degreeScaleType,
    set: (a, value: DegreeScaleType) => (a.degreeScaleType = value),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Altitude degree interval',
    title: 'Set altitude angle interval',
    options: Astrolabe.ALTITUDEINTERVALOPTIONS,
    get: (a) => a.degreeInterval,
    set: (a, value: DegreeInterval) => (a.degreeInterval = value),
    enabled: hasClimatePlate,
  },
  {
    kind: 'checkbox',
    label: 'Show throne',
    title: 'Show throne',
    get: (a) => a.showThrone,
    set: (a, v) => (a.showThrone = v),
  },
  {
    kind: 'checkbox',
    label: 'Registration marks',
    title: 'Show printing registration marks',
    get: (a) => a.showRegistrationMarks,
    set: (a, v) => (a.showRegistrationMarks = v),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'Show azimuth lines',
    title: 'Show azimuth lines',
    get: (a) => a.showAzimuthLines,
    set: (a, v) => (a.showAzimuthLines = v),
    enabled: hasClimatePlate,
  },
  {
    kind: 'checkbox',
    label: 'Show unequal hours',
    title: 'Show unequal hours',
    get: (a) => a.showUnequalHoursLines,
    set: (a, v) => (a.showUnequalHoursLines = v),
    enabled: hasClimatePlate,
  },
  {
    kind: 'checkbox',
    label: 'Show twilight line',
    title: 'Show twilight line',
    get: (a) => a.showTwilightLines,
    set: (a, v) => (a.showTwilightLines = v),
    enabled: hasClimatePlate,
  },
  {
    kind: 'checkbox',
    label: 'Show all three twilight lines',
    title: 'Show all three twilight lines',
    get: (a) => a.showAllTwilightLines,
    set: (a, v) => (a.showAllTwilightLines = v),
    enabled: (a) => hasClimatePlate(a) && a.showTwilightLines,
  },
  {
    kind: 'checkbox',
    label: 'Show houses of heaven',
    title: 'Show houses of heaven',
    get: (a) => a.showHousesofHeavenLines,
    set: (a, v) => (a.showHousesofHeavenLines = v),
    enabled: hasClimatePlate,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'Show horizons climate plate',
    title: 'Show horizons plate instead',
    get: (a) => a.showHorizonPlate,
    set: (a, v) => (a.showHorizonPlate = v),
    enabled: hasPlate,
  },
];

const hasSineScale = (a: Astrolabe) => a.topLeft === 'sine-scale' || a.topLeft === 'both';

export const BACK_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'Top left',
    title: 'Select option for top left',
    options: Astrolabe.TOPLEFTOPTIONS,
    get: (a) => a.topLeft,
    set: (a, value: TopLeft) => (a.topLeft = value),
  },
  { kind: 'caption', label: 'Sine Options:' },
  {
    kind: 'checkbox',
    label: 'Show cosine',
    title: 'Show cosine scale as well',
    get: (a) => a.showCosine,
    set: (a, v) => (a.showCosine = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: '100 scale instead of 60',
    title: 'Show 100 scale instead of 60',
    get: (a) => a.use100,
    set: (a, v) => (a.use100 = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'Draw grid per degree',
    title: 'Draw grid per degree',
    get: (a) => a.gridPerDegree,
    set: (a, v) => (a.gridPerDegree = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'Show radials',
    title: 'Show radials',
    get: (a) => a.showRadials,
    set: (a, v) => (a.showRadials = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'Show arcs',
    title: 'Show arcs',
    get: (a) => a.showArcs,
    set: (a, v) => (a.showArcs = v),
    enabled: hasSineScale,
  },
  {
    kind: 'checkbox',
    label: 'Show obliquity arc',
    title: 'Show the obliquity arc',
    get: (a) => a.showObliqityArc,
    set: (a, v) => (a.showObliqityArc = v),
    enabled: hasSineScale,
  },
  { kind: 'separator' },
  {
    kind: 'select',
    label: 'Top right',
    title: 'Select option for top right',
    options: Astrolabe.TOPRIGHTOPTIONS,
    get: (a) => a.topRight,
    set: (a, value: TopRight) => (a.topRight = value),
  },
  {
    kind: 'select',
    label: 'Bottom left',
    title: 'Select option for bottom left',
    options: Astrolabe.BOTTOMLEFTOPTIONS,
    get: (a) => a.bottomLeft,
    set: (a, value: BottomLeft) => (a.bottomLeft = value),
  },
  {
    kind: 'select',
    label: 'Bottom right',
    title: 'Select option for bottom right',
    options: Astrolabe.BOTTOMRIGHTOPTIONS,
    get: (a) => a.bottomRight,
    set: (a, value: BottomRight) => (a.bottomRight = value),
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'Use zodiac symbols',
    title: 'Use zodiac symbols',
    get: (a) => a.zodiacSymbols,
    set: (a, v) => (a.zodiacSymbols = v),
  },
  {
    kind: 'checkbox',
    label: 'Show lunar mansions',
    title: 'Show lunar mansions',
    get: (a) => a.showLunarMansions,
    set: (a, v) => (a.showLunarMansions = v),
  },
  {
    kind: 'checkbox',
    label: 'Show cotangent scale',
    title: 'Show cotangent scale',
    get: (a) => a.showCotangentScale,
    set: (a, v) => (a.showCotangentScale = v),
  },
  {
    kind: 'checkbox',
    label: 'Use concentric calendar',
    title: 'Use concentric calendar',
    get: (a) => a.concentricCalendar,
    set: (a, v) => (a.concentricCalendar = v),
  },
  {
    kind: 'checkbox',
    label: 'Show time correction',
    title: 'Show time correction',
    get: (a) => a.showTimeCorrection,
    set: (a, v) => (a.showTimeCorrection = v),
  },
  {
    kind: 'checkbox',
    label: 'Show equation of time',
    title: 'Show equation of time',
    get: (a) => a.showEquationOfTime,
    set: (a, v) => (a.showEquationOfTime = v),
  },
];

export const RETE_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'Rete style',
    title: 'Select type of rete',
    options: Astrolabe.RETEOPTIONS,
    get: (a) => a.reteType,
    set: (a, value: ReteType) => (a.reteType = value),
  },
];

export const VARIATIONS_CONTROLS: Control[] = [
  { kind: 'caption', label: 'Variations on the basic astrolabe:' },
  {
    kind: 'checkbox',
    label: 'Universal Astrolabe',
    title: 'Include the files for the Universal Astrolabe',
    get: (a) => a.printUniversalAstrolabe,
    set: (a, v) => (a.printUniversalAstrolabe = v),
  },
];

/** The advanced and equal-hours quadrants support latitudes from 25°N to 65°N. */
export const withinLimits = (a: Astrolabe) =>
  a.location.latHemisphere === 'N' && a.location.latitude >= 25.0 && a.location.latitude <= 65.0;
const LIMITS = 'This quadrant is limited to latitudes between 25 North and 65 North';

export const QUADRANT_CONTROLS: Control[] = [
  { kind: 'caption', label: 'A selection of quadrant types can be included:' },
  {
    kind: 'checkbox',
    label: 'Unequal hours horary quadrant (BASIC)',
    title: 'Include an unequal hours horary quadrant',
    get: (a) => a.printBasicHoraryQuadrant,
    set: (a, v) => (a.printBasicHoraryQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'Unequal hours horary quadrant (ADVANCED)',
    title: 'Include an advanced unequal hours horary quadrant',
    get: (a) => a.printAdvancedHoraryQuadrant,
    set: (a, v) => (a.printAdvancedHoraryQuadrant = v),
    enabled: withinLimits,
    disabledTitle: LIMITS,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'Equal hours horary quadrant (front and back)',
    title: 'Include an equal hours horary quadrant',
    get: (a) => a.printEqualHoursHoraryQuadrant,
    set: (a, v) => (a.printEqualHoursHoraryQuadrant = v),
    enabled: withinLimits,
    disabledTitle: LIMITS,
  },
  { kind: 'separator' },
  {
    kind: 'checkbox',
    label: 'Sine quadrant',
    title: 'Include a sine quadrant',
    get: (a) => a.printSineQuadrant,
    set: (a, v) => (a.printSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'Sine quadrant (COLOR)',
    title: 'Include a color sine quadrant',
    get: (a) => a.printColorSineQuadrant,
    set: (a, v) => (a.printColorSineQuadrant = v),
  },
  {
    kind: 'checkbox',
    label: 'Sine quadrant with vernier scale',
    title: 'Include a sine quadrant with vernier scale',
    get: (a) => a.printAdvancedSineQuadrant,
    set: (a, v) => (a.printAdvancedSineQuadrant = v),
  },
];

export const EXTRAS_CONTROLS: Control[] = [
  { kind: 'caption', label: 'Multi-piece sheets (handy for making a lot of astrolabes):' },
  {
    kind: 'checkbox',
    label: '10 alidade sheet',
    title: 'Include a ten alidade sheet',
    get: (a) => a.printAlidadeSheet,
    set: (a, v) => (a.printAlidadeSheet = v),
  },
  {
    kind: 'checkbox',
    label: '10 rule sheet',
    title: 'Include a ten rule sheet',
    get: (a) => a.printRuleSheet,
    set: (a, v) => (a.printRuleSheet = v),
  },
  {
    kind: 'checkbox',
    label: 'Counterchange alidades',
    title: 'Counterchange the offset of the arms',
    get: (a) => a.counterChanged,
    set: (a, v) => (a.counterChanged = v),
  },
];

/** Select and checkbox controls from all tabs */
export const INPUT_CONTROLS: InputControl[] = [
  ...FRONT_CONTROLS,
  ...BACK_CONTROLS,
  ...RETE_CONTROLS,
  ...VARIATIONS_CONTROLS,
  ...QUADRANT_CONTROLS,
  ...EXTRAS_CONTROLS,
].filter((control) => control.kind === 'select' || control.kind === 'checkbox');
