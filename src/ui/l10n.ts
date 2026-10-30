import { FluentBundle, FluentNumber, FluentResource, type FluentVariable } from '@fluent/bundle';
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

class Bundle extends FluentBundle {
  override formatPattern(...[pattern, args, errors]: Parameters<FluentBundle['formatPattern']>): string {
    const variables =
      args && Object.fromEntries(Object.entries(args).map(([name, value]) => [name, this.format(name, value)]));
    return super.formatPattern(pattern, variables, errors);
  }

  /**
   * Formats a variable for the locale: numbers without grouping, such as years, and the version, such as
   * 1.0.0, in the locale's digits and decimal separator.
   */
  private format(name: string, value: FluentVariable): FluentVariable {
    if (typeof value === 'number') return new FluentNumber(value, { useGrouping: false });
    if (name !== 'version' || typeof value !== 'string') return value;
    const numbers = new Intl.NumberFormat(this.locales, { useGrouping: false });
    const separator = numbers.formatToParts(0.5).find(({ type }) => type === 'decimal')!.value;
    return value
      .split('.')
      .map((part) => numbers.format(Number(part)))
      .join(separator);
  }
}

function createBundle(language: string): FluentBundle {
  const bundle = new Bundle(CATALOGUES[language].locale);
  bundle.addResource(new FluentResource(CATALOGUES[language].source));
  return bundle;
}

function* generateBundles(): Generator<FluentBundle> {
  for (const language of languages) yield createBundle(language);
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
  const bundle = createBundle(language);
  const message = bundle.getMessage(id);
  return message?.value ? bundle.formatPattern(message.value) : '';
}

/** Sets the message ID and variables on an element and returns it. */
export function localize<T extends Element>(element: T, id: MessageId, args?: Record<string, string | number>): T {
  // Fluent accepts numeric arguments even though the types specify strings. Omitting args clears data-l10n-args.
  l10n.setAttributes(element, id, args as Record<string, string>);
  return element;
}

/** Returns the interface language code, such as 'ar'. */
export function interfaceLanguage(): string {
  return languages[0];
}

/**
 * Set the document language and direction. Include the number locale so browsers use the same digits in input fields.
 * Use the browser's language for automatic selection.
 */
export function setLanguage(choice: string): void {
  const requested = choice in CATALOGUES ? [choice] : [...navigator.languages];
  const [language] = negotiateLanguages(requested, Object.keys(CATALOGUES), {
    strategy: 'lookup',
    defaultLocale: 'en',
  });
  languages = language === 'en' ? ['en'] : [language, 'en'];
  document.documentElement.lang = CATALOGUES[language].locale;
  document.documentElement.dir = CATALOGUES[language].dir;
  // Reassign the values so the browser updates the digits after a language change.
  for (const input of document.querySelectorAll<HTMLInputElement>('input[type=number]')) {
    input.value = String(input.valueAsNumber);
  }
  l10n.onChange();
}
