// Generate assets/data/cities.json, the places suggested for the location name, from GeoNames' cities15000:
// all cities with a population over 15,000, and capitals. GeoNames data is licensed under CC BY 4.0,
// https://www.geonames.org.
// Run with: npm run update-cities

import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { strFromU8, unzipSync } from 'fflate';

const DUMP = 'https://download.geonames.org/export/dump/';
const OUTPUT = new URL('../assets/data/cities.json', import.meta.url);

async function download(file) {
  const response = await fetch(DUMP + file);
  if (!response.ok) throw new Error(`${file}: ${response.status} ${response.statusText}`);
  return new Uint8Array(await response.arrayBuffer());
}

function parseRows(data) {
  return strFromU8(data)
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t'));
}

// admin1CodesASCII.txt: code (country.admin1), name, ASCII name, geonameid
const regions = new Map(parseRows(await download('admin1CodesASCII.txt')).map(([code, name]) => [code, name]));

// cities15000.txt: geonameid, name, asciiname, alternatenames, latitude, longitude, feature class, feature code,
// country code, cc2, admin1 code, admin2 code, admin3 code, admin4 code, population, elevation, dem, timezone,
// modification date
const zip = unzipSync(await download('cities15000.zip'));
const cities = parseRows(zip['cities15000.txt']).map((fields) => ({
  name: fields[1],
  asciiName: fields[2],
  country: fields[8],
  region: regions.get(`${fields[8]}.${fields[10]}`) ?? '',
  latitude: Number(fields[4]),
  longitude: Number(fields[5]),
  population: Number(fields[14]),
}));
cities.sort((a, b) => b.population - a.population || a.name.localeCompare(b.name));

// Show the region only when the local or ASCII name is ambiguous within a country.
const count = (key) => {
  const counts = new Map();
  for (const city of cities) counts.set(key(city), (counts.get(key(city)) ?? 0) + 1);
  return (city) => counts.get(key(city));
};
const nameCount = count((city) => `${city.name}|${city.country}`);
const asciiNameCount = count((city) => `${city.asciiName}|${city.country}`);
let withRegion = 0;
for (const city of cities) {
  if (nameCount(city) > 1 || asciiNameCount(city) > 1) withRegion++;
  else city.region = '';
}

// When cities share a name, region, and country, keep the most populous.
const labels = new Set();
const kept = cities.filter((city) => {
  const keys = [city.name, city.asciiName].map((name) => `${name}|${city.region}|${city.country}`);
  if (keys.some((key) => labels.has(key))) return false;
  for (const key of keys) labels.add(key);
  return true;
});

const rows = kept.map((city) => [
  city.name,
  city.asciiName === city.name ? '' : city.asciiName,
  city.country,
  city.region,
  Number(city.latitude.toFixed(4)),
  Number(city.longitude.toFixed(4)),
]);
const json = '[\n' + rows.map((row) => JSON.stringify(row)).join(',\n') + '\n]\n';
mkdirSync(new URL('.', OUTPUT), { recursive: true });
writeFileSync(OUTPUT, json);
console.log(
  `${rows.length} cities (${cities.length - rows.length} duplicates dropped, ${withRegion} with a region), ` +
    `${Buffer.byteLength(json)} bytes, ${gzipSync(json).length} gzipped`,
);
