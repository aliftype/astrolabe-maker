import { Astrolabe, type DegreeInterval } from '../astrolabe.ts';
import { Location } from '../location.ts';
import { DEFAULT_LOCATION, PRESETS, type Preset, applyPreset } from './presets.ts';

/** Settings accept booleans or listed option values. */
type SettingValues<T> = [T] extends [boolean] ? 'boolean' : readonly (readonly [value: T, label: string])[];

/** Settings exposed by the controls and their allowed values */
const SETTINGS = {
  frontPrintOption: Astrolabe.SHOWOPTIONS,
  shapeOption: Astrolabe.SHAPEOPTIONS,
  hourMarkings: Astrolabe.HOUROPTIONS,
  degreeScaleType: Astrolabe.DEGREESCALEOPTIONS,
  degreeInterval: Astrolabe.ALTITUDEINTERVALOPTIONS,
  showThrone: 'boolean',
  showRegistrationMarks: 'boolean',
  showAzimuthLines: 'boolean',
  showUnequalHoursLines: 'boolean',
  showTwilightLines: 'boolean',
  showAllTwilightLines: 'boolean',
  showHousesofHeavenLines: 'boolean',
  showHorizonPlate: 'boolean',
  topLeft: Astrolabe.TOPLEFTOPTIONS,
  showCosine: 'boolean',
  use100: 'boolean',
  gridPerDegree: 'boolean',
  showRadials: 'boolean',
  showArcs: 'boolean',
  showObliqityArc: 'boolean',
  topRight: Astrolabe.TOPRIGHTOPTIONS,
  bottomLeft: Astrolabe.BOTTOMLEFTOPTIONS,
  bottomRight: Astrolabe.BOTTOMRIGHTOPTIONS,
  zodiacSymbols: 'boolean',
  showLunarMansions: 'boolean',
  showCotangentScale: 'boolean',
  concentricCalendar: 'boolean',
  showTimeCorrection: 'boolean',
  showEquationOfTime: 'boolean',
  reteType: Astrolabe.RETEOPTIONS,
  printUniversalAstrolabe: 'boolean',
  printRuleSheet: 'boolean',
  printAlidadeSheet: 'boolean',
  counterChanged: 'boolean',
  printBasicHoraryQuadrant: 'boolean',
  printAdvancedHoraryQuadrant: 'boolean',
  printEqualHoursHoraryQuadrant: 'boolean',
  printSineQuadrant: 'boolean',
  printColorSineQuadrant: 'boolean',
  printAdvancedSineQuadrant: 'boolean',
} satisfies { [K in keyof Astrolabe]?: SettingValues<Astrolabe[K]> };

type SettingKey = keyof typeof SETTINGS;

/** Creates an astrolabe with the default location; uses the first preset unless specified */
export function createDefaultAstrolabe(preset: Preset = PRESETS[0]): Astrolabe {
  const astrolabe = new Astrolabe();
  astrolabe.location.locationName = DEFAULT_LOCATION.name;
  astrolabe.location.setLocation(DEFAULT_LOCATION.location);
  applyPreset(astrolabe, preset);
  return astrolabe;
}

/** Saved settings contain a preset name and overrides for its defaults */
export type SavedSettings = Record<string, string | number | boolean>;

/** Collects the preset name and settings that differ from its defaults */
export function collectSavedSettings(astrolabe: Astrolabe, preset: Preset = PRESETS[0]): SavedSettings {
  const defaults = createDefaultAstrolabe(preset);
  const saved: SavedSettings = {};
  if (preset !== PRESETS[0]) saved.preset = preset.name;
  if (astrolabe.userName !== defaults.userName) saved.userName = astrolabe.userName;
  if (astrolabe.location.locationName !== defaults.location.locationName) {
    saved.locationName = astrolabe.location.locationName;
  }
  if (astrolabe.location.getDisplayString() !== defaults.location.getDisplayString()) {
    saved.location = astrolabe.location.getDisplayString();
  }
  for (const key of Object.keys(SETTINGS) as SettingKey[]) {
    if (astrolabe[key] !== defaults[key]) saved[key] = astrolabe[key];
  }
  return saved;
}

/** Applies the saved preset and overrides, ignoring unknown keys and invalid values */
export function applySavedSettings(astrolabe: Astrolabe, saved: unknown): Preset {
  const values = (typeof saved === 'object' && saved !== null && !Array.isArray(saved) ? saved : {}) as Record<
    string,
    unknown
  >;
  const preset = PRESETS.find(({ name }) => name === values.preset) ?? PRESETS[0];
  applyPreset(astrolabe, preset);
  if (typeof values.userName === 'string') astrolabe.userName = values.userName;
  if (typeof values.locationName === 'string') astrolabe.location.locationName = values.locationName;
  const location = typeof values.location === 'string' ? values.location.trim().toUpperCase() : '';
  if (Location.isValidLocation(location)) astrolabe.location.setLocation(location);

  for (const [key, allowedValues] of Object.entries(SETTINGS) as [SettingKey, (typeof SETTINGS)[SettingKey]][]) {
    const value = values[key];
    const valid =
      allowedValues === 'boolean' ? typeof value === 'boolean' : allowedValues.some(([option]) => option === value);
    if (!valid) continue;
    if (key === 'degreeInterval') astrolabe.setDegreeInterval(value as DegreeInterval);
    else Object.assign(astrolabe, { [key]: value });
  }
  return preset;
}
