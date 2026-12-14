import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DOMParser } from '@xmldom/xmldom';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace, FontFaceSet, findFace, replaceFamily } from '../../src/graphics/font.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { ALIDADE_LAYER, RULE_LAYER, THRONE_LAYER, readPartDrawing, readReteDrawing } from '../../src/pages/drawing.ts';
import { DRAWING_CONTROLS, type DrawingPart } from '../../src/ui/controls.ts';
import type { Preset } from '../../src/ui/presets.ts';
import {
  type SettingsFile,
  applySettings,
  collectSettings,
  loadPreset,
  prefixedName,
  withPrefix,
} from '../../src/ui/settings.ts';
import { loadFonts, loadPathops, parseDrawing } from '../helpers.ts';

const mainFile = new URL('../../src/ui/main.ts', import.meta.url);
const baseFonts = loadFonts();
const throne = readFileSync(new URL('../fixtures/throne-drawing.svg', import.meta.url), 'utf8');
const font = readFileSync(new URL('../../assets/fonts/urw-base35/NimbusRoman-Regular.otf', import.meta.url));
const dataUrl = (data: string | Uint8Array) =>
  `data:application/octet-stream;base64,${Buffer.from(data).toString('base64')}`;
const drawingFile: SettingsFile = { name: 'throne.svg', part: 'throne', data: dataUrl(throne) };
const fontFile: SettingsFile = { name: 'Wood Serif', data: dataUrl(font) };
const imported = {
  materialThickness: 2.7,
  clearance: 1,
  locationName: 'Cairo, Egypt',
  location: '300345N 0311459E',
  enSignature: 'Made by {name}',
  enFonts: [
    { family: 'serif', source: 'Wood Serif', featureSettings: 'normal' },
    { family: 'numbers', source: 'Wood Serif', featureSettings: 'normal' },
  ],
  throne: 'throne.svg',
};

/** Exercise settings and drawing imports without starting the rest of the interface. */
function implementation(): string {
  const source = ts.createSourceFile(mainFile.pathname, readFileSync(mainFile, 'utf8'), ts.ScriptTarget.ES2023);
  const names = new Set(['useSettings', 'importSettings', 'useDrawing', 'useSelectedDrawings', 'collectSettingsFile']);
  const declarations = source.statements.filter(
    (statement) =>
      (ts.isFunctionDeclaration(statement) && statement.name && names.has(statement.name.text)) ||
      (ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.some(
          (declaration) => declaration.name.getText(source) === 'DRAWING_PARTS',
        )),
  );
  return ts.transpileModule(declarations.map((declaration) => declaration.getText(source)).join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None },
  }).outputText;
}

interface Transaction {
  error: Error | null;
  oncomplete?: () => void;
  onabort?: () => void;
  objectStore: (store: string) => { put: (value: unknown) => void };
  abort: () => void;
}

function harness(options: { storage?: boolean; failFetch?: string; failPut?: boolean; failPathops?: boolean } = {}) {
  const astrolabe = new Astrolabe();
  astrolabe.location.setLocation('333900S 1511200E');
  astrolabe.location.locationName = 'Sydney';
  astrolabe.signatureTemplates.en = 'Current signature';
  astrolabe.leftSightHoleDiameter = 1;
  astrolabe.rightSightHoleDiameter = 3;
  astrolabe.showIn3D = true;
  astrolabe.showExploded = true;
  astrolabe.throneDrawingName = 'current-throne.svg';
  astrolabe.throneDrawing = readPartDrawing(parseDrawing(throne), THRONE_LAYER, astrolabe.materRadius);
  const fonts = new FontFaceSet(baseFonts);
  const pageFonts = new FontFaceSet(baseFonts);
  let transactionOpened!: () => void;
  const opened = new Promise<void>((resolve) => (transactionOpened = resolve));
  let nextTransaction = () => {};
  const writes: { store: string; value: unknown }[] = [];
  const transaction: Transaction = {
    error: null,
    objectStore: (store) => ({
      put(value) {
        if (options.failPut && writes.length) throw new Error('The second write could not be queued');
        writes.push({ store, value });
      },
    }),
    abort: vi.fn(() => queueMicrotask(() => transaction.onabort?.())),
  };
  const database = {
    transaction: vi.fn<(stores: string[], mode: string) => Transaction>(() => {
      transactionOpened();
      nextTransaction();
      nextTransaction = () => {};
      return transaction;
    }),
  };
  const context = {
    Astrolabe,
    FontFace,
    FontFaceSet,
    replaceFamily,
    DOMParser,
    DRAWING_CONTROLS,
    THRONE_LAYER,
    ALIDADE_LAYER,
    RULE_LAYER,
    readPartDrawing,
    readReteDrawing,
    applySettings,
    collectSettings,
    dataUrl,
    setInscriptionFonts,
    prefixedName,
    astrolabe,
    fonts,
    pageFonts,
    loadedFonts: new Map<string, ArrayBuffer>(),
    settingsImport: Promise.resolve(),
    options: { inert: false },
    settingsPanel: { inert: false },
    presets: { disabled: false },
    settingsFile: { disabled: false },
    database: options.storage ? database : undefined,
    activePreset: { id: 'preset-basic-class-english', settings: {}, files: [] } as Preset,
    fetch: vi.fn(async (data: string) => {
      if (data === options.failFetch) throw new Error('The embedded file could not be read');
      return fetch(data);
    }),
    loadPathops: vi.fn(async () => {
      if (options.failPathops) throw new Error('The geometry module could not be loaded');
      loadPathops();
    }),
    drawingFields: [{ showEntries: vi.fn() }],
    showDefaultCheckboxes: vi.fn(),
    showSignatureFields: vi.fn(),
    localizeFields: vi.fn(),
    showInscriptionLanguage: vi.fn(),
    status: {},
    showMessage: vi.fn(),
    actual: {} as {
      collectSettingsFile: () => Promise<ReturnType<typeof collectSettings> & { files?: SettingsFile[] }>;
      useSettings: (
        settings: Record<string, unknown>,
        files: SettingsFile[],
        prefix: string,
        preset?: Preset,
      ) => Promise<void>;
      parts: Record<DrawingPart, { drawings: Map<string, string> }>;
    },
  };
  runInNewContext(
    implementation() + '\nglobalThis.actual = { useSettings, collectSettingsFile, parts: DRAWING_PARTS };',
    context,
  );
  context.actual.parts.throne.drawings.set('current-throne.svg', throne);
  return {
    context,
    database,
    transaction,
    writes,
    opened,
    nextTransaction: () => new Promise<void>((resolve) => (nextTransaction = resolve)),
    import(settings: Record<string, unknown>, files: SettingsFile[] = [], preset?: Preset) {
      return context.actual.useSettings(withPrefix(settings, files, 'wood'), files, 'wood', preset);
    },
  };
}

function snapshot({ context: c }: ReturnType<typeof harness>) {
  const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
  return {
    settings: structuredClone(collectSettings(c.astrolabe).settings),
    geometry: hash(
      JSON.stringify([
        c.astrolabe.reteDrawing,
        c.astrolabe.throneDrawing,
        c.astrolabe.alidadeDrawing,
        c.astrolabe.ruleDrawing,
      ]),
    ),
    drawings: Object.fromEntries(
      Object.entries(c.actual.parts).map(([part, { drawings }]) => [
        part,
        [...drawings].map(([name, svg]) => [name, hash(svg)]),
      ]),
    ),
    fonts: [...c.fonts].map(({ family }) => family),
    pageFonts: [...c.pageFonts].map(({ family }) => family),
    loadedFonts: [...c.loadedFonts].map(([name, data]) => [name, hash(new Uint8Array(data))]),
    preset: c.activePreset,
    view: [c.astrolabe.showIn3D, c.astrolabe.showExploded],
  };
}

function locks({ context: c }: ReturnType<typeof harness>) {
  return [c.options.inert, c.settingsPanel.inert, c.presets.disabled, c.settingsFile.disabled];
}

describe('atomic settings imports', () => {
  it('keeps storage prefixes out of saved drawing names', async () => {
    const h = harness();
    const file = { ...drawingFile, name: 'earlier/throne.svg' };
    await h.import({ throne: file.name }, [file]);
    const saved = await h.context.actual.collectSettingsFile();
    expect(saved.settings.throne).to.equal('throne.svg');
    expect(saved.files).to.deep.equal([drawingFile]);
    expect(h.context.astrolabe.throneDrawingName).to.equal('wood/earlier/throne.svg');
    await h.import(saved.settings, saved.files);
    expect(await h.context.actual.collectSettingsFile()).to.deep.equal(saved);
  });

  it('switches all four drawings to the preset forms without deleting the files', async () => {
    const h = harness();
    const a = h.context.astrolabe;
    const files = DRAWING_CONTROLS.map(({ part }) => {
      const name = part === 'rete' ? 'foliate-rete-drawing.svg' : `${part}-drawing.svg`;
      return { part, name, data: dataUrl(readFileSync(new URL(`../fixtures/${name}`, import.meta.url))) };
    });
    const choices = Object.fromEntries(files.map(({ part, name }) => [part, name]));
    await h.import(choices, files);
    const saved = collectSettings(a).settings;
    for (const { part, name } of files) {
      expect(saved[part]).to.equal(`wood/${name}`);
      expect(a[`${part}Drawing`]).toBeDefined();
    }

    const preset = await loadPreset('preset-simplified-arabic');
    await h.import(preset.settings, preset.files, preset);
    const settings = collectSettings(a).settings;
    for (const { part } of files) {
      expect(settings[part]).to.equal(preset.settings[part]);
      expect(a[`${part}Drawing`]).toBeUndefined();
    }
    expect(a.location.locationName).to.equal('Sydney');
    await h.import(saved);
    for (const { part } of files) expect(a[`${part}Drawing`]).toBeDefined();
  });

  it('rejects the entire import if a later font is truncated', async () => {
    const source = readFileSync(new URL('../../assets/fonts/astrolabe/Astrolabe.ttf', import.meta.url));
    const badFont: SettingsFile = { name: 'InterruptedArabic.ttf', data: dataUrl(source.subarray(0, 3000)) };
    const h = harness({ storage: true });
    const before = snapshot(h);
    await expect(h.import(imported, [drawingFile, fontFile, badFont])).rejects.toThrow(/font|invalid|incomplete/i);
    expect(h.context.fetch).toHaveBeenCalledTimes(3);
    expect(snapshot(h)).to.deep.equal(before);
    expect(h.database.transaction).not.toHaveBeenCalled();
    expect(h.context.showInscriptionLanguage).not.toHaveBeenCalled();
    expect(locks(h)).to.deep.equal([false, false, false, false]);
  });

  it('leaves files, settings and the preset unchanged when a later embedded file cannot be read', async () => {
    const h = harness({ storage: true, failFetch: fontFile.data });
    const before = snapshot(h);
    const preset: Preset = { id: 'preset-modern-english', settings: imported, files: [drawingFile, fontFile] };
    await expect(h.import(imported, preset.files, preset)).rejects.toThrow(/could not be read/);
    expect(h.context.fetch).toHaveBeenCalledTimes(2);
    expect(snapshot(h)).to.deep.equal(before);
    expect(h.database.transaction).not.toHaveBeenCalled();
    expect(h.context.showInscriptionLanguage).not.toHaveBeenCalled();
  });

  it('rejects invalid or missing drawings without changing nested places, font tables or signatures', async () => {
    const invalid: SettingsFile = { ...drawingFile, data: dataUrl(throne.replace('id="frame-mater"', 'id="missing"')) };
    for (const [settings, files] of [
      [imported, [invalid, fontFile]],
      [{ locationName: 'Cairo, Egypt' }, [invalid]],
      [{ ...imported, throne: 'not-stored.svg' }, [fontFile]],
    ] as const) {
      const h = harness({ storage: true });
      const before = snapshot(h);
      await expect(h.import(settings, [...files])).rejects.toThrow(/frame-mater|missing/);
      expect(snapshot(h)).to.deep.equal(before);
      expect(h.database.transaction).not.toHaveBeenCalled();
    }
  });

  it('keeps a valid import unchanged when its drawing processor cannot be loaded', async () => {
    const h = harness({ storage: true, failPathops: true });
    const before = snapshot(h);
    await expect(h.import(imported, [drawingFile, fontFile])).rejects.toThrow(/geometry module/);
    expect(snapshot(h)).to.deep.equal(before);
    expect(h.database.transaction).not.toHaveBeenCalled();
  });

  it('leaves settings and files unchanged if storage aborts', async () => {
    const h = harness({ storage: true });
    const before = snapshot(h);
    const pending = h.import(imported, [drawingFile, fontFile]);
    await h.opened;
    expect(snapshot(h)).to.deep.equal(before);
    expect(locks(h)).to.deep.equal([true, true, true, true]);
    h.transaction.error = new Error('Storage quota exceeded');
    h.transaction.onabort!();
    await expect(pending).rejects.toThrow(/quota/);
    expect(snapshot(h)).to.deep.equal(before);
    expect(locks(h)).to.deep.equal([false, false, false, false]);
    expect(h.context.drawingFields[0].showEntries).not.toHaveBeenCalled();
  });

  it('aborts queued writes if a later file cannot be queued', async () => {
    const h = harness({ storage: true, failPut: true });
    const before = snapshot(h);
    await expect(h.import(imported, [drawingFile, fontFile])).rejects.toThrow(/second write/);
    expect(h.transaction.abort).toHaveBeenCalledTimes(1);
    expect(h.writes).to.have.length(1);
    expect(snapshot(h)).to.deep.equal(before);
  });

  it('applies the files and preset only after the transaction completes', async () => {
    const h = harness({ storage: true });
    const before = snapshot(h);
    const preset: Preset = { id: 'preset-modern-english', settings: imported, files: [drawingFile, fontFile] };
    const pending = h.import(imported, preset.files, preset);
    await h.opened;
    expect(snapshot(h)).to.deep.equal(before);
    expect(locks(h)).to.deep.equal([true, true, true, true]);
    const [stores, mode] = h.database.transaction.mock.calls[0];
    expect([...stores].sort()).to.deep.equal(['drawings', 'fonts']);
    expect(mode).to.equal('readwrite');
    expect(h.database.transaction).toHaveBeenCalledTimes(1);
    expect(h.writes.map(({ store }) => store).sort()).to.deep.equal(['drawings', 'fonts']);
    h.transaction.oncomplete!();
    await pending;
    expect(h.context.activePreset).to.equal(preset);
    expect(h.context.astrolabe.materialThickness).to.equal(2.7);
    expect(h.context.astrolabe.location.locationName).to.equal('Cairo, Egypt');
    expect(h.context.astrolabe.throneDrawingName).to.equal('wood/throne.svg');
    expect(h.context.actual.parts.throne.drawings.get('wood/throne.svg')).to.equal(throne);
    expect(h.context.loadedFonts.has('wood/Wood Serif')).to.equal(true);
    expect(findFace(h.context.fonts, 'wood/Wood Serif')).to.equal(findFace(h.context.pageFonts, 'wood/Wood Serif'));
    expect(h.context.astrolabe.throneDrawing).to.deep.equal(
      readPartDrawing(parseDrawing(throne), THRONE_LAYER, h.context.astrolabe.materRadius),
    );
    expect(h.context.showDefaultCheckboxes).toHaveBeenCalledTimes(1);
    expect(h.context.showInscriptionLanguage).toHaveBeenCalledTimes(1);
    expect(locks(h)).to.deep.equal([false, false, false, false]);
  });

  it('queues imports and snapshots settings when each import starts', async () => {
    const h = harness({ storage: true });
    const first = h.import(imported, [drawingFile, fontFile]);
    await h.opened;
    const nextOpened = h.nextTransaction();
    const second = h.import({ userName: 'Later instrument', materialThickness: 4 }, [fontFile]);
    expect(h.context.fetch).toHaveBeenCalledTimes(2);
    h.transaction.oncomplete!();
    await first;
    await nextOpened;
    expect(h.context.astrolabe.materialThickness).to.equal(2.7);
    expect(h.context.astrolabe.userName).not.to.equal('Later instrument');
    h.transaction.oncomplete!();
    await second;
    expect(h.context.astrolabe.materialThickness).to.equal(4);
    expect(h.context.astrolabe.userName).to.equal('Later instrument');
    expect(h.context.astrolabe.throneDrawingName).to.equal('wood/throne.svg');
    expect(h.context.astrolabe.throneDrawing).to.deep.equal(
      readPartDrawing(parseDrawing(throne), THRONE_LAYER, h.context.astrolabe.materRadius),
    );
  });

  it('continues after a failed import and restores controls that were already disabled', async () => {
    const h = harness({ failFetch: fontFile.data });
    h.context.options.inert = h.context.presets.disabled = true;
    const failed = expect(h.import(imported, [drawingFile, fontFile])).rejects.toThrow(/could not be read/);
    const next = h.import({ userName: 'Next instrument' });
    await failed;
    await next;
    expect(h.context.astrolabe.userName).to.equal('Next instrument');
    expect(h.context.astrolabe.throneDrawingName).to.equal('current-throne.svg');
    expect(h.context.actual.parts.throne.drawings.has('wood/throne.svg')).to.equal(false);
    expect(locks(h)).to.deep.equal([true, false, true, false]);
  });

  it('imports without storage and preserves unspecified settings and view preferences', async () => {
    const h = harness();
    const preset = h.context.activePreset;
    await h.import(imported, [drawingFile, fontFile]);
    expect(h.context.actual.parts.throne.drawings.has('wood/throne.svg')).to.equal(true);
    expect(h.context.loadedFonts.has('wood/Wood Serif')).to.equal(true);
    expect(h.context.activePreset).to.equal(preset);
    expect(h.context.astrolabe.materialThickness).to.equal(2.7);
    expect([h.context.astrolabe.showIn3D, h.context.astrolabe.showExploded]).to.deep.equal([true, true]);
    expect(h.context.astrolabe.hasSameSightHoles).to.equal(true);
    h.context.astrolabe.hasSameSightHoles = false;
    expect(h.context.astrolabe.leftSightHoleDiameter).to.equal(1);
  });
});
