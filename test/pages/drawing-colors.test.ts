import { describe, expect, it } from 'vitest';

import { readPartDrawing, THRONE_LAYER } from '../../src/pages/drawing.ts';
import { parseDrawing } from '../helpers.ts';

const material = '<path d="M0 0H20V20H0Z" fill="#b3b3b3"/>';
const engraving = '<path d="M2 2H8V8H2Z" fill="black"/><path d="M0 12H20" fill="none" stroke="black"/>';
const read = (content: string, definitions = '', attributes = '') =>
  readPartDrawing(
    parseDrawing(`<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>
      <defs>${definitions}</defs><circle id="frame-mater" r="10"/><g id="throne">${content}</g></svg>`),
    THRONE_LAYER,
    10,
  );

describe('colours in imported drawings', () => {
  it('treats equivalent black fills and strokes as engravings', () => {
    const expected = read(material + engraving);
    for (const color of [
      'BLACK',
      '#000',
      '#000000',
      '#000f',
      '#000000ff',
      '#0008',
      '#00000080',
      '#00000001',
      'rgb(0, 0, 0)',
      'rgb(0%, 0%, 0%)',
      'RGB(0 0 0)',
      'rgb(0% 0% 0%)',
      'rgba(0, 0, 0, 1)',
      'rgba(0%, 0%, 0%, 50%)',
      'rgb(0 0 0 / 0.5)',
      'rgba(0 0 0 / 50%)',
      'rgb(-10 -5 0 / 2)',
      'rgb(-0 +0.0 0e2 / 100%)',
      'rgb(none 0 0)',
      'hsl(0 0% 0%)',
      'HSL(120deg, 90%, 0%)',
      'hsla(200grad, 50%, 0%, 50%)',
      'hsla(1turn 60 0 / .3)',
      'hsl(none none none)',
    ]) {
      expect(read(material + engraving.replaceAll('black', color)), color).to.deep.equal(expected);
    }
    expect(expected.engravedAreas).not.to.equal('');
    expect(expected.engravedLines).to.have.length(1);
  });

  it('omits fully transparent paint without covering earlier engravings', () => {
    const expected = read(material + engraving);
    for (const color of [
      'transparent',
      'TRANSPARENT',
      'none',
      '#0000',
      '#00000000',
      '#f000',
      '#ff000000',
      'rgba(255, 0, 0, 0)',
      'rgb(100% 0% 0% / 0%)',
      'rgba(0 0 0 / 0)',
      'rgb(255, 0, 0, -1)',
      'rgb(none none none / none)',
      'hsl(90 80% 40% / 0%)',
      'hsla(2rad, 100%, 50%, 0)',
      'hsl(none none 100% / none)',
    ]) {
      const cover = `<path d="M0 0H20V20H0Z" fill="${color}" stroke="${color}" stroke-width="4"/>`;
      expect(read(material + engraving + cover), color).to.deep.equal(expected);
    }
  });

  it('treats non-black paint with nonzero opacity as material', () => {
    const actual = (color: string) =>
      read(
        `<path d="M0 0H20V20H0Z" fill="${color}"/><path d="M0 25H20" fill="none" stroke="${color}" stroke-width="2"/>`,
      );
    const expected = actual('red');
    for (const color of [
      '#f00',
      '#ff0000',
      '#f008',
      '#ff000080',
      'rgb(255, 0, 0)',
      'rgba(100% 0% 0% / 50%)',
      'rgb(0 0 1)',
      'hsl(.5turn 100% 50%)',
      'hsl(120 0 .01)',
      'rebeccapurple',
    ]) {
      expect(actual(color), color).to.deep.equal(expected);
    }
    expect(expected.engravedAreas).to.equal('');
    expect(expected.engravedLines).to.have.length(0);
  });

  it('accepts HSL black and white in luminance masks and any opaque HSL colour in alpha masks', () => {
    const masked = material.replace('<path', '<path mask="url(#m)"');
    const mask = (outside: string, inside: string, type = 'luminance') =>
      `<mask id="m" mask-type="${type}"><rect width="20" height="20" fill="${outside}"/>
        <rect x="5" y="5" width="10" height="10" fill="${inside}"/></mask>`;
    expect(read(masked, mask('hsl(60 90% 100%)', 'hsl(270 80% 0%)'))).to.deep.equal(
      read(masked, mask('white', 'black')),
    );
    expect(read(masked, mask('hsl(45 80% 60%)', 'transparent', 'alpha'))).to.deep.equal(
      read(masked, mask('white', 'transparent', 'alpha')),
    );
    expect(() => read(masked, mask('hsl(45 80% 60%)', 'black'))).to.throw(/luminance/i);
    expect(() => read(masked, mask('hsl(45 80% 60% / .5)', 'black', 'alpha'))).to.throw(/opaque/i);
  });

  it('reports unknown visible paint, including inherited stroke colours', () => {
    for (const color of ['ink', 'var(--ink)', 'hsl(1, 50, 50)', 'hsl(0% 100% 0%)', 'hsl(0 0% 0% /)', 'rgb(0, 0%, 0)']) {
      expect(() => read(material + engraving.replaceAll('black', color)), color).to.throw(
        `Unsupported SVG fill paint: ${color}`,
      );
    }
    expect(() =>
      read(material + '<g color="var(--ink)"><path d="M2 2H8" fill="none" stroke="currentColor"/></g>'),
    ).to.throw('Unsupported SVG stroke paint: var(--ink)');
  });

  it('ignores unknown paint on hidden shapes and zero-width or transparent strokes', () => {
    const hidden = '<rect width="20" height="20" display="none" fill="var(--ink)"/>';
    for (const attribute of ['stroke-width="0"', 'stroke-opacity="0"']) {
      expect(read(material + hidden + `<path d="M2 2H8" fill="none" stroke="var(--ink)" ${attribute}/>`)).to.deep.equal(
        read(material),
      );
    }
  });

  it('resolves currentColor through inherited color and inline style precedence', () => {
    const content = engraving.replaceAll('black', 'currentColor');
    expect(read(material + `<g color="red" style="color:rgb(0 0 0)">${content}</g>`)).to.deep.equal(
      read(material + engraving),
    );
    expect(read(material + content)).to.deep.equal(read(material + engraving));
    expect(read(material + content, '', 'color="rgb(0 0 0)"')).to.deep.equal(read(material + engraving));
    expect(read(`<g color="#b3b3b3">${material.replace('#b3b3b3', 'currentColor')}</g>`)).to.deep.equal(read(material));
  });

  it('handles inherited and initial color values without losing parent paint', () => {
    const black = engraving.replaceAll('black', 'currentColor');
    expect(read(material + `<g color="red"><g color="initial">${black}</g></g>`)).to.deep.equal(
      read(material + engraving),
    );
    for (const value of ['inherit', 'unset', 'currentColor']) {
      expect(read(material + `<g color="red"><g color="${value}">${black}</g></g>`), value).to.deep.equal(
        read(material + engraving.replaceAll('black', 'red')),
      );
    }
  });

  it('resolves inherited currentColor on the painted child', () => {
    const content = `<g color="red" fill="currentColor" stroke="currentColor">
      <path d="M2 2H8V8H2Z" color="black" stroke="none"/>
      <path d="M0 12H20" color="rgb(0 0 0)" fill="none"/>
    </g>`;
    expect(read(material + content)).to.deep.equal(read(material + engraving));
  });

  it('inherits currentColor from the clone instance', () => {
    const definitions = '<g color="red"><g id="marks">' + engraving.replaceAll('black', 'currentColor') + '</g></g>';
    expect(read(material + '<use href="#marks" color="rgb(0 0 0)"/>', definitions)).to.deep.equal(
      read(material + engraving),
    );
  });

  it('applies transparent currentColor separately from inherited fill and stroke opacity', () => {
    const content = engraving.replaceAll('black', 'currentColor');
    expect(read(material + `<g color="rgba(0 0 0 / 0)">${content}</g>`)).to.deep.equal(read(material));
    expect(read(material + `<g color="black" fill-opacity="0" stroke-opacity="0">${content}</g>`)).to.deep.equal(
      read(material),
    );
  });
});
