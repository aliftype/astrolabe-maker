import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { THRONE_LAYER, readPartDrawing, readReteDrawing } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

/** Use one point per drawing unit so coordinates can be compared directly. */
function drawing(content: string, definitions = ''): Document {
  return parseDrawing(`<svg xmlns="${SVG}" xmlns:xlink="${XLINK}">
    <defs>${definitions}</defs>
    <circle id="frame-mater" r="10"/>
    <g id="throne">${content}</g>
  </svg>`);
}

function read(content: string, definitions = '') {
  return readPartDrawing(drawing(content, definitions), THRONE_LAYER, 10);
}

const material = '<path d="M-10 -10H100V30H-10Z" fill="#b3b3b3"/>';

describe('local SVG clones in imported drawings', () => {
  it('reads href before xlink references, with a separate instance at each position', () => {
    const definitions = `<rect id="tile" width="10" height="6" fill="#b3b3b3"/>
      <rect id="other" width="100" height="60" fill="#b3b3b3"/>`;
    expect(
      read('<use href="#tile" xlink:href="#other"/><use xlink:href="#tile" x="20" y="5"/>', definitions),
    ).to.deep.equal(read('<path d="M0 0H10V6H0ZM20 5H30V11H20Z" fill="#b3b3b3"/>'));
  });

  it('applies the source transform, instance position and enclosing transforms in SVG order', () => {
    const definitions = '<rect id="tile" x="1" y="2" width="3" height="4" transform="translate(5 7)" fill="#b3b3b3"/>';
    const content = `<g transform="translate(23 29)">
      <use href="#tile" x="11" y="13" transform="translate(17 19) scale(2 3)"/>
    </g>`;
    expect(read(content, definitions)).to.deep.equal(read('<path d="M74 114H80V126H74Z" fill="#b3b3b3"/>'));
  });

  it('inherits paint and visibility from the clone instance', () => {
    const definitions = `<g fill="black" stroke="black" visibility="hidden" display="none" transform="translate(400 500)">
      <g id="tile"><rect width="10" height="6"/></g>
    </g>`;
    const content = '<g fill="#b3b3b3" stroke="none"><use href="#tile"/></g>';
    expect(read(content, definitions)).to.deep.equal(read('<rect width="10" height="6" fill="#b3b3b3"/>'));
  });

  it('keeps explicit source paint and inherits missing values from the instance', () => {
    const definitions = `<g id="engraving">
      <path d="M0 0H10V6H0Z" style="fill:black;stroke:none"/>
      <path d="M20 0H30" fill="none"/>
    </g>`;
    const content = `${material}<use href="#engraving" fill="#b3b3b3" stroke="black" stroke-width="2"/>`;
    const expected = `${material}
      <path d="M0 0H10V6H0Z" fill="black" stroke="none"/>
      <path d="M20 0H30" fill="none" stroke="black" stroke-width="2"/>`;
    const actual = read(content, definitions);
    expect(actual).to.deep.equal(read(expected));
    expect(actual.engravedAreas).not.to.equal('');
    expect(actual.engravedLines).to.have.length(1);
  });

  it('skips suppressed instances while allowing descendants to override inherited hidden visibility', () => {
    const definitions = '<g id="tile"><rect width="10" height="6" fill="#b3b3b3" visibility="visible"/></g>';
    const content = `${material}
      <use href="#missing" display="none"/>
      <use href="missing.svg#tile" opacity="0"/>
      <use href="#tile" x="120" visibility="hidden"/>
      <use href="#tile" x="140" display="none"/>
      <use href="#tile" x="160" opacity="0"/>`;
    expect(read(content, definitions)).to.deep.equal(
      read(`${material}<rect x="120" width="10" height="6" fill="#b3b3b3"/>`),
    );
  });

  it('reads hidden name guides with the instance title overriding the source title', () => {
    const document = parseDrawing(`<svg xmlns="${SVG}">
      <defs><path id="guide" d="M0 0H10"><title>Source</title></path></defs>
      <circle id="frame-rim-outer" r="10"/>
      <g id="rete">${material}</g>
      <g id="names" display="none">
        <use href="#guide" x="2" y="3" transform="scale(2)"><title>Instance</title></use>
        <use href="#guide" y="10"/>
      </g>
    </svg>`);
    expect([...readReteDrawing(document, 10).nameLines]).to.deep.equal([
      ['Instance', 'M4 6H24'],
      ['Source', 'M0 10H10'],
    ]);
  });

  it('ignores cloned group IDs and reference circles when choosing the role and origin', () => {
    const document = parseDrawing(`<svg xmlns="${SVG}">
      <g id="names">
        <circle id="frame-mater" r="10"/>
        <rect width="10" height="6" fill="#b3b3b3"/>
      </g>
      <g id="throne"><use href="#names" x="30" y="20"/></g>
    </svg>`);
    expect(readPartDrawing(document, THRONE_LAYER, 10)).to.deep.equal(
      read('<rect x="30" y="20" width="10" height="6" fill="#b3b3b3"/>'),
    );
  });

  it('expands nested and repeated references independently without changing the input document', () => {
    const definitions = `<rect id="tile" width="10" height="6" fill="#b3b3b3"/>
      <g id="pair"><use href="#tile"/><use xlink:href="#tile" x="20"/></g>`;
    const document = drawing('<use href="#pair"/><use href="#pair" x="50" y="10"/>', definitions);
    const original = document.toString();
    const expected = read('<path d="M0 0H10V6H0ZM20 0H30V6H20ZM50 10H60V16H50ZM70 10H80V16H70Z" fill="#b3b3b3"/>');
    expect(readPartDrawing(document, THRONE_LAYER, 10)).to.deep.equal(expected);
    expect(readPartDrawing(document, THRONE_LAYER, 10)).to.deep.equal(expected);
    expect(document.toString()).to.equal(original);
  });

  it('reports missing, external, cyclic and unsupported clone targets', () => {
    const cases = [
      ['<use href="#missing"/>', ''],
      ['<use href="other.svg#tile"/>', '<path id="tile" d="M0 0H1V1Z"/>'],
      ['<use href="#loop"/>', '<g id="loop"><use href="#loop"/></g>'],
      ['<use href="#first"/>', '<g id="first"><use href="#second"/></g><g id="second"><use href="#first"/></g>'],
      ['<use href="#tile"/>', '<symbol id="tile" viewBox="0 0 10 10"><rect width="10" height="10"/></symbol>'],
    ];
    for (const [content, definitions] of cases) {
      expect(() => read(material + content, definitions), content).to.throw();
    }
  });

  it('ignores unused definitions and references in groups outside the imported part', () => {
    const document = drawing(material, '<g id="loop"><use href="#loop"/></g>');
    const other = document.createElementNS(SVG, 'g');
    other.setAttribute('id', 'unused');
    other.setAttribute('display', 'none');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', 'unavailable.svg#tile');
    other.appendChild(use);
    document.documentElement.appendChild(other);
    expect(readPartDrawing(document, THRONE_LAYER, 10)).to.deep.equal(read(material));
  });

  for (const [fixture, layer, reader] of [
    ['throne-drawing.svg', 'Throne', readPartDrawing],
    ['foliate-rete-drawing.svg', 'Rete', readReteDrawing],
  ] as const) {
    it(`reads the same artwork when ${fixture} uses a clone of its complete shape group`, () => {
      const source = readFileSync(new URL(`../fixtures/${fixture}`, import.meta.url), 'utf8');
      const document = parseDrawing(source);
      const astrolabe = new Astrolabe();
      const readFixture = (input: Document) =>
        reader === readPartDrawing
          ? readPartDrawing(input, layer, astrolabe.materRadius)
          : readReteDrawing(input, astrolabe.plateRadius);
      const expected = readFixture(document);
      const shapeLayer = document.getElementById(layer.toLowerCase())!;
      const definitions = document.createElementNS(SVG, 'defs');
      const group = document.createElementNS(SVG, 'g');
      group.setAttribute('id', 'cloned-shape-group');
      while (shapeLayer.firstChild) group.appendChild(shapeLayer.firstChild);
      definitions.appendChild(group);
      document.documentElement.appendChild(definitions);
      const use = document.createElementNS(SVG, 'use');
      use.setAttributeNS(XLINK, 'xlink:href', '#cloned-shape-group');
      shapeLayer.appendChild(use);
      expect(readFixture(document)).to.deep.equal(expected);
    });
  }
});
