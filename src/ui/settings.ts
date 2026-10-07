import { Astrolabe } from '../astrolabe.ts';
import { Location } from '../location.ts';
import { INPUT_CONTROLS, type InputControl } from './controls.ts';
import { DEFAULT_LOCATION, PRESETS, type Preset, applyPreset } from './presets.ts';

/**
 * Returns the astrolabe property read by a control's getter.
 * Uses a proxy to capture the property access.
 */
export function settingKey(control: InputControl): keyof Astrolabe {
  let key: string | symbol = '';
  control.get(new Proxy({} as Astrolabe, { get: (_, property) => (key = property) }));
  return key as keyof Astrolabe;
}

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
  for (const control of INPUT_CONTROLS) {
    const value = control.get(astrolabe);
    if (value !== control.get(defaults)) saved[settingKey(control)] = value;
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

  for (const control of INPUT_CONTROLS) {
    const value = values[settingKey(control)];
    if (control.kind === 'checkbox') {
      if (typeof value === 'boolean') control.set(astrolabe, value);
    } else {
      const match = control.options.find(([option]) => option === value);
      if (match) control.set(astrolabe, match[0]);
    }
  }
  return preset;
}
