import { FluentBundle, FluentResource } from '@fluent/bundle';
import { DOMLocalization } from '@fluent/dom';

import type { MessageId } from './messages.ts';
import en from '../../assets/locales/en.ftl?raw';

function* generateBundles(): Generator<FluentBundle> {
  const bundle = new FluentBundle('en');
  bundle.addResource(new FluentResource(en));
  yield bundle;
}

/** Translates elements with data-l10n-id once their root is connected. */
export const l10n = new DOMLocalization([], generateBundles);

/** Sets the message ID and variables on an element and returns it. */
export function localize<T extends Element>(element: T, id: MessageId, args?: Record<string, string>): T {
  // setAttributes removes data-l10n-args when args is omitted, but its type requires args.
  l10n.setAttributes(element, id, args as Record<string, string>);
  return element;
}
