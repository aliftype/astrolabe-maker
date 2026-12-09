import { describe, expect, it } from 'vitest';

import { readPartDrawing, readReteDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const material = '<rect width="20" height="20" fill="gray"/>';
const engraving = '<path d="M0 10H20" fill="none" stroke="black"/>';
const document = (content: string, definitions = '', extra = '', rootAttributes = '') =>
  parseDrawing(`<svg xmlns="${SVG}" ${rootAttributes}><defs>${definitions}</defs>
    <circle id="frame-mater" r="10"/><g id="throne">${material}${content}</g>${extra}</svg>`);
const read = (content: string, definitions = '', extra = '', rootAttributes = '') =>
  readPartDrawing(document(content, definitions, extra, rootAttributes), THRONE_LAYER, 10);

describe('unsupported painted SVG content', () => {
  it.each(['mask', 'filter'])('reports an unresolved %s on a shape, enclosing group or SVG root', (property) => {
    const effect = `${property}="url(#effect)"`;
    for (const content of [
      engraving.replace('<path', `<path ${effect}`),
      `<g ${effect}>${engraving}</g>`,
      `<g style="${property}:url(#effect)">${engraving}</g>`,
      `<g ${effect}><g ${property}="none">${engraving}</g></g>`,
    ])
      expect(() => read(content)).to.throw(new RegExp(property, 'i'));
    expect(() => read('', '', '', effect)).to.throw(new RegExp(property, 'i'));
  });

  it.each(['mask', 'filter'])('checks a clone’s %s without including its original source parents', (property) => {
    const definitions = `<g ${property}="url(#unused)"><g id="tile">${engraving}</g></g>`;
    expect(read('<use href="#tile"/>', definitions)).to.deep.equal(read(engraving));
    expect(() => read(`<use href="#tile" ${property}="url(#effect)"/>`, definitions)).to.throw(
      new RegExp(property, 'i'),
    );
    expect(() => read('<use href="#tile"/>', `<g id="tile" ${property}="url(#effect)">${engraving}</g>`)).to.throw(
      new RegExp(property, 'i'),
    );
  });

  it.each(['fill', 'stroke'])('reports a painted %s URL, including inherited styles', (property) => {
    const shape = '<path d="M0 0H10V10H0Z"/>';
    for (const value of ['url(#gradient)', 'url(#pattern) black']) {
      expect(() => read(`<g ${property}="${value}">${shape}</g>`)).to.throw(/paint|gradient|pattern|url/i);
      expect(() => read(shape.replace('<path', `<path style="${property}:${value}"`))).to.throw(
        /paint|gradient|pattern|url/i,
      );
    }
  });

  it('allows an unused paint server and a fully transparent paint that uses it', () => {
    const content = '<path d="M0 0H10V10H0Z" fill="url(#gradient)" fill-opacity="0"/>';
    expect(read(content, '<linearGradient id="gradient"><stop stop-color="black"/></linearGradient>')).to.deep.equal(
      read(''),
    );
  });

  it.each(['fill', 'stroke'])('ignores a transparent %s URL while keeping the other paint', (property) => {
    const attributes = `${property}="url(#unused)" ${property}-opacity="0%"`;
    const other = property === 'fill' ? 'stroke="black"' : 'fill="black"';
    expect(read(`<path d="M0 0H10V10H0Z" ${attributes} ${other}/>`)).to.deep.equal(
      read(`<path d="M0 0H10V10H0Z" ${property}="none" ${other}/>`),
    );
  });

  it.each([
    '<text x="2" y="10">Altitude</text>',
    '<image href="art.png" width="10" height="10"/>',
    '<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">Altitude</div></foreignObject>',
    `<switch>${engraving}</switch>`,
  ])('reports visible content that would otherwise be omitted: %s', (content) => {
    expect(() => read(content)).to.throw(/text|image|foreignObject|switch/i);
  });

  it('detects painted tspans inside hidden or unpainted text', () => {
    for (const attribute of ['fill="none"', 'visibility="hidden"']) {
      expect(() =>
        read(`<text ${attribute}><tspan fill="black" visibility="visible">Altitude</tspan></text>`),
      ).to.throw(/text|tspan/i);
    }
  });

  it.each(['fill="none"', 'fill-opacity="0%"', 'visibility="hidden"', 'opacity="0"'])(
    'ignores text with no visible paint: %s',
    (attributes) => {
      expect(read(`<text ${attributes}>Altitude</text>`)).to.deep.equal(read(''));
    },
  );

  it('ignores unused definitions, unrelated parts, guides, metadata and hidden content', () => {
    const unsupported = '<text>Altitude</text><image href="art.png" width="10" height="10"/>';
    const hidden = ['display="none"', 'opacity="0"', 'opacity="0%"']
      .map((attribute) => `<g ${attribute} filter="url(#filter)" mask="url(#mask)">${unsupported}${engraving}</g>`)
      .join('');
    const extra = `<g id="names">${unsupported}</g><g id="rule">${unsupported}</g>
      <metadata><text xmlns="urn:notes">not artwork</text></metadata>
      <g id="guide" filter="url(#filter)">${unsupported}</g>`;
    const unused = `<g id="unused">${unsupported}${engraving}</g>`;
    const localDefinitions = `<defs>${unused}</defs><metadata>${unsupported}</metadata>
      <linearGradient id="gradient"/><radialGradient id="radial"/><pattern id="pattern"/>
      <clipPath id="clip"/><mask id="mask"/><filter id="filter"/><marker id="marker"/><symbol>${unsupported}</symbol>`;
    expect(
      read(
        hidden + `<g visibility="hidden" mask="url(#unused)">${unsupported}${engraving}</g>` + localDefinitions,
        unused,
        extra,
      ),
    ).to.deep.equal(read(''));
  });

  it.each(['none', 'initial', 'unset', 'inherit'])('allows %s when no mask or filter is active', (value) => {
    expect(read(`<g mask="${value}" filter="${value}">${engraving}</g>`)).to.deep.equal(read(engraving));
  });

  it('skips content hidden by a zero-sized viewport', () => {
    const content = `<svg width="0" height="10"><g mask="url(#unused)" filter="url(#unused)">
      <text>Altitude</text><image href="art.png" width="10" height="10"/>
      <rect width="10" height="10" fill="url(#unused)"/>
      </g></svg>`;
    expect(read(content)).to.deep.equal(read(''));
  });

  it('imports supported nested viewports even when unused definitions have unsupported content', () => {
    const nested = `<svg x="5" y="2" width="10" height="10" viewBox="0 0 20 20">${engraving}</svg>`;
    expect(read(nested, '<pattern id="unused"><text>Altitude</text></pattern>')).to.deep.equal(
      read('<path d="M5 7H15" fill="none" stroke="black"/>'),
    );
  });

  it('imports linked shapes with their transforms and inherited paint without following links', () => {
    expect(
      read(
        '<a href="https://example.invalid/" transform="translate(5 7)" fill="none" stroke="black"><path d="M0 0H10"/></a>',
      ),
    ).to.deep.equal(read('<path d="M5 7H15" fill="none" stroke="black"/>'));
  });

  it('imports a local clone of a linked group', () => {
    const definitions = `<a id="tile" href="https://example.invalid/">${engraving}</a>`;
    expect(read('<use href="#tile" x="5"/>', definitions)).to.deep.equal(
      read('<path d="M5 10H25" fill="none" stroke="black"/>'),
    );
  });

  it('ignores SVG names in other namespaces', () => {
    expect(
      read('<g xmlns="urn:notes"><rect width="50" height="50" fill="red"/><text>Altitude</text></g>'),
    ).to.deep.equal(read(''));
  });

  it('does not apply paint effects to reference circles or hidden star-name guides', () => {
    const input = parseDrawing(`<svg xmlns="${SVG}">
      <g mask="url(#unused)"><circle id="frame-rim-outer" r="10"/></g>
      <g id="rete">${material}</g>
      <g id="names" display="none" filter="url(#unused)"><path id="name-line-Sirius" d="M0 0H20"/></g>
    </svg>`);
    expect([...readReteDrawing(input, 10).nameLines]).to.deep.equal([['Sirius', 'M0 0H20']]);
  });
});

describe('inline mask declarations', () => {
  it.each([
    'mask-image:url(#effect); mask:none',
    'mask:url(#effect); mask-image:none',
    'mask-image:none !important; mask:url(#effect)',
    'mask-image:url(#effect); mask:none !important',
    'mask-image:url(#effect) !important; mask:none !important',
    'mask-image:url(https://example.invalid/drawing.svg#mask) !important; mask:none !important',
  ])('honours a mask reset in %s', (style) => {
    expect(read(`<g style="${style}">${engraving}</g>`)).to.deep.equal(read(engraving));
  });

  it.each([
    'mask:none; mask-image:url(#effect)',
    'mask-image:none; mask:url(#effect)',
    'mask-image:url(#effect) !important; mask:none',
    'mask-image:none !important; mask:url(#effect) !important',
    'mask-image:url(https://example.invalid/drawing.svg#mask) !important; mask:none',
  ])('reports the unresolved mask that remains active in %s', (style) => {
    expect(() => read(`<g style="${style}">${engraving}</g>`)).to.throw(/mask/i);
  });

  it('lets inline mask-image override a presentation mask', () => {
    expect(read(`<g mask="url(#effect)" style="mask-image:none">${engraving}</g>`)).to.deep.equal(read(engraving));
  });

  it('retains filter importance when its URL contains a colon', () => {
    expect(() =>
      read(
        `<g style="filter:url(https://example.invalid/drawing.svg#filter) !important; filter:none">${engraving}</g>`,
      ),
    ).to.throw(/filter/i);
  });
});

describe('filter output without source paint', () => {
  const flood =
    '<filter id="flood" filterUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"><feFlood flood-color="black"/></filter>';

  it.each(['fill="none" stroke="none"', 'fill-opacity="0" stroke-opacity="0"', 'visibility="hidden"'])(
    'reports a filter that creates output despite %s',
    (attributes) => {
      expect(() => read(`<rect width="20" height="20" filter="url(#flood)" ${attributes}/>`, flood)).to.throw(
        /filter/i,
      );
    },
  );

  it('reports a filter with an explicit region on an otherwise empty group', () => {
    expect(() => read('<g filter="url(#flood)"/>', flood)).to.throw(/filter/i);
  });

  it('reports filter output on otherwise invisible text', () => {
    expect(() => read('<text fill="none" visibility="hidden" filter="url(#flood)">Altitude</text>', flood)).to.throw(
      /text|filter/i,
    );
  });

  it.each(['display="none"', 'opacity="0"', 'opacity="0%"'])('allows filter output suppressed by %s', (attribute) => {
    expect(read(`<g ${attribute} filter="url(#flood)"><rect width="20" height="20"/></g>`, flood)).to.deep.equal(
      read(''),
    );
  });
});

describe('visible SVG text content', () => {
  it('reports embedded HTML that restores visibility', () => {
    expect(() =>
      read(
        '<foreignObject width="20" height="20" visibility="hidden"><div xmlns="http://www.w3.org/1999/xhtml" style="visibility:visible;background:red">Altitude</div></foreignObject>',
      ),
    ).to.throw(/foreignObject/);
  });

  it.each(['display:none', 'opacity:0', 'visibility:hidden'])('ignores embedded HTML suppressed by %s', (style) => {
    expect(
      read(
        `<foreignObject width="20" height="20" visibility="hidden"><div xmlns="http://www.w3.org/1999/xhtml" style="visibility:visible;${style}">Altitude</div></foreignObject>`,
      ),
    ).to.deep.equal(read(''));
  });

  it('reports text stored in a CDATA section', () => {
    expect(() => read('<text><![CDATA[Altitude]]></text>')).to.throw(/text/i);
  });

  it('reports text wrapped in a link', () => {
    expect(() => read('<text><a href="https://example.invalid/">Altitude</a></text>')).to.throw(/text/i);
  });
});
