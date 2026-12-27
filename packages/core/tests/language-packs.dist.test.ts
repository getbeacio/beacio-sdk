/**
 * What the builds make of the files in src/detect/i18n/ (scripts/language-packs.mjs): for npm, one
 * public subpath per language, which points to a chunk that is lazy for every language but German;
 * for a script tag, one self-contained browser-auto.<tag>.global.js per language with its integrity
 * row, and browser-auto.global.js with English and German. The words of the @beacio/react components
 * are in the npm build only. Reads dist/, so run `npm run build -w packages/core` first; the gate does.
 *
 * Run: npm test -w packages/core -- language-packs.dist
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { lazyTags, packTags } from '../scripts/language-packs.mjs';
import type { presentError, showInstallBanner } from '../src/browser-auto';
import { EN_STRINGS } from '../src/detect/i18n';
import type { LocaleStrings, loadLanguagePack, registerLanguagePack, resolveStrings } from '../src/detect/i18n';
import { leaves } from './detect/__testsupport__/pack-rules';

interface DetectEntry {
  loadLanguagePack: typeof loadLanguagePack;
  registerLanguagePack: typeof registerLanguagePack;
  resolveStrings: typeof resolveStrings;
}
/** The part of window.beacioDetect these tests call. */
interface ScriptTagGlobal {
  presentError: typeof presentError;
  showInstallBanner: typeof showInstallBanner;
}

const DIST = path.resolve(__dirname, '..', 'dist');
const read = (file: string): string => {
  const abs = path.join(DIST, file);
  if (!existsSync(abs)) {throw new Error(`Missing ${abs}: run \`npm run build -w packages/core\` first.`);}
  return readFileSync(abs, 'utf8');
};
const sourcePack = async (tag: string): Promise<LocaleStrings> => {
  const module: { pack: LocaleStrings } = await import(`../src/detect/i18n/${tag}.ts`);
  return module.pack;
};
/** Whether a built file holds the pack of `tag`: its `lang` field, since two English packs can share every sentence. */
const holds = (file: string, tag: string): boolean => new RegExp(`\\blang:(["'\`])${tag}\\1`).test(read(file));
const chunks = (extension: '.mjs' | '.js'): Array<string> =>
  readdirSync(DIST, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith(extension) && !file.endsWith('.global.js'));

describe('npm build', () => {
  it.each(packTags)('%s is in one ESM chunk and one CommonJS chunk, whose names follow the content', (tag) => {
    for (const extension of ['.mjs', '.js'] as const) {
      const files = chunks(extension).filter((file) => holds(file, tag));
      expect(files).toEqual([expect.stringMatching(/^[\w-]+-[0-9a-f]{8}\.m?js$/)]);
      if (lazyTags.includes(tag)) {expect(files[0]).toMatch(new RegExp(`^${tag}-`));}
    }
  });

  it.each(packTags)('%s is loaded on demand by the module the detect entry shares, and German is part of it', (tag) => {
    const [chunk] = chunks('.mjs').filter((file) => holds(file, tag));
    const loaders = chunks('.mjs').filter((file) => read(file).includes(`import("./${chunk}")`));
    expect(loaders).toHaveLength(tag === 'de' ? 0 : 1);
  });

  it('the detect entry speaks German with nothing registered or loaded', async () => {
    const { resolveStrings: resolve }: DetectEntry = await import(path.join(DIST, 'detect', 'index.mjs'));
    expect(resolve({ lang: 'de-AT' })).toEqual(await sourcePack('de'));
  });

  it.each(packTags)('the public subpath @beacio/core/detect/i18n/%s is the pack that is loaded on demand, and one to register', async (tag) => {
    const pkg: { exports: Record<string, Record<string, string>> } = JSON.parse(readFileSync(path.join(DIST, '..', 'package.json'), 'utf8'));
    const { types, import: esm } = pkg.exports['./detect/i18n/*'];
    expect(read(path.relative('dist', types.replace('*', tag)))).toContain('pack');
    const entry: { pack: LocaleStrings } = await import(path.join(DIST, '..', esm.replace('*', tag)));
    expect(entry.pack).toEqual(await sourcePack(tag));
    const detect: DetectEntry = await import(path.join(DIST, 'detect', 'index.mjs'));
    expect(detect.resolveStrings({ lang: tag }).lang === tag).toBe(!lazyTags.includes(tag));
    await detect.loadLanguagePack(tag);
    expect(detect.resolveStrings({ lang: tag })).toBe(entry.pack);
    const own = { ...entry.pack };
    detect.registerLanguagePack(own);
    expect(detect.resolveStrings({ lang: tag })).toBe(own);
  });

  it('letters outside ASCII are written as themselves', () => {
    const escaped = chunks('.mjs').filter((file) => /\\x[A-F0-9]{2}|\\u[0-9a-f]{4}/i.test(read(file).replaceAll(/\\u20(?:6[89]|2[89])/g, '')));
    expect(escaped).toEqual([]);
  });
});

/** The script-tag bundle `file` run in this window, as window.beacioDetect. */
function runBundle(file: string): ScriptTagGlobal {
  const context = vm.createContext(Object.create(window, { navigator: { value: { language: 'en-US', userAgent: 'test' } } }) as object);
  vm.runInContext(read(file), context);
  return (context as { beacioDetect: ScriptTagGlobal }).beacioDetect;
}

describe('script-tag builds', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {document.body.innerHTML = '';});

  it.each(['browser-auto.global.js', ...packTags.map((tag) => `browser-auto.${tag}.global.js`)])('%s leaves the words of the React components out', async (file) => {
    const words = (part: unknown): Array<string> => leaves(part).map(([, text]) => String(text)).filter((text) => text.includes(' '));
    const packs = [EN_STRINGS, ...(await Promise.all(packTags.map(sourcePack)))];
    // A short text of the components can also stand inside a sentence of the core, in its own language or in another.
    const sentences = packs.flatMap(({ components: _, ...core }) => words(core));
    const own = packs.flatMap(({ components }) => words(components)).filter((text) => !sentences.some((sentence) => sentence.includes(text)));
    expect(own.length).toBeGreaterThan(40);
    expect(own.filter((text) => read(file).includes(text))).toEqual([]);
    expect(read(file)).toContain(EN_STRINGS.howSummary);
  });

  it('there is one file per pack, and no other language file', () => {
    const files = readdirSync(DIST).filter((file) => /^browser-auto\..+\.global\.js$/.test(file));
    expect(files.sort()).toEqual(packTags.map((tag) => `browser-auto.${tag}.global.js`).sort());
  });

  it.each(packTags)('browser-auto.%s.global.js speaks its language in an English browser, and English on request', async (tag) => {
    const pack = await sourcePack(tag);
    const sdk = runBundle(`browser-auto.${tag}.global.js`);
    const root = sdk.showInstallBanner({ operatorName: 'ACME' })!;
    expect([root.lang, root.dir, root.querySelector('.bc-tt')?.textContent]).toEqual([tag, pack.dir, pack.states['not-installed'].title]);
    expect(sdk.presentError({ code: 'TIMEOUT' }, { lang: 'en' })?.querySelector('.bce-tt')?.textContent).toBe(EN_STRINGS.error.titles.TIMEOUT);
  });

  it('browser-auto.global.js holds English and German and no other pack, and follows the browser', () => {
    expect(['en', ...packTags].filter((tag) => holds('browser-auto.global.js', tag))).toEqual(['en', 'de']);
    const sdk = runBundle('browser-auto.global.js');
    expect(sdk.showInstallBanner()?.lang).toBe('en');
    expect(sdk.showInstallBanner({ lang: 'de-AT' })?.lang).toBe('de');
  });

  it.each(['browser-auto.global.js', ...packTags.map((tag) => `browser-auto.${tag}.global.js`)])(
    '%s loads no second file, exposes the same four functions and has its integrity row',
    (file) => {
      expect(read(file)).not.toMatch(/\bimport\s*\(|\brequire\s*\(|\bfetch\s*\(|importScripts/);
      expect(Object.keys(runBundle(file)).sort()).toEqual(['initBeacio', 'presentError', 'removeInstallBanner', 'showInstallBanner']);
      const table: { entries: Record<string, { size: number }> } = JSON.parse(read('integrity.json'));
      expect(table.entries[file]?.size).toBe(Buffer.byteLength(read(file)));
    },
  );
});
