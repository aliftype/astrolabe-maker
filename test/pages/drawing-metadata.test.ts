import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { createThroneTemplate } from '../../src/pages/front-print-engine.ts';
import { readPartDrawing, readReteDrawing } from '../../src/pages/drawing.ts';
import { createRete, createReteTemplate } from '../../src/pages/rete-print-engine.ts';
import { createAlidadeTemplate, createRuleTemplate } from '../../src/pages/rule-print-engine.ts';
import { loadFonts, loadPathops, parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const INKSCAPE = 'http://www.inkscape.org/namespaces/inkscape';
const fonts = loadFonts();
loadPathops();
const astrolabe = Object.assign(new Astrolabe(), { epochYear: 2026, reteType: 'modern' });
const groupId = (label: string) => label.toLowerCase().replaceAll(' ', '-');
const wrap = (content: string) => parseDrawing(`<svg xmlns="${SVG}" xmlns:inkscape="${INKSCAPE}">${content}</svg>`);

/** Adds misleading editor metadata without changing IDs, SVG titles, paint or geometry. */
function withEditorMetadata(source: string): Document {
  const document = parseDrawing(source);
  document.documentElement.setAttribute('xmlns:inkscape', INKSCAPE);
  for (const element of [...document.getElementsByTagName('*')]) {
    if (element.localName === 'g') {
      element.setAttributeNS(INKSCAPE, 'inkscape:groupmode', 'layer');
      element.setAttributeNS(INKSCAPE, 'inkscape:label', 'An unrelated editor label');
    } else if (element.localName === 'path') {
      element.setAttributeNS(INKSCAPE, 'inkscape:label', 'An unrelated star label');
    }
  }
  return document;
}

describe('editor-independent drawing metadata', () => {
  it('round-trips the rete template without editor namespaces', () => {
    const source = createReteTemplate(fonts, astrolabe);
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const group = document.getElementById(groupId('Rete'))!;
    expect(
      [...group.childNodes].some((child) => (child as Element).localName === 'title' && child.textContent === 'Rete'),
    ).to.equal(true);
    const drawing = readReteDrawing(document, astrolabe.plateRadius);
    expect(drawing.outline).not.to.equal('');
    expect(drawing.nameLines.has('altair')).to.equal(true);
  });

  it('round-trips the throne template without editor namespaces', () => {
    const source = createThroneTemplate(fonts, astrolabe);
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const group = document.getElementById(groupId('Throne'))!;
    expect(
      [...group.childNodes].some((child) => (child as Element).localName === 'title' && child.textContent === 'Throne'),
    ).to.equal(true);
    const drawing = readPartDrawing(document, 'Throne', astrolabe.materRadius);
    expect(drawing.outline).not.to.equal('');
  });

  it('round-trips the alidade template without editor namespaces', () => {
    const source = createAlidadeTemplate(astrolabe);
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const group = document.getElementById(groupId('Alidade'))!;
    expect(
      [...group.childNodes].some(
        (child) => (child as Element).localName === 'title' && child.textContent === 'Alidade',
      ),
    ).to.equal(true);
    const drawing = readPartDrawing(document, 'Alidade', astrolabe.materRadius);
    expect(drawing.outline).not.to.equal('');
  });

  it('round-trips the rule template without editor namespaces', () => {
    const source = createRuleTemplate(astrolabe);
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const group = document.getElementById(groupId('Rule'))!;
    expect(
      [...group.childNodes].some((child) => (child as Element).localName === 'title' && child.textContent === 'Rule'),
    ).to.equal(true);
    const drawing = readPartDrawing(document, 'Rule', astrolabe.materRadius);
    expect(drawing.outline).not.to.equal('');
  });

  it('prefers standard IDs and direct SVG titles while ignoring editor labels', () => {
    const drawing = readReteDrawing(
      wrap(`<circle id="frame-rim-outer" r="10"/>
      <g id="rete" inkscape:groupmode="layer" inkscape:label="Throne"><rect width="20" height="10" fill="#b3b3b3"/></g>
      <g id="names" inkscape:groupmode="layer" inkscape:label="Throne">
        <path id="name-line-altair" inkscape:label="Vega" d="M0 0H10"><title>Capella</title></path>
        <path inkscape:label="Deneb" d="M0 2H10"><title>Sirius</title></path>
        <path d="M0 4H10"><title>Rigel</title></path>
      </g>`),
      10,
    );
    expect([...drawing.nameLines]).to.deep.equal([
      ['altair', 'M0 0H10'],
      ['Sirius', 'M0 2H10'],
      ['Rigel', 'M0 4H10'],
    ]);
  });

  it('does not identify artwork groups by editor labels or SVG titles', () => {
    for (const attributes of ['inkscape:groupmode="layer" inkscape:label="Rete"', 'id="ordinary"']) {
      expect(() =>
        readReteDrawing(
          wrap(`<circle id="frame-rim-outer" r="10"/>
            <g ${attributes}><title>Rete</title><rect width="10" height="6" fill="#b3b3b3"/></g>`),
          10,
        ),
      ).to.throw(/no shapes/);
    }
  });

  it('does not identify name groups or star paths by editor metadata', () => {
    const material =
      '<circle id="frame-rim-outer" r="10"/><g id="rete"><rect width="10" height="6" fill="#b3b3b3"/></g>';
    const ignoredGroup = readReteDrawing(
      wrap(
        `${material}<g inkscape:groupmode="layer" inkscape:label="Names"><path id="name-line-sirius" d="M0 0H10"/></g>`,
      ),
      10,
    );
    expect(ignoredGroup.outline).not.to.equal('');
    expect(ignoredGroup.nameLines.size).to.equal(0);
    for (const path of [
      '<path inkscape:label="Sirius" d="M0 0H10"/>',
      '<path d="M0 0H10"><inkscape:title>Sirius</inkscape:title></path>',
    ]) {
      expect(() => readReteDrawing(wrap(`${material}<g id="names">${path}</g>`), 10)).to.throw(
        /no star ID or SVG title/,
      );
    }
  });

  it('does not use a descendant title to identify a star path', () => {
    expect(() =>
      readReteDrawing(
        wrap(`<circle id="frame-rim-outer" r="10"/>
          <g id="rete"><rect width="10" height="6" fill="#b3b3b3"/></g>
          <g id="names"><path d="M0 0H10"><metadata><title>Sirius</title></metadata></path></g>`),
        10,
      ),
    ).to.throw(/no star ID or SVG title/);
  });

  it('uses a clone name ID without letting cloned groups or reference circles change its role or origin', () => {
    const drawing = readReteDrawing(
      wrap(`<defs><path id="guide" d="M0 0H10"><title>Capella</title></path>
        <use id="middle" href="#guide"><title>Deneb</title></use></defs>
      <g id="names"><circle id="frame-rim-outer" r="10"/><rect width="10" height="6" fill="#b3b3b3"/>
        <use id="name-line-altair" href="#middle" x="2" y="12"><title>Sirius</title></use>
      </g>
      <g id="rete"><use href="#names" x="30" y="20"/></g>`),
      10,
    );
    const expected = readReteDrawing(
      wrap(
        '<circle id="frame-rim-outer" r="10"/><g id="rete"><rect x="30" y="20" width="10" height="6" fill="#b3b3b3"/></g>',
      ),
      10,
    );
    expect(drawing.outline).to.equal(expected.outline);
    expect([...drawing.nameLines]).to.deep.equal([['altair', 'M2 12H12']]);
  });

  it('excludes recognized guide groups while retaining ordinary nested artwork', () => {
    const drawing = readReteDrawing(
      wrap(`<circle id="frame-rim-outer" r="10"/>
        <g id="rete"><rect width="10" height="6" fill="#b3b3b3"/>
          <g id="frame" inkscape:groupmode="layer" inkscape:label="Rete">
            <rect x="40" width="10" height="6" fill="#b3b3b3"/>
          </g>
          <g id="ornament" inkscape:groupmode="layer" inkscape:label="Custom ornament">
            <rect x="20" width="10" height="6" fill="#b3b3b3"/>
          </g>
        </g>`),
      10,
    );
    const expected = readReteDrawing(
      wrap(`<circle id="frame-rim-outer" r="10"/>
        <g id="rete"><rect width="10" height="6" fill="#b3b3b3"/>
          <rect x="20" width="10" height="6" fill="#b3b3b3"/>
        </g>`),
      10,
    );
    expect(drawing).to.deep.equal(expected);
  });

  it('preserves the real rete drawing when unrelated editor metadata is added', () => {
    const source = readFileSync(new URL('../fixtures/foliate-rete-drawing.svg', import.meta.url), 'utf8');
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const annotated = withEditorMetadata(source);
    expect(annotated.getElementsByTagName('g')[0].getAttributeNS(INKSCAPE, 'label')).to.equal(
      'An unrelated editor label',
    );
    const before = readReteDrawing(document, astrolabe.plateRadius);
    const after = readReteDrawing(annotated, astrolabe.plateRadius);
    expect(after).to.deep.equal(before);
    expect(before.nameLines.size).to.equal(17);
    expect(before.nameLines.has('altair')).to.equal(true);
    const written = (drawing: typeof before) => {
      const instrument = Object.assign(new Astrolabe(), astrolabe, { reteDrawing: drawing });
      const svg = createRete(fonts, instrument);
      expect(svg).to.include('aria-label="Altair"');
      return svg;
    };
    expect(written(after)).to.equal(written(before));
  });

  it('preserves the real throne drawing when unrelated editor metadata is added', () => {
    const source = readFileSync(new URL('../fixtures/throne-drawing.svg', import.meta.url), 'utf8');
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const annotated = withEditorMetadata(source);
    expect(annotated.getElementsByTagName('g')[0].getAttributeNS(INKSCAPE, 'label')).to.equal(
      'An unrelated editor label',
    );
    const before = readPartDrawing(document, 'Throne', astrolabe.materRadius);
    expect(before.outline).not.to.equal('');
    expect(readPartDrawing(annotated, 'Throne', astrolabe.materRadius)).to.deep.equal(before);
  });

  it('preserves the real alidade drawing when unrelated editor metadata is added', () => {
    const source = readFileSync(new URL('../fixtures/alidade-drawing.svg', import.meta.url), 'utf8');
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const annotated = withEditorMetadata(source);
    expect(annotated.getElementsByTagName('g')[0].getAttributeNS(INKSCAPE, 'label')).to.equal(
      'An unrelated editor label',
    );
    const before = readPartDrawing(document, 'Alidade', astrolabe.materRadius);
    expect(before.outline).not.to.equal('');
    expect(readPartDrawing(annotated, 'Alidade', astrolabe.materRadius)).to.deep.equal(before);
  });

  it('preserves the real rule drawing when unrelated editor metadata is added', () => {
    const source = readFileSync(new URL('../fixtures/rule-drawing.svg', import.meta.url), 'utf8');
    expect(source).not.to.match(/inkscape:|sodipodi:/);
    const document = parseDrawing(source);
    const annotated = withEditorMetadata(source);
    expect(annotated.getElementsByTagName('g')[0].getAttributeNS(INKSCAPE, 'label')).to.equal(
      'An unrelated editor label',
    );
    const before = readPartDrawing(document, 'Rule', astrolabe.materRadius);
    expect(before.outline).not.to.equal('');
    expect(readPartDrawing(annotated, 'Rule', astrolabe.materRadius)).to.deep.equal(before);
  });
});
