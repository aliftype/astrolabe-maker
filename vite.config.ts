import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { FluentBundle, FluentResource } from '@fluent/bundle';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { LANGUAGE_PAGES, type LanguagePage, pageForPath } from './src/ui/languages.ts';

function replaceRequired(html: string, key: string, value: string): string {
  const placeholder = `{{${key}}}`;
  if (!html.includes(placeholder)) throw new Error(`Missing ${placeholder} in index.html`);
  return html.replace(placeholder, () =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
  );
}

/** Read the app name and description from the translation catalogue. */
function describeApp(lang: string): { title: string; description: string } {
  const bundle = new FluentBundle(lang, { useIsolating: false });
  bundle.addResource(new FluentResource(readFileSync(`assets/locales/${lang}.ftl`, 'utf8')));
  const format = (id: string) => bundle.formatPattern(bundle.getMessage(id)!.value!);
  return { title: format('app-title'), description: format('about-description') };
}

function localizePage(html: string, page: LanguagePage): string {
  const { title, description } = describeApp(page.lang);
  html = replaceRequired(html, 'lang', page.lang);
  html = replaceRequired(html, 'dir', page.dir);
  html = replaceRequired(html, 'title', title);
  html = replaceRequired(html, 'description', description);
  return replaceRequired(html, 'manifest', page.manifest);
}

/** The PNG icons are rendered from app.svg. */
const APP_ICONS = {
  'app-192.png': { sizes: '192x192', type: 'image/png' },
  'app-512.png': { sizes: '512x512', type: 'image/png' },
  'app-maskable-512.png': { sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  'app.svg': { sizes: 'any', type: 'image/svg+xml' },
};

/** Each language has its own name and launch URL. */
function manifest(page: LanguagePage, icons: object[]): string {
  const { title, description } = describeApp(page.lang);
  return JSON.stringify({
    name: title,
    description,
    lang: page.lang,
    dir: page.dir,
    start_url: page.slug || './',
    scope: './',
    display: 'standalone',
    icons,
  });
}

/** Stamp the pages and their offline cache with the same build ID. */
function writeServiceWorker(dir: string): void {
  const hash = createHash('sha256');
  // The app uses WOFF2 in browsers that support service workers.
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith('.woff'))
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
  for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));
  const version = hash.digest('hex').slice(0, 16);
  for (const file of files.filter((name) => name.endsWith('.html'))) {
    const path = join(dir, file);
    const html = readFileSync(path, 'utf8');
    writeFileSync(path, html.replace('<html ', `<html data-build="${version}" `));
  }
  const constants = `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n`;
  writeFileSync(join(dir, 'sw.js'), constants + readFileSync('src/ui/service-worker.js', 'utf8'));
}

function localizedPages(): Plugin {
  let iconIds: string[];
  return {
    name: 'localized-pages',
    configureServer(server) {
      const icons = Object.entries(APP_ICONS).map(([file, icon]) => ({ src: `assets/icons/${file}`, ...icon }));
      for (const page of LANGUAGE_PAGES) {
        server.middlewares.use(`/${page.manifest}`, (_, res) => {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(manifest(page, icons));
        });
      }
    },
    transformIndexHtml(html, { server, originalUrl = '' }) {
      if (server) return localizePage(html, pageForPath(originalUrl.split('?')[0]));
    },
    generateBundle() {
      iconIds = Object.keys(APP_ICONS).map((file) =>
        this.emitFile({ type: 'asset', name: file, source: readFileSync(`assets/icons/${file}`) }),
      );
    },
    writeBundle({ dir }) {
      const icons = Object.values(APP_ICONS).map((icon, index) => ({ src: this.getFileName(iconIds[index]), ...icon }));
      const html = readFileSync(join(dir!, 'index.html'), 'utf8');
      for (const page of LANGUAGE_PAGES) {
        writeFileSync(join(dir!, `${page.slug || 'index'}.html`), localizePage(html, page));
        writeFileSync(join(dir!, page.manifest), manifest(page, icons));
      }
      writeServiceWorker(dir!);
    },
  };
}

/** Fonts and WebAssembly modules needed at startup. */
const STARTUP_FILES = [
  'harfbuzz.wasm',
  'bidi_bg.wasm',
  'kashida_bg.wasm',
  'Astrolabe.ttf',
  'AstrolabeSingleLine.ttf',
  'NimbusRoman-Regular.otf',
  'NotoSansSymbols-Regular.ttf',
];

/** Start these downloads before the main script runs. */
function startupPreloads(): Plugin {
  return {
    name: 'startup-preloads',
    transformIndexHtml(_, { bundle }) {
      if (!bundle) return;
      const assets = Object.values(bundle).filter((file) => file.type === 'asset');
      return STARTUP_FILES.map((name) => {
        const asset = assets.find(({ names }) => names.includes(name));
        if (!asset) throw new Error(`Missing ${name} in the build`);
        // Match the CORS mode of fetch() so the browser can reuse the preload.
        const attrs = { rel: 'preload', as: 'fetch', crossorigin: true, href: `./${asset.fileName}` };
        return { tag: 'link', attrs, injectTo: 'head' as const };
      });
    },
  };
}

export default defineConfig({
  // Use relative URLs so the built app works from any directory.
  base: './',
  // harfbuzzjs loads harfbuzz.wasm from next to its own module, which pre-bundling would move
  optimizeDeps: { exclude: ['harfbuzzjs'] },
  plugins: [localizedPages(), startupPreloads()],
  // List every test, grouped by file
  test: { include: ['test/**/*.test.ts'], reporters: ['tree'] },
});
