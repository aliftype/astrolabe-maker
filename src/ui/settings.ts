import { Astrolabe, type InscriptionLanguage } from '../astrolabe.ts';
import type { FontFaceInit } from '../graphics/font.ts';
import { INSCRIPTION_LANGUAGES } from '../inscriptions.ts';
import { Location } from '../location.ts';
import { INPUT_CONTROLS, type InputControl } from './controls.ts';
import { PRESET_IDS, type Preset, type PresetId, importPreset } from './presets.ts';

/**
 * Returns the astrolabe property read by a control's getter.
 * Uses a proxy to capture the property access.
 */
export function settingKey(control: InputControl): keyof Astrolabe {
  let key: string | symbol = '';
  control.get(new Proxy({} as Astrolabe, { get: (_, property) => (key = property) }));
  return key as keyof Astrolabe;
}

/** A plate location saved by name and coordinates, e.g. 300345N 0311459E. */
interface SavedPlace {
  name: string;
  location: string;
}

type SavedValue = string | number | boolean | SavedPlace | SavedPlace[] | FontFaceInit[];

/** Saved settings contain a preset ID and overrides for its defaults. */
export type SavedSettings = Record<string, SavedValue>;

/** Require a main face for both text and numbers. */
function isFontList(saved: unknown): saved is FontFaceInit[] {
  if (!Array.isArray(saved)) return false;
  if (!['serif', 'numbers'].every((family) => saved.some((face) => face?.family === family))) return false;
  return saved.every(
    (face) =>
      typeof face?.family === 'string' &&
      typeof face.source === 'string' &&
      /^(normal|'[0-9A-Za-z]{4}'(, '[0-9A-Za-z]{4}')*)$/.test(face.featureSettings),
  );
}

function savedPlace(place: Location): SavedPlace {
  return { name: place.locationName, location: place.getDisplayString() };
}

/** Return undefined for an invalid place. */
function placeOf(saved: unknown): Location | undefined {
  const { name, location } = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  if (typeof name !== 'string' || typeof location !== 'string' || !Location.isValidLocation(location)) return;
  return Location.at(location, name);
}

/** Use the same key in presets and settings files. Ignore invalid values on input. */
interface Setting {
  key: string;
  read: (astrolabe: Astrolabe) => SavedValue;
  write: (astrolabe: Astrolabe, value: unknown) => void;
}

/** Validate saved values against the control's constraints. */
function controlSetting(control: InputControl): Setting {
  return {
    key: settingKey(control),
    read: (astrolabe) => control.get(astrolabe),
    write: (astrolabe, value) => {
      if (control.kind === 'checkbox') {
        if (typeof value === 'boolean') control.set(astrolabe, value);
      } else if (control.kind === 'number') {
        const isNumber = control.takesTenths ? Number.isFinite(value) : Number.isInteger(value);
        if (typeof value === 'number' && isNumber && value >= control.min && value <= control.max) {
          control.set(astrolabe, value);
        }
      } else {
        const match = control.options.find(([option]) => option === value);
        if (match) control.set(astrolabe, match[0]);
      }
    },
  };
}

/** Apply the settings in this order. */
const SETTINGS: Setting[] = [
  {
    key: 'userName',
    read: (astrolabe) => astrolabe.userName,
    write: (astrolabe, value) => {
      if (typeof value === 'string') astrolabe.userName = value;
    },
  },
  {
    key: 'hijriAdjustment',
    read: (astrolabe) => astrolabe.hijriAdjustment,
    write: (astrolabe, value) => {
      if (Number.isInteger(value)) astrolabe.hijriAdjustment = value as number;
    },
  },
  {
    key: 'inscriptionLanguage',
    read: (astrolabe) => astrolabe.inscriptionLanguage,
    write: (astrolabe, value) => {
      if (INSCRIPTION_LANGUAGES.includes(value as InscriptionLanguage)) {
        astrolabe.inscriptionLanguage = value as InscriptionLanguage;
      }
    },
  },
  ...INSCRIPTION_LANGUAGES.flatMap((language): Setting[] => [
    {
      key: `${language}Fonts`,
      read: (astrolabe) => astrolabe.inscriptionFonts[language],
      write: (astrolabe, value) => {
        // Give each astrolabe an independent copy of its font settings.
        if (isFontList(value)) astrolabe.inscriptionFonts[language] = structuredClone(value);
      },
    },
    {
      key: `${language}Signature`,
      read: (astrolabe) => astrolabe.signatureTemplates[language],
      write: (astrolabe, value) => {
        if (typeof value === 'string') astrolabe.signatureTemplates[language] = value;
      },
    },
  ]),
  {
    key: 'locationName',
    read: (astrolabe) => astrolabe.location.locationName,
    write: (astrolabe, value) => {
      if (typeof value === 'string') astrolabe.location.locationName = value;
    },
  },
  {
    key: 'location',
    read: (astrolabe) => astrolabe.location.getDisplayString(),
    write: (astrolabe, value) => {
      const location = typeof value === 'string' ? value.trim().toUpperCase() : '';
      if (Location.isValidLocation(location)) astrolabe.location.setLocation(location);
    },
  },
  {
    key: 'platePlaces',
    read: (astrolabe) => astrolabe.platePlaces.map(savedPlace),
    write: (astrolabe, value) => {
      if (Array.isArray(value)) astrolabe.platePlaces = value.flatMap((place: unknown) => placeOf(place) ?? []);
    },
  },
  {
    key: 'showIn3D',
    read: (astrolabe) => astrolabe.showIn3D,
    write: (astrolabe, value) => {
      if (typeof value === 'boolean') astrolabe.showIn3D = value;
    },
  },
  ...INPUT_CONTROLS.map(controlSetting),
];

/** Apply known settings with valid values. */
function applySettings(astrolabe: Astrolabe, values: Record<string, unknown>): void {
  for (const { key, write } of SETTINGS) {
    if (key in values) write(astrolabe, values[key]);
  }
}

export function applyPreset(astrolabe: Astrolabe, preset: Preset): void {
  applySettings(astrolabe, preset.settings);
}

function createDefaultAstrolabe(preset: Preset): Astrolabe {
  const astrolabe = new Astrolabe();
  applyPreset(astrolabe, preset);
  return astrolabe;
}

/** Load the preset and validate its keys and values. */
export async function loadPreset(id: PresetId): Promise<Preset> {
  const preset = await importPreset(id);
  const astrolabe = createDefaultAstrolabe(preset);
  for (const [key, value] of Object.entries(preset.settings)) {
    const setting = SETTINGS.find((it) => it.key === key);
    if (!setting || JSON.stringify(setting.read(astrolabe)) !== JSON.stringify(value)) {
      throw new Error(`Invalid value for ${key} in preset ${id} (${JSON.stringify(value)})`);
    }
  }
  return preset;
}

/** Save the preset ID and only the settings that differ from its defaults. */
export function collectSavedSettings(astrolabe: Astrolabe, preset: Preset): SavedSettings {
  const defaults = createDefaultAstrolabe(preset);
  const saved: SavedSettings = { preset: preset.id };
  for (const { key, read } of SETTINGS) {
    const value = read(astrolabe);
    if (JSON.stringify(value) !== JSON.stringify(read(defaults))) saved[key] = value;
  }
  return saved;
}

/**
 * Returns the preset ID from saved settings, or the first preset if nothing is saved. Maps IDs from before presets
 * had language variants to the English version. For saved settings with a missing or unknown preset, uses the English
 * basic class preset, which matches the original program's defaults.
 */
export function savedPresetId(saved: unknown): PresetId {
  const id = (saved as { preset?: unknown } | null)?.preset;
  const known = PRESET_IDS.find((it) => it === id || it === `${String(id)}-english`);
  return known ?? (saved === null ? PRESET_IDS[0] : 'preset-basic-class-english');
}

/** Apply the preset first, then restore the saved overrides. */
export function applySavedSettings(astrolabe: Astrolabe, saved: unknown, preset: Preset): void {
  const values = (typeof saved === 'object' && saved !== null && !Array.isArray(saved) ? saved : {}) as Record<
    string,
    unknown
  >;
  applyPreset(astrolabe, preset);
  applySettings(astrolabe, values);
}
