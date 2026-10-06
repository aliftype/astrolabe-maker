import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Astrolabe, type DegreeInterval } from '../src/astrolabe.ts';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const CASES_DIR = path.join(ROOT, 'test', 'cases');

export interface TestCase {
  name: string;
  components: string[];
  settings: Record<string, string | number | boolean>;
}

export function loadCases(): TestCase[] {
  return readdirSync(CASES_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      name: path.basename(file, '.json'),
      ...JSON.parse(readFileSync(path.join(CASES_DIR, file), 'utf8')),
    }));
}

export function makeAstrolabe(settings: TestCase['settings'], epochYear: number): Astrolabe {
  const astrolabe = new Astrolabe();
  astrolabe.epochYear = epochYear;
  for (const [key, value] of Object.entries(settings)) {
    if (key === 'location') {
      astrolabe.location.setLocation(String(value));
    } else if (key === 'locationName') {
      astrolabe.location.locationName = String(value);
    } else if (key === 'degreeInterval') {
      astrolabe.setDegreeInterval(value as DegreeInterval);
    } else if (key in astrolabe) {
      (astrolabe as unknown as Record<string, unknown>)[key] = value;
    } else {
      throw new Error(`Unknown setting ${key}`);
    }
  }
  return astrolabe;
}
