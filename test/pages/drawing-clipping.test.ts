import { subtract } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import type { PartDrawing } from '../../src/astrolabe.ts';
import { readPartDrawing, readReteDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const material = '<path d="M0 0H20V20H0Z" fill="#b3b3b3"/>';
const crop = '<clipPath id="crop"><rect width="10" height="20"/></clipPath>';
const area = (data: string) => `<path d="${data}" fill="#b3b3b3"/>`;
const line = (data: string) => `<path d="${data}" fill="none" stroke="black"/>`;
const document = (content: string, definitions = crop) =>
  parseDrawing(`<svg xmlns="${SVG}">
  <defs>${definitions}</defs><circle id="frame-mater" r="10"/><g id="throne">${content}</g></svg>`);
const read = (content: string, definitions = crop) => readPartDrawing(document(content, definitions), THRONE_LAYER, 10);

/** Compare filled regions without depending on contour starting points. */
function same(actual: PartDrawing, expected: PartDrawing): void {
  for (const key of ['outline', 'engravedAreas'] as const) {
    expect(subtract(actual[key], false, expected[key], false), key).to.equal('');
    expect(subtract(expected[key], false, actual[key], false), key).to.equal('');
  }
  expect(actual.engravedLines).to.deep.equal(expected.engravedLines);
}

describe('clipping in imported drawings', () => {
  it('clips material, engraved areas and open engraving lines without changing the document', () => {
    const input = document(`<g clip-path="url(#crop)">${material}
      <path d="M0 0H20V10H0Z" fill="black"/>${line('M0 15H20')}</g>`);
    const before = input.toString();
    same(
      readPartDrawing(input, THRONE_LAYER, 10),
      read(`${area('M0 0H10V20H0Z')}
      <path d="M0 0H10V10H0Z" fill="black"/>${line('M0 15H10')}`),
    );
    expect(input.toString()).to.equal(before);
  });

  it('applies a root clip to artwork while keeping the reference circle unchanged', () => {
    const input = document(material);
    input.documentElement.setAttribute('clip-path', 'url(#crop)');
    same(readPartDrawing(input, THRONE_LAYER, 10), read(area('M0 0H10V20H0Z')));
  });

  it('uses inherited clip-rule and raw geometry, regardless of fill, stroke and opacity', () => {
    const data = 'M0 0H20V20H0Z M5 5H15V15H5Z';
    const definitions = `<clipPath id="crop" clip-rule="EVENODD"><path d="${data}"
      fill-rule="nonzero" fill="none" stroke="black" stroke-width="30" opacity="0"/></clipPath>`;
    same(
      read(`<g clip-path="url('#crop')">${material}</g>`, definitions),
      read(`<path d="${data}" fill="#b3b3b3" fill-rule="evenodd"/>`),
    );
  });

  it('unites separate clip children even when their winding directions oppose', () => {
    const definitions =
      '<clipPath id="crop"><path d="M0 0H10V20H0Z"/><path d="M0 0V20H10V0Z"/>' +
      '<rect x="-10" width="10" height="20" transform="scale(-1 1)"/></clipPath>';
    same(read(`<g clip-path="url(#crop)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('positions reused clip shapes and resolves the clip rule for each instance', () => {
    const ring = '<path id="ring" d="M0 0H8V8H0Z M2 2H6V6H2Z" transform="translate(1 1)"/>';
    const clip = `<clipPath id="crop" xmlns:xlink="http://www.w3.org/1999/xlink">
      <use xlink:href="#ring" x="1" transform="scale(2 1)" clip-rule="evenodd"/>
      <use href="#ring" y="10"/></clipPath>`;
    const input = document(
      `<g clip-path="url(#crop)">${material}</g>`,
      `<g display="none" clip-rule="evenodd">${ring}</g>${clip}`,
    );
    const original = input.toString();
    same(readPartDrawing(input, THRONE_LAYER, 10), read(area('M4 1H20V9H4Z M8 3V7H16V3Z M1 11H9V19H1Z')));
    expect(input.toString()).to.equal(original);
  });

  it('uses the referenced shape’s visibility and clips both the shape and its instance', () => {
    const definitions = `<clipPath id="top"><rect width="20" height="5"/></clipPath>
      <clipPath id="left"><rect width="4" height="20"/></clipPath>
      <rect id="tile" width="10" height="10" visibility="visible" clip-path="url(#top)"/>
      <clipPath id="crop"><use href="#tile" x="5" visibility="hidden" clip-path="url(#left)"/>
      <use href="#missing" display="none"/><use href="#missing" visibility="hidden"/></clipPath>`;
    same(read(`<g clip-path="url(#crop)">${material}</g>`, definitions), read(area('M5 0H9V5H5Z')));
  });

  it('scales a shared clip shape to the owner’s bounds', () => {
    const definitions = `<rect id="half" width=".5" height="1"/>
      <clipPath id="crop" clipPathUnits="objectBoundingBox"><use href="#half" x=".25"/></clipPath>`;
    same(read(`<g clip-path="url(#crop)">${material}</g>`, definitions), read(area('M5 0H15V20H5Z')));
  });

  it('composes owner, clipPath and child transforms in their respective coordinate systems', () => {
    const definitions =
      '<clipPath id="crop" transform="translate(1 2)"><rect transform="translate(2 1)" width="4" height="5"/></clipPath>';
    same(
      read(
        `<g transform="translate(3 4)"><g transform="scale(2)" clip-path="url(#crop)">${material}</g></g>`,
        definitions,
      ),
      read(area('M9 10H17V20H9Z')),
    );
  });

  it('fits a clip to each owner before applying the clipPath and owner transforms', () => {
    const definitions = `<clipPath id="crop" clipPathUnits="objectBoundingBox" transform="translate(7 3)">
      <rect width=".25" height="1" transform="translate(.25)"/></clipPath>
      <rect id="tile" x="20" y="10" width="80" height="20" fill="gray"/>`;
    same(
      read(
        '<use href="#tile" x="5" transform="scale(2)" clip-path="url(#crop)"/>' +
          '<rect x="10" y="50" width="40" height="10" fill="gray" clip-path="url(#crop)"/>',
        definitions,
      ),
      read(area('M104 26H144V60H104Z M27 53H37V60H27Z')),
    );
  });

  it('measures a group before clipping and excludes stroke width from its bounds', () => {
    const definitions =
      '<clipPath id="crop" clipPathUnits="objectBoundingBox"><rect width=".5" height="1"/></clipPath>';
    same(
      read(
        `<g clip-path="url(#crop)">${material}<rect x="20" width="4" height="20" fill="none"/>
        ${line('M0 10H20')}</g><path d="M40 0V20" stroke="gray" stroke-width="5" clip-path="url(#crop)"/>`,
        definitions,
      ),
      read(area('M0 0H12V20H0Z') + line('M0 10H12')),
    );
  });

  it('resolves percentages in clip children against the viewport before fitting the clip to the owner', () => {
    const definitions =
      '<clipPath id="crop" clipPathUnits="objectBoundingBox"><rect width="1%" height="1"/></clipPath>';
    same(
      read(`<svg width="50" height="40"><g clip-path="url(#crop)">${material}</g></svg>`, definitions),
      read(area('M0 0H10V20H0Z')),
    );
  });

  it('uses the owner’s bounds for chained clips and the child’s bounds for a clip on a child', () => {
    const half = '<clipPath id="half" clipPathUnits="objectBoundingBox"><rect width=".5" height="1"/></clipPath>';
    const left = '<rect x="4" y="2" width="8" height="12"/>';
    const right = '<rect x="12" y="2" width="8" height="12"/>';
    const whole = `<clipPath id="crop" clip-path="url(#half)">${left}${right}</clipPath>`;
    const child = `<clipPath id="crop">${left.replace('<rect', '<rect clip-path="url(#half)"')}${right}</clipPath>`;
    const clipped = `<g clip-path="url(#crop)">${material}</g>`;
    same(read(clipped, half + whole), read(area('M4 2H10V14H4Z')));
    same(read(clipped, half + child), read(area('M4 2H8V14H4Z M12 2H20V14H12Z')));
  });

  it('intersects ancestor clips even when a child resets its clip', () => {
    const definitions = crop + '<clipPath id="top"><rect width="20" height="10"/></clipPath>';
    for (const reset of ['none', 'initial', 'unset']) {
      same(
        read(
          `<g clip-path="url(#crop)"><g clip-path="${reset}"><g clip-path="url(#top)">${material}</g></g></g>`,
          definitions,
        ),
        read(area('M0 0H10V10H0Z')),
      );
    }
  });

  it('reapplies an explicitly inherited clip in the child coordinate system', () => {
    const content = area('M-10 0H20V20H-10Z');
    same(
      read(`<g clip-path="url(#crop)"><g transform="translate(5)" clip-path="inherit">${content}</g></g>`),
      read(area('M5 0H10V20H5Z')),
    );
    same(read(`<g clip-path="url(#crop)"><g transform="translate(5)">${content}</g></g>`), read(area('M0 0H10V20H0Z')));
  });

  it('moves use-instance clips with x/y and keeps repeated nested instances independent', () => {
    const definitions =
      crop + `<g id="tile">${material}</g><g id="pair"><use href="#tile" clip-path="url(#crop)" x="30" y="40"/></g>`;
    same(
      read('<use href="#pair"/><use href="#pair" x="50"/>', definitions),
      read(area('M30 40H40V60H30Z M80 40H90V60H80Z')),
    );
  });

  it('keeps target clips but excludes the original source parents from clone clipping', () => {
    const definitions = crop + `<g clip-path="url(#missing)"><g id="tile" clip-path="url(#crop)">${material}</g></g>`;
    same(read('<use href="#tile" x="30"/>', definitions), read(area('M30 0H40V20H30Z')));
  });

  it('clips clipPath contents and individual children before uniting their silhouettes', () => {
    const definitions =
      crop +
      `<clipPath id="top"><rect width="20" height="10"/></clipPath>
      <clipPath id="combined" clip-path="url(#top)"><rect width="20" height="20" clip-path="url(#crop)"/>
      <rect x="15" width="5" height="20"/></clipPath>`;
    same(
      read(`<g clip-path="url(#combined)">${material}</g>`, definitions),
      read(area('M0 0H10V10H0Z M15 0H20V10H15Z')),
    );
  });

  it('reads circle, ellipse, polygon and polyline clipping silhouettes', () => {
    for (const [shape, expected] of [
      ['<circle cx="10" cy="10" r="5"/>', 'M5 10H15'],
      ['<ellipse cx="10" cy="10" rx="7" ry="3"/>', 'M3 10H17'],
      ['<polygon points="5,5 15,5 15,15 5,15"/>', 'M5 10H15'],
      ['<polyline points="5,5 15,5 15,15 5,15"/>', 'M5 10H15'],
    ]) {
      const actual = read(
        `${material}<g clip-path="url(#crop)">${line('M0 10H20')}</g>`,
        `<clipPath id="crop">${shape}</clipPath>`,
      );
      same(actual, read(material + line(expected)));
    }
  });

  it('hides earlier engravings only under the clipped material', () => {
    const engraving = '<path d="M0 10H20V15H0Z" fill="black"/>';
    same(
      read(`${material}${line('M0 5H20')}${engraving}<g clip-path="url(#crop)">${material}</g>`),
      read(`${material}${line('M10 5H20')}<path d="M10 10H20V15H10Z" fill="black"/>`),
    );
  });

  it('copies the specified corner radius to the missing one in a clip rectangle', () => {
    const definitions = '<clipPath id="crop"><rect width="10" height="10" rx="50"/></clipPath>';
    const actual = read(`${material}<g clip-path="url(#crop)">${line('M0 1H10')}${line('M0 5H10')}</g>`, definitions);
    // Clamping both radii gives a circle. Allow the same hundredth-point tolerance as other curved drawing tests.
    for (const [index, expected] of [
      [2, 8],
      [0, 10],
    ].entries()) {
      const ends: number[] = [];
      svgpath(actual.engravedLines[index])
        .abs()
        .iterate((segment) => {
          if (['M', 'L', 'H'].includes(segment[0])) ends.push(segment[1]!);
        });
      expect(ends).to.have.length(2);
      ends.forEach((x, i) => expect(x).to.be.closeTo(expected[i], 0.01));
    }
  });

  it('clips the full coloured stroke outline', () => {
    same(
      read('<path d="M-1 -10V30" fill="none" stroke="red" stroke-width="4" clip-path="url(#crop)"/>'),
      read(area('M0 0H1V20H0Z')),
    );
  });

  it('hides paint under empty clips and ignores unused clips', () => {
    const hidden = ['display="none"', 'opacity="0"', 'visibility="hidden"']
      .map((attribute) => `<g ${attribute} clip-path="url(other.svg#crop)">${material}</g>`)
      .join('');
    same(
      read(
        `${material}<g clip-path="url(#empty)">${material}${line('M0 5H20')}</g>${hidden}`,
        '<clipPath id="empty"/><clipPath id="unused"><text>Unused</text></clipPath>',
      ),
      read(material),
    );
  });

  it('honours clip-child visibility while ignoring display on the definition itself', () => {
    const definitions = `<clipPath id="crop" display="none" visibility="hidden">
      <rect xmlns="urn:notes" width="20" height="20" visibility="visible"/>
      <rect width="20" height="20"/><rect width="10" height="20" visibility="visible"/>
      <rect width="20" height="20" visibility="visible" display="none"/></clipPath>`;
    same(read(`<g clip-path="url(#crop)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('keeps hidden star-name and reference guides as uncut geometry', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}"><defs>${crop}</defs>
      <g clip-path="url(#crop)"><circle id="frame-rim-outer" r="10"/></g><g id="rete">${material}</g>
      <g id="names" display="none" clip-path="url(#crop)"><path id="name-line-Sirius" d="M0 0H20"/></g></svg>`);
    expect([...readReteDrawing(input, 10).nameLines]).to.deep.equal([['Sirius', 'M0 0H20']]);
  });

  it('reports unsupported clipping and circular clip references', () => {
    for (const [reference, definitions] of [
      ['url(#crop)', '<clipPath id="crop" clipPathUnits="unknown"><rect width="1" height="1"/></clipPath>'],
      ['inset(0 50% 0 0)', crop],
      ['url(other.svg#crop)', crop],
      ['url(#crop)', '<clipPath id="crop"><text>Cutout</text></clipPath>'],
      ['url(#crop)', '<clipPath id="crop"><use href="#missing"/></clipPath>'],
      ['url(#crop)', '<clipPath id="crop"><use href="other.svg#tile"/></clipPath>'],
      ['url(#crop)', '<clipPath id="crop"><use id="copy" href="#copy"/></clipPath>'],
      ['url(#crop)', '<g id="tile"><rect width="5" height="5"/></g><clipPath id="crop"><use href="#tile"/></clipPath>'],
      [
        'url(#crop)',
        '<clipPath id="crop" clip-path="url(#again)"><rect width="10" height="10"/></clipPath><clipPath id="again" clip-path="url(#crop)"/>',
      ],
    ])
      expect(() => read(`<g clip-path="${reference}">${material}</g>`, definitions)).to.throw();
  });
});
