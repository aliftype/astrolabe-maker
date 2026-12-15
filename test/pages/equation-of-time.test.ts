import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { equationOfTime, getT } from '../../src/math/astro-math.ts';
import { createBack } from '../../src/pages/back-print-engine.ts';
import { loadFonts, loadKashida } from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

type Point = { x: number; y: number };
const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;

function straightPaths(a: Astrolabe): Point[][] {
  const svg = createBack(fonts, a);
  const scale = a.drawingScale;
  return [...svg.matchAll(/<path d="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((path) => /^[ML\d.\s-]+$/.test(path))
    .map((path) =>
      [...path.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map(([, x, y]) => ({
        x: (Number(x) - 306) / scale,
        y: (Number(y) - 396) / scale,
      })),
    );
}

function calendarTicks(paths: Point[][]): Point[][] {
  // The calendar draws its short day ticks before its longer month and day divisions.
  let ticks: Point[][] = [];
  for (const points of paths) {
    if (points.length === 2 && Math.abs(Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) - 5) < 0.002) {
      ticks.push(points);
    } else {
      if (ticks.length >= 365) return ticks;
      ticks = [];
    }
  }
  throw new Error('Calendar day ticks not found');
}

function readingsAtTick(graph: Point[], tick: Point, astrolabe: Astrolabe): number[] {
  const distance = Math.hypot(tick.x, tick.y);
  const ray = { x: tick.x / distance, y: tick.y / distance };
  const outer = astrolabe.backInnerRadius - 13;
  const inner = outer / 4;
  const readings = [];
  for (let i = 1; i < graph.length; i++) {
    const start = graph[i - 1];
    const segment = { x: graph[i].x - start.x, y: graph[i].y - start.y };
    const denominator = cross(ray, segment);
    if (Math.abs(denominator) < 1e-9) continue;
    const fraction = cross(start, ray) / denominator;
    const radius = cross(start, segment) / denominator;
    // SVG coordinates are rounded to three decimal places, so a tick ray can just miss a vertex.
    if (fraction >= -0.001 && fraction <= 1.001 && radius > 0) {
      readings.push((((inner + outer) / 2 - radius) * 34) / (outer - inner));
    }
  }
  return readings;
}

describe('Calendar dates', () => {
  for (const concentricCalendar of [true, false]) {
    for (const year of [2000, 2026, 2028, 2100]) {
      for (const inscriptionLanguage of ['en', 'ar'] as const) {
        it(`aligns ${year} month boundaries on the ${concentricCalendar ? 'concentric' : 'offset'} calendar in ${inscriptionLanguage}`, () => {
          const a = new Astrolabe();
          a.epochYear = year;
          a.concentricCalendar = concentricCalendar;
          a.inscriptionLanguage = inscriptionLanguage;
          if (inscriptionLanguage === 'ar') a.scaleNumerals = 'abjad';
          const paths = straightPaths(a);
          const ticks = calendarTicks(paths);
          const start = paths.indexOf(ticks.at(-1)!) + 1;
          const monthTicks = paths.slice(start, start + 12);
          const dayOfYear = (month: number) => (Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 86400000;
          expect(ticks.length).to.equal(dayOfYear(12));
          monthTicks.forEach((monthTick, month) => {
            const dateTick = ticks[dayOfYear(month)];
            expect(monthTick.length, `month ${month + 1}`).to.equal(2);
            expect(
              Math.hypot(monthTick[1].x - dateTick[1].x, monthTick[1].y - dateTick[1].y),
              `month ${month + 1} starts at day ${dayOfYear(month)}`,
            ).to.be.lessThan(0.002);
          });
        });
      }
    }
  }
});

describe('Equation-of-time calendar readings', () => {
  for (const concentricCalendar of [true, false]) {
    for (const [city, location, plateDiameter] of [
      ['Cairo', '300345N 0311459E', 6],
      ['New York', '404251N 0740022W', 8],
      ['Sydney', '335200S 1511200E', 10],
    ] as const) {
      for (const year of [2026, 2028]) {
        it(`reads each day's correction in ${year} on the ${concentricCalendar ? 'concentric' : 'offset'} calendar in ${city}`, () => {
          const a = new Astrolabe();
          a.epochYear = year;
          a.concentricCalendar = concentricCalendar;
          a.showEquationOfTime = true;
          a.plateDiameter = plateDiameter;
          a.location.setLocation(location);
          const paths = straightPaths(a);
          const ticks = calendarTicks(paths);
          const daysInYear = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
          expect(ticks.length).to.equal(daysInYear);
          const graph = paths.find((points) => points.length === daysInYear + 2);
          expect(graph, 'rendered equation-of-time curve').to.be.an('array');
          const t = getT(a.epochYear);
          for (let day = 0; day < ticks.length; day++) {
            const readings = readingsAtTick(graph!, ticks[day][1], a);
            const expected = equationOfTime(day, t);
            // The offset calendar also puts the following January 1 on the first day's ray.
            const error = Math.min(...readings.map((minutes) => Math.abs(minutes - expected)));
            expect(error, `day ${day}, readings ${readings.join(', ')}; expected ${expected}`).to.be.lessThan(1 / 60);
          }
        });
      }
    }
  }
});
