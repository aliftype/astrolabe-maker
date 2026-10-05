import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Astrolabe } from '../../../../src/Astrolabe.ts';
import { FrontPrintEngine } from '../../../../src/generator/printengines/svg/FrontPrintEngine.ts';
import { loadFont } from '../../../helpers.ts';

const font = loadFont();

function front(location: string, showAllTwilightLines: boolean): { a: Astrolabe; svg: string } {
  const a = new Astrolabe();
  a.location.setLocation(location);
  a.showAllTwilightLines = showAllTwilightLines;
  return { a, svg: new FrontPrintEngine(font).createFront(a) };
}

function fmt(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

function circle(r: number): string {
  return `M${fmt(306 + r)} 396L${fmt(306 + r)} 396A${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(306 - r)} 396A${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(306 + r)} 396`;
}

// Twilight lines stay between the tropics, the limits of the Sun's path.
test('twilight lines are clipped to the ring between the tropics', () => {
  for (const [all, lines] of [[false, 1], [true, 3]] as const) {
    const { a, svg } = front('400000N 0800809W', all);
    const ring = circle(a.capricornRadius).replace(/^M\S+ 396L/, 'M') + circle(a.cancerRadius);
    const id = svg.match(new RegExp(`<clipPath id="(clip\\d+)" clip-path="url\\(#clip0\\)"><path d="${ring}" clip-rule="evenodd"/>`))?.[1];
    assert.ok(id, 'the ring clip');
    const group = svg.slice(svg.indexOf(`<g clip-path="url(#${id})">`)).split('</g>')[0];
    assert.equal(group.match(/stroke-dasharray="4 4"/g)?.length, lines);
  }
});

// At altitude −latitude the almucantar passes through the projection pole and projects to a straight line.
test('a twilight line through the south celestial pole is straight', () => {
  const cases = [['180000N 0800809W', false, 18], ['180000S 0800809W', false, 18], ['120000N 0800809W', true, 12], ['060000N 0800809W', true, 6]] as const;
  for (const [location, all, latitude] of cases) {
    const { a, svg } = front(location, all);
    assert.doesNotMatch(svg, /NaN|Infinity/, location);
    const y = fmt(396 + a.equatorRadius * Math.tan((latitude * Math.PI) / 180));
    assert.ok(svg.includes(`d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`), location);
  }
});

test('approximates twilight arcs near the south celestial pole with straight lines', () => {
  for (const location of ['175959N 0800809W', '180001N 0800809W']) {
    const { a, svg } = front(location, false);
    assert.doesNotMatch(svg, /NaN|Infinity/, location);
    const y = fmt(396 + a.equatorRadius * Math.tan(((a.location.latitude + 18) / 2) * Math.PI / 180));
    assert.ok(svg.includes(`d="M${fmt(306 - a.capricornRadius)} ${y}L${fmt(306 + a.capricornRadius)} ${y}"`), location);
  }
});
