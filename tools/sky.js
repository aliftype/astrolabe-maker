// Run npm run update-sky to rebuild the modern rete's star map.
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { format } from 'prettier';

const CATALOGUE = 'https://vizier.cfa.harvard.edu/ftp/cats/V/50/catalog.gz';
const FIGURES =
  'https://raw.githubusercontent.com/dcf21/astrolabe/ce8134711941c611f61abf4252c7dc5bceca7485/raw_data/constellation_stick_figures.dat';

// Bright Star Catalogue numbers for the names in the inscription catalogues.
const numbers = {
  achernar: 472,
  aldeb: 1457,
  aldebaran: 1457,
  alioth: 4905,
  aliphard: 3748,
  'alpha-centaurus': 5459,
  alpheca: 5793,
  altair: 7557,
  arcturus: 5340,
  bellatrix: 1790,
  betelg: 2061,
  betelgeuse: 2061,
  canopus: 2326,
  capella: 1708,
  deneb: 7924,
  hamal: 617,
  markab: 8781,
  procyon: 2943,
  regulus: 3982,
  rigel: 1713,
  rosalhague: 6556,
  sirius: 2491,
  spica: 5056,
  vega: 7001,
};

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

const [catalogue, figures] = await Promise.all([download(CATALOGUE), download(FIGURES)]);
const rows = gunzipSync(catalogue).toString('ascii').trimEnd().split(/\r?\n/);
if (rows.length !== 9110) throw new Error(`Expected 9110 catalogue entries, got ${rows.length}`);

const points = [];
const indices = new Map();
for (const row of rows) {
  if (!row.slice(75, 90).trim() || !row.slice(102, 107).trim()) continue;
  const magnitude = Number(row.slice(102, 107));
  if (magnitude > 4) continue;
  // J2000 right ascension in hours and declination in degrees.
  const ra = Number(row.slice(75, 77)) + row.slice(77, 79) / 60 + row.slice(79, 83) / 3600;
  const dec = Number(row.slice(84, 86)) + row.slice(86, 88) / 60 + row.slice(88, 90) / 3600;
  indices.set(Number(row.slice(0, 4)), points.length);
  points.push([ra, row[83] === '-' ? -dec : dec, magnitude]);
}
const names = {};
for (const [key, number] of Object.entries(numbers)) {
  if (!indices.has(number)) throw new Error(`Missing star ${number} (${key})`);
  names[key] = indices.get(number);
}

// Constellation coordinates give right ascension in degrees rounded to whole seconds of time. Leave the magnitude
// unset for endpoints without a catalogue match.
function endpoint(ra, dec) {
  const scale = Math.cos((dec * Math.PI) / 180);
  let nearest = -1;
  let distance = 0.005;
  for (const [i, [hours, degrees]] of points.entries()) {
    const d = Math.hypot((ra - hours * 15) * scale, dec - degrees);
    if (d < distance) {
      distance = d;
      nearest = i;
    }
  }
  return nearest === -1 ? points.push([ra / 15, dec]) - 1 : nearest;
}

const lines = figures
  .toString('utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((row) => {
    const coords = row.trim().split(/\s+/).slice(1).map(Number);
    if (coords.length !== 4 || !coords.every(Number.isFinite)) throw new Error(`Invalid constellation line: ${row}`);
    const [ra1, dec1, ra2, dec2] = coords;
    return [endpoint(ra1, dec1), endpoint(ra2, dec2)];
  });
const sky = {
  catalogue: 'Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren, 1991), VizieR V/50',
  figures: 'Constellation figures © 2010–2023 Dominic Ford <https://dcford.org.uk/>, GPL-2.0-or-later',
  names,
  points: points.map((point) => point.map((value) => Number(value.toFixed(5)))),
  lines,
};
const output = await format(JSON.stringify(sky), { parser: 'json', printWidth: 120 });
writeFileSync(new URL('../assets/data/sky.json', import.meta.url), output);
