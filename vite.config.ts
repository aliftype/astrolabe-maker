import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

function localizePage(html: string, { lang, dir }: LanguagePage): string {
  const bundle = new FluentBundle(lang, { useIsolating: false });
  bundle.addResource(new FluentResource(readFileSync(`assets/locales/${lang}.ftl`, 'utf8')));
  const format = (id: string) => bundle.formatPattern(bundle.getMessage(id)!.value!);
  html = replaceRequired(html, 'lang', lang);
  html = replaceRequired(html, 'dir', dir);
  html = replaceRequired(html, 'title', format('app-title'));
  return replaceRequired(html, 'description', format('about-description'));
}

function localizedPages(): Plugin {
  return {
    name: 'localized-pages',
    transformIndexHtml(html, { server, originalUrl = '' }) {
      if (server) return localizePage(html, pageForPath(originalUrl.split('?')[0]));
    },
    writeBundle({ dir }) {
      const html = readFileSync(join(dir!, 'index.html'), 'utf8');
      for (const page of LANGUAGE_PAGES) {
        writeFileSync(join(dir!, `${page.slug || 'index'}.html`), localizePage(html, page));
      }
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
