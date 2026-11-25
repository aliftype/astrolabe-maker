import type { MessageId } from './messages.ts';
import presets from '../presets.json' with { type: 'json' };

export interface Preset {
  /** Message ID for the preset name, also used to identify it in saved settings. */
  id: MessageId;
  /** Presets override only the settings they specify. */
  settings: Record<string, unknown>;
}

export const PRESETS = presets.presets as Preset[];
