import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import * as FrontPrintEngine from '../../src/pages/front-print-engine.ts';
import { loadFonts } from '../helpers.ts';

const fonts = loadFonts();

function front(location: string, showAllTwilightLines: boolean): { a: Astrolabe; svg: string } {
  const a = new Astrolabe();
  a.location.setLocation(location);
  a.showAllTwilightLines = showAllTwilightLines;
  return { a, svg: FrontPrintEngine.createFront(fonts, a) };
}

function fmt(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

/** The paths drawn under the even-odd clip of the twilight lines */
function twilightLines(svg: string): string {
  const id = svg.match(/<clipPath id="(clip\d+)"[^>]*><path d="[^"]*" clip-rule="evenodd"\/>/)?.[1];
  expect(id, 'the twilight clip').to.be.a('string');
  const start = svg.indexOf(`<g clip-path="url(#${id})">`);
  return svg.slice(svg.indexOf('\n', start) + 1, svg.indexOf('</g>', start));
}

function circle(r: number): string {
  return `M${fmt(306 + r)} 396L${fmt(306 + r)} 396A${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(306 - r)} 396A${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(306 + r)} 396`;
}

describe('FrontPrintEngine', () => {
  // Twilight lines stay between the tropics, the limits of the Sun's path.
  it('twilight lines are clipped to the ring between the tropics', () => {
    for (const [all, lines] of [
      [false, 1],
      [true, 3],
    ] as const) {
      const { a, svg } = front('400000N 0800809W', all);
      const ring = circle(a.capricornRadius).replace(/^M\S+ 396L/, 'M') + circle(a.cancerRadius);
      const id = svg.match(
        new RegExp(`<clipPath id="(clip\\d+)" clip-path="url\\(#clip0\\)"><path d="${ring}" clip-rule="evenodd"/>`),
      )?.[1];
      expect(id, 'the ring clip').to.be.a('string');
      const group = svg.slice(svg.indexOf(`<g clip-path="url(#${id})">`)).split('</g>')[0];
      expect(group.match(/stroke-dasharray="4 4"/g)?.length).to.equal(lines);
    }
  });

  // At altitude −latitude the almucantar passes through the projection pole and projects to a straight line.
  it('a twilight line through the south celestial pole is straight', () => {
    const cases = [
      ['180000N 0800809W', false, 18],
      ['180000S 0800809W', false, 18],
      ['120000N 0800809W', true, 12],
      ['060000N 0800809W', true, 6],
    ] as const;
    for (const [location, all, latitude] of cases) {
      const { a, svg } = front(location, all);
      expect(svg, location).to.not.match(/NaN|Infinity/);
      const y = fmt(396 + a.equatorRadius * Math.tan((latitude * Math.PI) / 180));
      expect(svg, location).to.include(
        `d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`,
      );
    }
  });

  it('approximates twilight arcs near the south celestial pole with straight lines', () => {
    for (const location of ['175959N 0800809W', '180001N 0800809W']) {
      const { a, svg } = front(location, false);
      expect(svg, location).to.not.match(/NaN|Infinity/);
      const y = fmt(396 + a.equatorRadius * Math.tan((((a.location.latitude + 18) / 2) * Math.PI) / 180));
      expect(svg, location).to.include(
        `d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`,
      );
    }
  });

  it('uses the same twilight curves at equal northern and southern latitudes', () => {
    for (const all of [false, true]) {
      const south = twilightLines(front('333900S 1511200E', all).svg);
      expect(south, `all lines: ${all}`).to.equal(twilightLines(front('333900N 1511200E', all).svg));
      expect(south.match(/stroke-dasharray/g)?.length).to.equal(all ? 3 : 1);
    }
  });

  /**
   * The Sun's apparent declination and local hour angle in degrees at 33°39'S 151°12'E, from JPL Horizons,
   * at the moments its centre is 6, 12 and 18 degrees below the horizon (Horizons has the elevation within
   * 0.0005 degrees of that) on the evenings of 20 March, 21 June and 21 December 2026
   */
  const SOUTHERN_TWILIGHT = [
    [-0.10131, 97.28205, 6],
    [-0.09335, 104.52812, 12],
    [-0.08531, 111.8525, 18],
    [23.43929, 81.27211, 6],
    [23.43919, 89.0616, 12],
    [23.43909, 96.66142, 18],
    [-23.43498, 115.17553, 6],
    [-23.43495, 124.10782, 12],
    [-23.43493, 133.87833, 18],
  ];

  it('the Sun is on the southern twilight lines when twilight ends', () => {
    const { a, svg } = front('333900S 1511200E', true);
    const lines = [...twilightLines(svg).matchAll(/d="M(\S+) (\S+)A(\S+) \S+ 0 0 1 (\S+) \S+A/g)].map(
      ([, x0, y0, r, x1]) => ({ x: (Number(x0) + Number(x1)) / 2, y: Number(y0), r: Number(r) }),
    );
    for (const [declination, hourAngle, depression] of SOUTHERN_TWILIGHT) {
      // where the southern rete puts the Sun
      const radius = a.equatorRadius * Math.tan((((90 + declination) / 2) * Math.PI) / 180);
      const x = 306 + radius * Math.sin((hourAngle * Math.PI) / 180);
      const y = 396 - radius * Math.cos((hourAngle * Math.PI) / 180);
      const line = lines[depression / 6 - 1];
      const off = Math.hypot(x - line.x, y - line.y) - line.r;
      expect(
        Math.abs(off),
        `-${depression}° at declination ${declination}: the Sun is ${off} pt off the line`,
      ).to.be.lessThan(0.01);
    }
  });

  // Starting at -90° with a 10° interval gave the meridian an infinite arc radius.
  it('azimuth lines skip the meridian', () => {
    for (const latitude of ['000000N', '500000N', '590000N', '590000S', '820000N', '860000S']) {
      const a = new Astrolabe();
      a.location.setLocation(`${latitude} 0800809W`);
      a.degreeInterval = 10;
      const svg = FrontPrintEngine.createFront(fonts, a);
      expect(svg, latitude).to.not.match(/NaN/);
      const radii = [...svg.matchAll(/A([\d.e+]+) /g)].map((m) => Number(m[1]));
      expect(Math.max(...radii), `${latitude}: largest arc radius ${Math.max(...radii)}`).to.be.lessThan(1e6);
    }
  });

  it('writes the plate inscription in abjad: latitude and length of the longest day', () => {
    const a = new Astrolabe();
    a.location.setLocation('300345N 0311459E');
    expect(FrontPrintEngine.arabicPlateInscription(a)).to.deep.equal(['عرض ل ج', 'ساعاته يج نو']);
    a.location.setLocation('335500S 0182500E');
    expect(FrontPrintEngine.arabicPlateInscription(a)).to.deep.equal(['عرض لج نه جنوبي', 'ساعاته يد يو']);
  });

  it('sets Arabic inscriptions in the Astrolabe font, right to left', () => {
    const a = new Astrolabe();
    a.inscriptionLanguage = 'arabic';
    const svg = FrontPrintEngine.createFront(fonts, a);
    expect(svg).to.match(/<text [^>]*font-family="Astrolabe" direction="rtl" xml:lang="ar"[^>]*>عرض /);
    expect(svg).to.not.include('°');
  });
});
