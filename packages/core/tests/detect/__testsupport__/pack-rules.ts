/**
 * What every language pack must hold, checked against the English pack without knowing the
 * language: structure, `{placeholder}` slots, names, the privacy link, sentence count, tag and
 * direction. A pack added to src/detect/i18n/ is read by language-packs.test.ts with no edit here,
 * unless iOS writes a name in that language's own letters (LOCAL_NAMES).
 */
import { EN_STRINGS } from '../../../src/detect/i18n';
import type { LocaleStrings } from '../../../src/detect/i18n';

/** The privacy policy's address as the packs write it. */
export const POLICY = 'beacio.com/privacy';

/** Names a translation keeps wherever the English string has them. */
const NAMES = ['beacio', 'Bluetooth', 'Safari', 'App Store'] as const;

/** What iOS writes instead of the Latin name. The Latin name stays allowed. */
const LOCAL_NAMES: Readonly<Record<string, Partial<Record<(typeof NAMES)[number], string>>>> = {
  ar: { Safari: 'سفاري' },
  th: { Bluetooth: 'บลูทูธ' },
  'zh-Hans': { Bluetooth: '蓝牙' },
  'zh-Hant': { Bluetooth: '藍牙' },
  'zh-HK': { Bluetooth: '藍牙' },
};

/** Every string of a pack as [path, text]. */
export function leaves(value: unknown, path = ''): Array<[string, unknown]> {
  if (typeof value !== 'object' || value === null) {return [[path, value]];}
  return Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));
}

const slots = (text: string): string => [...text.matchAll(/\{[^{}]*\}|[{}]/g)].map(([slot]) => slot).sort().join(' ');

const sentences = (text: string, tag: string): number =>
  [...new Intl.Segmenter(tag, { granularity: 'sentence' }).segment(text)].length;

/** The names of `english` that `text` lacks, as part of a word, in any case. */
function lostNames(english: string, text: string, tag: string): Array<string> {
  const has = (inText: string, name: string): boolean => inText.toLowerCase().includes(name.toLowerCase());
  return NAMES.filter((name) => has(english, name) && ![name, LOCAL_NAMES[tag]?.[name] ?? name].some((n) => has(text, n)));
}

/** Everything wrong with `pack` as the pack of file i18n/<tag>.ts, one line per problem. */
export function packProblems(tag: string, pack: LocaleStrings): Array<string> {
  const problems: Array<string> = [];
  if (pack.lang !== tag) {problems.push(`lang: ${pack.lang}, but the file is ${tag}`);}
  if (Intl.getCanonicalLocales(tag)[0] !== tag) {problems.push(`lang: ${tag} is not a canonical BCP 47 tag`);}
  const { direction } = (new Intl.Locale(tag) as Intl.Locale & { getTextInfo(): { direction: string } }).getTextInfo();
  if (pack.dir !== direction) {problems.push(`dir: ${pack.dir}, but ${tag} is written ${direction}`);}

  const english = new Map(leaves(EN_STRINGS));
  const own = new Map(leaves(pack));
  for (const path of english.keys()) {if (!own.has(path)) {problems.push(`${path}: missing`);}}
  for (const [path, text] of own) {
    const source = english.get(path);
    if (typeof source !== 'string') {problems.push(`${path}: not in the English pack`); continue;}
    if (typeof text !== 'string' || text === '' || text !== text.trim()) {
      problems.push(`${path}: empty, or with space around it`);
      continue;
    }
    if (slots(text) !== slots(source)) {problems.push(`${path}: slots [${slots(text)}], English has [${slots(source)}]`);}
    const lost = lostNames(source, text, tag);
    if (lost.length > 0) {problems.push(`${path}: lacks ${lost.join(', ')}`);}
  }
  if (!new RegExp(`(?:^|[^\\p{L}\\p{N}./@-])${POLICY.replaceAll('.', String.raw`\.`)}$`, 'u').test(pack.privacyBody)) {
    problems.push(`privacyBody: does not end with ${POLICY}`);
  }
  for (const key of ['privacySummary', 'privacyBody'] as const) {
    if (sentences(pack[key], tag) > sentences(EN_STRINGS[key], 'en')) {
      problems.push(`${key}: more sentences than the English text`);
    }
  }
  return problems;
}
