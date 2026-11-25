import type { MessageId } from './messages.ts';

/** Presets in menu order. The first is the default. Strip the preset- prefix to get the filename stem. */
export const PRESET_IDS = [
  'preset-default',
  'preset-simplified-arabic',
  'preset-basic-class-arabic',
  'preset-advanced-class-arabic',
  'preset-modern-arabic',
  'preset-simplified-english',
  'preset-basic-class-english',
  'preset-advanced-class-english',
  'preset-modern-english',
] as const satisfies MessageId[];

export type PresetId = (typeof PRESET_IDS)[number];

export interface Preset {
  /** Message ID for the preset name, also used to identify it in saved settings. */
  id: PresetId;
  /** Presets override only the settings they specify. */
  settings: Record<string, unknown>;
}

/** Load each file when its preset is selected. */
const FILES = import.meta.glob<Pick<Preset, 'settings'>>('../../assets/presets/*.json', { import: 'default' });

/** Returns a preset from its file. */
export async function importPreset(id: PresetId): Promise<Preset> {
  const file = await FILES[`../../assets/presets/${id.slice('preset-'.length)}.json`]();
  return { id, ...file };
}
