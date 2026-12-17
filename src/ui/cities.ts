import { DEFAULT_LOCATION } from '../astrolabe.ts';
import { INSCRIPTION_LANGUAGES, inscriptionText } from '../inscriptions.ts';
import { Location } from '../location.ts';
import { formatMessage } from './l10n.ts';

// Use the Cairo translations in the inscription catalogues to avoid loading the full city list at startup.
const cairoNames = new Map<string, string>();
for (const language of INSCRIPTION_LANGUAGES) {
  const city = inscriptionText(language, 'qibla-cities', 'cairo');
  const country = new Intl.DisplayNames([language], { type: 'region' }).of('EG');
  cairoNames.set(language, [city, country].join(formatMessage(language, 'place-separator')));
}

/** Return a translated name only if the coordinates and name still match the default. */
export function defaultCityName(place: Location, language: string): string | undefined {
  if (place.getDisplayString() !== DEFAULT_LOCATION) return;
  if ([...cairoNames.values()].includes(place.locationName)) return cairoNames.get(language);
}

/** City records in descending population order. Empty fields indicate unused spellings or missing translations. */
export type City = [
  name: string,
  asciiName: string,
  country: string,
  region: string,
  latitude: number,
  longitude: number,
  arabicName: string,
  arabicRegion: string,
];

export interface Suggestion {
  /** Matching spelling, starting with the user's input. */
  value: string;
  /** Name to insert, e.g. "Cairo, Egypt". */
  label: string;
  /** Coordinates in ddmmssh dddmmssh format. */
  location: string;
}

export interface CitySearch {
  /** Match at least two characters against localised, original and ASCII names. List larger cities first. */
  search(query: string, limit?: number): Suggestion[];
  /** If cities share these coordinates, use the most populous one. */
  labelAt(location: string): string | undefined;
}

/** Prefer Arabic names when available. Join the city, region and country with the localised separator. */
export function createCitySearch(cities: City[], language: string, separator: string): CitySearch {
  const displayNames = new Intl.DisplayNames([language], { type: 'region' });
  const countryNames = new Map<string, string>();
  const countryName = (code: string): string => {
    let name = countryNames.get(code);
    if (name === undefined) {
      name = displayNames.of(code) ?? code;
      countryNames.set(code, name);
    }
    return name;
  };

  const arabic = language === 'ar';
  const entries = cities.map(([name, asciiName, country, region, latitude, longitude, arabicName, arabicRegion]) => {
    // Try the localised name first.
    const spellings = [...new Set([(arabic && arabicName) || name, name, asciiName])].filter(Boolean);
    const regionName = (arabic && arabicRegion) || region;
    return {
      spellings: spellings.map((spelling) => spelling.toLowerCase()),
      labels: spellings.map((spelling) => [spelling, regionName, countryName(country)].filter(Boolean).join(separator)),
      location: Location.toDisplayString(latitude, longitude),
    };
  });
  const labels = new Map<string, string>();
  for (const entry of entries) if (!labels.has(entry.location)) labels.set(entry.location, entry.labels[0]);

  return {
    search(query, limit = 10) {
      const typed = query.trimStart().toLowerCase();
      if (typed.trim().length < 2) return [];
      const found: Suggestion[] = [];
      for (const { spellings, labels, location } of entries) {
        // Browsers filter by prefix, so show the spelling that matched.
        const matchIndex = spellings.findIndex((spelling) => spelling.startsWith(typed));
        if (matchIndex !== -1) found.push({ value: labels[matchIndex], label: labels[0], location });
        if (found.length === limit) break;
      }
      return found;
    },
    labelAt: (location) => labels.get(location),
  };
}

/**
 * Update blank or automatic names when coordinates change. Clear the name if no city matches. Preserve names entered
 * by hand.
 */
export function nameAfterCoordinateChange(
  name: string,
  from: string,
  to: string,
  labelAt: (location: string) => string | undefined,
): string {
  return name === '' || name === labelAt(from) ? (labelAt(to) ?? '') : name;
}

/** Translate only automatic city names. Keep the current name if no translation is available. */
export function nameAfterLanguageChange(
  name: string,
  location: string,
  fromLabelAt: (location: string) => string | undefined,
  toLabelAt: (location: string) => string | undefined,
): string {
  return name === fromLabelAt(location) ? (toLabelAt(location) ?? name) : name;
}
