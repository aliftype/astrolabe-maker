import type { Astrolabe } from '../astrolabe.ts';
import type { MessageId } from './messages.ts';
import presets from '../presets.json' with { type: 'json' };

/** Settings defined by a preset. */
export type PresetSettings = Pick<Astrolabe, keyof (typeof presets)['presets'][number]['settings']>;

export interface Preset {
  /** Message ID for the preset name, also used to identify it in saved settings. */
  id: MessageId;
  settings: PresetSettings;
}

// JSON gives the option values as strings; the cast assumes they are valid options.
export const PRESETS = presets.presets as Preset[];

export function applyPreset(astrolabe: Astrolabe, preset: Preset): void {
  Object.assign(astrolabe, preset.settings);
}
