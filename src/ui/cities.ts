import { Location } from '../location.ts';

/** A row of assets/data/cities.json. The most populous cities come first; unused ASCII names and regions are empty. */
export type City = [
  name: string,
  asciiName: string,
  country: string,
  region: string,
  latitude: number,
  longitude: number,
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
  /** Cities whose name, or ASCII name, starts with the query (at least 2 characters), most populous first */
  search(query: string, limit?: number): Suggestion[];
  /** If cities share these coordinates, use the most populous one. */
  labelAt(location: string): string | undefined;
}

const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countryNames = new Map<string, string>();

function countryName(code: string): string {
  let name = countryNames.get(code);
  if (name === undefined) {
    name = displayNames.of(code) ?? code;
    countryNames.set(code, name);
  }
  return name;
}

function label(name: string, region: string, country: string): string {
  return [name, region, countryName(country)].filter(Boolean).join(', ');
}

export function createCitySearch(cities: City[]): CitySearch {
  const entries = cities.map(([name, asciiName, country, region, latitude, longitude]) => ({
    name: name.toLowerCase(),
    asciiName: asciiName.toLowerCase(),
    label: label(name, region, country),
    asciiLabel: asciiName ? label(asciiName, region, country) : '',
    location: Location.toDisplayString(latitude, longitude),
  }));
  const labels = new Map<string, string>();
  for (const { location, label } of entries) if (!labels.has(location)) labels.set(location, label);

  return {
    search(query, limit = 10) {
      const typed = query.trimStart().toLowerCase();
      if (typed.trim().length < 2) return [];
      const found: Suggestion[] = [];
      for (const { name, asciiName, label, asciiLabel, location } of entries) {
        // browsers only show options that start with what was typed, so an ASCII match lists the ASCII spelling
        if (name.startsWith(typed)) found.push({ value: label, label, location });
        else if (asciiName && asciiName.startsWith(typed)) found.push({ value: asciiLabel, label, location });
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
