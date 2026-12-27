/**
 * The install sheet's privacy heading and text (`privacySummary`, `privacyBody`) promise only what
 * the privacy policy says: Bluetooth data stays on the device. They must not say that nothing is
 * collected or sent, because the app and the extension send crash reports unless the user turns
 * them off.
 *
 * No test here knows a language. The chain is:
 *  (a) The English heading and text are the approved ones, word for word. A new claim in English
 *      fails (a) and must be approved again.
 *  (b) The two sentences of the policy page that the heading restates are still on that page.
 *  (c) Every other pack is held to the English one by the rules in __testsupport__/pack-rules.ts:
 *      the word for Bluetooth, the name beacio, the policy address at the end, and no more
 *      sentences than English. A wrong translation of a sentence that keeps all four passes; only a
 *      reader of the language finds it.
 *  (d) `BuiltInPack` (src/detect/i18n.ts) demands the word for Bluetooth and the policy address from
 *      the compiler. `npm run typecheck -w packages/core` compiles this file, and a
 *      `@ts-expect-error` below that no longer finds an error is one itself (TS2578).
 *
 * Run: npm test -w packages/core -- detect/privacy-copy
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { packTags } from '../../scripts/language-packs.mjs';
import { EN_STRINGS } from '../../src/detect/i18n';
import type { BuiltInPack, LocaleStrings } from '../../src/detect/i18n';
import { POLICY, packProblems } from './__testsupport__/pack-rules';
import { isSdkMirror } from '../__testsupport__/sdk-checkout';

const REPO_ROOT = resolve(__dirname, '..', '..', '..', '..');

/** (b) The policy sentences the heading "Bluetooth data stays on your device" restates. */
const POLICY_SENTENCES: ReadonlyArray<string> = [
  'beacio uploads no Bluetooth data.',
  'No Bluetooth device data, browsing history, or personal information is included in crash reports.',
];

const privacyProblems = (tag: string, pack: LocaleStrings): Array<string> =>
  packProblems(tag, pack).filter((line) => line.startsWith('privacy'));

describe('built-in privacy copy', () => {
  it('(a) the English heading and text are the approved ones', () => {
    expect([EN_STRINGS.privacySummary, EN_STRINGS.privacyBody]).toEqual([
      'Privacy: Bluetooth data stays on your device',
      'beacio processes all Bluetooth data locally on your device. Details: beacio.com/privacy',
    ]);
  });

  it.skipIf(isSdkMirror)('the packs name the policy URL of record', () => {
    const url = readFileSync(resolve(REPO_ROOT, 'fastlane/metadata/en-US/privacy_url.txt'), 'utf8');
    expect(url.trim()).toBe(`https://${POLICY}`);
  });

  it.skipIf(isSdkMirror).each(POLICY_SENTENCES)('(b) the privacy policy page still contains: %s', (sentence) => {
    expect(readFileSync(resolve(REPO_ROOT, 'website-src/pages/privacy.html'), 'utf8')).toContain(sentence);
  });

  it.each(packTags)('(c) %s keeps the promise of the English text', async (tag) => {
    const { pack }: { pack: LocaleStrings } = await import(`../../src/detect/i18n/${tag}.ts`);
    expect(privacyProblems(tag, pack)).toEqual([]);
  });
});

describe('rejected texts', () => {
  const CLAIM = 'No browsing data, device data, or personal information is ever collected or transmitted.';
  const LOCAL = 'beacio processes all Bluetooth data locally on your device.';

  it.each([
    ['en', 'privacyBody', `${LOCAL} ${CLAIM}`],
    ['en', 'privacyBody', `${LOCAL} ${CLAIM} Details: beacio.com/privacy`],
    [
      'de',
      'privacyBody',
      'beacio verarbeitet alle Bluetooth-Daten lokal auf deinem Gerät. Es werden niemals Browserdaten, Gerätedaten oder persönliche Informationen erfasst oder übertragen.',
    ],
    ['en', 'privacySummary', 'Privacy: No data collected'],
    ['de', 'privacySummary', 'Datenschutz: Keine Datenerfassung'],
  ])('%s %s: %s', (tag, key, text) => {
    expect(privacyProblems(tag, { ...EN_STRINGS, lang: tag, [key]: text })).not.toEqual([]);
  });

  /** Valid values, each paired below with an invalid one. */
  const HEADING = 'Privacy: Bluetooth data stays on your device';
  const BODY = 'x. Details: beacio.com/privacy';
  const EN = { ...EN_STRINGS, lang: 'en', privacySummary: HEADING, privacyBody: BODY } as const;

  it('(d) BuiltInPack rejects a text without the policy address and a heading without Bluetooth (tsc)', () => {
    const accepted = EN satisfies BuiltInPack<'en'>;
    // @ts-expect-error BuiltInPack: privacyBody must end with "beacio.com/privacy".
    const noLink = { ...EN, privacyBody: `${LOCAL} ${CLAIM}` } as const satisfies BuiltInPack<'en'>;
    // @ts-expect-error BuiltInPack: privacyBody's address must be a word of its own.
    const otherHost = { ...EN, privacyBody: 'Details: notbeacio.com/privacy' } as const satisfies BuiltInPack<'en'>;
    // @ts-expect-error BuiltInPack: privacySummary must name Bluetooth.
    const noName = { ...EN, privacySummary: 'Privacy: No data collected' } as const satisfies BuiltInPack<'en'>;
    // @ts-expect-error BuiltInPack: the pack's own tag.
    const otherTag = EN satisfies BuiltInPack<'de'>;
    expect([accepted, noLink, otherHost, noName, otherTag]).toHaveLength(5);
  });

  it('(d) BuiltInPack takes the word for Bluetooth that iOS uses in that language, and only there (tsc)', () => {
    const summary = '隐私：蓝牙数据留在你的设备上';
    const chinese = { ...EN, lang: 'zh-Hans', privacySummary: summary, privacyBody: '详情：beacio.com/privacy' } as const satisfies BuiltInPack<'zh-Hans'>;
    const latin = { ...EN, lang: 'zh-Hans' } as const satisfies BuiltInPack<'zh-Hans'>;
    // @ts-expect-error BuiltInPack: the Chinese word in a German pack.
    const german = { ...EN, lang: 'de', privacySummary: summary } as const satisfies BuiltInPack<'de'>;
    expect([chinese, latin, german]).toHaveLength(3);
  });
});
