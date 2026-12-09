import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

import type { LaserPage } from '../../src/graphics/graphics-context.ts';
import type { ExportRequest, ExportResult } from '../../src/graphics/export.ts';

// Run the real dialog functions without starting the rest of main.ts.
const source = ts.createSourceFile(
  'main.ts',
  readFileSync(new URL('../../src/ui/main.ts', import.meta.url), 'utf8'),
  ts.ScriptTarget.ES2023,
);
const implementation = ts.transpileModule(
  ['exportPages', 'setExportBusy', 'cancelExport', 'reportError']
    .map((name) => {
      const declaration = source.statements.find(
        (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === name,
      );
      if (!declaration) throw new Error(`Function ${name} missing from main.ts`);
      return declaration.getText(source);
    })
    .join('\n'),
  { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None } },
).outputText;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const result: ExportResult = { file: 'astrolabe-laser.svg', data: new Blob(['<svg/>']) };

function dialogHarness() {
  const timers: (() => void)[] = [];
  const jobs: ReturnType<typeof deferred<ExportResult | null>>[] = [];
  const geometry: LaserPage = { paperSize: 'letter', paths: [], clips: [] };
  const pages = [
    { file: 'Mater.svg', backOf: undefined },
    { file: 'Back.svg', backOf: 'Mater.svg' },
  ].map((page) => ({
    ...page,
    createPage: vi.fn(() => '<svg/>'),
    drawPage: () => ({ toLaserPage: () => geometry }),
  }));
  const context = {
    AbortController,
    Error,
    exportController: undefined as AbortController | undefined,
    exportForLaser: { checked: true, disabled: false },
    exportAsDxf: { disabled: false },
    exportOneFile: { disabled: false },
    exportButton: { disabled: false },
    exportProgress: { hidden: true },
    exportDialog: { close: vi.fn(), setAttribute: vi.fn() },
    options: { querySelector: vi.fn<() => { focus: () => void } | null>(() => null) },
    status: {},
    showMessage: vi.fn(),
    console: { error: vi.fn() },
    download: vi.fn(),
    createExportSnapshot: vi.fn(() => ({ pages, sheetWidth: 600 })),
    createPages: vi.fn(
      (
        input: typeof pages,
        render: (page: (typeof pages)[number]) => string | LaserPage,
      ): { file: string; backOf?: string; drawing: string | LaserPage }[] | null =>
        input.map((page) => ({ file: page.file, backOf: page.backOf, drawing: render(page) })),
    ),
    exportFiles: vi.fn<(request: ExportRequest, signal: AbortSignal) => Promise<ExportResult | null>>(() => {
      const job = deferred<ExportResult | null>();
      jobs.push(job);
      return job.promise;
    }),
    setTimeout: (run: () => void) => timers.push(run),
    actual: {} as {
      exportPages: (laser: boolean, dxf: boolean, oneFile: boolean) => Promise<void>;
      cancelExport: () => void;
    },
  };
  runInNewContext(implementation + '\nglobalThis.actual = { exportPages, cancelExport };', context);
  return {
    context,
    jobs,
    pages,
    geometry,
    start: (laser = true, dxf = false, oneFile = true) => context.actual.exportPages(laser, dxf, oneFile),
    cancel: () => context.actual.cancelExport(),
    async nextPage() {
      const run = timers.shift();
      if (!run) throw new Error('No pending page render');
      run();
      await Promise.resolve();
    },
    async drawPages() {
      while (timers.length) await this.nextPage();
    },
  };
}

describe('export dialog', () => {
  it('keeps the dialog open while drawing and converting, then downloads once and restores controls', async () => {
    const h = dialogHarness();
    const pending = h.start();
    expect(h.context.exportButton.disabled).to.equal(true);
    expect(h.context.exportForLaser.disabled).to.equal(true);
    expect(h.context.exportAsDxf.disabled).to.equal(true);
    expect(h.context.exportOneFile.disabled).to.equal(true);
    expect(h.context.exportProgress.hidden).to.equal(false);
    expect(h.context.exportDialog.close).not.toHaveBeenCalled();
    expect(h.context.createPages).not.toHaveBeenCalled();
    await h.drawPages();
    expect(h.context.exportFiles).toHaveBeenCalledWith(
      {
        pages: h.pages.map(({ file, backOf }) => ({ file, backOf, drawing: h.geometry })),
        isForLaser: true,
        isDxf: false,
        isOneFile: true,
        sheetWidth: 600,
      },
      expect.any(AbortSignal),
    );
    expect(h.context.exportDialog.close).not.toHaveBeenCalled();
    for (const page of h.pages) expect(page.createPage).not.toHaveBeenCalled();
    h.jobs[0].resolve(result);
    await pending;
    expect(h.context.download).toHaveBeenCalledExactlyOnceWith(result.file, result.data);
    expect(h.context.exportButton.disabled).to.equal(false);
    expect(h.context.exportForLaser.disabled).to.equal(false);
    expect(h.context.exportAsDxf.disabled).to.equal(false);
    expect(h.context.exportOneFile.disabled).to.equal(false);
    expect(h.context.exportProgress.hidden).to.equal(true);
    expect(h.context.exportDialog.close).toHaveBeenCalledTimes(1);
    expect(h.context.exportController).to.equal(undefined);
  });

  it('stops before the next page when cancelled between draws', async () => {
    const h = dialogHarness();
    const pending = h.start();
    await h.nextPage();
    expect(h.context.createPages).toHaveBeenCalledTimes(1);
    h.cancel();
    await h.drawPages();
    await pending;
    expect(h.context.createPages).toHaveBeenCalledTimes(1);
    expect(h.context.exportFiles).not.toHaveBeenCalled();
    expect(h.context.download).not.toHaveBeenCalled();
    expect(h.context.showMessage).not.toHaveBeenCalled();
  });

  it('ignores completion of a cancelled export after a new export starts', async () => {
    const h = dialogHarness();
    const first = h.start();
    await h.drawPages();
    const firstSignal = h.context.exportFiles.mock.calls[0][1];
    h.cancel();
    expect(firstSignal.aborted).to.equal(true);
    const second = h.start();
    const currentController = h.context.exportController;
    await h.drawPages();
    h.jobs[0].resolve(result);
    await first;
    expect(h.context.download).not.toHaveBeenCalled();
    expect(h.context.exportDialog.close).not.toHaveBeenCalled();
    expect(h.context.exportButton.disabled).to.equal(true);
    expect(h.context.exportProgress.hidden).to.equal(false);
    expect(h.context.exportController).to.equal(currentController);
    h.jobs[1].resolve(result);
    await second;
    expect(h.context.download).toHaveBeenCalledTimes(1);
    expect(h.context.exportDialog.close).toHaveBeenCalledTimes(1);
  });

  it('suppresses cancellation errors and allows a retry', async () => {
    const h = dialogHarness();
    const pending = h.start();
    await h.drawPages();
    h.cancel();
    h.jobs[0].reject(new DOMException('Export cancelled', 'AbortError'));
    await pending;
    expect(h.context.download).not.toHaveBeenCalled();
    expect(h.context.showMessage).not.toHaveBeenCalled();
    const retry = h.start();
    await h.drawPages();
    h.jobs[1].resolve(result);
    await retry;
    expect(h.context.download).toHaveBeenCalledTimes(1);
  });

  it('reports worker failures and restores the correct options for an ordinary SVG retry', async () => {
    const h = dialogHarness();
    const pending = h.start(true, true);
    await h.drawPages();
    const error = new Error('Worker could not start');
    h.jobs[0].reject(error);
    await pending;
    expect(h.context.showMessage).toHaveBeenCalledExactlyOnceWith(h.context.status, 'save-error', {
      file: 'astrolabe-laser.dxf',
    });
    expect(h.context.console.error).toHaveBeenCalledExactlyOnceWith('astrolabe-laser.dxf', error);
    expect(h.context.exportButton.disabled).to.equal(false);
    expect(h.context.exportDialog.close).toHaveBeenCalledTimes(1);
    h.context.exportForLaser.checked = false;
    const retry = h.start(false);
    await h.drawPages();
    h.jobs[1].resolve(null);
    await retry;
    expect(h.context.exportAsDxf.disabled).to.equal(true);
    expect(h.context.exportOneFile.disabled).to.equal(true);
    expect(h.context.exportProgress.hidden).to.equal(true);
    expect(h.context.download).not.toHaveBeenCalled();
  });

  it('closes the dialog and focuses an invalid location without starting conversion', async () => {
    const h = dialogHarness();
    const invalid = { focus: vi.fn() };
    h.context.options.querySelector.mockReturnValue(invalid);
    h.context.createPages.mockReturnValue(null);
    const pending = h.start();
    await h.drawPages();
    await pending;
    expect(h.context.createPages).toHaveBeenCalledTimes(1);
    expect(h.context.exportFiles).not.toHaveBeenCalled();
    expect(h.context.exportDialog.close).toHaveBeenCalledTimes(1);
    expect(invalid.focus).toHaveBeenCalledTimes(1);
  });

  it('ignores duplicate requests while an export is running', async () => {
    const h = dialogHarness();
    const pending = h.start();
    await h.start(false);
    expect(h.context.createExportSnapshot).toHaveBeenCalledTimes(1);
    await h.drawPages();
    await h.start(false);
    expect(h.context.exportFiles).toHaveBeenCalledTimes(1);
    h.jobs[0].resolve(null);
    await pending;
  });
});
