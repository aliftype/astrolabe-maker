import { flatten, subtract } from 'pathops';
import svgpath from 'svgpath';
import { describe, expect, it } from 'vitest';

import type { PartDrawing } from '../../src/astrolabe.ts';
import { readPartDrawing, readReteDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const material = '<rect width="20" height="20" fill="gray"/>';
const white = '<rect width="20" height="20" fill="white"/>';
const area = (data: string) => `<path d="${data}" fill="gray"/>`;
const line = (data: string) => `<path d="${data}" fill="none" stroke="black"/>`;
const mask = (contents: string, attributes = 'maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"') =>
  `<mask id="mask" ${attributes}>${contents}</mask>`;
const document = (content: string, definitions = '') =>
  parseDrawing(`<svg xmlns="${SVG}" viewBox="0 0 100 100" width="100" height="100">
    <defs>${definitions}</defs><circle id="frame-mater" r="10"/><g id="throne">${content}</g></svg>`);
const read = (content: string, definitions = '') => readPartDrawing(document(content, definitions), THRONE_LAYER, 10);

/** Merge horizontal fragments so clipping may split or reorder a line without changing the comparison. */
function intervals(data: string[]): number[][] {
  const pieces: number[][] = [];
  for (const path of data) {
    let previous = [0, 0];
    svgpath(flatten(path, 0.001))
      .abs()
      .iterate((segment) => {
        const next = [segment[1]!, segment[2]!];
        if (segment[0] === 'L') {
          expect(next[1]).to.be.closeTo(previous[1], 0.001);
          pieces.push([next[1], Math.min(previous[0], next[0]), Math.max(previous[0], next[0])]);
        } else expect(segment[0]).to.equal('M');
        previous = next;
      });
  }
  pieces.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: number[][] = [];
  for (const piece of pieces) {
    const previous = merged.at(-1);
    if (previous && Math.abs(previous[0] - piece[0]) < 0.001 && previous[2] >= piece[1] - 0.001)
      previous[2] = Math.max(previous[2], piece[2]);
    else merged.push([...piece]);
  }
  return merged.map((piece) => piece.map((value) => Math.round(value * 1000) / 1000));
}

function same(actual: PartDrawing, expected: PartDrawing): void {
  for (const key of ['outline', 'engravedAreas'] as const) {
    expect(subtract(actual[key], false, expected[key], false), key).to.equal('');
    expect(subtract(expected[key], false, actual[key], false), key).to.equal('');
  }
  expect(intervals(actual.engravedLines)).to.deep.equal(intervals(expected.engravedLines));
}

describe('vector masks in imported drawings', () => {
  it('masks material and both kinds of engraving without mutating the document', () => {
    const definitions = mask(white + '<rect x="5" y="5" width="10" height="10" fill="black"/>');
    const input = document(
      `<g mask="url(#mask)">${material}<rect width="20" height="10" fill="black"/>${line('M0 10H20')}</g>`,
      definitions,
    );
    const source = input.toString();
    same(
      readPartDrawing(input, THRONE_LAYER, 10),
      read(
        area('M0 0H20V20H0Z M5 5V15H15V5Z') +
          '<path d="M0 0H20V10H15V5H5V10H0Z" fill="black"/>' +
          line('M0 10H5M15 10H20'),
      ),
    );
    expect(input.toString()).to.equal(source);
  });

  it('paints mask children in order, including white that restores an earlier black cutout', () => {
    const definitions = mask(
      white + '<rect x="5" width="10" height="20" fill="black"/>' + '<rect x="8" width="4" height="20" fill="white"/>',
    );
    same(
      read(`<g mask="url(#mask)">${material}</g>`, definitions),
      read(area('M0 0H5V20H0Z M8 0H12V20H8Z M15 0H20V20H15Z')),
    );
  });

  it('uses mask fill rules, including holes in white paint', () => {
    const shape = 'M0 0H20V20H0Z M5 5H15V15H5Z';
    same(
      read(`<g mask="url(#mask)">${material}</g>`, mask(`<path d="${shape}" fill="white" fill-rule="evenodd"/>`)),
      read(`<path d="${shape}" fill="gray" fill-rule="evenodd"/>`),
    );
  });

  it('honours a percentage stroke width when a black line cuts through a white mask', () => {
    const slit = '<path d="M10 0V20" fill="none" stroke="black" stroke-width="4%"/>';
    const masked = read(`<g mask="url(#mask)">${material}</g>`, mask(white + slit));
    same(masked, read(area('M0 0H8V20H0Z M12 0H20V20H12Z')));
  });

  it('outlines white and black mask strokes before combining them with fills', () => {
    const definitions = mask(white + '<path d="M10 0V20" fill="none" stroke="black" stroke-width="4"/>');
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M0 0H8V20H0Z M12 0H20V20H12Z')));
    same(
      read(
        `<g mask="url(#mask)">${material}</g>`,
        mask('<path d="M10 0V20" fill="none" stroke="white" stroke-width="4"/>'),
      ),
      read(area('M8 0H12V20H8Z')),
    );
  });

  it('limits user-space mask content to the explicit mask region', () => {
    const definitions = mask(white, 'maskUnits="userSpaceOnUse" x="3" y="4" width="8" height="9"');
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M3 4H11V13H3Z')));
  });

  it.each([
    'maskUnits="objectBoundingBox" x="0.25" y="0" width="0.5" height="1"',
    'x="25%" y="0%" width="50%" height="100%"',
  ])('maps bounding-box mask region coordinates to the owner: %s', (attributes) => {
    const definitions = mask('<rect width="100" height="100" fill="white"/>', attributes);
    same(
      read('<rect x="10" y="20" width="40" height="20" fill="gray" mask="url(#mask)"/>', definitions),
      read(area('M20 20H40V40H20Z')),
    );
  });

  it('defaults the mask region to the owner’s box but leaves mask content in user coordinates', () => {
    const definitions = mask('<rect x="10" y="20" width="20" height="20" fill="white"/>', '');
    same(
      read('<rect x="10" y="20" width="40" height="20" fill="gray" mask="url(#mask)"/>', definitions),
      read(area('M10 20H30V40H10Z')),
    );
  });

  it('pads the default region by ten percent of the geometric box, excluding stroke width', () => {
    const definitions = mask('<rect x="-20" y="-20" width="60" height="60" fill="white"/>', '');
    same(
      read('<rect width="20" height="20" fill="none" stroke="gray" stroke-width="10" mask="url(#mask)"/>', definitions),
      read(area('M-2 -2H22V22H-2Z M5 5V15H15V5Z')),
    );
  });

  it('resolves user-space percentage regions against the current SVG viewport', () => {
    const definitions = mask(
      '<rect width="100" height="100" fill="white"/>',
      'maskUnits="userSpaceOnUse" x="10%" y="20%" width="30%" height="40%"',
    );
    same(
      read('<rect width="100" height="100" fill="gray" mask="url(#mask)"/>', definitions),
      read(area('M10 20H40V60H10Z')),
    );
  });

  it('maps objectBoundingBox mask content separately from a user-space mask region', () => {
    const definitions = mask(
      '<rect width="0.5" height="1" fill="white"/>',
      'maskUnits="userSpaceOnUse" maskContentUnits="objectBoundingBox" x="0" y="0" width="100" height="100"',
    );
    same(
      read('<rect x="10" y="20" width="40" height="20" fill="gray" mask="url(#mask)"/>', definitions),
      read(area('M10 20H30V40H10Z')),
    );
  });

  it('uses the whole group’s bounding box before applying its transform', () => {
    const definitions = mask('<rect width="0.5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
    const content =
      '<g mask="url(#mask)" transform="translate(3 4) scale(2)">' +
      '<rect x="10" y="20" width="10" height="10" fill="gray"/><rect x="30" y="20" width="10" height="10" fill="gray"/></g>';
    same(read(content, definitions), read(area('M23 44H43V64H23Z')));
  });

  it('composes transforms on the owner and the mask’s groups and clones', () => {
    const definitions =
      '<rect id="window" width="4" height="5"/>' +
      mask('<g transform="translate(2 1)" fill="white"><use href="#window" x="1" y="2"/></g>');
    same(
      read(`<g transform="translate(3 4)"><g transform="scale(2)" mask="url(#mask)">${material}</g></g>`, definitions),
      read(area('M9 10H17V20H9Z')),
    );
  });

  it('offsets the mask by the use position and ignores the source’s original parents', () => {
    const definitions =
      mask('<rect width="10" height="20" fill="white"/>') + `<g mask="url(#unused)"><g id="tile">${material}</g></g>`;
    same(
      read(
        '<use href="#tile" x="30" y="40" mask="url(#mask)"/><use href="#tile" x="60" mask="url(#mask)"/>',
        definitions,
      ),
      read(area('M30 40H40V60H30Z M60 0H70V20H60Z')),
    );
  });

  it('intersects masks with clipping on the owner and inside the mask', () => {
    const definitions =
      '<clipPath id="crop"><rect width="12" height="20"/></clipPath>' +
      mask('<g clip-path="url(#crop)"><rect width="20" height="10" fill="white"/></g>');
    same(read(`<g mask="url(#mask)" clip-path="url(#crop)">${material}</g>`, definitions), read(area('M0 0H12V10H0Z')));
  });

  it('computes the owner’s bounding box before clipping it', () => {
    const definitions =
      '<clipPath id="crop"><rect width="10" height="20"/></clipPath>' +
      mask('<rect width="0.5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
    same(read(`<g mask="url(#mask)" clip-path="url(#crop)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('applies nested masks before the masked child is painted into its parent mask', () => {
    const definitions =
      '<mask id="inner" maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"><rect width="10" height="20" fill="white"/></mask>' +
      mask(`<g mask="url(#inner)">${white}</g>`);
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('uses masked material when later shapes cover earlier engravings', () => {
    const definitions = mask('<rect x="5" width="10" height="20" fill="white"/>');
    same(
      read(`${material}${line('M0 10H20')}<g mask="url(#mask)">${material}</g>`, definitions),
      read(material + line('M0 10H5M15 10H20')),
    );
  });

  it('uses alpha alone for alpha masks, including opaque black and grey', () => {
    const definitions = mask(
      '<rect width="10" height="20" fill="black"/><rect x="10" width="5" height="20" fill="#888"/>',
      'maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20" style="mask-type:alpha"',
    );
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M0 0H15V20H0Z')));
  });

  it('resolves inherited currentColor within a mask', () => {
    const definitions = mask('<g color="#fff" fill="currentColor"><rect width="10" height="20"/></g>');
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('ignores fully transparent and hidden mask paint while allowing visible children', () => {
    const definitions = mask(
      '<g visibility="hidden"><rect width="20" height="20" fill="white"/>' +
        '<rect width="10" height="20" fill="white" visibility="visible"/></g>' +
        '<g opacity="0"><rect width="20" height="20" fill="url(#missing)"/><image href="missing.png"/></g>' +
        '<rect width="20" height="20" fill="black" fill-opacity="0%"/>' +
        '<rect width="20" height="20" fill="black" display="none"/>' +
        '<rect width="20" height="20" fill="#0000"/>',
    );
    same(read(`<g mask="url(#mask)">${material}</g>`, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('hides all paint under empty or black luminance masks', () => {
    for (const contents of ['', '<rect width="20" height="20" fill="black"/>']) {
      same(
        read(
          `${material}<g mask="url(#mask)">${line('M0 10H20')}<rect width="20" height="10" fill="black"/></g>`,
          mask(contents),
        ),
        read(material),
      );
    }
  });

  it.each([
    '<rect width="20" height="20" fill="#888"/>',
    '<rect width="20" height="20" fill="white" opacity="0.5"/>',
    '<rect width="20" height="20" fill="black" fill-opacity="0.5"/>',
    '<g opacity="0.5"><rect width="20" height="20" fill="white"/></g>',
    '<rect width="20" height="20" fill="url(#gradient)"/>',
    '<image href="mask.png" width="20" height="20"/>',
  ])('reports mask paint that cannot be represented as an exact vector cutout: %s', (contents) => {
    const definitions = '<linearGradient id="gradient"><stop stop-color="white"/></linearGradient>' + mask(contents);
    expect(() => read(`<g mask="url(#mask)">${material}</g>`, definitions)).to.throw();
  });

  it('rejects partial opacity in alpha masks', () => {
    const definitions = mask(
      '<rect width="20" height="20" fill="black" fill-opacity="0.5"/>',
      'mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"',
    );
    expect(() => read(`<g mask="url(#mask)">${material}</g>`, definitions)).to.throw();
  });

  it('reports missing, external and circular mask references', () => {
    for (const reference of ['url(#missing)', 'url(other.svg#mask)'])
      expect(() => read(`<g mask="${reference}">${material}</g>`)).to.throw(/mask/i);
    const definitions =
      mask('<rect width="20" height="20" fill="white" mask="url(#again)"/>') +
      '<mask id="again"><rect width="20" height="20" fill="white" mask="url(#mask)"/></mask>';
    expect(() => read(`<g mask="url(#mask)">${material}</g>`, definitions)).to.throw(/mask|circular|cycle/i);
    same(read(material, definitions), read(material));
  });

  it('leaves reference circles and hidden star-name guides as unmasked geometry', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}"><g mask="url(#missing)"><circle id="frame-rim-outer" r="10"/></g>
      <g id="rete">${material}</g><g id="names" display="none" mask="url(#missing)"><path id="name-line-Sirius" d="M0 0H20"/></g></svg>`);
    expect([...readReteDrawing(input, 10).nameLines]).to.deep.equal([['Sirius', 'M0 0H20']]);
  });
});
describe('mask resource context and binary rendering', () => {
  const userSpace = 'maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"';
  const half = '<rect width="10" height="20" fill="white"/>';
  const twoColors = half + '<rect x="10" width="10" height="20" fill="black"/>';
  const masked = `<g mask="url(#mask)">${material}</g>`;

  it('ignores the mask root’s own transform, display and compositing effects', () => {
    const definitions = mask(
      half,
      `${userSpace} display="none" opacity=".5" transform="translate(100)"
      filter="url(#unused)" mask="url(#unused)" clip-path="url(#unused)"`,
    );
    same(read(masked, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('still inherits visibility and paint from the mask root', () => {
    const definitions = mask(
      '<rect width="20" height="20"/><rect width="10" height="20" visibility="visible"/>',
      `${userSpace} visibility="hidden" fill="white"`,
    );
    same(read(masked, definitions), read(area('M0 0H10V20H0Z')));
  });

  it('honours display explicitly inherited from the mask root', () => {
    const definitions = mask(
      white + '<rect width="10" height="20" fill="black" display="inherit"/>',
      `${userSpace} display="none"`,
    );
    same(read(masked, definitions), read(material));
  });

  it('rejects partial opacity explicitly inherited from the mask root', () => {
    const definitions = mask(
      '<rect width="20" height="20" fill="white" opacity="inherit"/>',
      `${userSpace} opacity=".5"`,
    );
    expect(() => read(masked, definitions)).to.throw(/opacity/i);
  });

  it('rejects a filter explicitly inherited from the mask root', () => {
    const definitions = mask(
      '<rect width="20" height="20" fill="white" filter="inherit"/>',
      `${userSpace} filter="url(#unused)"`,
    );
    expect(() => read(masked, definitions)).to.throw(/filter/i);
  });

  it('uses a clipping path explicitly inherited from the mask root', () => {
    const definitions =
      '<clipPath id="crop"><rect width="10" height="20"/></clipPath>' +
      mask('<rect width="20" height="20" fill="white" clip-path="inherit"/>', `${userSpace} clip-path="url(#crop)"`);
    same(read(masked, definitions), read(area('M0 0H10V20H0Z')));
  });

  it.each([
    ['mask-mode:alpha; mask:url(#mask)', false],
    ['mask:url(#mask); mask-mode:alpha', true],
    ['mask-mode:alpha !important; mask:url(#mask)', true],
    ['mask:url(#mask) alpha', true],
  ])('honours mask-mode and shorthand precedence in %s', (style, alpha) => {
    same(read(`<g style="${style}">${material}</g>`, mask(twoColors)), read(alpha ? material : area('M0 0H10V20H0Z')));
  });

  it('allows mask-mode to override the mask resource’s mask-type', () => {
    const definitions = mask(twoColors, `${userSpace} mask-type="alpha"`);
    same(
      read(`<g style="mask:url(#mask);mask-mode:luminance">${material}</g>`, definitions),
      read(area('M0 0H10V20H0Z')),
    );
  });

  it.each([
    ['', false],
    ['mask-mode:inherit', true],
  ])('inherits mask-mode only when requested: %s', (style, alpha) => {
    same(
      read(`<g style="mask-mode:alpha"><g mask="url(#mask)" style="${style}">${material}</g></g>`, mask(twoColors)),
      read(alpha ? material : area('M0 0H10V20H0Z')),
    );
  });

  it('keeps percentages in bounding-box mask content relative to the referencing viewport', () => {
    const definitions = mask('<rect width="50%" height="100%" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
    // 50% means 50 user units in the 100-unit root viewport, before the 20-fold bounding-box scale.
    same(read(masked, definitions), read(material));
  });

  it('uses the inner coordinates of a masked SVG viewport for its object bounds', () => {
    const definitions = mask('<rect width=".5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
    same(
      read(
        '<svg x="50" y="50" width="40" height="20" viewBox="0 0 20 10" mask="url(#mask)"><rect width="20" height="10" fill="gray"/></svg>',
        definitions,
      ),
      read(area('M50 50H70V70H50Z')),
    );
  });

  it('resolves mask-region percentages in the masked SVG’s own viewBox', () => {
    const definitions = mask(white, 'maskUnits="userSpaceOnUse" x="25%" y="0" width="50%" height="100%"');
    same(
      read(
        '<svg x="50" y="50" width="40" height="20" viewBox="0 0 20 10" mask="url(#mask)"><rect width="20" height="10" fill="gray"/></svg>',
        definitions,
      ),
      read(area('M60 50H80V70H60Z')),
    );
  });

  it.each(['fill="none"', 'fill="gray" opacity="0"', 'fill="gray" visibility="hidden"'])(
    'includes geometric bounds even when paint is suppressed by %s',
    (attributes) => {
      const definitions = mask('<rect width=".5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
      same(
        read(`<g mask="url(#mask)">${material}<rect x="80" width="20" height="20" ${attributes}/></g>`, definitions),
        read(material),
      );
    },
  );

  it('excludes display:none geometry from the object bounds', () => {
    const definitions = mask('<rect width=".5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"');
    same(
      read(
        `<g mask="url(#mask)">${material}<rect x="80" width="20" height="20" fill="gray" display="none"/></g>`,
        definitions,
      ),
      read(area('M0 0H10V20H0Z')),
    );
  });

  it.each(['', 'maskUnits="userSpaceOnUse" maskContentUnits="objectBoundingBox" x="0" y="0" width="100" height="100"'])(
    'hides a zero-height object when either mask coordinate system needs its bounding box: %s',
    (attributes) => {
      const definitions = mask('<rect width="100" height="100" fill="white"/>', attributes);
      same(
        read(
          `${material}<path d="M30 30H50" fill="none" stroke="gray" stroke-width="4" mask="url(#mask)"/>`,
          definitions,
        ),
        read(material),
      );
    },
  );

  it('accepts empty object bounds for masks entirely in user space', () => {
    const definitions = mask(
      '<rect width="100" height="100" fill="white"/>',
      'maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"',
    );
    same(
      read(
        `${material}<path d="M30 30H50" fill="none" stroke="gray" stroke-width="4" mask="url(#mask)"/>`,
        definitions,
      ),
      read(material + area('M30 28H50V32H30Z')),
    );
  });

  it('resolves the same bounding-box mask separately for different owners and use instances', () => {
    const definitions =
      mask('<rect width=".5" height="1" fill="white"/>', 'maskContentUnits="objectBoundingBox"') +
      '<g transform="translate(200)"><g id="tile"><rect x="10" y="20" width="40" height="20" fill="gray"/></g></g>';
    same(
      read(
        '<use href="#tile" x="30" y="40" mask="url(#mask)"/><use href="#tile" x="80" mask="url(#mask)"/>',
        definitions,
      ),
      read(area('M40 60H60V80H40Z M90 20H110V40H90Z')),
    );
    same(
      read(
        '<rect width="20" height="20" fill="gray" mask="url(#mask)"/><rect x="40" width="40" height="20" fill="gray" mask="url(#mask)"/>',
        definitions,
      ),
      read(area('M0 0H10V20H0Z M40 0H60V20H40Z')),
    );
  });

  it.each(['white', 'black'])(
    'inherits %s mask paint at its definition when the referring shapes are cloned',
    (color) => {
      const definitions = `<g color="${color}"><g id="tile"><defs>${mask('<rect width="20" height="20" fill="currentColor"/>')}</defs>
      <rect width="20" height="20" fill="gray" mask="url(#mask)"/></g></g>`;
      same(
        read('<use href="#tile" color="black"/><use href="#tile" color="white" x="30"/>', definitions),
        read(area(color === 'white' ? 'M0 0H20V20H0Z M30 0H50V20H30Z' : '')),
      );
    },
  );

  it('lets clones inside mask definitions inherit from their own use elements', () => {
    const definitions =
      '<g color="black"><rect id="swatch" width="20" height="20" fill="currentColor"/></g>' +
      mask('<use href="#swatch" color="white"/>');
    same(read(masked, definitions), read(material));
  });

  it('does not validate partial opacity in unused or invisible mask content', () => {
    const contents =
      white +
      '<defs opacity=".5"><rect width="20" height="20" fill="red"/></defs>' +
      '<g visibility="hidden" opacity=".5"><rect width="20" height="20" fill="white"/></g>' +
      '<g opacity=".5"><rect width="20" height="20" fill="none"/></g>' +
      '<svg width="0" height="20"><rect width="20" height="20" fill="white" opacity=".5"/></svg>';
    same(read(masked, mask(contents)), read(material));
  });
});

describe('mask painting operations', () => {
  const masked = `<g mask="url(#mask)">${material}</g>`;
  const outlined = '<rect x="4" y="4" width="12" height="12" fill="white" stroke="black" stroke-width="4"/>';

  it.each(['stroke', 'stroke fill', 'markers stroke fill'])(
    'honours inherited paint-order="%s" when fill covers part of a black stroke',
    (order) => {
      same(read(masked, mask(outlined)), read(area('M6 6H14V14H6Z')));
      same(read(masked, mask(`<g paint-order="${order}">${outlined}</g>`)), read(area('M4 4H16V16H4Z')));
    },
  );

  it('still paints the fill after a zero-width stroke', () => {
    same(
      read(masked, mask(outlined.replace('stroke-width="4"', 'stroke-width="0" paint-order="stroke"'))),
      read(area('M4 4H16V16H4Z')),
    );
  });

  it('rejects blending on mask shapes and their enclosing groups', () => {
    for (const content of [
      white.replace('<rect', '<rect style="mix-blend-mode:multiply"'),
      `<g style="mix-blend-mode:multiply">${white}</g>`,
    ])
      expect(() => read(masked, mask(content))).to.throw(/blend/i);
  });

  it.each(['marker-start="url(#arrow)"', 'style="marker:url(#arrow)"', 'marker-end="url(#arrow)"'])(
    'reports inherited markers even when a path has no fill or stroke: %s',
    (attribute) => {
      const content = `<g ${attribute}><path d="M0 10H20" fill="none" stroke="none"/></g>`;
      expect(() => read(masked, mask(content))).to.throw(/marker/i);
    },
  );

  it('allows an unused marker and a reset inherited marker', () => {
    const content = `<defs><marker id="unused"/></defs><g style="marker:url(#unused)"><path d="M0 10H20" fill="none" stroke="none" style="marker:none"/></g>`;
    same(read(masked, mask(white + content)), read(material));
  });

  it('rejects non-scaling mask strokes', () => {
    expect(() => read(masked, mask(outlined.replace('<rect', '<rect vector-effect="non-scaling-stroke"')))).to.throw(
      /non-scaling/i,
    );
  });
});
