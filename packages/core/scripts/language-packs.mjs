// The language packs of @beacio/core/detect: each file src/detect/i18n/<BCP 47 tag>.ts is one
// language beside English. The tsdown configs, generate-integrity.mjs, the bundle size check and
// the tests all take the list from here, so a new language needs no edit elsewhere.
//
// A language is two files: <tag>.ts holds the banner, the toast and the error card, <tag>.components.ts
// the @beacio/react components, which no script-tag bundle has. Tamil and Malayalam have three bytes a
// letter: at the length of Apple's translations their first file is about 17,000 to 18,000 bytes and
// the second 5,000, so one file would exceed the repository's limit of 20,000 bytes.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const DETECT = path.resolve(import.meta.dirname, '..', 'src', 'detect');

/** The tags that have a pack, sorted. */
export const packTags = readdirSync(path.join(DETECT, 'i18n'))
  .flatMap((file) => /^([A-Za-z0-9-]+)\.ts$/.exec(file)?.[1] ?? [])
  .sort();

/** The tags whose pack the npm build loads on demand: all but the one it holds. */
export const lazyTags = packTags.filter((tag) => tag !== 'de');

/** The script-tag bundle that speaks `tag`, as a file name in dist/. */
export const languageBundle = (tag) => `browser-auto.${tag}.global.js`;

/** A tsdown plugin that gives a build its own src/detect/pack-delivery.ts. */
const delivery = (source) => ({
  name: 'language-pack-delivery',
  load: (id) => (id === path.join(DETECT, 'pack-delivery.ts') ? source : undefined),
});

/** Marks the module id that stands for a pack itself, where the file's own id is the public entry. */
const CHUNK = '?chunk';

/**
 * The npm build: it holds German, and every other pack is a chunk of its own, loaded on demand. The
 * name of an entry is fixed and that of a chunk follows its content, so the public entry of such a
 * pack, detect/i18n/<tag>, only points to the chunk.
 */
export const lazyPacks = (tags = lazyTags) => {
  const { name, load } = delivery(`
    import { pack as german } from './i18n/de';
    export const BUNDLED_PACKS = [german];
    export const PACK_LOADERS = { ${tags.map((tag) => `'${tag}': () => import('./i18n/${tag}${CHUNK}')`).join(', ')} };
    export const BUNDLE_LANG = undefined;`);
  const entries = new Map(tags.map((tag) => [path.join(DETECT, 'i18n', `${tag}.ts`), `export { pack } from './${tag}${CHUNK}';`]));
  return {
    name,
    load: (id) => (id.endsWith(CHUNK) ? { code: readFileSync(id.slice(0, -CHUNK.length), 'utf8'), moduleType: 'ts' } : load(id)),
    transform: (_code, id) => entries.get(id),
  };
};

/** A script-tag bundle that holds the pack of `tag` and speaks it. */
export const onlyPack = (tag) =>
  delivery(`
    import { pack } from './i18n/${tag}';
    export const BUNDLED_PACKS = [pack];
    export const PACK_LOADERS = {};
    export const BUNDLE_LANG = '${tag}';`);

/** Leaves the words of the React components out of a script-tag bundle. */
export const withoutComponents = () => ({
  name: 'language-pack-without-components',
  load: (id) => (id.endsWith('.components.ts') ? 'export const components = undefined;' : undefined),
});
