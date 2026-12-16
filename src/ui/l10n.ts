import { FluentBundle, FluentNumber, FluentResource, type FluentVariable } from '@fluent/bundle';
import { DOMLocalization } from '@fluent/dom';

import type { LanguagePage } from './languages.ts';
import type { MessageId } from './messages.ts';
import ar from '../../assets/locales/ar.ftl?raw';
import en from '../../assets/locales/en.ftl?raw';

/** Catalogue and number format locale for each language. */
const CATALOGUES: Record<string, { source: string; locale: string }> = {
  en: { source: en, locale: 'en' },
  ar: { source: ar, locale: 'ar-u-nu-arab' },
};

/** Fall back to English for missing messages. */
let languages = ['en'];

/** Coordinate messages keyed by hemisphere letter, as in 453025N. */
const HEMISPHERES = {
  N: 'location-north',
  S: 'location-south',
  E: 'location-east',
  W: 'location-west',
} as const;

/** Directional isolation marks around message variables. */
const ISOLATION_MARKS = /[⁨⁩]/g;

class Bundle extends FluentBundle {
  override formatPattern(...[pattern, args, errors]: Parameters<FluentBundle['formatPattern']>): string {
    const variables =
      args && Object.fromEntries(Object.entries(args).map(([name, value]) => [name, this.format(name, value)]));
    return super.formatPattern(pattern, variables, errors);
  }

  formatMessage(id: MessageId, args?: Record<string, FluentVariable>): string {
    const message = this.getMessage(id);
    return message?.value ? this.formatPattern(message.value, args) : '';
  }

  /** The locale's digits, from zero to nine. */
  get digits(): string[] {
    const numbers = new Intl.NumberFormat(this.locales);
    return Array.from({ length: 10 }, (_, digit) => numbers.format(digit));
  }

  /** Format coordinates such as 453025N 1204013W with local digits and hemisphere labels. */
  formatCoordinates(code: string): string {
    return code
      .split(' ')
      .map((coordinate) => {
        const id = HEMISPHERES[coordinate.at(-1) as keyof typeof HEMISPHERES];
        return id ? this.formatMessage(id, { degrees: coordinate.slice(0, -1) }) : coordinate;
      })
      .join(' ');
  }

  /**
   * Omit grouping separators in years. Pad zoom percentages with figure spaces to align values up to 400%. Use local
   * digits and decimal separators in versions and localise the coordinates in examples.
   */
  private format(name: string, value: FluentVariable): FluentVariable {
    if (typeof value === 'number' && name === 'zoom') {
      const percentage = new Intl.NumberFormat(this.locales, { style: 'percent', useGrouping: false }).format(value);
      return ' '.repeat(Math.max(3 - percentage.match(/\p{Nd}/gu)!.length, 0)) + percentage;
    }
    if (typeof value === 'number') return new FluentNumber(value, { useGrouping: false });
    if (typeof value !== 'string') return value;
    // Fluent allows markup in DOM translations. Filenames must display as plain text.
    if (name === 'file') return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    if (name === 'version') {
      const decimal = new Intl.NumberFormat(this.locales).formatToParts(0.5).find(({ type }) => type === 'decimal');
      return this.writeDigits(value).replaceAll('.', decimal!.value);
    }
    if (name === 'degrees') return this.writeDigits(value);
    if (name === 'coordinates') return this.formatCoordinates(value);
    return value;
  }

  /** Replaces digits in the text with the locale's digits. */
  private writeDigits(text: string): string {
    const digits = this.digits;
    return text.replace(/\d/g, (digit) => digits[Number(digit)]);
  }
}

function createBundle(language: string): Bundle {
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
  return createBundle(language).formatMessage(id);
}

/** Format coordinates for display, e.g. ٤٥٣٠٢٥ ش ١٢٠٤٠١٣ غ. */
export function formatCoordinates(code: string): string {
  return createBundle(interfaceLanguage()).formatCoordinates(code).replace(ISOLATION_MARKS, '');
}

/** Convert input in any supported language to the form 453025N 1204013W. */
export function readCoordinates(text: string): string {
  let code = text.replace(/[؜‎‏⁦-⁩]/g, '');
  for (const language of Object.keys(CATALOGUES)) {
    const bundle = createBundle(language);
    bundle.digits.forEach((digit, value) => (code = code.replaceAll(digit, String(value))));
    for (const [letter, id] of Object.entries(HEMISPHERES)) {
      const hemisphere = bundle.formatMessage(id, { degrees: '' }).replace(ISOLATION_MARKS, '').trim();
      code = code.replaceAll(hemisphere, letter);
    }
  }
  return code
    .toUpperCase()
    .replace(/\s*([NSEW])\s*/g, '$1 ')
    .trim();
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

/** Set the interface language and update the digits in number fields. */
export function setLanguage({ lang, dir, manifest }: LanguagePage): void {
  languages = lang === 'en' ? ['en'] : [lang, 'en'];
  document.documentElement.lang = CATALOGUES[lang].locale;
  document.documentElement.dir = dir;
  const bundle = createBundle(lang);
  document.title = bundle.formatMessage('app-title');
  const description = bundle.formatMessage('about-description');
  document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = description;
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!;
  if (link.getAttribute('href') !== manifest) link.href = manifest;

  // Reassign the values so the browser updates the digits after a language change.
  for (const input of document.querySelectorAll<HTMLInputElement>('input[type=number]')) {
    input.value = String(input.valueAsNumber);
  }
  l10n.onChange();
}
