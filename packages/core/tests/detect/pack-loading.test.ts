/**
 * How a pack reaches the page. The npm build holds English and German and loads every other language
 * on demand: initBeacio and the zero-config requestDevice prompt load the pack and wait for it, the
 * synchronous functions use what is registered. A bundle built for one language speaks it.
 * pack-delivery.ts is the module each build fills in its own way; here it holds German and loads
 * the Arabic test pack. tests/language-packs.dist.test.ts reads the real builds.
 *
 * Run: npm test -w packages/core -- detect/pack-loading
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocaleStrings, loadLanguagePack, registerLanguagePack } from '../../src/detect/i18n';

const delivery = vi.hoisted(() => ({
  BUNDLED_PACKS: [] as Array<LocaleStrings>,
  PACK_LOADERS: {} as Record<string, () => Promise<{ pack: LocaleStrings }>>,
  BUNDLE_LANG: undefined as string | undefined,
}));
vi.mock('../../src/detect/pack-delivery', () => delivery);

const ENGLISH_TITLE = 'Set Up Bluetooth in Safari';
const GERMAN_TITLE = 'Bluetooth in Safari einrichten';
const ARABIC_TITLE = 'إعداد Bluetooth في سفاري';
const german = async (): Promise<LocaleStrings> => (await import('../../src/detect/i18n/de')).pack;
const arabic = async (): Promise<LocaleStrings> => (await import('./__testsupport__/arabic-pack')).ARABIC;
const loadArabic = vi.fn(async () => ({ pack: await arabic() }));

const title = (): string | undefined => [...document.querySelectorAll('#beacio-banner .bc-tt')].at(-1)?.textContent ?? undefined;
const setLanguage = (value: string): void => {
  Object.defineProperty(navigator, 'language', { configurable: true, get: () => value });
};

/** initBeacio on an iPhone in Safari without beacio, in a fresh module graph. */
async function initOnIPhone(options: { lang?: string; banner?: { lang?: string } | false }): Promise<void> {
  const detect = await import('../../src/detect/detect');
  vi.spyOn(detect, 'isIOSSafari').mockReturnValue(true);
  vi.spyOn(detect, 'getExtensionInstallState').mockResolvedValue('not-installed');
  const { initBeacio } = await import('../../src/detect/index');
  await initBeacio({ operatorName: 'ACME', ...options });
}

/** The two ways to give the synchronous functions a pack. */
interface PackSources {
  loadLanguagePack: typeof loadLanguagePack;
  registerLanguagePack: typeof registerLanguagePack;
}

describe('the npm build', () => {
  beforeEach(async () => {
    vi.resetModules();
    delivery.BUNDLED_PACKS = [await german()];
    delivery.PACK_LOADERS = { ar: loadArabic };
    delivery.BUNDLE_LANG = undefined;
    loadArabic.mockClear();
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'language');
    document.body.innerHTML = '';
  });

  it.each([
    ['the lang option', 'en-US', { lang: 'ar-EG' }],
    ['the banner’s lang option', 'en-US', { lang: 'en', banner: { lang: 'ar' } }],
    ['the browser’s language', 'ar-SA', {}],
  ])('initBeacio shows its sheet once the pack chosen by %s is there', async (_name, browser, options) => {
    setLanguage(browser);
    await initOnIPhone(options);
    expect([loadArabic.mock.calls.length, title()]).toEqual([1, ARABIC_TITLE]);
  });

  it.each([
    ['English is asked for in an Arabic browser', 'ar-SA', { lang: 'en' }, ENGLISH_TITLE],
    ['the browser is German', 'de-AT', {}, GERMAN_TITLE],
    ['no pack fits', 'fr-FR', {}, ENGLISH_TITLE],
    ['no pack fits the lang option in an Arabic browser', 'ar-SA', { lang: 'fr' }, ENGLISH_TITLE],
    ['the site draws its own prompt', 'ar-SA', { banner: false as const }, undefined],
  ])('initBeacio loads nothing when %s', async (_name, browser, options, expected) => {
    setLanguage(browser);
    await initOnIPhone(options);
    expect([loadArabic.mock.calls.length, title()]).toEqual([0, expected]);
  });

  it('a pack that does not load leaves the English sheet, in a German browser too', async () => {
    setLanguage('de-DE');
    delivery.PACK_LOADERS = { ar: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')) };
    await initOnIPhone({ lang: 'ar' });
    expect(title()).toBe(ENGLISH_TITLE);
  });

  it('the zero-config requestDevice prompt waits for the pack too', async () => {
    setLanguage('ar-SA');
    await import('../../src/auto');
    await expect(navigator.bluetooth.requestDevice({ acceptAllDevices: true })).rejects.toMatchObject({ name: 'NotFoundError' });
    expect([loadArabic.mock.calls.length, title()]).toEqual([1, ARABIC_TITLE]);
    Reflect.deleteProperty(navigator, 'bluetooth');
  });

  it('the synchronous functions speak German at once', async () => {
    const { showInstallBanner, presentError, resolveStrings } = await import('../../src/detect/index');
    showInstallBanner({ lang: 'de' });
    expect(title()).toBe(GERMAN_TITLE);
    expect(presentError({ code: 'TIMEOUT' }, { lang: 'de-CH' })?.lang).toBe('de');
    expect(resolveStrings({ lang: 'de' })).toBe(await german());
  });

  it.each<[string, (sdk: PackSources) => Promise<void>]>([
    ['registered', async (sdk) => sdk.registerLanguagePack(await arabic())],
    ['loaded', (sdk) => sdk.loadLanguagePack('ar-EG')],
  ])('the synchronous functions speak English in another language until its pack is %s, in a German browser too', async (_name, add) => {
    setLanguage('de-DE');
    const sdk = await import('../../src/detect/index');
    sdk.showInstallBanner({ lang: 'ar' });
    expect(title()).toBe(ENGLISH_TITLE);
    await add(sdk);
    sdk.showInstallBanner({ lang: 'ar' });
    expect(title()).toBe(ARABIC_TITLE);
    expect(sdk.presentError({ code: 'TIMEOUT' }, { lang: 'ar' })?.lang).toBe('ar');
    expect(sdk.resolveStrings({ lang: 'ar' })).toBe(await arabic());
  });

  it('a registered pack is not loaded again', async () => {
    const { registerLanguagePack } = await import('../../src/detect/index');
    registerLanguagePack(await arabic());
    await initOnIPhone({ lang: 'ar' });
    expect([loadArabic.mock.calls.length, title()]).toEqual([0, ARABIC_TITLE]);
  });
});

describe('a bundle built for one language', () => {
  beforeEach(async () => {
    vi.resetModules();
    delivery.BUNDLED_PACKS = [await german()];
    delivery.PACK_LOADERS = {};
    delivery.BUNDLE_LANG = 'de';
    setLanguage('en-US');
  });
  afterEach(() => Reflect.deleteProperty(navigator, 'language'));

  it('speaks it whatever the browser’s language is, and an explicit lang still wins', async () => {
    const { resolveStrings } = await import('../../src/detect/index');
    expect([resolveStrings().lang, resolveStrings({ lang: 'en' }).lang, resolveStrings({ lang: 'fr' }).lang]).toEqual(['de', 'en', 'de']);
  });
});
