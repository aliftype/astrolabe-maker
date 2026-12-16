/** An empty slug denotes the index page. */
export const LANGUAGE_PAGES = [
  { lang: 'ar', dir: 'rtl', slug: '', manifest: 'index.webmanifest' },
  { lang: 'en', dir: 'ltr', slug: 'english', manifest: 'english.webmanifest' },
] as const;

export type LanguagePage = (typeof LANGUAGE_PAGES)[number];

/** Return the language page for this path, defaulting to Arabic. */
export function pageForPath(path: string): LanguagePage {
  const slug = path.slice(path.lastIndexOf('/') + 1).replace(/\.html$/, '');
  return LANGUAGE_PAGES.find((page) => page.slug === slug) ?? LANGUAGE_PAGES[0];
}

/** Change the URL without reloading the open astrolabe. */
export function setupLanguageMenu(menu: HTMLSelectElement, select: (page: LanguagePage) => void): void {
  function showPage() {
    const page = pageForPath(location.pathname);
    menu.value = page.lang;
    select(page);
  }

  menu.addEventListener('change', () => {
    const page = LANGUAGE_PAGES.find(({ lang }) => lang === menu.value)!;
    history.pushState(null, '', (page.slug || './') + location.search + location.hash);
    showPage();
  });
  window.addEventListener('popstate', showPage);
  showPage();
}
