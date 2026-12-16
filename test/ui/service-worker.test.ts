import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

const source = readFileSync(new URL('../../src/ui/service-worker.js', import.meta.url), 'utf8');
const scope = 'https://aliftype.com/apps/astrolabe-maker/';
const pages = ['index.html', 'english.html', 'index.webmanifest', 'english.webmanifest'];
const files = [...pages, 'assets/app-192-a.png', 'assets/logo-b.svg'];

/** Keep the browser's HTTP cache separate from the worker's offline files. */
async function install() {
  const offline = new Map<string, Response>();
  const site = new Map(files.map((file) => [file, file]));
  const page = '<html data-build="new">';
  site.set('index.html', page);
  site.set('english.html', page);
  const url = (file: string) => new URL(file, scope).href;
  class LocalRequest extends Request {
    constructor(file: string, options?: RequestInit) {
      super(url(file), options);
    }
  }
  const cache = {
    async addAll(requests: (string | Request)[]) {
      for (const input of requests) {
        const request = typeof input === 'string' ? new LocalRequest(input) : input;
        const file = request.url.slice(scope.length);
        const stale = pages.includes(file) && request.cache === 'default';
        offline.set(file, new Response(stale ? 'old' : site.get(file)));
      }
    },
    match: (file: string) => offline.get(file)?.clone(),
    put: (file: string, response: Response) => offline.set(file, response),
  };
  const self = Object.assign(new EventTarget(), { registration: { scope } });
  runInNewContext(source, {
    self,
    VERSION: 'new',
    FILES: files,
    Request: LocalRequest,
    Response,
    caches: { open: async () => cache },
    fetch: async (file: string) => new Response(site.get(file)),
  });
  const work: Promise<void>[] = [];
  const waitUntil = (promise: Promise<void>) => work.push(promise);
  self.dispatchEvent(Object.assign(new Event('install'), { waitUntil }));
  await Promise.all(work.splice(0));
  async function navigate(path: string) {
    const request = { method: 'GET', mode: 'navigate', url: url(path) };
    let result!: Promise<Response>;
    const respondWith = (response: Promise<Response>) => (result = response);
    self.dispatchEvent(Object.assign(new Event('fetch'), { request, waitUntil, respondWith }));
    await Promise.all(work.splice(0));
    return (await result).text();
  }
  return { offline, site, navigate };
}

it('installs fresh pages and manifests without downloading the About logo', async () => {
  const { offline, site } = await install();
  for (const file of pages) expect(await offline.get(file)?.text()).toBe(site.get(file));
  expect(offline.has('assets/logo-b.svg')).toBe(false);
});

it('refreshes site metadata but keeps the current release until the next worker takes over', async () => {
  const { navigate, site, offline } = await install();
  const updated = '<html data-build="new"><meta name="description" content="Updated">';
  site.set('english.html', updated);
  expect(await navigate('english?test')).toBe('<html data-build="new">');
  site.set('english.html', '<html data-build="next">');
  expect(await navigate('english')).toBe(updated);
  expect(await offline.get('english.html')?.text()).toBe(updated);
});
