import { Astrolabe, type InscriptionLanguage, type LayerThicknesses, MATERIAL_LAYERS } from '../astrolabe.ts';
import type { FontFaceInit } from '../graphics/font.ts';
import { INSCRIPTION_LANGUAGES } from '../inscriptions.ts';
import { Location } from '../location.ts';
import { defaultCityName } from './cities.ts';
import { DRAWING_CONTROLS, type DrawingPart, INPUT_CONTROLS, type InputControl, THICKNESS } from './controls.ts';
import { PRESET_IDS, type Preset, type PresetId, importPreset, presetFileName } from './presets.ts';

const SETTINGS_FORMAT_VERSION = 1;

/** A plate location saved by name and coordinates, e.g. 300345N 0311459E. */
interface SavedPlace {
  name: string;
  location: string;
}

type SavedValue = string | number | boolean | SavedPlace | SavedPlace[] | FontFaceInit[] | LayerThicknesses;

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
    key: control.key,
    read: (astrolabe) => control.get(astrolabe),
    write: (astrolabe, value) => {
      if (control.kind === 'checkbox') {
        if (typeof value === 'boolean') control.set(astrolabe, value);
      } else if (control.kind === 'number') {
        const isNumber = control.takesTenths ? Number.isFinite(value) : Number.isInteger(value);
        if (typeof value === 'number' && isNumber && value >= control.min && value <= (control.max ?? Infinity)) {
          control.set(astrolabe, value);
        }
      } else {
        const match = control.options.find(([option]) => option === value);
        if (match) control.set(astrolabe, match[0]);
      }
    },
  };
}

/** Settings shared by presets, saved files and the browser. */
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
        if (!isFontList(value)) return;
        const faces = structuredClone(value);
        // Older settings have only one number font. Copy it once so the two lists can change independently.
        if (!faces.some(({ family }) => family === 'signature-numbers')) {
          for (const face of faces.filter(({ family }) => family === 'numbers')) {
            faces.push({ ...face, family: 'signature-numbers' });
          }
        }
        astrolabe.inscriptionFonts[language] = faces;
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
  ...INPUT_CONTROLS.map(controlSetting),
  {
    key: 'layerThicknesses',
    read: (a) => ({ ...a.layerThicknesses }),
    write: (a, value) => {
      if (!isRecord(value)) return;
      a.layerThicknesses = {};
      for (const layer of MATERIAL_LAYERS) {
        const thickness = value[layer];
        if (typeof thickness === 'number' && thickness >= THICKNESS.min && thickness <= THICKNESS.max) {
          a.layerThicknesses[layer] = thickness;
        }
      }
    },
  },
  ...DRAWING_CONTROLS.map((control): Setting => ({
    key: control.part,
    read: (astrolabe) => control.get(astrolabe) || control.getForm(astrolabe),
    write: (astrolabe, value) => {
      if (typeof value !== 'string' || !value) return;
      const builtIn = control.forms.some(([form]) => form === value);
      const name = builtIn ? '' : value;
      if (name !== control.get(astrolabe)) astrolabe[`${control.part}Drawing`] = undefined;
      control.set(astrolabe, name);
      if (builtIn) control.setForm?.(astrolabe, value);
    },
  })),
];

/** Embedded font or drawing, stored as a data URL and referenced by filename. */
export interface SettingsFile {
  name: string;
  /** Omit the part for fonts. */
  part?: DrawingPart;
  data: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readSettingsFile(contents: unknown): Pick<Preset, 'settings' | 'files'> {
  if (!isRecord(contents) || !isRecord(contents.settings)) throw new Error('Expected a settings object');
  if ('formatVersion' in contents && contents.formatVersion !== SETTINGS_FORMAT_VERSION) {
    throw new Error(`Unsupported settings file version: ${JSON.stringify(contents.formatVersion)}`);
  }
  const files = (Array.isArray(contents.files) ? contents.files : []).filter(
    (file): file is SettingsFile =>
      typeof file?.name === 'string' &&
      typeof file.data === 'string' &&
      (file.part === undefined || DRAWING_CONTROLS.some(({ part }) => part === file.part)),
  );
  // A file with a single thickness applies it to every layer. Presets can omit material settings altogether.
  const settings = contents.settings;
  return { settings: 'materialThickness' in settings ? { layerThicknesses: {}, ...settings } : settings, files };
}

/** Prefix embedded filenames once to avoid collisions with files of the same name. */
export function prefixedName(prefix: string, name: string): string {
  return name.startsWith(`${prefix}/`) ? name : `${prefix}/${name}`;
}

/** Update font and drawing references to use the prefixed filenames. */
export function withPrefix(
  settings: Record<string, unknown>,
  files: SettingsFile[],
  prefix: string,
): Record<string, unknown> {
  const prefixed = structuredClone(settings);
  for (const { name, part } of files) {
    if (part) {
      if (prefixed[part] === name) prefixed[part] = prefixedName(prefix, name);
      continue;
    }
    for (const language of INSCRIPTION_LANGUAGES) {
      const faces = prefixed[`${language}Fonts`];
      if (!Array.isArray(faces)) continue;
      for (const face of faces) if (face?.source === name) face.source = prefixedName(prefix, name);
    }
  }
  return prefixed;
}

/** Apply known settings with valid values. */
export function applySettings(astrolabe: Astrolabe, values: Record<string, unknown>): void {
  for (const { key, write } of SETTINGS) {
    if (key in values) write(astrolabe, values[key]);
  }
  const { location, inscriptionLanguage } = astrolabe;
  location.locationName = defaultCityName(location, inscriptionLanguage) ?? location.locationName;
}

function applyPreset(astrolabe: Astrolabe, preset: Preset): void {
  applySettings(astrolabe, preset.settings);
}

function createDefaultAstrolabe(preset: Preset): Astrolabe {
  const astrolabe = new Astrolabe();
  applyPreset(astrolabe, preset);
  return astrolabe;
}

/** Validate preset keys and values. Prefix embedded filenames with the preset name. */
export async function loadPreset(id: PresetId): Promise<Preset> {
  const { settings, files } = readSettingsFile(await importPreset(id));
  const preset: Preset = { id, settings: withPrefix(settings, files, presetFileName(id)), files };
  const astrolabe = createDefaultAstrolabe(preset);
  for (const [key, value] of Object.entries(preset.settings)) {
    const setting = SETTINGS.find((it) => it.key === key);
    if (!setting || JSON.stringify(setting.read(astrolabe)) !== JSON.stringify(value)) {
      throw new Error(`Invalid value for ${key} in preset ${id} (${JSON.stringify(value)})`);
    }
  }
  return preset;
}

/** Include every setting in exported files. */
export function collectSettings(astrolabe: Astrolabe) {
  return {
    formatVersion: SETTINGS_FORMAT_VERSION,
    settings: Object.fromEntries(SETTINGS.map(({ key, read }) => [key, read(astrolabe)])),
  };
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

/** Uses the default preset if the saved settings have no recognized preset ID. */
export function savedPresetId(saved: unknown): PresetId {
  const id = (saved as { preset?: unknown } | null)?.preset;
  return PRESET_IDS.find((preset) => preset === id) ?? PRESET_IDS[0];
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
