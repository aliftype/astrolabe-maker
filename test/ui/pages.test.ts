import { intersect } from 'pathops';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { type LaserPage, MM } from '../../src/graphics/graphics-context.ts';
import { cutOutline, previewOutline } from '../../src/graphics/laser.ts';
import { createBack } from '../../src/pages/back-print-engine.ts';
import { createLimb, createPlate, drawMaterPage } from '../../src/pages/front-print-engine.ts';
import { createAssembledSights, createPinParts, createSightParts } from '../../src/pages/rule-print-engine.ts';
import { allPages, assembledFront, createTabs, includedPages, pageParts, previewSvg } from '../../src/ui/pages.ts';
import { loadFonts, loadPathops, writtenTexts } from '../helpers.ts';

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
  it('engraves the plate on the mater without adding a cut or printing the mater twice', () => {
    const a = new Astrolabe();
    const tabs = createTabs(fonts, a);
    const plates = tabs.find((tab) => tab.name === 'tab-plates')!;
    const files = () => allPages(tabs).map(({ file }) => file);
    const original = files();
    const [mater] = allPages(tabs);
    const [plate] = includedPages([plates]);
    if (!('drawPage' in mater && mater.drawPage && 'drawPage' in plate && plate.drawPage))
      throw new Error('Missing page');
    const outline = cutOutline(mater.drawPage().toLaserPage());
    const labels = writtenTexts(plate.drawPage().toSVG());
    expect(labels.length).to.be.greaterThan(0);

    a.womb = 'plate';
    expect(includedPages([plates])).to.deep.equal([mater]);
    expect(files()).to.deep.equal(
      original.filter((file) => !['AstrolabePlate.svg', 'AstrolabeRing.svg'].includes(file)),
    );
    const engraved = mater.drawPage();
    expect(cutOutline(engraved.toLaserPage())).to.equal(outline);
    expect(writtenTexts(engraved.toSVG())).to.deep.equal(labels);
    const layers = [...assembledFront(fonts, a)];
    expect(layers.map(([name]) => name)).not.to.include('plate');
    expect(writtenTexts(layers[0][1].toSVG())).to.include.deep.members(labels);

    a.showHorizonPlate = true;
    expect(files()).to.include.members([...original, 'AstrolabeHorizonPlate.svg']);
    a.showHorizonPlate = false;
    a.plateMode = 'set';
    expect(files()).to.include.members(['AstrolabeRing.svg', 'AstrolabePlate1a.svg']);
  });

  it('engraves the limb around the plate only for the modern rete', () => {
    const a = new Astrolabe().withSettings({ reteType: 'modern', shapeOption: 'octagonal' });
    const tabs = createTabs(fonts, a);
    const front = tabs.find((tab) => tab.name === 'tab-front')!;
    const files = () => includedPages([front]).map((page) => page.file);
    const outline = cutOutline(drawMaterPage(fonts, a).toLaserPage());
    const labels = [...writtenTexts(createLimb(fonts, a)), ...writtenTexts(createPlate(fonts, a))];
    expect(files()).to.have.length(3);

    a.womb = 'plate';
    expect(files()).to.deep.equal(['AstrolabeMater.svg']);
    const mater = drawMaterPage(fonts, a);
    expect(writtenTexts(mater.toSVG())).to.deep.equal(labels);
    expect(cutOutline(mater.toLaserPage())).to.equal(outline);
    const model = tabs[0].pages[2];
    if (!('createModel' in model)) throw new Error('Missing assembled model');
    const parts = model.createModel();
    expect(parts.filter((part) => part.layer === undefined)).to.have.length(1);
    expect(parts.find((part) => part.isFilm)!.base).to.equal(a.thicknessOf('mater'));

    a.reteType = 'traditional-simple';
    expect(files()).to.deep.equal(['AstrolabeMater.svg', 'AstrolabeLimb.svg']);
  });

  it('seats the rete and limb on the engraved mater and shortens the pin by one plate thickness', () => {
    const a = new Astrolabe().withSettings({ layerThicknesses: { mater: 3, plate: 1.2, rete: 1, rule: 2.5 } });
    const original = createPinParts(fonts, a).pin;
    a.womb = 'plate';
    const { pin } = createPinParts(fonts, a);
    expect((original.length - pin.length) / MM).to.be.closeTo(1.2, 1e-9);
    expect((original.slotStart - pin.slotStart) / MM).to.be.closeTo(1.2, 1e-9);
    const [front, , model] = createTabs(fonts, a)[0].pages;
    if (!('createModel' in model)) throw new Error('Missing assembled model');
    const parts = model.createModel();
    const fixed = parts.filter((part) => part.layer === undefined);
    expect(fixed).to.have.length(2);
    const [mater, limb] = fixed;
    expect(parts.some((part) => part.layer === 1)).to.equal(false);
    expect(limb.base).to.equal(mater.thickness);
    expect(parts.find((part) => part.layer === 2)!.base).to.equal(limb.base);
    expect(front.depth).to.be.closeTo(4 * MM, 1e-9);
    expect(parts.find((part) => part.layer === 3)!.base).to.equal(front.depth);
  });

  it('keeps the plate, rete, rulers and hardware identical when the mater shape changes', () => {
    const a = new Astrolabe().withSettings({ shapeOption: 'classic', materDiameter: 260 });
    const tabs = createTabs(fonts, a).filter(({ name }) => ['tab-plates', 'tab-rete', 'tab-rulers'].includes(name));
    const drawings = () => includedPages(tabs).flatMap((page) => ('createPage' in page ? [page.createPage()] : []));
    const round = drawings();
    expect(round).to.have.length(3);
    a.shapeOption = 'octagonal';
    expect(drawings()).to.deep.equal(round);
  });

  it.each([true, false])('keeps both faces of each layer flush in the assembled model (rule: %s)', (hasRule) => {
    const a = new Astrolabe();
    a.hasRule = hasRule;
    a.layerThicknesses = { mater: 3, alidade: 2, plate: 1.2, rete: 1, rule: 2.5, washer: 1.3, wedge: 2 };
    const [front, , model] = createTabs(fonts, a)[0].pages;
    if (!('createModel' in model)) throw new Error('Missing assembled model');
    const parts = model.createModel();
    const position = (layer: number) => parts.find((part) => part.layer === layer)!;
    const [mater, ring, limb] = parts.filter((part) => part.layer === undefined);
    const plate = position(1);
    const rete = position(2);
    const washer = position(4);
    const wedge = position(5);
    expect(mater.thickness).to.equal(3 * MM);
    expect(position(-1).thickness).to.equal(2 * MM);
    expect(parts.filter((p) => p.standsAt !== undefined).map((p) => p.thickness)).to.deep.equal([2 * MM, 2 * MM]);
    for (const [inner, outer] of [
      [plate, ring],
      [rete, limb],
    ]) {
      expect(inner.base).to.equal(outer.base);
      expect(inner.thickness).to.equal(outer.thickness);
    }
    expect(plate.base).to.equal(mater.thickness);
    expect(rete.base).to.equal(plate.base + plate.thickness);
    expect(front.depth).to.be.closeTo(5.2 * MM, 1e-9);
    if (hasRule) expect(position(3).base).to.equal(front.depth);
    else expect(position(3)).toBeUndefined();
    expect(washer.base / MM).to.be.closeTo(hasRule ? 7.7 : 5.2, 1e-9);
    expect(wedge.base).to.be.closeTo(washer.base + washer.thickness, 1e-9);
    const [, , slot] = parts.filter((p) => p.layer === -2);
    expect(slot.base).to.equal(wedge.base);
  });

  it('uses the chosen thicknesses on the individual 3D pages, including the shared rulers sheet', () => {
    const a = new Astrolabe();
    const tabs = createTabs(fonts, a);
    a.hasRule = true;
    a.layerThicknesses = { mater: 4, alidade: 2, plate: 1.2, rete: 1, rule: 2.5, washer: 1.3, wedge: 1.6 };
    const thicknesses = (name: string) => {
      const pages = tabs.find((tab) => tab.name === name)!.pages;
      return pageParts(
        pages,
        pages.map(() => 0),
        a,
      )
        .filter((part) => part.liesAt === undefined)
        .map((part) => part.thickness);
    };
    expect(thicknesses('tab-front')).to.deep.equal([4 * MM, 1.2 * MM, MM]);
    expect(thicknesses('tab-back')).to.deep.equal([4 * MM]);
    expect(thicknesses('tab-plates')).to.deep.equal([1.2 * MM, 1.2 * MM]);
    expect(thicknesses('tab-rete')).to.deep.equal([MM]);
    expect(thicknesses('tab-rulers')).to.deep.equal([2 * MM, 2.5 * MM, 1.3 * MM, 1.6 * MM]);
    a.hasRule = false;
    a.layerThicknesses.wedge = 2;
    expect(thicknesses('tab-rulers')).to.deep.equal([2 * MM, 1.3 * MM]);
  });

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

  it('keeps the signature offset on the assembled back in 2D and 3D', () => {
    const a = new Astrolabe();
    a.paperSize = 'letter';
    a.showRegistrationMarks = false;
    a.userName = 'Humfrey Cole';
    const [, back, model] = createTabs(fonts, a)[0].pages;
    if (!('createPage' in back && 'createModel' in model)) throw new Error('Missing assembled back or model');

    a.signatureOffset = 6;
    const expected = createBack(fonts, a);
    expect(back.createPage().includes(expected), '2D').to.equal(true);
    expect(
      model.createModel().some(({ backFace }) => backFace === expected),
      '3D',
    ).to.equal(true);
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
