/**
 * Every language pack in src/detect/i18n/ against the English one (rules and their limits:
 * __testsupport__/pack-rules.ts), and the rule for the directory: two files per language. The packs
 * come from the directory, so a new one is checked without an edit here. The rejecting fixtures
 * below break one rule each.
 *
 * Run: npm test -w packages/core -- detect/language-packs
 */
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { lazyPacks, packTags } from '../../scripts/language-packs.mjs';
import { EN_STRINGS } from '../../src/detect/i18n';
import type { DeepPartial, LocaleStrings } from '../../src/detect/i18n';
import { leaves, packProblems } from './__testsupport__/pack-rules';

const load = async (tag: string): Promise<LocaleStrings> => {
  const module: { pack: LocaleStrings } = await import(`../../src/detect/i18n/${tag}.ts`);
  return module.pack;
};

const DETECT = path.resolve(__dirname, '../../src/detect');

/** The English pack with some strings replaced, under another tag. */
const variant = (tag: string, change: DeepPartial<LocaleStrings>): LocaleStrings =>
  ({ ...EN_STRINGS, lang: tag, ...change }) as LocaleStrings;

describe('language packs', () => {
  it('the directory holds at least the German pack, and English is not among them', () => {
    expect(packTags).toContain('de');
    expect(packTags).not.toContain('en');
  });

  it('a language is two files, and the directory holds nothing else', () => {
    const files = [...packTags.flatMap((tag) => [`${tag}.ts`, `${tag}.components.ts`]), 'en.components.ts'];
    expect(readdirSync(path.join(DETECT, 'i18n')).sort()).toEqual(files.sort());
  });

  it.each(['en', ...packTags])('%s takes the words of the React components from its second file', async (tag) => {
    const { components }: Pick<LocaleStrings, 'components'> = await import(`../../src/detect/i18n/${tag}.components.ts`);
    expect((tag === 'en' ? EN_STRINGS : await load(tag)).components).toBe(components);
  });

  it('the npm build holds German and loads each other language on demand', () => {
    const source = lazyPacks(['zh-Hant']).load(path.join(DETECT, 'pack-delivery.ts'));
    expect(source).toContain(`BUNDLED_PACKS = [german]`);
    expect(source).toMatch(/\{ 'zh-Hant': \(\) => import\('\.\/i18n\/zh-Hant\b[^']*'\) \}/);
  });

  it.each(packTags)('%s holds what English holds', async (tag) => {
    expect(packProblems(tag, await load(tag))).toEqual([]);
  });

  it('English passes its own rules, over a pack of plausible size', () => {
    expect(packProblems('en', EN_STRINGS)).toEqual([]);
    expect(leaves(EN_STRINGS).length).toBeGreaterThan(80);
  });

  it.each(packTags)('%s leaves no English sentence untranslated', async (tag) => {
    if (tag.startsWith('en-')) {return;}
    const english = new Map(leaves(EN_STRINGS));
    const same = leaves(await load(tag)).filter(([path, text]) => text === english.get(path) && String(text).split(' ').length > 3);
    expect(same).toEqual([]);
  });
});

describe('rejecting fixtures: each breaks one rule', () => {
  const { reload: _dropped, ...withoutReload } = EN_STRINGS;
  it.each<[string, string, LocaleStrings, RegExp]>([
    ['a tag that is not the file name', 'nl', variant('de', {}), /^lang: de, but the file is nl$/],
    ['a tag in another spelling', 'zh-hant', variant('zh-hant', { privacySummary: '藍牙' }), /not a canonical/],
    ['the wrong direction', 'he', variant('he', {}), /^dir: ltr, but he is written rtl$/],
    ['a missing string', 'en', withoutReload as LocaleStrings, /^reload: missing$/],
    ['a string English lacks', 'en', { ...EN_STRINGS, extra: 'x' } as LocaleStrings, /^extra: not in the English pack$/],
    ['an empty string', 'en', variant('en', { reload: '' }), /^reload: empty/],
    [
      'a lost slot in the words of a component',
      'en',
      variant('en', { components: { ...EN_STRINGS.components, scanner: { ...EN_STRINGS.components.scanner, select: 'Select' } } }),
      /^components\.scanner\.select: slots \[\]/,
    ],
    ['a lost slot', 'en', variant('en', { returnCta: 'Return' }), /^returnCta: slots \[\]/],
    ['a translated slot', 'en', variant('en', { returnCta: 'Return to {betreiber}' }), /^returnCta: slots \[\{betreiber\}\]/],
    ['a stray brace', 'en', variant('en', { returnCta: 'Return to {operator}}' }), /^returnCta: slots/],
    ['a lost product name', 'en', variant('en', { readyToast: 'Ready. Pair your device with {operator}.' }), /^readyToast: lacks beacio$/],
    ['another language’s word for Bluetooth', 'en', variant('en', { barTitle: 'Enable 蓝牙' }), /^barTitle: lacks Bluetooth$/],
    ['a privacy text without the link', 'en', variant('en', { privacyBody: 'beacio processes all Bluetooth data locally.' }), /^privacyBody: does not end/],
    ['a privacy link on another host', 'en', variant('en', { privacyBody: 'beacio, Bluetooth. Details: notbeacio.com/privacy' }), /^privacyBody: does not end/],
    [
      'a claim added to the privacy text',
      'en',
      variant('en', { privacyBody: 'beacio processes all Bluetooth data locally on your device. Nothing is ever collected. Details: beacio.com/privacy' }),
      /^privacyBody: more sentences/,
    ],
    ['the heading that promised no data collection', 'en', variant('en', { privacySummary: 'Privacy: No data collected' }), /^privacySummary: lacks Bluetooth$/],
  ])('%s', (_name, tag, pack, problem) => {
    expect(packProblems(tag, pack).filter((line) => problem.test(line))).toHaveLength(1);
  });

  it.each([
    ['zh-Hans', '隐私：蓝牙数据留在你的设备上', 'beacio 在你的设备上处理所有蓝牙数据。详情：beacio.com/privacy'],
    ['th', 'ความเป็นส่วนตัว: ข้อมูลบลูทูธอยู่บนอุปกรณ์ของคุณ', 'beacio ประมวลผลข้อมูลบลูทูธทั้งหมดบนอุปกรณ์ของคุณ รายละเอียด: beacio.com/privacy'],
  ])('accepts the word for Bluetooth that iOS uses in %s', (tag, privacySummary, privacyBody) => {
    const problems = packProblems(tag, variant(tag, { privacySummary, privacyBody }));
    expect(problems.filter((line) => line.startsWith('privacy'))).toEqual([]);
  });
});
