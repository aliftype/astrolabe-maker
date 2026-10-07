import type { Astrolabe } from '../astrolabe.ts';
import presets from '../presets.json' with { type: 'json' };

/** Settings defined by a preset. */
export type PresetSettings = Pick<
  Astrolabe,
  | 'showThrone'
  | 'shapeOption'
  | 'zodiacSymbols'
  | 'showRegistrationMarks'
  | 'frontPrintOption'
  | 'showHorizonPlate'
  | 'showTimeCorrection'
  | 'hourMarkings'
  | 'degreeInterval'
  | 'showAzimuthLines'
  | 'showTwilightLines'
  | 'showAllTwilightLines'
  | 'degreeScaleType'
  | 'showUnequalHoursLines'
  | 'showHousesofHeavenLines'
  | 'showLunarMansions'
  | 'showCosine'
  | 'use100'
  | 'gridPerDegree'
  | 'showRadials'
  | 'showArcs'
  | 'showObliqityArc'
  | 'topLeft'
  | 'topRight'
  | 'bottomLeft'
  | 'bottomRight'
  | 'reteType'
  | 'showCotangentScale'
  | 'concentricCalendar'
  | 'showEquationOfTime'
>;

export interface Preset {
  name: string;
  settings: PresetSettings;
}

/** Initial location. */
export const DEFAULT_LOCATION: { name: string; location: string } = presets.defaultLocation;

// JSON gives the option values as strings; the cast assumes they are valid options.
export const PRESETS = presets.presets as Preset[];

export function applyPreset(astrolabe: Astrolabe, preset: Preset): void {
  const { degreeInterval, ...settings } = preset.settings;
  Object.assign(astrolabe, settings);
  astrolabe.setDegreeInterval(degreeInterval);
}
