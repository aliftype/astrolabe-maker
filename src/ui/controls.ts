import { Astrolabe } from '../Astrolabe.ts';

interface Common {
  label: string;
  title: string;
  enabled?: (a: Astrolabe) => boolean;
}

export interface SelectControl extends Common {
  kind: 'select';
  options: readonly string[];
  get: (a: Astrolabe) => number;
  set: (a: Astrolabe, index: number) => void;
}

export interface CheckboxControl extends Common {
  kind: 'checkbox';
  get: (a: Astrolabe) => boolean;
  set: (a: Astrolabe, checked: boolean) => void;
}

export type Control = SelectControl | CheckboxControl | { kind: 'separator' };

const climateOnly = (a: Astrolabe) => a.frontPrintOption === 1;
const hasPlate = (a: Astrolabe) => a.frontPrintOption === 0 || a.frontPrintOption === 1;
const hasClimatePlate = (a: Astrolabe) => hasPlate(a) && !a.showHorizonPlate;

export const FRONT_CONTROLS: Control[] = [
  {
    kind: 'select',
    label: 'Show',
    title: 'Select what parts to print',
    options: Astrolabe.SHOWOPTIONS,
    get: (a) => a.frontPrintOption,
    set: (a, i) => (a.frontPrintOption = i),
  },
  {
    kind: 'select',
    label: 'Limb shape',
    title: 'Select shape of astrolabe',
    options: Astrolabe.SHAPEOPTIONS,
    get: (a) => a.shapeOption,
    set: (a, i) => (a.shapeOption = i),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Limb hour scale',
    title: 'Select hour markings',
    options: Astrolabe.HOUROPTIONS,
    get: (a) => a.hourMarkings,
    set: (a, i) => (a.hourMarkings = i),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Limb degree scale',
    title: 'Show degree scale',
    options: Astrolabe.DEGREESCALEOPTIONS,
    get: (a) => a.degreeScaleType,
    set: (a, i) => (a.degreeScaleType = i),
    enabled: (a) => !climateOnly(a),
  },
  {
    kind: 'select',
    label: 'Altitude degree interval',
    title: 'Set altitude angle interval',
    options: Astrolabe.ALTITUDEINTERVALOPTIONS,
    get: (a) => a.degreeInterval,
    set: (a, i) => a.setDegreeInterval(i),
    enabled: hasClimatePlate,
  },
  {
    kind: 'checkbox',
    label: 'Show throne',
    title: 'Show throne',
    get: (a) => a.showThrone,
    set: (a, v) => (a.showThrone = v),
    enabled: (a) => !climateOnly(a),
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
