import { afterEach, expect, it, vi } from 'vitest';

import { pageForPath, setupLanguageMenu } from '../../src/ui/languages.ts';

afterEach(() => vi.unstubAllGlobals());

it('recognises both language pages with and without the HTML filename extension', () => {
  const base = '/apps/astrolabe-maker/';
  expect(pageForPath(base).lang).toBe('ar');
  expect(pageForPath(base + 'index.html').lang).toBe('ar');
  expect(pageForPath(base + 'english').lang).toBe('en');
  expect(pageForPath(base + 'english.html').lang).toBe('en');
});

it('switches languages in place and follows browser history', () => {
  const url = new URL('https://aliftype.com/apps/astrolabe-maker/?test#preview');
  const pushState = vi.fn((_, __, path: string) => {
    url.href = new URL(path, url).href;
  });
  vi.stubGlobal('location', url);
  vi.stubGlobal('history', { pushState });
  vi.stubGlobal('window', new EventTarget());
  const menu = new EventTarget() as HTMLSelectElement;
  const languages: string[] = [];
  setupLanguageMenu(menu, (page) => languages.push(page.lang));
  expect(menu.value).toBe('ar');

  menu.value = 'en';
  menu.dispatchEvent(new Event('change'));
  expect(url.href).toBe('https://aliftype.com/apps/astrolabe-maker/english?test#preview');
  url.pathname = '/apps/astrolabe-maker/';
  window.dispatchEvent(new Event('popstate'));
  expect(menu.value).toBe('ar');
  expect(languages).toEqual(['ar', 'en', 'ar']);
  expect(pushState).toHaveBeenCalledOnce();
});
