import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { readPartDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const SVG = 'http://www.w3.org/2000/svg';
const source = readFileSync(new URL('../fixtures/throne-drawing.svg', import.meta.url), 'utf8');
const read = (document: Document) => readPartDrawing(document, THRONE_LAYER, 252.709);

describe('stylesheets in imported drawings', () => {
  it('reports unsupported CSS engraving styles', () => {
    const document = parseDrawing(source);
    const line = [...document.getElementsByTagName('path')].find((path) =>
      path.getAttribute('style')?.includes('stroke:#000000'),
    )!;
    const stylesheet = document.createElementNS(SVG, 'style');
    stylesheet.textContent = `.engraving { ${line.getAttribute('style')} }`;
    document.documentElement.appendChild(stylesheet);
    line.removeAttribute('style');
    line.setAttribute('class', 'engraving');
    const before = document.toString();
    expect(() => read(document)).to.throw(/Apply styles directly to the SVG elements/);
    expect(document.toString()).to.equal(before);
    expect(read(parseDrawing(source)).engravedLines).to.have.length(1);
  });

  for (const markup of [
    '<defs><style><![CDATA[path { fill: red }]]></style></defs>',
    '<g id="guide" display="none"><style>path { stroke: none }</style></g>',
    '<style>@import url("drawing.css");</style>',
    '<html:style xmlns:html="http://www.w3.org/1999/xhtml">path { stroke: black }</html:style>',
    '<html:link xmlns:html="http://www.w3.org/1999/xhtml" rel="alternate STYLESHEET" href="drawing.css"/>',
  ]) {
    it(`reports the stylesheet in ${markup.split('>')[0]}>`, () => {
      const document = parseDrawing(source.replace('</svg>', `${markup}</svg>`));
      expect(() => read(document)).to.throw(/Stylesheets are not supported/);
    });
  }

  it('reports external XML stylesheets before importing the drawing', () => {
    const document = parseDrawing(`<?xml-stylesheet type="text/css" href="drawing.css"?>\n${source}`);
    expect(() => read(document)).to.throw(/Stylesheets are not supported/);
  });

  it('accepts inline paint, empty styles, unrelated metadata and unused clipping definitions', () => {
    const document = parseDrawing(
      source.replace(
        '</svg>',
        `<style> \n </style><style xmlns="http://www.w3.org/1999/xhtml"/>
        <metadata><style xmlns="urn:notes">This is not a stylesheet</style></metadata>
        <defs><clipPath id="unused"><rect width="10" height="10"/></clipPath></defs></svg>`,
      ),
    );
    expect(read(document)).to.deep.equal(read(parseDrawing(source)));
  });
});
