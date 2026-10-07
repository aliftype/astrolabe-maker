import type { Astrolabe } from '../astrolabe.ts';
import presets from '../presets.json' with { type: 'json' };

/** Settings defined by a preset. */
export type PresetSettings = Pick<Astrolabe, keyof (typeof presets)['presets'][number]['settings']>;

export interface Preset {
  name: string;
  settings: PresetSettings;
}

/** Initial location. */
export const DEFAULT_LOCATION: { name: string; location: string } = presets.defaultLocation;

// JSON gives the option values as strings; the cast assumes they are valid options.
export const PRESETS = presets.presets as Preset[];

export function applyPreset(astrolabe: Astrolabe, preset: Preset): void {
  Object.assign(astrolabe, preset.settings);
}
