import { EN_STRINGS } from '@beacio/core/detect';
import type { LocaleStrings } from '@beacio/core/detect';

/** `value` with every text replaced by its own path and `{slots}`: `[path {slot}]`. */
function mark<T>(value: T, path = ''): T {
  if (typeof value === 'string') {
    return `[${[path, ...value.matchAll(/\{\w+\}/g)].join(' ')}]` as T;
  }
  if (Array.isArray(value)) {return value.map((item: unknown, i) => mark(item, `${path}.${i}`)) as T;}
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, mark(child, path ? `${path}.${key}` : key)]),
  ) as T;
}

/** A right-to-left pack in which each text says which field it is, so a text that no pack holds shows. */
export const MARKED: LocaleStrings = { ...mark(EN_STRINGS), lang: 'ar', dir: 'rtl' };

/** What a person can read or hear in `root`: its texts, and the attributes a browser or a screen reader speaks. */
export function readable(root: Element): Array<string> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Array<string> = [];
  while (walker.nextNode()) {texts.push(walker.currentNode.textContent ?? '');}
  for (const element of root.querySelectorAll('*')) {
    for (const name of ['aria-label', 'placeholder', 'title', 'alt']) {texts.push(element.getAttribute(name) ?? '');}
  }
  return texts.map((text) => text.trim()).filter(Boolean);
}

/** The fields of the pack that `texts` show. */
export const fieldsIn = (texts: ReadonlyArray<string>): Array<string> =>
  texts.flatMap((text) => [...text.matchAll(/\[([\w.-]+)/g)].map(([, field]) => field));

/** `text` without the pack's words and the isolated names in them, the innermost first. */
function strip(text: string): string {
  const less = text.replaceAll(/\u2068[^\u2068\u2069]*\u2069|\[[^[\]]*\]/g, '');
  return less === text ? text.trim() : strip(less);
}

/** What is left of `texts` when the pack's words are gone. */
export const outsidePack = (texts: ReadonlyArray<string>): Array<string> => texts.map(strip).filter(Boolean);
