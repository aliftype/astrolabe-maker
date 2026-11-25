import type { MessageId } from './messages.ts';
import type { SettingsFile } from './settings.ts';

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
  /** Embedded fonts and drawings, referenced by filename. */
  files: SettingsFile[];
}

/** A preset file's contents: its settings and any embedded files. */
type PresetFile = Pick<Preset, 'settings'> & { files?: unknown };

/** Load each file when its preset is selected. */
const FILES = import.meta.glob<PresetFile>('../../assets/presets/*.json', { import: 'default' });

/** Preset filename without the extension, also used as a prefix for embedded files. */
export function presetFileName(id: PresetId): string {
  return id.slice('preset-'.length);
}

export function importPreset(id: PresetId): Promise<PresetFile> {
  return FILES[`../../assets/presets/${presetFileName(id)}.json`]();
}
