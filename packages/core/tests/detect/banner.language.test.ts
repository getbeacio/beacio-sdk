/**
 * The sheet, the bar, the toast and the error card speak the pack's language in the pack's
 * direction, whatever the page around them declares: `lang` and `dir` on each root, CSS without a
 * left or right side, inserted values isolated in a right-to-left pack, and every word and every
 * sentence from the pack.
 *
 * jsdom has no layout: what is asserted is the attributes, the text and the declared CSS, not where
 * a browser paints them.
 *
 * Run: npm test -w packages/core -- detect/banner.language
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { showInstallBanner } from '../../src/detect/banner';
import type { BannerOptions } from '../../src/detect/banner';
import { presentError } from '../../src/detect/error-presenter';
import { registerLanguagePack } from '../../src/detect/i18n';
import { ARABIC } from './__testsupport__/arabic-pack';
import { installBannerHooks } from './__testsupport__/banner-fixture';
import { sidedDeclarations } from './__testsupport__/sided-css';
import { OPERATOR, SURFACES, THEME, textElements } from './__testsupport__/surfaces';

const PAGE = window.location.href;

const sheet = (options: BannerOptions = {}): HTMLElement => showInstallBanner({ operatorName: OPERATOR, ...options })!;
const text = (root: HTMLElement, selector: string): string => root.querySelector(selector)?.textContent ?? '';
const label = (root: HTMLElement, selector: string): string | null | undefined => root.querySelector(selector)?.getAttribute('aria-label');
const css = (root: HTMLElement): string =>
  [...root.querySelectorAll('style')].map((style) => style.textContent).join('\n') +
  [...root.querySelectorAll('[style]')].map((el) => `{${el.getAttribute('style')}}`).join('\n');

/** The computed alignment of each element that holds text. jsdom leaves the `match-parent` of a list item unresolved. */
function textAlignments(root: HTMLElement): Array<string> {
  const alignment = (el: Element): string => {
    const { textAlign } = getComputedStyle(el);
    return textAlign === 'match-parent' && el.parentElement ? alignment(el.parentElement) : textAlign;
  };
  return textElements(root).map((el) => alignment(el));
}

describe('surfaces in the language and direction of their pack', () => {
  installBannerHooks();
  beforeAll(() => registerLanguagePack(ARABIC));
  beforeEach(() => {
    document.getElementById('beacio-error')?.remove();
    document.documentElement.lang = '';
    document.documentElement.dir = '';
    document.body.style.textAlign = '';
  });

  it.each(SURFACES)('%s: an English one in an Arabic page says en and ltr', (_name, show) => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    const root = show({ lang: 'en' })!;
    expect([root.lang, root.dir]).toEqual(['en', 'ltr']);
  });

  it.each(SURFACES)('%s: an Arabic one in an English page says ar and rtl', (_name, show) => {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    const root = show({ lang: 'ar-EG' })!;
    expect([root.lang, root.dir]).toEqual(['ar', 'rtl']);
  });

  it.each(SURFACES)('%s: a German one says de, whatever region was asked for', (_name, show) => {
    expect(show({ lang: 'de-AT' })!.lang).toBe('de');
  });

  it('copy of a caller in a third language can say so', () => {
    const root = sheet({ lang: 'en', strings: { lang: 'fa', dir: 'rtl', buttonText: 'شروع' } });
    const card = presentError({ code: 'TIMEOUT' }, { strings: { lang: 'fa', dir: 'rtl', retry: 'دوباره' } })!;
    expect([root.lang, root.dir, card.lang, card.dir]).toEqual(['fa', 'rtl', 'fa', 'rtl']);
    expect(text(card, '.bce-retry')).toBe('دوباره');
  });

  it.each(SURFACES)('%s: no CSS declaration names one side', (_name, show) => {
    const styles = css(show({ lang: 'ar' })!);
    expect(styles.length).toBeGreaterThan(200);
    expect(sidedDeclarations(styles)).toEqual([]);
  });

  it('CONTROL: the side check finds what the sheet once declared', () => {
    expect(
      sidedDeclarations(
        '.a{position:relative;padding:0 0 8px 28px}.b{left:0;top:0}.c{text-align:left}.d{margin-left:4px}.e{left:50%}.f{padding:1px 2px 3px 2px;left:0;right:0}',
      ),
    ).toEqual(['padding:0 0 8px 28px', 'left:0', 'text-align:left', 'margin-left:4px', 'left:50%']);
  });

  it.each(SURFACES)('%s: every text is aligned by its own direction, also where the page aligns to one side', (_name, show) => {
    document.body.style.textAlign = 'left';
    const alignments = textAlignments(show({ lang: 'ar' })!);
    expect(alignments).toContain('start');
    expect(alignments.filter((alignment) => !/^(start|center)$/.test(alignment))).toEqual([]);
  });

  it('the arrow of a closed disclosure points along the reading direction, also inside a page of the other one', () => {
    const arrow = (root: HTMLElement): string | undefined => /\.bc-det summary::before\{content:'(\\25B8|\\25C2)'\}/.exec(css(root))?.[1];
    document.documentElement.dir = 'rtl';
    expect(arrow(sheet({ lang: 'en' }))).toBe(String.raw`\25B8`);
    document.documentElement.dir = 'ltr';
    expect(arrow(sheet({ lang: 'ar' }))).toBe(String.raw`\25C2`);
    expect(css(sheet({ lang: 'ar' }))).toContain(String.raw`.bc-det[open] summary::before{content:'\25BE'}`);
  });
});

describe('values put into a right-to-left sentence are isolated', () => {
  installBannerHooks();
  beforeAll(() => registerLanguagePack(ARABIC));
  beforeEach(() => document.getElementById('beacio-error')?.remove());

  const isolated = (value: string): string => `\u2068${value}\u2069`;

  it('operator and device in the sheet, operator in the toast and the error card', () => {
    const root = sheet({ lang: 'ar', ...THEME });
    expect(text(root, '.bc-bd')).toBe(`اتبع الخطوات أدناه للعودة إلى ${isolated(OPERATOR)} وتوصيل ${isolated('ACME SPEAKER')}.`);
    expect(text(root, '#bc-return')).toBe(`العودة إلى ${isolated(OPERATOR)}`);
    expect(text(showInstallBanner({ state: 'active', lang: 'ar', operatorName: OPERATOR })!, '.bc-toast-tx')).toContain(isolated(OPERATOR));
    expect(text(presentError(7, { lang: 'ar', operatorName: OPERATOR })!, '.bce-tt')).toBe(`${isolated(OPERATOR)}: حدث خطأ`);
  });

  it.each([
    ['en', 'ACME SPEAKER: ready for ACME AUDIO'],
    ['ar', `${isolated('ACME SPEAKER')}: ready for ${isolated(OPERATOR)}`],
  ])('%s: a caller’s toast can name the device, as its sheet can', (lang, expected) => {
    const strings = { readyToast: '{device}: ready for {operator}', states: { 'not-installed': { body: '{device}: ready for {operator}' } } };
    const options: BannerOptions = { lang, strings, operatorName: OPERATOR, deviceName: 'ACME SPEAKER' };
    expect(text(showInstallBanner({ ...options, state: 'active' })!, '.bc-toast-tx')).toBe(expected);
    expect(text(showInstallBanner(options)!, '.bc-bd')).toBe(expected);
  });

  it.each(['ar', 'en'])('%s: the page address by an element, so that a selection past its ends copies no mark', (lang) => {
    const line = sheet({ lang, state: 'home-screen-web-app' }).querySelector('#bc-open-safari-fallback')!;
    const address = line.querySelector('bdi')!;
    expect([address.textContent, address.dir]).toEqual([PAGE, 'ltr']);
    expect(line.textContent).not.toMatch(/[\u2066-\u2069]/);
  });

  it('the operator in the line that announces the copy', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
    const root = sheet({ lang: 'ar' });
    await vi.waitFor(() => expect(text(root, '#bc-cb')).toContain(isolated(OPERATOR)));
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it.each(SURFACES)('%s: a left-to-right pack gets no mark', (_name, show) => {
    expect(show({ lang: 'de' })!.outerHTML).not.toMatch(/[\u2066-\u2069]/);
  });
});

describe('every word and every sentence comes from the pack', () => {
  installBannerHooks();
  beforeEach(() => document.getElementById('beacio-error')?.remove());

  it.each([
    ['en', 'Close', 'Dismiss', 'beacio is an independent Safari extension and is not affiliated with the device maker.'],
    ['de', 'Schließen', 'Schließen', 'beacio ist eine unabhängige Safari-Erweiterung und steht in keiner Verbindung zum Hersteller des Geräts.'],
  ])('%s: the close button of the bar, the dismiss button of the toast, the line on the device maker', (lang, close, dismiss, independent) => {
    expect(label(sheet({ mode: 'banner', lang }), '#beacio-banner-close')).toBe(close);
    expect(label(sheet({ state: 'active', lang }), '#bc-toast-x')).toBe(dismiss);
    expect(text(sheet({ lang, ...THEME }), '#bc-noaff')).toBe(independent);
  });

  it.each([
    [
      'en',
      `If nothing happens, copy this address into Safari: ${PAGE}`,
      'allowed on every website, Bluetooth works in Safari. See the full setup guide.',
      'Privacy: Bluetooth data stays on your device — beacio processes all Bluetooth data locally on your device. Details: beacio.com/privacy',
      'ACME AUDIO — Operation timed out',
    ],
    [
      'de',
      `Falls nichts passiert, kopiere diese Adresse und füge sie in Safari ein: ${PAGE}`,
      'auf jeder Website erlaubt ist, funktioniert Bluetooth in Safari. Zur vollständigen Anleitung.',
      'Datenschutz: Bluetooth-Daten bleiben auf deinem Gerät – beacio verarbeitet alle Bluetooth-Daten lokal auf deinem Gerät. Details: beacio.com/privacy',
      'ACME AUDIO – Zeitüberschreitung',
    ],
  ])('%s: the sentences with an address, a link or a name inside read as one', (lang, address, guide, privacy, heading) => {
    expect(text(sheet({ lang, state: 'home-screen-web-app' }), '#bc-open-safari-fallback')).toBe(address);
    expect(text(sheet({ lang }), '.bc-det p')).toContain(guide);
    expect(text(sheet({ lang, ...THEME }), '#bc-privacy')).toBe(privacy);
    expect(text(presentError({ code: 'TIMEOUT' }, { lang, operatorName: OPERATOR })!, '.bce-tt')).toBe(heading);
  });

  it('a pack decides where the address, the link and the names stand', () => {
    const strings: BannerOptions['strings'] = {
      openInSafariFallback: '{address}をSafariにコピー',
      howBody: '{guide}をご覧ください。',
      howLink: '設定ガイド',
      privacyLine: '{body}（{summary}）',
      privacySummary: 'S',
      privacyBody: 'B',
    };
    expect(text(sheet({ strings, state: 'home-screen-web-app' }), '#bc-open-safari-fallback')).toBe(`${PAGE}をSafariにコピー`);
    const root = sheet({ strings, ...THEME });
    expect(text(root, '.bc-det p')).toBe('設定ガイドをご覧ください。');
    expect(text(root, '.bc-det p a')).toBe('設定ガイド');
    expect(text(root, '#bc-privacy')).toBe('B（S）');
    expect(text(presentError(7, { operatorName: OPERATOR, strings: { heading: '{title}（{operator}）', generic: { title: 'T' } } })!, '.bce-tt')).toBe(`T（${OPERATOR}）`);
  });

  it('a caller’s copy written before the slots existed keeps the address and the link', () => {
    const strings = { openInSafariFallback: 'Copy this:', howBody: 'It needs an app.', howLink: 'Guide' };
    expect(text(sheet({ strings, state: 'home-screen-web-app' }), '#bc-open-safari-fallback')).toBe(`Copy this: ${PAGE}`);
    const how = sheet({ strings }).querySelector('.bc-det p')!;
    expect(how.textContent).toBe('It needs an app. Guide.');
    expect(how.querySelector('a')?.textContent).toBe('Guide');
  });

  it('a name with replacement patterns, a slot or markup in it is shown as written', () => {
    const name = 'A$&B {device} <b>';
    const root = showInstallBanner({ operatorName: name, deviceName: 'X' })!;
    expect(text(root, '#bc-return')).toBe(`Return to ${name}`);
    expect(root.querySelector('#bc-return b')).toBeNull();
  });
});
