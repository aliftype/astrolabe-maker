// Rebuild assets/data/cities.json with `npm run update-cities`. GeoNames cities15000 includes capitals and cities
// with over 15,000 inhabitants. Arabic names come from alternateNamesV2.
//
// GeoNames data, CC BY 4.0, https://www.geonames.org.

import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { Unzip, UnzipInflate, strFromU8, unzipSync } from 'fflate';

const DUMP = 'https://download.geonames.org/export/dump/';
const OUTPUT = new URL('../assets/data/cities.json', import.meta.url);

// Correct Arabic names or replace names in other scripts by GeoNames ID. Each comment cites the corresponding
// Wikidata item.
const ARABIC_NAME_OVERRIDES = {
  745044: 'إسطنبول', // Istanbul, Q406
  2538475: 'الرباط', // Rabat, Q3551
  371760: 'كوستي', // Kosti, Q587715
  287830: 'عبري', // ‘Ibrī, Q225376
  267008: 'صور', // Tyre, Q82070
  1153671: 'تشيانغ مي', // Chiang Mai, Q52028
  90026: 'طوز خورماتو', // Ţūz Khūrmātū, Q1023334
  293253: 'يافا', // Jaffa, Q180294
  2468353: 'قفصة', // Gafsa, Q466006
  89570: 'زاخو', // Zaxo, Q167800
  1604870: 'يالا', // Yala, Q1207083
  1513966: 'كولستان', // Guliston, Q609649
  2472431: 'بنقردان', // Ben Gardane, Q1143002
  3353383: 'روندو', // Rundu, Q662291
  2349276: 'أسابا', // Asaba, Q1061665
  110619: 'أبو عريش', // Abū ‘Arīsh, Q97290977
  1150007: 'ترانغ', // Trang, Q1014322
  172082: 'أعزاز', // I‘zāz, Q277674
  1720561: 'كالابان', // Calapan, Q107624
  1130490: 'بل خمري', // Pul-e Khumrī, Q477148
  1145352: 'شاريكار', // Charikar, Q944395
  347236: 'طوخ', // Ţūkh, Q23934694
  1606030: 'سورين', // Surin, Q1207067
  97417: 'جمجمال', // Jamjamāl, Q870475
  359678: 'الطور', // El-Tor, Q867603
  357039: 'فايد', // Fāyīd, Q1383404
  877178: 'كاتيما موليلو', // Katima Mulilo, Q864100
  95788: 'هيت', // Hīt, Q2422345
  163915: 'صوران', // Şūrān, Q7645373
  165060: 'صافيتا', // Şāfītā, Q1002557
  932035: 'تياتيانينغ', // Teyateyaneng, Q844423
  281715: 'صوريف', // Surif City, Q2898863
  1655078: 'موانج إكساي', // Muang Xay, Q1026957
  248299: 'ماحص', // Māḩiş, Q2068805
};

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

/** Stream the ZIP download and process each line as it decompresses. */
async function forEachZippedLine(file, name, callback) {
  const response = await fetch(DUMP + file);
  if (!response.ok) throw new Error(`${file}: ${response.status} ${response.statusText}`);
  const decoder = new TextDecoder();
  let partialLine = '';
  const unzip = new Unzip((entry) => {
    if (entry.name !== name) return;
    entry.ondata = (error, data, final) => {
      if (error) throw error;
      const lines = (partialLine + decoder.decode(data, { stream: !final })).split('\n');
      partialLine = final ? '' : lines.pop();
      for (const line of lines) if (line) callback(line);
    };
    entry.start();
  });
  unzip.register(UnzipInflate);
  for await (const chunk of response.body) unzip.push(chunk);
  unzip.push(new Uint8Array(0), true);
}

// admin1CodesASCII.txt: code (country.admin1), name, ASCII name, geonameid
const regions = new Map(
  parseRows(await download('admin1CodesASCII.txt')).map(([code, name, , id]) => [code, { name, id }]),
);

// cities15000.txt: geonameid, name, asciiname, alternatenames, latitude, longitude, feature class, feature code,
// country code, cc2, admin1 code, admin2 code, admin3 code, admin4 code, population, elevation, dem, timezone,
// modification date
const zip = unzipSync(await download('cities15000.zip'));
const cities = parseRows(zip['cities15000.txt']).map((fields) => ({
  id: fields[0],
  name: fields[1],
  asciiName: fields[2],
  country: fields[8],
  region: regions.get(`${fields[8]}.${fields[10]}`)?.name ?? '',
  regionId: regions.get(`${fields[8]}.${fields[10]}`)?.id,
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

// alternateNamesV2.txt: alternateNameId, geonameid, ISO language, alternate name, isPreferredName, isShortName,
// isColloquial, isHistoric, from, to
const ids = new Set(kept.flatMap((city) => [city.id, city.regionId]));
const arabicNames = new Map();
await forEachZippedLine('alternateNamesV2.zip', 'alternateNamesV2.txt', (line) => {
  const [, id, language] = line.split('\t', 3);
  if (language !== 'ar' || !ids.has(id)) return;
  const [, , , name, isPreferred, isShort, isColloquial, isHistoric] = line.split('\t');
  if (isColloquial || isHistoric) return;
  // Preferred names come first, then full names before short ones.
  const rank = 2 * Number(isPreferred === '1') + Number(isShort !== '1');
  if (rank > (arabicNames.get(id)?.rank ?? -1)) arabicNames.set(id, { name, rank });
});
/**
 * Returns a cleaned Arabic place name from GeoNames, or an empty string
 * for names in other scripts. Removes directional marks, tatweel, vowel
 * marks, text after commas or slashes, and notes in parentheses.
 * Converts alef wasla to alef, and Persian yeh and keheh to Arabic yeh and kaf.
 */
function arabicName(id) {
  const name = (arabicNames.get(id)?.name ?? '')
    .normalize('NFKC')
    .replace(/[\p{Mn}\p{Cf}\u{640}]/gu, '')
    .replace(/\u{671}/gu, '\u{627}')
    .split(/[،,/]/)[0]
    .replace(/\(.*?\)/g, '')
    .replace(/\u{6cc}/gu, '\u{64a}')
    .replace(/\u{6a9}/gu, '\u{643}')
    .trim();
  return /^[\u{621}-\u{63a}\u{641}-\u{64a}\u{660}-\u{669} '’-]+$/u.test(name) ? name : '';
}

// If the Arabic name, region and country match, keep the Arabic name only for the largest city.
const arabicLabels = new Set();
for (const city of kept) {
  city.arabicName = ARABIC_NAME_OVERRIDES[city.id] ?? arabicName(city.id);
  city.arabicRegion = city.region ? arabicName(city.regionId) : '';
  const key = `${city.arabicName}|${city.arabicRegion || city.region}|${city.country}`;
  if (arabicLabels.has(key)) city.arabicName = '';
  if (city.arabicName) arabicLabels.add(key);
}

const rows = kept.map((city) => [
  city.name,
  city.asciiName === city.name ? '' : city.asciiName,
  city.country,
  city.region,
  Number(city.latitude.toFixed(4)),
  Number(city.longitude.toFixed(4)),
  city.arabicName,
  city.arabicRegion,
]);
const json = '[\n' + rows.map((row) => JSON.stringify(row)).join(',\n') + '\n]\n';
mkdirSync(new URL('.', OUTPUT), { recursive: true });
writeFileSync(OUTPUT, json);
console.log(
  `${rows.length} cities (${cities.length - rows.length} duplicates dropped, ${withRegion} with a region, ` +
    `${rows.filter((row) => row[6]).length} with an Arabic name), ` +
    `${Buffer.byteLength(json)} bytes, ${gzipSync(json).length} gzipped`,
);
