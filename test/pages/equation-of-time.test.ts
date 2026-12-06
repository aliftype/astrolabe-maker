import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { equationOfTime, getT } from '../../src/math/astro-math.ts';
import { createBack } from '../../src/pages/back-print-engine.ts';
import { loadFonts, loadKashida } from '../helpers.ts';

const fonts = loadFonts();
loadKashida();

type Point = { x: number; y: number };
const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;

function straightPaths(svg: string): Point[][] {
  return [...svg.matchAll(/<path d="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((path) => /^[ML\d.\s-]+$/.test(path))
    .map((path) =>
      [...path.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map(([, x, y]) => ({
        x: Number(x) - 306,
        y: Number(y) - 396,
      })),
    );
}

function calendarTicks(paths: Point[][]): Point[][] {
  // Skip the 365 daily ticks to reach the longer calendar divisions.
  let ticks: Point[][] = [];
  for (const points of paths) {
    if (points.length === 2 && Math.abs(Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) - 5) < 0.002) {
      ticks.push(points);
      if (ticks.length === 365) return ticks;
    } else {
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

describe('Equation-of-time calendar readings', () => {
  for (const concentricCalendar of [true, false]) {
    for (const [city, location, plateDiameter] of [
      ['Cairo', '300345N 0311459E', 6],
      ['New York', '404251N 0740022W', 8],
      ['Sydney', '335200S 1511200E', 10],
    ] as const) {
      it(`reads each day's correction on the ${concentricCalendar ? 'concentric' : 'offset'} calendar in ${city}`, () => {
        const a = new Astrolabe();
        a.epochYear = 2026;
        a.concentricCalendar = concentricCalendar;
        a.showEquationOfTime = true;
        a.plateDiameter = plateDiameter;
        a.location.setLocation(location);
        const paths = straightPaths(createBack(fonts, a));
        const ticks = calendarTicks(paths);
        const graph = paths.find((points) => points.length === 367);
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
});
