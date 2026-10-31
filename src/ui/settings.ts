import { Astrolabe, type InscriptionLanguage } from '../astrolabe.ts';
import { INSCRIPTION_GENERICS } from '../inscriptions.ts';
import { Location } from '../location.ts';
import { INPUT_CONTROLS, type InputControl } from './controls.ts';
import { PRESETS, type Preset, applyPreset } from './presets.ts';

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
  applyPreset(astrolabe, preset);
  return astrolabe;
}

const INSCRIPTION_LANGUAGES = Object.keys(INSCRIPTION_GENERICS) as InscriptionLanguage[];

/** A plate location saved by name and coordinates, e.g. 300345N 0311459E. */
interface SavedPlace {
  name: string;
  location: string;
}

/** Saved settings contain a preset ID and overrides for its defaults. */
export type SavedSettings = Record<string, string | number | boolean | SavedPlace | SavedPlace[]>;

function savedPlace(place: Location): SavedPlace {
  return { name: place.locationName, location: place.getDisplayString() };
}

/** Return undefined for an invalid place. */
function placeOf(saved: unknown): Location | undefined {
  const { name, location } = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  if (typeof name !== 'string' || typeof location !== 'string' || !Location.isValidLocation(location)) return;
  return Location.at(location, name);
}

/** Save the preset ID and only the settings that differ from its defaults. */
export function collectSavedSettings(astrolabe: Astrolabe, preset: Preset = PRESETS[0]): SavedSettings {
  const defaults = createDefaultAstrolabe(preset);
  const saved: SavedSettings = {};
  if (preset !== PRESETS[0]) saved.preset = preset.id;
  if (astrolabe.userName !== defaults.userName) saved.userName = astrolabe.userName;
  if (astrolabe.hijriAdjustment !== defaults.hijriAdjustment) saved.hijriAdjustment = astrolabe.hijriAdjustment;
  if (astrolabe.inscriptionLanguage !== defaults.inscriptionLanguage) {
    saved.inscriptionLanguage = astrolabe.inscriptionLanguage;
  }
  for (const language of INSCRIPTION_LANGUAGES) {
    const font = astrolabe.inscriptionFonts[language];
    if (font !== defaults.inscriptionFonts[language]) saved[`${language}Font`] = font;
    const features = astrolabe.inscriptionFeatures[language].join(' ');
    if (features !== defaults.inscriptionFeatures[language].join(' ')) saved[`${language}Features`] = features;
    const numberFeatures = astrolabe.inscriptionNumberFeatures[language].join(' ');
    if (numberFeatures !== defaults.inscriptionNumberFeatures[language].join(' ')) {
      saved[`${language}NumberFeatures`] = numberFeatures;
    }
    const signature = astrolabe.signatureTemplates[language];
    if (signature !== defaults.signatureTemplates[language]) saved[`${language}Signature`] = signature;
  }
  if (astrolabe.location.locationName !== defaults.location.locationName) {
    saved.locationName = astrolabe.location.locationName;
  }
  if (astrolabe.location.getDisplayString() !== defaults.location.getDisplayString()) {
    saved.location = astrolabe.location.getDisplayString();
  }
  if (astrolabe.platePlaces.length > 0) saved.platePlaces = astrolabe.platePlaces.map(savedPlace);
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
  const preset = PRESETS.find(({ id }) => id === values.preset) ?? PRESETS[0];
  applyPreset(astrolabe, preset);
  if (typeof values.userName === 'string') astrolabe.userName = values.userName;
  if (Number.isInteger(values.hijriAdjustment)) astrolabe.hijriAdjustment = values.hijriAdjustment as number;
  if (values.inscriptionLanguage === 'english' || values.inscriptionLanguage === 'arabic') {
    astrolabe.inscriptionLanguage = values.inscriptionLanguage;
  }
  for (const language of INSCRIPTION_LANGUAGES) {
    const font = values[`${language}Font`];
    if (typeof font === 'string') astrolabe.inscriptionFonts[language] = font;
    const features = values[`${language}Features`];
    if (typeof features === 'string' && /^([0-9A-Za-z]{4}( |$))*$/.test(features)) {
      astrolabe.inscriptionFeatures[language] = features.split(' ').filter(Boolean);
    }
    const numberFeatures = values[`${language}NumberFeatures`];
    if (typeof numberFeatures === 'string' && /^([0-9A-Za-z]{4}( |$))*$/.test(numberFeatures)) {
      astrolabe.inscriptionNumberFeatures[language] = numberFeatures.split(' ').filter(Boolean);
    }
    const signature = values[`${language}Signature`];
    if (typeof signature === 'string') astrolabe.signatureTemplates[language] = signature;
  }
  if (typeof values.locationName === 'string') astrolabe.location.locationName = values.locationName;
  const location = typeof values.location === 'string' ? values.location.trim().toUpperCase() : '';
  if (Location.isValidLocation(location)) astrolabe.location.setLocation(location);
  if (Array.isArray(values.platePlaces)) {
    astrolabe.platePlaces = values.platePlaces.flatMap((place: unknown) => placeOf(place) ?? []);
  }

  for (const control of INPUT_CONTROLS) {
    const value = values[settingKey(control)];
    if (control.kind === 'checkbox') {
      if (typeof value === 'boolean') control.set(astrolabe, value);
    } else if (control.kind === 'number') {
      if (typeof value === 'number' && Number.isInteger(value) && value >= control.min && value <= control.max) {
        control.set(astrolabe, value);
      }
    } else {
      const match = control.options.find(([option]) => option === value);
      if (match) control.set(astrolabe, match[0]);
    }
  }
  return preset;
}
