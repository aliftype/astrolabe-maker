import { Astrolabe, type InscriptionLanguage } from '../astrolabe.ts';
import type { FontFaceInit } from '../graphics/font.ts';
import { INSCRIPTION_LANGUAGES } from '../inscriptions.ts';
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

/** A plate location saved by name and coordinates, e.g. 300345N 0311459E. */
interface SavedPlace {
  name: string;
  location: string;
}

/** Saved settings contain a preset ID and overrides for its defaults. */
export type SavedSettings = Record<string, string | number | boolean | SavedPlace | SavedPlace[] | FontFaceInit[]>;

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
    const fonts = astrolabe.inscriptionFonts[language];
    if (JSON.stringify(fonts) !== JSON.stringify(defaults.inscriptionFonts[language]))
      saved[`${language}Fonts`] = fonts;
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
  if (astrolabe.showIn3D !== defaults.showIn3D) saved.showIn3D = astrolabe.showIn3D;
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
  if (INSCRIPTION_LANGUAGES.includes(values.inscriptionLanguage as InscriptionLanguage)) {
    astrolabe.inscriptionLanguage = values.inscriptionLanguage as InscriptionLanguage;
  }
  for (const language of INSCRIPTION_LANGUAGES) {
    const fonts = values[`${language}Fonts`];
    if (isFontList(fonts)) astrolabe.inscriptionFonts[language] = fonts;
    const signature = values[`${language}Signature`];
    if (typeof signature === 'string') astrolabe.signatureTemplates[language] = signature;
  }
  if (typeof values.locationName === 'string') astrolabe.location.locationName = values.locationName;
  const location = typeof values.location === 'string' ? values.location.trim().toUpperCase() : '';
  if (Location.isValidLocation(location)) astrolabe.location.setLocation(location);
  if (Array.isArray(values.platePlaces)) {
    astrolabe.platePlaces = values.platePlaces.flatMap((place: unknown) => placeOf(place) ?? []);
  }
  if (typeof values.showIn3D === 'boolean') astrolabe.showIn3D = values.showIn3D;

  for (const control of INPUT_CONTROLS) {
    const value = values[settingKey(control)];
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
  }
  return preset;
}
