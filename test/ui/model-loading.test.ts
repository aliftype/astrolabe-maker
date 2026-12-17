import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

/** Test model loading without initialising the database or browser controls. */
function implementation(file: string, names: string[]): string {
  const source = ts.createSourceFile(
    file,
    readFileSync(new URL(file, import.meta.url), 'utf8'),
    ts.ScriptTarget.ES2023,
  );
  const functions = names.map((name) => {
    const declaration = source.statements.find(
      (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === name,
    );
    if (!declaration) throw new Error(`Function ${name} missing from ${file}`);
    return declaration.getText(source).replace(/^export\s+/, '');
  });
  return ts.transpileModule(functions.join('\n').replaceAll("import('./model.ts')", 'importModel()'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.None },
  }).outputText;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

class Figure {
  className = '';
  innerHTML = '';
  isConnected = false;
  style = {};
  parent?: { children: Figure[] };
  errors: unknown[] = [];
  querySelector(selector: string) {
    return selector === '.error' && this.errors.length ? { remove: () => this.errors.shift() } : undefined;
  }
  querySelectorAll() {
    return [];
  }
  scrollIntoView() {}
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((figure) => figure !== this);
    this.parent = undefined;
    this.isConnected = false;
  }
}

function modelModule() {
  return {
    watchCamera: vi.fn(),
    clearModel: vi.fn(),
    faceView: vi.fn(),
    straighten: vi.fn<(view: unknown, complete: () => void) => boolean>(() => false),
    showModel: vi.fn(
      async (...args: [Figure, unknown[], number, boolean, unknown, () => void, () => boolean, () => void]) => {
        args[5]();
      },
    ),
  };
}

function previewHarness() {
  const loaded = deferred<ReturnType<typeof modelModule>>();
  const timers: { run: () => Promise<void>; started: boolean; cancelled: boolean }[] = [];
  const preview = {
    children: [] as Figure[],
    replaceChildren(...figures: Figure[]) {
      this.children.forEach((figure) => (figure.isConnected = false));
      this.children = figures;
      figures.forEach((figure) => {
        figure.isConnected = true;
        figure.parent = this;
      });
    },
    insertBefore(figure: Figure, before: Figure | null) {
      figure.isConnected = true;
      figure.parent = this;
      this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, figure);
    },
    append(figure: Figure) {
      this.insertBefore(figure, null);
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  };
  const tab = (name: string) => ({ name, pages: [{ file: name, createPage: () => `<svg>${name}</svg>` }] });
  const context = {
    renderRequest: 0,
    modelTimer: undefined,
    modelView: undefined,
    modelFigure: undefined as Figure | undefined,
    shownTab: undefined,
    shownPages: [],
    activeTab: tab('front'),
    astrolabe: { showIn3D: true, showExploded: false },
    preview,
    resetRotationButton: { disabled: false },
    document: { createElement: () => new Figure() },
    importModel: vi.fn(() => loaded.promise),
    setTimeout(run: () => Promise<void>) {
      timers.push({ run, started: false, cancelled: false });
      return timers.length;
    },
    clearTimeout(id: number) {
      if (timers[id - 1]) timers[id - 1].cancelled = true;
    },
    includedPages: (tabs: ReturnType<typeof tab>[]) => tabs.flatMap((tab) => tab.pages),
    pageParts: (pages: { file: string }[]) => pages.map(({ file }) => ({ shape: file })),
    pageOffsets: () => [],
    faceInMiddle: () => undefined,
    scrollToFace: (view: unknown) => view,
    uniqueIds: () => {},
    pendingOutlines: new Map(),
    refreshSignatureSize: () => {},
    showPreviewOutlines: () => {},
    localize: () => {},
    saveView: vi.fn(),
    manualZoom: undefined as number | undefined,
    zoomToFit: vi.fn(),
    showPageError: vi.fn((figure: Figure, error: unknown) => figure.errors.push(error)),
    savedCamera: undefined,
    MODEL_PAUSE: 150,
    CSS_PIXELS_PER_POINT: 96 / 72,
    zoom: 1,
    zoomCorrection: 1,
    actual: {} as { render: () => void },
  };
  runInNewContext(
    implementation('../../src/ui/main.ts', ['showModelPage', 'render']) + '\nglobalThis.actual = { render };',
    context,
  );
  return {
    context,
    loaded,
    tab,
    render: () => context.actual.render(),
    runTimer() {
      const timer = timers.find((timer) => !timer.started && !timer.cancelled);
      if (!timer) throw new Error('No model redraw is scheduled');
      timer.started = true;
      return timer.run();
    },
  };
}

describe('asynchronous model previews', () => {
  it('fits the model after the parts move unless the user chose a zoom level', async () => {
    for (const zoom of [undefined, 1.5]) {
      const h = previewHarness();
      const model = modelModule();
      h.loaded.resolve(model);
      h.render();
      await h.runTimer();
      expect(h.context.zoomToFit).not.toHaveBeenCalled();
      h.context.manualZoom = zoom;
      const fit = model.showModel.mock.calls[0][7];
      fit();
      expect(h.context.zoomToFit).toHaveBeenCalledTimes(zoom === undefined ? 1 : 0);
    }
  });

  it('keeps the selected 2D pages when the initial model import finishes later', async () => {
    const h = previewHarness();
    h.render();
    const pending = h.runTimer();
    h.context.astrolabe.showIn3D = false;
    h.render();
    const selected = [...h.context.preview.children];
    const model = modelModule();
    h.loaded.resolve(model);
    await pending;
    expect(h.context.preview.children).to.deep.equal(selected);
    expect(model.showModel).not.toHaveBeenCalled();
    expect(model.watchCamera).not.toHaveBeenCalled();
  });

  it('renders only the latest tab when requests share a model import and figure', async () => {
    const h = previewHarness();
    h.render();
    const first = h.runTimer();
    const figure = h.context.modelFigure;
    h.context.activeTab = h.tab('back');
    h.render();
    const second = h.runTimer();
    expect(h.context.modelFigure).to.equal(figure);
    const model = modelModule();
    h.loaded.resolve(model);
    await Promise.all([first, second]);
    expect(model.showModel).toHaveBeenCalledTimes(1);
    expect(model.showModel.mock.calls[0][1]).to.deep.equal([{ shape: 'back' }]);
    expect(model.watchCamera).toHaveBeenCalledTimes(1);
    expect(h.context.preview.children).to.deep.equal([figure]);
  });

  it('finishes removing the old figure without cancelling a newer model request', async () => {
    for (const startNewModel of [false, true]) {
      const h = previewHarness();
      const model = modelModule();
      model.faceView.mockReturnValue({ isBack: false, x: 0, y: 0, depth: 0 });
      let finishExit!: () => void;
      model.straighten.mockImplementation((_, complete) => {
        finishExit = complete;
        return true;
      });
      h.loaded.resolve(model);
      h.render();
      await h.runTimer();
      const previous = h.context.modelFigure!;
      h.context.astrolabe.showIn3D = false;
      h.render();
      expect(model.straighten).toHaveBeenCalledTimes(1);
      const built = deferred<void>();
      let pending: Promise<void> | undefined;
      if (startNewModel) {
        model.showModel.mockImplementation(async (...args) => {
          await built.promise;
          args[5]();
        });
        h.context.astrolabe.showIn3D = true;
        h.render();
        pending = h.runTimer();
      }
      finishExit();
      expect(previous.isConnected).to.equal(false);
      expect(h.context.preview.children).not.to.include(previous);
      expect(model.clearModel).toHaveBeenCalledTimes(startNewModel ? 0 : 1);
      if (pending) {
        expect(model.showModel.mock.calls.at(-1)![6]()).to.equal(true);
        built.resolve(undefined);
        await pending;
        expect(h.context.preview.children).to.deep.equal([h.context.modelFigure]);
      }
    }
  });

  it('ignores an obsolete import failure after switching to 2D', async () => {
    const h = previewHarness();
    h.render();
    const pending = h.runTimer();
    h.context.astrolabe.showIn3D = false;
    h.render();
    const selected = [...h.context.preview.children];
    h.loaded.reject(new Error('old import failed'));
    await pending;
    expect(h.context.preview.children).to.deep.equal(selected);
    expect(h.context.showPageError).not.toHaveBeenCalled();
  });

  it('ignores obsolete build errors and placement callbacks after switching to 2D', async () => {
    const h = previewHarness();
    const built = deferred<void>();
    const started = deferred<void>();
    const model = modelModule();
    model.showModel.mockImplementation(() => {
      started.resolve(undefined);
      return built.promise;
    });
    h.loaded.resolve(model);
    h.render();
    const pending = h.runTimer();
    await started.promise;
    expect(model.showModel).toHaveBeenCalledTimes(1);
    h.context.astrolabe.showIn3D = false;
    h.render();
    const selected = [...h.context.preview.children];
    const [, , , , , place] = model.showModel.mock.calls[0];
    place();
    built.reject(new Error('old build failed'));
    await pending;
    expect(h.context.preview.children).to.deep.equal(selected);
    expect(h.context.showPageError).not.toHaveBeenCalled();
  });

  it('still displays import and build errors from the active request', async () => {
    for (const stage of ['import', 'build']) {
      const h = previewHarness();
      const error = new Error(`${stage} failed`);
      const model = modelModule();
      model.showModel.mockRejectedValue(error);
      h.render();
      const pending = h.runTimer();
      if (stage === 'import') h.loaded.reject(error);
      else h.loaded.resolve(model);
      await pending;
      expect(h.context.showPageError, stage).toHaveBeenCalledWith(h.context.modelFigure, error);
      expect(h.context.preview.children, stage).to.deep.equal([h.context.modelFigure]);
    }
  });

  it('discards a stale build without interrupting the current model transition', async () => {
    const oldPart = { shape: 'old' };
    const newPart = { shape: 'new' };
    const kept = { part: oldPart, placed: { position: { z: 0 } } };
    const created = { part: newPart, placed: { position: { z: 0 } } };
    const building = deferred<typeof created>();
    const oldModel = {};
    const transition = { frame: 7, onEnd: vi.fn() };
    const viewer = {
      model: oldModel,
      parts: [kept],
      renderer: { domElement: {} },
      scene: { add: vi.fn(), remove: vi.fn() },
      resize: { disconnect: vi.fn(), observe: vi.fn() },
      fit: vi.fn(),
      render: vi.fn(),
    };
    const context = {
      viewer,
      requests: 0,
      detailRequests: 0,
      motion: transition,
      savedCamera: undefined,
      turnBeforePages: undefined,
      buildPart: vi.fn(() => building.promise),
      isSamePart: (a: unknown, b: unknown) => a === b,
      dispose: vi.fn(),
      cancelAnimationFrame: vi.fn(),
      Group: class {
        add() {
          return this;
        }
      },
      baseOf: () => 0,
      directionOf: () => ({}),
      placeCamera: vi.fn(),
      partsStep: () => undefined,
      scheduleDetails: vi.fn(),
      actual: {} as { showModel: (...args: unknown[]) => Promise<void> },
    };
    runInNewContext(
      implementation('../../src/ui/model.ts', ['clearModel', 'showModel']) + '\nglobalThis.actual = { showModel };',
      context,
    );
    let current = true;
    const place = vi.fn();
    const container = { append: vi.fn(), clientWidth: 100, clientHeight: 100 };
    const pending = context.actual.showModel(container, [oldPart, newPart], 1, false, undefined, place, () => current);
    current = false;
    building.resolve(created);
    await pending;
    expect(context.dispose).toHaveBeenCalledExactlyOnceWith(created.placed);
    expect(viewer.model).to.equal(oldModel);
    expect(viewer.parts).to.deep.equal([kept]);
    expect(viewer.scene.add).not.toHaveBeenCalled();
    expect(viewer.scene.remove).not.toHaveBeenCalled();
    expect(context.motion).to.equal(transition);
    expect(context.cancelAnimationFrame).not.toHaveBeenCalled();
    expect(place).not.toHaveBeenCalled();
  });
});
