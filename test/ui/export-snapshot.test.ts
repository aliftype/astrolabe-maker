import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace, FontFaceSet, findFace, replaceFamily } from '../../src/graphics/font.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { ALIDADE_LAYER, RULE_LAYER, THRONE_LAYER, readPartDrawing, readReteDrawing } from '../../src/pages/drawing.ts';
import { type Page, allPages, createTabs } from '../../src/ui/pages.ts';
import { applySettings, collectSettings } from '../../src/ui/settings.ts';
import { loadFonts, parseDrawing } from '../helpers.ts';

const mainFile = new URL('../../src/ui/main.ts', import.meta.url);
const source = ts.createSourceFile(mainFile.pathname, readFileSync(mainFile, 'utf8'), ts.ScriptTarget.ES2023);
const declaration = source.statements.find(
  (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === 'createExportSnapshot',
)!;
const implementation = ts.transpileModule(declaration.getText(source), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None },
}).outputText;

/** Record the data captured by each page renderer when taking a snapshot. */
function snapshot(astrolabe: Astrolabe, fonts: FontFaceSet) {
  let copy!: Astrolabe;
  let exportFonts!: FontFaceSet;
  const context = {
    Astrolabe,
    FontFaceSet,
    applySettings,
    collectSettings,
    setInscriptionFonts,
    allPages,
    astrolabe,
    fonts,
    createTabs(capturedFonts: FontFaceSet, captured: Astrolabe) {
      copy = captured;
      exportFonts = capturedFonts;
      return createTabs(capturedFonts, captured);
    },
    result: undefined as { pages: Page[]; sheetWidth: number } | undefined,
  };
  runInNewContext(implementation + '\nglobalThis.result = createExportSnapshot();', context);
  return { ...context.result!, copy, fonts: exportFonts };
}

function render(pages: Page[], file: string): string {
  const page = pages.find((page) => page.file === file);
  if (!page || !('createPage' in page)) throw new Error(`No renderer for ${file}`);
  return page.createPage();
}

describe('export settings snapshots', () => {
  it('keeps pending pages independent of later settings, locations and font changes', () => {
    const astrolabe = new Astrolabe();
    const fonts = loadFonts();
    applySettings(astrolabe, {
      userName: 'Original maker',
      sheetWidth: 600,
      locationName: 'Cairo, Egypt',
      location: '300345N 0311459E',
      platePlaces: [{ name: 'Alexandria, Egypt', location: '311200N 0295457E' }],
      enSignature: 'Made by {name} in Cairo',
    });
    astrolabe.epochYear = 2028;
    const settings = structuredClone(collectSettings(astrolabe).settings);
    const captured = snapshot(astrolabe, fonts);
    const back = render(captured.pages, 'AstrolabeBack.svg');
    const plate = render(captured.pages, 'AstrolabePlate.svg');
    const originalFont = findFace(fonts, 'Nimbus Roman')!;

    applySettings(astrolabe, { userName: 'Later maker', sheetWidth: 900, plateDiameter: 7 });
    astrolabe.epochYear = 2030;
    astrolabe.location.setLocation('333900S 1511200E');
    astrolabe.platePlaces[0].setLocation('354122N 1394130E');
    astrolabe.signatureTemplates.en = 'Later signature';
    astrolabe.inscriptionFonts.en[0].source = 'Astrolabe';
    replaceFamily(fonts, new FontFace('Nimbus Roman', findFace(fonts, 'Astrolabe')!.data));
    setInscriptionFonts(fonts, astrolabe);

    expect(collectSettings(captured.copy).settings).to.deep.equal(settings);
    expect(captured.copy.epochYear).to.equal(2028);
    expect(captured.sheetWidth).to.equal(600);
    expect(findFace(captured.fonts, 'Nimbus Roman')).to.equal(originalFont);
    expect(findFace(captured.fonts, 'en serif')!.data).to.equal(originalFont.data);
    expect(render(captured.pages, 'AstrolabeBack.svg')).to.equal(back);
    expect(render(captured.pages, 'AstrolabePlate.svg')).to.equal(plate);
    expect(render(allPages(createTabs(fonts, astrolabe)), 'AstrolabePlate.svg')).not.to.equal(plate);
  });

  it('retains custom drawings after the live selections change', () => {
    const astrolabe = new Astrolabe();
    const fonts = loadFonts();
    const drawing = (file: string) =>
      parseDrawing(readFileSync(new URL(`../fixtures/${file}`, import.meta.url), 'utf8'));
    applySettings(astrolabe, {
      throne: 'throne.svg',
      rete: 'rete.svg',
      rule: 'rule.svg',
      alidade: 'alidade.svg',
    });
    astrolabe.throneDrawing = readPartDrawing(drawing('throne-drawing.svg'), THRONE_LAYER, astrolabe.materRadius);
    astrolabe.reteDrawing = readReteDrawing(drawing('foliate-rete-drawing.svg'), astrolabe.plateRadius);
    astrolabe.ruleDrawing = readPartDrawing(drawing('rule-drawing.svg'), RULE_LAYER, astrolabe.materRadius);
    astrolabe.alidadeDrawing = readPartDrawing(drawing('alidade-drawing.svg'), ALIDADE_LAYER, astrolabe.materRadius);
    const captured = snapshot(astrolabe, fonts);
    const drawings = [astrolabe.throneDrawing, astrolabe.reteDrawing, astrolabe.ruleDrawing, astrolabe.alidadeDrawing];
    const mater = render(captured.pages, 'AstrolabeMater.svg');

    astrolabe.throneDrawing = astrolabe.reteDrawing = astrolabe.ruleDrawing = astrolabe.alidadeDrawing = undefined;
    applySettings(astrolabe, {
      throne: 'auto',
      rete: 'modern',
      rule: 'single',
      alidade: 'straight',
    });

    for (const [i, part] of (['throne', 'rete', 'rule', 'alidade'] as const).entries()) {
      expect(captured.copy[`${part}Drawing`]).to.equal(drawings[i]);
      expect(collectSettings(captured.copy).settings[part]).to.equal(`${part}.svg`);
    }
    expect(render(captured.pages, 'AstrolabeMater.svg')).to.equal(mater);
    expect(render(allPages(createTabs(fonts, astrolabe)), 'AstrolabeMater.svg')).not.to.equal(mater);
  });
});
