import { subtract } from 'pathops';
import { describe, expect, it } from 'vitest';

import type { PartDrawing } from '../../src/astrolabe.ts';
import { readPartDrawing, readReteDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const material = '<rect width="20" height="10" fill="gray"/>';
const area = (data: string) => `<path d="${data}" fill="gray"/>`;
const document = (content: string, definitions = '', reference = 'r="10"') =>
  parseDrawing(`<svg xmlns="${SVG}" viewBox="0 0 200 100" width="200" height="100">
    <defs>${definitions}</defs><circle id="frame-mater" ${reference}/><g id="throne">${content}</g></svg>`);
const read = (content: string, definitions = '', reference = 'r="10"') =>
  readPartDrawing(document(content, definitions, reference), THRONE_LAYER, 10);

/** Compare filled regions without depending on contour starting points. */
function same(actual: PartDrawing, expected: PartDrawing): void {
  for (const key of ['outline', 'engravedAreas'] as const) {
    if (actual[key] === expected[key]) continue;
    expect(subtract(actual[key], false, expected[key], false), key).to.equal('');
    expect(subtract(expected[key], false, actual[key], false), key).to.equal('');
  }
  expect(actual.engravedLines).to.deep.equal(expected.engravedLines);
}

describe('inline CSS transforms in imported drawings', () => {
  it.each([
    ['matrix(1, 0, 0, 1, 7, 9)', 'translate(7 9)'],
    ['translate(1in, 2.54cm)', 'translate(96 96)'],
    ['translateX(12pt) translateY(1pc)', 'translate(16 16)'],
    ['translate(8px)', 'translate(8)'],
    ['scale(2, 3)', 'scale(2 3)'],
    ['scaleX(2) scaleY(3)', 'scale(2 3)'],
    ['rotate(90deg)', 'rotate(90)'],
    ['rotate(.25turn)', 'rotate(90)'],
    ['rotate(100grad)', 'rotate(90)'],
    ['rotate(1.5707963267948966rad)', 'rotate(90)'],
    ['skewX(45deg)', 'skewX(45)'],
    ['skewY(45deg)', 'skewY(45)'],
    ['skew(45deg, 0deg)', 'skewX(45)'],
    ['skew(45deg,45deg)', 'matrix(1 1 1 1 0 0)'],
    ['translate(10px, 20px) rotate(90deg) scale(2, 3)', 'translate(10 20) rotate(90) scale(2 3)'],
  ])('normalizes %s without changing the geometry', (css, svg) => {
    same(read(`<g style="transform:${css}">${material}</g>`), read(`<g transform="${svg}">${material}</g>`));
  });

  it('uses inline transform instead of composing it with the presentation attribute', () => {
    same(
      read(`<g transform="translate(100 200)" style="transform:translate(7px,9px)">${material}</g>`),
      read(`<g transform="translate(7 9)">${material}</g>`),
    );
  });

  it.each(['none', 'initial', 'unset'])('resets a transform attribute with %s', (reset) => {
    same(read(`<g transform="translate(100)" style="transform:${reset}">${material}</g>`), read(material));
  });

  it('respects declaration order and !important', () => {
    same(
      read(`<g style="transform:translateX(7px) !important;transform:translateY(90px)">${material}</g>`),
      read(`<g transform="translate(7)">${material}</g>`),
    );
    same(
      read(`<g style="transform:translateX(7px);transform:translateY(9px)">${material}</g>`),
      read(`<g transform="translate(0 9)">${material}</g>`),
    );
  });

  it('inherits a transform only when requested and then applies it in the child coordinate system', () => {
    same(
      read(`<g style="transform:translateX(7px)"><g style="transform:inherit">${material}</g></g>`),
      read(`<g transform="translate(14)">${material}</g>`),
    );
    same(
      read(`<g style="transform:translateX(7px)">${material}</g>`),
      read(`<g transform="translate(7)">${material}</g>`),
    );
  });

  it('inherits the transform from the clone instance', () => {
    const definitions = `<g style="transform:translateX(200px)"><g id="tile" style="transform:inherit">${material}</g></g>`;
    same(
      read('<use href="#tile" x="3" style="transform:translateX(7px)"/>', definitions),
      read(`<g transform="translate(17)">${material}</g>`),
    );
  });

  it('keeps source documents unchanged while resolving CSS', () => {
    const input = document(
      '<rect width="100" height="100" style="width:20px;height:10px;transform:translateX(7px)" fill="gray"/>',
    );
    const before = input.toString();
    same(readPartDrawing(input, THRONE_LAYER, 10), read(`<g transform="translate(7)">${material}</g>`));
    expect(input.toString()).to.equal(before);
  });
});

describe('CSS transform reference boxes', () => {
  it.each(['center', 'initial', 'unset'])('resolves a view-box origin of %s', (origin) => {
    same(
      read(`<g style="transform-origin:${origin};transform:rotate(90deg)">${material}</g>`),
      read(`<g transform="translate(100 50) rotate(90) translate(-100 -50)">${material}</g>`),
    );
  });

  it('rotates around the fill-box centre without including stroke width', () => {
    const outlined = '<rect width="20" height="10" fill="gray" stroke="gray" stroke-width="4"/>';
    same(
      read(`<g style="transform-box:fill-box;transform-origin:center;transform:rotate(90deg)">${outlined}</g>`),
      read(`<g transform="translate(10 5) rotate(90) translate(-10 -5)">${outlined}</g>`),
    );
  });

  it('resolves percentage translation against the selected reference box', () => {
    same(
      read(`<g style="transform:translate(50%,25%)">${material}</g>`),
      read(`<g transform="translate(100 25)">${material}</g>`),
    );
    same(
      read(`<g style="transform-box:fill-box;transform:translate(50%,25%)">${material}</g>`),
      read(`<g transform="translate(10 2.5)">${material}</g>`),
    );
  });

  it('excludes the use position from its fill-box origin', () => {
    same(
      read(
        '<use href="#tile" x="30" y="40" style="transform-box:fill-box;transform-origin:center;transform:rotate(90deg)"/>',
        `<g id="tile">${material}</g>`,
      ),
      read(`<g transform="translate(10 5) rotate(90) translate(-10 -5) translate(30 40)">${material}</g>`),
    );
  });

  it('uses the parent viewport for a nested SVG transform and its own viewport for child transforms', () => {
    const viewport = 'x="50" y="50" width="40" height="20" viewBox="0 0 20 10"';
    same(
      read(`<svg ${viewport} style="transform-origin:center;transform:rotate(90deg)">${material}</svg>`),
      read(`<g transform="translate(100 50) rotate(90) translate(-100 -50)"><svg ${viewport}>${material}</svg></g>`),
    );
    same(
      read(`<svg ${viewport}><g style="transform:translateX(50%)">${material}</g></svg>`),
      read(`<svg ${viewport}><g transform="translate(10)">${material}</g></svg>`),
    );
  });
});

describe('additional CSS origin cases', () => {
  it('applies an origin to an attribute transform and includes the fill-box position', () => {
    const positioned = '<rect x="30" y="40" width="20" height="10" fill="gray"/>';
    same(
      read(`<g transform="rotate(90)" style="transform-box:fill-box;transform-origin:bottom right">${positioned}</g>`),
      read(`<g transform="translate(50 50) rotate(90) translate(-50 -50)">${positioned}</g>`),
    );
  });

  it('accepts an empty fill-box', () => {
    same(
      read(
        material +
          '<path d="" fill="gray" style="transform-box:fill-box;transform-origin:center;transform:rotate(90deg)"/>',
      ),
      read(material),
    );
  });
});

describe('inline SVG geometry properties', () => {
  it('uses CSS position, dimensions and corner radii before rect attributes', () => {
    same(
      read(
        '<rect x="90" y="90" width="90" height="90" rx="9" ry="9" fill="gray" style="x:3px;y:4px;width:20px;height:10px;rx:2px;ry:3px"/>',
      ),
      read('<rect x="3" y="4" width="20" height="10" rx="2" ry="3" fill="gray"/>'),
    );
  });

  it('uses CSS circle and ellipse centres and radii', () => {
    same(
      read(
        '<circle cx="90" cy="90" r="90" fill="gray" style="cx:7px;cy:9px;r:4px"/><ellipse fill="gray" style="cx:30px;cy:9px;rx:6px;ry:3px"/>',
      ),
      read('<circle cx="7" cy="9" r="4" fill="gray"/><ellipse cx="30" cy="9" rx="6" ry="3" fill="gray"/>'),
    );
  });

  it('resolves percentage geometry against the nearest SVG viewport', () => {
    const expected = '<rect x="20" y="20" width="100" height="40" rx="10" ry="5" fill="gray"/>';
    same(read('<rect fill="gray" style="x:10%;y:20%;width:50%;height:40%;rx:5%;ry:5%"/>'), read(expected));
    same(
      read(
        '<svg x="50" y="50" width="40" height="20" viewBox="0 0 20 10"><rect fill="gray" style="width:50%;height:50%"/></svg>',
      ),
      read(area('M50 50H70V60H50Z')),
    );
  });

  it('uses the normalized viewport diagonal for percentage circle radii', () => {
    same(
      read('<circle fill="gray" style="cx:50%;cy:50%;r:10%"/>'),
      read(`<circle cx="100" cy="50" r="${Math.hypot(200, 100) / Math.SQRT2 / 10}" fill="gray"/>`),
    );
  });

  it('resolves absolute CSS geometry lengths', () => {
    same(
      read('<rect fill="gray" style="x:12pt;y:1pc;width:.25in;height:.254cm"/>'),
      read('<rect x="16" y="16" width="24" height="9.6" fill="gray"/>'),
    );
  });

  it('does not inherit geometry unless explicitly requested', () => {
    same(
      read('<g style="x:7px;y:9px"><rect width="20" height="10" fill="gray" style="x:inherit;y:inherit"/></g>'),
      read('<rect x="7" y="9" width="20" height="10" fill="gray"/>'),
    );
    same(read(`<g style="x:7px;y:9px">${material}</g>`), read(material));
  });

  it.each(['initial', 'unset'])('resets x and y to zero with %s', (reset) => {
    same(read(`<rect x="7" y="9" width="20" height="10" fill="gray" style="x:${reset};y:${reset}"/>`), read(material));
  });

  it('honours geometry declaration order and importance', () => {
    same(read('<rect width="90" height="10" fill="gray" style="width:20px !important;width:70px"/>'), read(material));
  });

  it('resolves auto corner radii using the other axis', () => {
    same(
      read('<rect width="20" height="10" rx="9" fill="gray" style="rx:auto;ry:3px"/>'),
      read('<rect width="20" height="10" rx="3" ry="3" fill="gray"/>'),
    );
  });

  it.each(["path('M0 0H20V10H0Z')", 'path(&quot;M0 0H20V10H0Z&quot;)'])(
    'uses %s before a path d attribute',
    (value) => {
      same(read(`<path d="M0 0H100V100H0Z" style="d:${value}" fill="gray"/>`), read(material));
    },
  );

  it('allows d:none to suppress an otherwise painted path', () => {
    same(read(material + '<path d="M30 0H50V10H30Z" fill="gray" style="d:none"/>'), read(material));
  });

  it('uses CSS geometry and transforms for the reference circle', () => {
    const css = 'cx="100" cy="100" r="100" style="cx:7px;cy:9px;r:20px;transform:translateX(3px)"';
    same(read(material, '', css), read(material, '', 'cx="10" cy="9" r="20"'));
  });

  it('uses CSS path data and transforms for hidden star-name guides', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}" viewBox="0 0 200 100">
      <circle id="frame-rim-outer" r="10"/><g id="rete">${material}</g>
      <g id="names" display="none"><path id="name-line-Sirius" d="M100 100H200"
        style="d:path('M0 0H10');transform:translate(7px,9px)"/></g></svg>`);
    expect([...readReteDrawing(input, 10).nameLines]).to.deep.equal([['Sirius', 'M7 9H17']]);
  });

  it('keeps non-CSS line coordinates and points as attributes', () => {
    const content =
      material +
      '<line x1="0" y1="5" x2="20" y2="5" fill="none" stroke="black" style="x1:100px;y1:100px;x2:200px;y2:200px"/>' +
      '<polygon points="30,0 40,0 40,10" fill="gray" style="points:0,0 100,0 100,100"/>';
    same(
      read(content),
      read(
        material +
          '<line x1="0" y1="5" x2="20" y2="5" fill="none" stroke="black"/>' +
          '<polygon points="30,0 40,0 40,10" fill="gray"/>',
      ),
    );
  });
});

describe('CSS geometry in SVG resources and instances', () => {
  it('applies CSS use positions before its transform', () => {
    same(
      read(
        '<use href="#tile" x="100" y="100" style="x:3px;y:4px;transform:scale(2)"/>',
        `<g id="tile">${material}</g>`,
      ),
      read(`<g transform="translate(6 8) scale(2)">${material}</g>`),
    );
  });

  it('resolves inherited CSS geometry against each use instance', () => {
    const definitions = '<g style="x:200px"><rect id="tile" width="20" height="10" fill="gray" style="x:inherit"/></g>';
    same(
      read('<use href="#tile" style="x:3px"/><use href="#tile" style="x:30px"/>', definitions),
      read('<rect x="6" width="20" height="10" fill="gray"/><rect x="60" width="20" height="10" fill="gray"/>'),
    );
  });

  it('applies CSS path geometry and transforms to clipping paths', () => {
    const definitions =
      '<clipPath id="crop" style="transform:translateX(2px)"><path d="M0 0H100V100H0Z" style="d:path(\'M0 0H5V10H0Z\');transform:translateX(3px)"/></clipPath>';
    same(read(`<g clip-path="url(#crop)">${material}</g>`, definitions), read(area('M5 0H10V10H5Z')));
  });

  it('applies CSS geometry and transforms within a mask', () => {
    const definitions =
      '<mask id="crop" maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="10"><rect fill="white" style="x:3px;width:5px;height:10px;transform:translateX(2px)"/></mask>';
    same(read(`<g mask="url(#crop)">${material}</g>`, definitions), read(area('M5 0H10V10H5Z')));
  });

  it('keeps clip inheritance at its definition when the referring shapes are cloned', () => {
    const definitions = `<g clip-rule="nonzero"><g id="tile"><defs><clipPath id="crop"><path d="M0 0H20V10H0Z M5 2H15V8H5Z"/></clipPath></defs><g clip-path="url(#crop)">${material}</g></g></g>`;
    same(
      read('<use href="#tile" clip-rule="evenodd"/><use href="#tile" x="30" clip-rule="nonzero"/>', definitions),
      read(area('M0 0H20V10H0Z M30 0H50V10H30Z')),
    );
  });

  it('resolves inherited clip geometry where the clip is defined', () => {
    const definitions = `<g style="x:5px"><g id="tile" style="x:inherit"><defs style="x:inherit"><clipPath id="crop" style="x:inherit"><rect width="5" height="10" style="x:inherit"/></clipPath></defs><g clip-path="url(#crop)">${material}</g></g></g>`;
    same(read('<use href="#tile" style="x:3px"/>', definitions), read(area('M8 0H13V10H8Z')));
  });

  it('uses CSS geometry for the object bounds of a mask', () => {
    const definitions =
      '<mask id="crop" maskContentUnits="objectBoundingBox"><rect width=".5" height="1" fill="white"/></mask>';
    same(
      read(
        '<rect x="100" width="100" height="100" fill="gray" style="x:10px;width:20px;height:10px" mask="url(#crop)"/>',
        definitions,
      ),
      read(area('M10 0H20V10H10Z')),
    );
  });
});

describe('unsupported active CSS geometry', () => {
  it.each([
    'transform:translateZ(1px)',
    'transform:matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)',
    'transform:translateX(calc(10px + 1px))',
    'translate:10px',
    'rotate:90deg',
    'scale:2',
    'offset-path:path(&quot;M0 0H20&quot;)',
    'offset:path(&quot;M0 0H20&quot;) 10px',
    'transform:translate(10,20)',
    'transform:translateX(1e+2)',
    'transform:translateX(1e-2)',
    'transform:rotate(1e308turn)',
    'transform:rotate(30)',
    'transform:rotate(30deg);transform-origin:10 20',
    'transform:rotate(30deg);transform-origin:1e+2 0',
    'transform:rotate(30deg);transform-origin:10px 20px 30px',
    'transform:rotate(30deg);transform-box:stroke-box',
  ])('reports unsupported %s geometry', (style) => {
    expect(() => read(`<g style="${style}">${material}</g>`)).to.throw();
  });

  it.each(['x:calc(10px + 1px)', 'width:var(--width)', "d:path('M0 0H20V10H0Z')"])(
    'does not inspect unsupported style %s on hidden or unused shapes',
    (style) => {
      same(
        read(
          material + `<g display="none" style="transform:translateZ(1px)"><rect fill="gray" style="${style}"/></g>`,
          `<rect id="unused" style="${style};transform:translateZ(1px)"/>`,
        ),
        read(material),
      );
    },
  );

  it('reports unsupported active geometry expressions', () => {
    expect(() => read('<rect width="20" height="10" fill="gray" style="x:calc(10px + 1px)"/>')).to.throw();
    expect(() => read('<rect width="20" height="10" fill="gray" style="width:var(--width)"/>')).to.throw();
  });

  it('accepts resets of individual transform properties', () => {
    same(read(`<g style="translate:none;rotate:none;scale:none">${material}</g>`), read(material));
  });

  it('accepts explicitly inherited transform resets', () => {
    same(
      read(
        `<g style="translate:none;rotate:none;scale:none"><g style="translate:inherit;rotate:inherit;scale:inherit">${material}</g></g>`,
      ),
      read(material),
    );
  });
});
