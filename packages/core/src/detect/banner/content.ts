import type { LocaleStrings } from '../i18n';

export function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

/**
 * The outermost element of a surface that holds `html`, in the language and direction of its pack
 * and with the lines its script needs, whatever the page around it declares: a text does not end in
 * a line of one word, a Korean line breaks at a space and not between two syllables, and a Japanese
 * line does not start with the long vowel mark.
 */
export function createRoot(id: string, pack: LocaleStrings, html: string): HTMLElement {
  const { lang, dir } = pack;
  // The extension's rules are in src/shared/glass-components.css; language-rules.spec.ts compares the two.
  const breaks = `#${id}{text-wrap:pretty}#${id}:lang(ko){word-break:keep-all;overflow-wrap:anywhere}#${id}:lang(ja){line-break:strict}`;
  const line = scriptLineHeight(pack) ? `#${id} *{line-height:normal}` : '';
  return Object.assign(document.createElement('div'), { id, lang, dir, innerHTML: `${html}<style>${breaks}${line}</style>` });
}

/**
 * The line height a text in the language of `pack` needs in place of the surface's own, as an inline
 * style: the font's own line in the Indic scripts, where it is about 1.5, and in Urdu's Nastaliq,
 * about 2.5; else nothing.
 */
export function scriptLineHeight({ lang }: LocaleStrings): { lineHeight: 'normal' } | undefined {
  // The extension's list is in src/shared/glass-components.css; sdk-surfaces-layout.spec.ts compares the two.
  return /^(bn|gu|hi|kn|ml|mr|or|pa|ta|te|ur)\b/i.test(lang) ? { lineHeight: 'normal' } : undefined;
}

/**
 * Puts `values` into the `{name}` slots of a pack's sentence, in one pass, so a slot or a `$`
 * inside a value stays as written. A slot without a value stays too.
 */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replaceAll(/\{(\w+)\}/g, (slot, name: string) => values[name] ?? slot);
}

/** `template` as HTML, with the element `html` at its `slot`. A caller's copy without the slot gets `suffix` at the end. */
export function fillHtml(template: string, slot: string, html: string, suffix = slot): string {
  return (template.includes(slot) ? template : `${template} ${suffix}`).split(slot).map(esc).join(html);
}

/**
 * A name for a sentence of `pack`: between U+2068 and U+2069 in a right-to-left one,
 * so that Latin letters do not reorder the words and punctuation next to them.
 */
export function isolate(value: string, { dir }: LocaleStrings): string {
  return dir === 'rtl' ? `\u2068${value}\u2069` : value;
}

/**
 * REQ-SDK-11 AC2 injection guard: an integrator logo is accepted ONLY as a URL that
 * resolves (against the page origin) to an http(s) resource. A `javascript:`,
 * `data:`, `ftp:` (or any non-http) value — the XSS vectors — is rejected and the
 * caller falls back to the default beacio chrome icon. Relative URLs (e.g. a
 * site-hosted `logo.svg`) resolve to the page's http(s) origin and are allowed.
 * Returns the resolved absolute URL string when safe, else null. Never throws.
 */
export function safeLogoUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') {return null;}
  const base = typeof window !== 'undefined' ? window.location.href : 'https://beacio.com';
  try {
    const u = new URL(raw, base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}
