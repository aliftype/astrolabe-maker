import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ExportRequest, ExportResult } from '../../src/graphics/export.ts';
import { type ExportResponse, exportFiles } from '../../src/ui/export.ts';

class TestWorker {
  static instances: TestWorker[] = [];
  static constructorError: Error | undefined;
  static postError: Error | undefined;
  readonly url: URL;
  readonly options: WorkerOptions;
  onmessage: ((event: MessageEvent<ExportResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn<(request: ExportRequest) => void>(() => {
    if (TestWorker.postError) throw TestWorker.postError;
  });
  terminate = vi.fn();

  constructor(url: URL, options: WorkerOptions) {
    if (TestWorker.constructorError) throw TestWorker.constructorError;
    this.url = url;
    this.options = options;
    TestWorker.instances.push(this);
  }

  result(result: ExportResult | null): void {
    this.onmessage?.(new MessageEvent('message', { data: { type: 'result', result } }));
  }
}

const request: ExportRequest = {
  pages: [{ file: 'Plate.svg', drawing: { paperSize: 'letter', paths: [], clips: [] }, backOf: 'Mater.svg' }],
  isForLaser: true,
  isDxf: false,
  isOneFile: true,
  sheetWidth: 600,
};
const result: ExportResult = { file: 'astrolabe-laser.svg', data: new Blob(['<svg/>'], { type: 'image/svg+xml' }) };
const worker = () => TestWorker.instances.at(-1)!;

function cleaned(instance: TestWorker): void {
  expect(instance.terminate).toHaveBeenCalledTimes(1);
  expect(instance.onmessage).to.equal(null);
  expect(instance.onerror).to.equal(null);
  expect(instance.onmessageerror).to.equal(null);
}

beforeEach(() => {
  TestWorker.instances = [];
  TestWorker.constructorError = undefined;
  TestWorker.postError = undefined;
  vi.stubGlobal('Worker', TestWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('export worker client', () => {
  it('sends a complete request to a module worker and returns its download', async () => {
    const controller = new AbortController();
    const removed = vi.spyOn(controller.signal, 'removeEventListener');
    const pending = exportFiles(request, controller.signal);
    const instance = worker();
    expect(instance.url.pathname).toMatch(/\/src\/ui\/export-worker\.ts$/);
    expect(instance.options).to.deep.equal({ type: 'module' });
    expect(instance.postMessage).toHaveBeenCalledWith(request);
    instance.result(result);
    expect(await pending).to.equal(result);
    cleaned(instance);
    expect(removed).toHaveBeenCalledWith('abort', expect.any(Function));
    controller.abort();
    cleaned(instance);
  });

  it('returns null when the worker has no combined file to download', async () => {
    const pending = exportFiles(request);
    worker().result(null);
    expect(await pending).to.equal(null);
    cleaned(worker());
  });

  it('does not create a worker for an already cancelled export', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(exportFiles(request, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(TestWorker.instances).to.have.length(0);
  });

  it('terminates a cancelled worker and ignores a late result', async () => {
    const controller = new AbortController();
    const removed = vi.spyOn(controller.signal, 'removeEventListener');
    const pending = exportFiles(request, controller.signal);
    const instance = worker();
    const lateMessage = instance.onmessage!;
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort('Stop this export');
    await rejected;
    lateMessage(new MessageEvent('message', { data: { type: 'result', result } }));
    cleaned(instance);
    expect(removed).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  it('reports a conversion error and releases the worker', async () => {
    const pending = exportFiles(request);
    worker().onmessage!(new MessageEvent('message', { data: { type: 'error', message: 'Invalid SVG path' } }));
    await expect(pending).rejects.toThrow('Invalid SVG path');
    cleaned(worker());
  });

  it('reports a worker script error and prevents an unhandled browser error', async () => {
    const pending = exportFiles(request);
    const event = Object.assign(new Event('error', { cancelable: true }), { message: 'Worker could not start' });
    worker().onerror!(event as ErrorEvent);
    await expect(pending).rejects.toThrow('Worker could not start');
    expect(event.defaultPrevented).to.equal(true);
    cleaned(worker());
  });

  it('reports an unreadable worker response and releases the worker', async () => {
    const pending = exportFiles(request);
    worker().onmessageerror!();
    await expect(pending).rejects.toThrow(/could not be read/);
    cleaned(worker());
  });

  it('rejects a worker constructor failure without adding an abort listener', async () => {
    const controller = new AbortController();
    const added = vi.spyOn(controller.signal, 'addEventListener');
    TestWorker.constructorError = new Error('Workers are unavailable');
    await expect(exportFiles(request, controller.signal)).rejects.toThrow('Workers are unavailable');
    expect(TestWorker.instances).to.have.length(0);
    expect(added).not.toHaveBeenCalled();
  });

  it('releases the worker and abort listener if sending the pages fails', async () => {
    const controller = new AbortController();
    const removed = vi.spyOn(controller.signal, 'removeEventListener');
    TestWorker.postError = new Error('The pages could not be cloned');
    await expect(exportFiles(request, controller.signal)).rejects.toThrow('The pages could not be cloned');
    cleaned(worker());
    expect(removed).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  it('keeps separate exports independent when one is cancelled', async () => {
    const controller = new AbortController();
    const first = exportFiles(request, controller.signal);
    const firstWorker = worker();
    const second = exportFiles({ ...request, sheetWidth: 400 });
    const secondWorker = worker();
    expect(firstWorker).not.to.equal(secondWorker);
    const rejected = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    expect(secondWorker.terminate).not.toHaveBeenCalled();
    secondWorker.result(result);
    expect(await second).to.equal(result);
    cleaned(firstWorker);
    cleaned(secondWorker);
  });
});
