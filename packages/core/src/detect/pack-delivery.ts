/**
 * Where a bundle's language packs come from. Each build fills this module in its own way
 * (scripts/language-packs.mjs); as written here it is the script-tag bundle browser-auto.global.js,
 * which holds English and German and loads nothing.
 */
import type { LocaleStrings } from './i18n';
import { pack as german } from './i18n/de';

/** The packs inside the bundle, beside English. */
export const BUNDLED_PACKS: ReadonlyArray<LocaleStrings> = [german];

/** The packs that are chunks of their own, by tag. */
export const PACK_LOADERS: Readonly<Record<string, () => Promise<{ pack: LocaleStrings }>>> = {};

/** The language of a bundle built for one language: the site chose it by choosing the file. */
export const BUNDLE_LANG: string | undefined = undefined;
