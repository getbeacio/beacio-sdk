/**
 * The BCP 47 lookup that picks a language pack: the tag itself, the pack its script or region
 * maps to, its language, English. Pure, so this file gives it all 55 tags at once although the
 * SDK holds fewer packs.
 *
 * Run: npm test -w packages/core -- detect/pack-lookup
 */
import { describe, expect, it } from 'vitest';
import { lookUpPack } from '../../src/detect/pack-lookup';

/** English and the 54 languages beacio is translated into. */
const ALL = (
  'en ar bg bn ca cs da de el en-AU en-GB en-IN es es-419 es-US fi fr fr-CA gu he hi hr hu id it ja kk kn ko ' +
  'lt ml mr ms nb nl or pa pl pt-BR pt-PT ro ru sk sl sv ta te th tr uk ur vi zh-Hans zh-Hant zh-HK'
).split(' ');

const inAll = (tag: string | undefined): string => lookUpPack([tag], ALL);

describe('lookUpPack', () => {
  it('knows 55 packs, and each tag selects its own', () => {
    expect(ALL).toHaveLength(55);
    expect(ALL.map(inAll)).toEqual(ALL);
  });

  it.each([
    ['zh-Hant', 'zh-TW zh-Hant-TW'],
    ['zh-HK', 'zh-HK zh-MO zh-Hant-HK zh-Hant-MO zh-Hant-HK-u-ca-roc'],
    ['zh-Hans', 'zh zh-CN zh-SG zh-Hans-CN zh-Hans-HK zh-MY'],
    [
      'es-419',
      'es-AR es-BO es-BR es-BZ es-CL es-CO es-CR es-CU es-DO es-EC es-GT es-HN es-MX es-NI es-PA es-PE es-PR es-PY es-SV es-UY es-VE',
    ],
    ['es', 'es-ES es-PH es-GQ es-IC'],
    ['pt-BR', 'pt pt-BR'],
    ['pt-PT', 'pt-AO pt-MZ'],
    ['nb', 'no nn no-NO nn-NO nb-NO'],
    ['he', 'iw iw-IL he-IL'],
    ['id', 'in in-ID id-ID'],
    ['de', 'de-DE de-AT de-CH de-DE-1996 de-u-co-phonebk'],
    ['fr', 'fr-FR fr-CH fr-BE'],
    ['en', 'en-US en-NZ en-PL'],
    ['en-GB', 'en-GB-oxendict'],
  ])('selects %s for %s', (pack, tags) => {
    expect(tags.split(' ').map((tag) => [tag, inAll(tag)])).toEqual(tags.split(' ').map((tag) => [tag, pack]));
  });

  it('ignores case and surrounding space', () => {
    expect(['ZH-tw', 'PT-pt', ' de-DE ', 'EN', 'zh-hant'].map(inAll)).toEqual(['zh-Hant', 'pt-PT', 'de', 'en', 'zh-Hant']);
  });

  it('selects English for a language without a pack and for a value that is no tag', () => {
    const odd = ['zz', 'zz-DE', '', '-', 'de_DE', 'deu', 'constructor', undefined, null, 7] as Array<string | undefined>;
    expect(odd.map((tag) => [tag, inAll(tag)])).toEqual(odd.map((tag) => [tag, 'en']));
  });

  it('a pack of the exact tag wins over the mapping', () => {
    expect(lookUpPack(['es-MX'], ['en', 'es', 'es-419', 'es-MX'])).toBe('es-MX');
    expect(lookUpPack(['nn'], ['en', 'nb', 'nn'])).toBe('nn');
  });

  it('a mapping to a pack that is not there goes on to the language, then to English', () => {
    expect(lookUpPack(['es-MX'], ['en', 'es'])).toBe('es');
    expect(lookUpPack(['zh-TW'], ['en', 'de'])).toBe('en');
    expect(lookUpPack(['zh-Hant-HK'], ['en', 'zh-Hant'])).toBe('zh-Hant');
  });

  it('the first requested tag that has a pack wins', () => {
    expect(lookUpPack(['fr', 'de-DE'], ALL)).toBe('fr');
    expect(lookUpPack(['en', 'de-DE'], ALL)).toBe('en');
    expect(lookUpPack([undefined, 'de-DE'], ALL)).toBe('de');
    expect(lookUpPack(['zz', 'de-DE'], ALL)).toBe('de');
  });
});
