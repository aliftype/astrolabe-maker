import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

import { Astrolabe } from '../../src/astrolabe.ts';
import { FontFace, FontFaceSet, familyName, findFace, fontFor, replaceFamily } from '../../src/graphics/font.ts';
import { shapeText } from '../../src/graphics/text-layout.ts';
import { setInscriptionFonts } from '../../src/inscriptions.ts';
import { collectSettings } from '../../src/ui/settings.ts';
import { loadFonts } from '../helpers.ts';

const mainFile = new URL('../../src/ui/main.ts', import.meta.url);
const baseFonts = loadFonts();
const arabic = readFileSync(new URL('../../assets/fonts/astrolabe/Astrolabe.ttf', import.meta.url));
const mada = readFileSync(new URL('../../assets/fonts/mada/Mada.ttf', import.meta.url));
const truncated = arabic.subarray(0, 3000);
const bytes = (data: Uint8Array): ArrayBuffer => Uint8Array.from(data).buffer;
const hash = (data: Uint8Array | ArrayBuffer) =>
  createHash('sha256')
    .update(data instanceof Uint8Array ? data : new Uint8Array(data))
    .digest('hex');

/** Exercise the font chooser without starting the browser interface. */
function chooserImplementation(): string {
  const source = ts.createSourceFile(mainFile.pathname, readFileSync(mainFile, 'utf8'), ts.ScriptTarget.ES2023);
  const declarations = source.statements.filter(
    (statement) =>
      (ts.isFunctionDeclaration(statement) &&
        ['addFont', 'setFontSource', 'reportError'].includes(statement.name?.text ?? '')) ||
      (ts.isExpressionStatement(statement) &&
        statement.getText(source).startsWith("fontFile.addEventListener('change'")),
  );
  if (declarations.length !== 4) throw new Error('Font chooser implementation not found');
  return ts.transpileModule(declarations.map((declaration) => declaration.getText(source)).join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None },
  }).outputText;
}

function chooserHarness() {
  const astrolabe = new Astrolabe();
  astrolabe.inscriptionLanguage = 'ar';
  const fonts = new FontFaceSet(baseFonts);
  const pageFonts = new FontFaceSet(baseFonts);
  setInscriptionFonts(pageFonts, astrolabe);
  let change!: () => Promise<void>;
  const fileInput = {
    value: '',
    files: [] as { name: string; arrayBuffer: () => Promise<ArrayBuffer> }[],
    addEventListener(_type: string, listener: () => Promise<void>) {
      change = listener;
    },
  };
  const put = vi.fn();
  const database = { transaction: vi.fn(() => ({ objectStore: () => ({ put }) })) };
  const context = {
    FontFace,
    replaceFamily,
    familyName,
    fonts,
    pageFonts,
    loadedFonts: new Map<string, ArrayBuffer>(),
    database,
    fontFile: fileInput,
    fontFileTarget: { face: astrolabe.inscriptionFonts.ar[0], list: { features: { Astrolabe: "'ss01'" } } },
    showInscriptionFonts: vi.fn(),
    changed: vi.fn(),
    showMessage: vi.fn(),
    console: { error: vi.fn() },
    status: {},
  };
  runInNewContext(chooserImplementation(), context);
  return {
    astrolabe,
    context,
    put,
    async choose(data: Uint8Array, name = 'InterruptedArabic.ttf') {
      fileInput.value = `C:\\fakepath\\${name}`;
      fileInput.files = [{ name, arrayBuffer: async () => bytes(data) }];
      await change();
    },
    async unreadable() {
      fileInput.value = 'C:\\fakepath\\Unreadable.ttf';
      fileInput.files = [
        {
          name: 'Unreadable.ttf',
          arrayBuffer: async () => {
            throw new Error('The file could not be read');
          },
        },
      ];
      await change();
    },
  };
}

function snapshot(harness: ReturnType<typeof chooserHarness>) {
  const { context } = harness;
  const faces = (set: FontFaceSet) => [...set].map((face) => [face.family, hash(face.data)]);
  return {
    settings: structuredClone(collectSettings(harness.astrolabe).settings),
    fonts: faces(context.fonts),
    pageFonts: faces(context.pageFonts),
    loadedFonts: [...context.loadedFonts].map(([family, data]) => [family, hash(data)]),
  };
}

/** Exercise font restoration at startup, including the request handlers. */
function restoreImplementation(): string {
  const source = ts.createSourceFile(mainFile.pathname, readFileSync(mainFile, 'utf8'), ts.ScriptTarget.ES2023);
  const block = source.statements.find(
    (statement) =>
      ts.isIfStatement(statement) &&
      statement.expression.getText(source) === 'database' &&
      statement.getText(source).includes('storedFonts'),
  );
  if (!block) throw new Error('Stored-font startup implementation not found');
  return ts.transpileModule(`(async () => { ${block.getText(source)} })()`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None },
  }).outputText;
}

describe('font file imports', () => {
  for (const [name, data] of [
    ['empty', new Uint8Array()],
    ['truncated genuine Arabic font', truncated],
  ] as const) {
    it(`rejects ${name} data without changing the current font or stored assets`, async () => {
      const h = chooserHarness();
      const before = snapshot(h);
      await h.choose(data);
      expect(snapshot(h)).to.deep.equal(before);
      expect(h.context.database.transaction).not.toHaveBeenCalled();
      expect(h.context.changed).not.toHaveBeenCalled();
      expect(h.context.showMessage).toHaveBeenCalledExactlyOnceWith(h.context.status, 'inscriptions-font-error', {
        file: 'InterruptedArabic.ttf',
      });
      expect(h.context.console.error).toHaveBeenCalledExactlyOnceWith('InterruptedArabic.ttf', expect.any(Error));
      expect(h.context.fontFile.value).to.equal('');
    });
  }

  it('resets a rejected selection so the same filename can be chosen again with valid data', async () => {
    const h = chooserHarness();
    await h.choose(truncated, 'Retry.ttf');
    expect(h.context.fontFile.value).to.equal('');
    await h.choose(mada, 'Retry.ttf');
    expect(h.context.fontFileTarget.face.source).to.equal('Mada');
    expect(h.context.loadedFonts.get('Mada')).to.deep.equal(bytes(mada));
    expect(findFace(h.context.fonts, 'Mada')).to.equal(findFace(h.context.pageFonts, 'Mada'));
    expect(h.put).toHaveBeenCalledExactlyOnceWith({ family: 'Mada', data: bytes(mada) });
    expect(h.context.changed).toHaveBeenCalledTimes(1);
    expect(h.context.fontFile.value).to.equal('');
  });

  it('keeps one menu entry when the same family is imported again', async () => {
    const h = chooserHarness();
    await h.choose(mada);
    const first = findFace(h.context.fonts, 'Mada')!;
    await h.choose(mada);
    for (const set of [h.context.fonts, h.context.pageFonts]) {
      expect(set.has(first)).to.equal(false);
      expect([...set].filter(({ family }) => family === 'Mada')).to.have.length(1);
    }
  });

  it('handles a file read failure without changing the selected font', async () => {
    const h = chooserHarness();
    const before = snapshot(h);
    await h.unreadable();
    expect(snapshot(h)).to.deep.equal(before);
    expect(h.context.database.transaction).not.toHaveBeenCalled();
    expect(h.context.showMessage).toHaveBeenCalledExactlyOnceWith(h.context.status, 'inscriptions-font-error', {
      file: 'Unreadable.ttf',
    });
    expect(h.context.console.error).toHaveBeenCalledExactlyOnceWith(
      'Unreadable.ttf',
      expect.objectContaining({ message: 'The file could not be read' }),
    );
    expect(h.context.fontFile.value).to.equal('');
  });
});

describe('stored font recovery', () => {
  it('skips corrupt legacy fonts, retains bundled faces and still restores later valid fonts', async () => {
    const fonts = new FontFaceSet(baseFonts);
    const bundled = findFace(fonts, 'Astrolabe');
    const loadedFonts = new Map<string, ArrayBuffer>();
    const request: {
      result: { family: string; data: ArrayBuffer }[];
      onsuccess?: () => void;
      onerror?: () => void;
    } = {
      result: [
        { family: 'Broken Arabic', data: bytes(truncated) },
        { family: 'Astrolabe', data: new ArrayBuffer(0) },
        { family: 'Mada', data: bytes(mada) },
      ],
    };
    const context = {
      FontFace,
      replaceFamily,
      fonts,
      loadedFonts,
      failedFontNames: [] as string[],
      console: { error: vi.fn() },
      database: {
        transaction: () => ({
          objectStore: () => ({
            getAll() {
              queueMicrotask(() => request.onsuccess?.());
              return request;
            },
          }),
        }),
      },
    };
    await runInNewContext(restoreImplementation(), context);
    expect([...loadedFonts.keys()]).to.deep.equal(['Mada']);
    expect(findFace(fonts, 'Broken Arabic')).to.equal(undefined);
    expect(findFace(fonts, 'Astrolabe')).to.equal(bundled);
    expect(hash(findFace(fonts, 'Mada')!.data)).to.equal(hash(mada));
    expect(context.failedFontNames).toEqual(['Broken Arabic', 'Astrolabe']);
    expect(context.console.error).toHaveBeenCalledTimes(2);
    const astrolabe = new Astrolabe();
    astrolabe.inscriptionFonts.ar[0].source = 'Broken Arabic';
    const pageFonts = new FontFaceSet(fonts);
    setInscriptionFonts(pageFonts, astrolabe);
    const fallback = fontFor(pageFonts, 'serif', 'ar')!;
    expect(hash(fallback.primary.data)).to.equal(hash(arabic));
    expect(
      shapeText(fallback, 'مدينة القاهرة', 12)
        .glyphs()
        .some((glyph) => glyph.outline.length),
    ).to.equal(true);
  });
});
