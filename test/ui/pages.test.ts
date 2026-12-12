import { intersect } from 'pathops';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import type { LaserPage } from '../../src/graphics/graphics-context.ts';
import { previewOutline } from '../../src/graphics/laser.ts';
import { createAssembledSights, createSightParts } from '../../src/pages/rule-print-engine.ts';
import { createTabs, previewSvg } from '../../src/ui/pages.ts';
import { loadFonts, loadPathops } from '../helpers.ts';

const fonts = loadFonts();
loadPathops();

function separateSightHoles(): Astrolabe {
  const astrolabe = new Astrolabe();
  astrolabe.epochYear = 2026;
  astrolabe.hasSameSightHoles = false;
  astrolabe.leftSightHoleDiameter = 1;
  astrolabe.rightSightHoleDiameter = 3;
  return astrolabe;
}

describe('assembled and model pages', () => {
  it.each([false, true])('darkens only the assembled rete in the 2D preview (fill shapes: %s)', (filled) => {
    const a = new Astrolabe();
    a.fillsShapes = filled;
    const front = createTabs(fonts, a)[0].pages[0];
    if (!('createPage' in front)) throw new Error('Missing assembled front');
    const color = filled ? '#dfc88d' : '#ffffff';
    const darker = filled ? '#ae9c6e' : '#c7c7c7';
    const preview = front.createPage((drawing, _, layer) => previewSvg(drawing, { layer }));
    expect(preview).to.include(`fill="${darker}"`);
    expect(preview.replaceAll(darker, color).replaceAll('currentColor', '#000000')).to.equal(front.createPage());
    const layers = preview.split('<svg').slice(1);
    expect(layers.map((svg) => svg.includes(darker))).to.deep.equal([false, false, true, false, false]);
  });

  it.each([false, true])(
    'tints the modern rete on its own and over the plate only in the 2D preview (fill shapes: %s)',
    (fillsShapes) => {
      const a = new Astrolabe().withSettings({ fillsShapes, reteType: 'modern' });
      const tabs = createTabs(fonts, a);
      const front = tabs[0].pages[0];
      const rete = tabs.find((tab) => tab.name === 'tab-rete')!.pages[0];
      if (!('createPage' in front && 'createPage' in rete)) throw new Error('Missing front or rete');
      const tint = fillsShapes ? '#fff7' : 'light-dark(#eee7, #3337)';
      const preview = front.createPage((drawing, _, layer) => previewSvg(drawing, { layer, foreground: '#000000' }));
      const film = preview.split('<svg')[3];
      expect(film).to.include(`fill="${tint}" fill-rule="evenodd"`);
      expect(preview.replace(`<svg${film}`, '')).to.equal(front.createPage());
      const standalone = rete.createPage((drawing, drawShape) =>
        previewSvg(drawing, { film: drawShape?.(), foreground: '#000000' }),
      );
      const paperTint = fillsShapes ? 'light-dark(#eee7, #fff7)' : tint;
      expect(standalone).to.equal(
        `<div class="assembly"><svg${film.replace(tint, paperTint)}${rete.createPage()}</div>`,
      );
    },
  );

  it.each([false, true])('draws the pivot cross in the page foreground (fill shapes: %s)', (fillsShapes) => {
    const a = new Astrolabe().withSettings({ fillsShapes, showRegistrationMarks: false });
    const plate = createTabs(fonts, a).find((tab) => tab.name === 'tab-plates')!.pages[0];
    if (!('createPage' in plate)) throw new Error('Missing plate');
    const preview = plate.createPage((drawing) => previewSvg(drawing));
    expect(preview.match(/stroke="currentColor"/g)).to.have.length(2);
    expect(preview.replaceAll('currentColor', '#000000')).to.equal(plate.createPage());
  });

  it('outlines open pivot holes and skips the hole under the assembled pin', () => {
    const astrolabe = new Astrolabe();
    astrolabe.hasRule = true;
    astrolabe.reteType = 'modern';
    const pages = createTabs(fonts, astrolabe).flatMap((tab) => tab.pages);
    for (const [file, pivotY, open] of [
      ['AstrolabeAssembledFront.svg', 396, false],
      ['AstrolabeRete.svg', 396, true],
      ['AstrolabeRules.svg', 296, true],
    ] as const) {
      const page = pages.find((candidate) => candidate.file === file)!;
      if (!('createPage' in page)) throw new Error(`Missing page ${file}`);
      const layers: LaserPage[] = [];
      page.createPage((drawing, drawShape) => {
        layers.push((drawShape?.() ?? drawing).toLaserPage({ partsOnly: true }));
        return drawing.toSVG();
      });
      const outline = previewOutline(layers);
      const hasMaterialAt = (x: number) => intersect(outline, false, `M${x} ${pivotY}h1v1h-1Z`, false) !== '';
      expect(hasMaterialAt(306), file).to.equal(!open);
      expect(hasMaterialAt(321), file).to.equal(true);
      // The rules sheet has seven separate pieces and eight openings.
      if (file === 'AstrolabeRules.svg') expect(outline.match(/M/g)).to.have.length(15);
    }
  });

  it('draws the assembled back without changing the live paper size or registration marks', () => {
    const astrolabe = separateSightHoles();
    const settings = JSON.stringify(astrolabe);
    const expected = separateSightHoles();
    expected.showRegistrationMarks = false;
    const page = createTabs(fonts, astrolabe)
      .flatMap((tab) => tab.pages)
      .find((page) => page.file === 'AstrolabeAssembledBack.svg')!;
    if (!('createPage' in page)) throw new Error('The assembled back has no page renderer');
    const assembled = page.createPage();
    expect(assembled).to.include(createAssembledSights(fonts, expected));
    expect(assembled).not.to.include('registration-marks');
    expect(JSON.stringify(astrolabe)).to.equal(settings);
    expect([astrolabe.leftSightHoleDiameter, astrolabe.rightSightHoleDiameter]).to.deep.equal([1, 3]);
  });

  it('uses both selected sight-hole sizes in the model without changing the live settings', () => {
    const astrolabe = separateSightHoles();
    astrolabe.showIn3D = true;
    const settings = JSON.stringify(astrolabe);
    const expected = separateSightHoles();
    expected.paperSize = 'letter';
    expected.showRegistrationMarks = false;
    const page = createTabs(fonts, astrolabe)
      .flatMap((tab) => tab.pages)
      .find((page) => page.file === 'AstrolabeModel')!;
    if (!('createModel' in page)) throw new Error('Missing renderer for the 3D model');
    const sights = page.createModel().filter((part) => part.standsAt !== undefined);
    expect(sights.map(({ shape, face, standsAt }) => ({ shape, face, standsAt }))).to.deep.equal(
      createSightParts(fonts, expected).map(({ page, standsAt }) => ({ shape: page, face: page, standsAt })),
    );
    expect(JSON.stringify(astrolabe)).to.equal(settings);
    expect([astrolabe.leftSightHoleDiameter, astrolabe.rightSightHoleDiameter]).to.deep.equal([1, 3]);
  });
});
