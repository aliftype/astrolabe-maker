import { FluentBundle, FluentResource } from '@fluent/bundle';
import { DOMLocalization } from '@fluent/dom';
import { negotiateLanguages } from '@fluent/langneg';

import type { MessageId } from './messages.ts';
import ar from '../../assets/locales/ar.ftl?raw';
import en from '../../assets/locales/en.ftl?raw';

/** Catalogue, number format locale and writing direction for each language. */
const CATALOGUES: Record<string, { source: string; locale: string; dir: 'ltr' | 'rtl' }> = {
  en: { source: en, locale: 'en', dir: 'ltr' },
  ar: { source: ar, locale: 'ar-u-nu-arab', dir: 'rtl' },
};

/** Fall back to English for missing messages. */
let languages = ['en'];

function* generateBundles(): Generator<FluentBundle> {
  for (const language of languages) {
    const bundle = new FluentBundle(CATALOGUES[language].locale);
    bundle.addResource(new FluentResource(CATALOGUES[language].source));
    yield bundle;
  }
}

/** Translates elements with data-l10n-id once their root is connected. */
export const l10n = new DOMLocalization([], generateBundles);

/** English catalogue used to check message IDs. */
const englishBundle = new FluentBundle('en');
englishBundle.addResource(new FluentResource(en));

export function isMessageId(id: string): id is MessageId {
  return englishBundle.hasMessage(id);
}

/** Formats a message in the requested language, regardless of the interface language. */
export function formatMessage(language: string, id: MessageId): string {
  const bundle = new FluentBundle(CATALOGUES[language].locale);
  bundle.addResource(new FluentResource(CATALOGUES[language].source));
  const message = bundle.getMessage(id);
  return message?.value ? bundle.formatPattern(message.value) : '';
}

/** Sets the message ID and variables on an element and returns it. */
export function localize<T extends Element>(element: T, id: MessageId, args?: Record<string, string | number>): T {
  // Fluent accepts numeric arguments even though the types specify strings. Omitting args clears data-l10n-args.
  l10n.setAttributes(element, id, args as Record<string, string>);
  return element;
}

/**
 * Translates the document into a language, or into the browser's preferred language for any other choice, such
 * as 'auto', and sets the document's language and direction.
 */
export function setLanguage(choice: string): void {
  const requested = choice in CATALOGUES ? [choice] : [...navigator.languages];
  const [language] = negotiateLanguages(requested, Object.keys(CATALOGUES), {
    strategy: 'lookup',
    defaultLocale: 'en',
  });
  languages = language === 'en' ? ['en'] : [language, 'en'];
  document.documentElement.lang = language;
  document.documentElement.dir = CATALOGUES[language].dir;
  l10n.onChange();
}
