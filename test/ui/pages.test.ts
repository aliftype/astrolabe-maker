import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { createAssembledSights, createSightParts } from '../../src/pages/rule-print-engine.ts';
import { createTabs } from '../../src/ui/pages.ts';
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
