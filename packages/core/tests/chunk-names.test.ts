// @vitest-environment node
/**
 * The file name of a chunk in the npm build follows the chunk's content.
 *
 * A page can load dist/auto.mjs from a CDN or from its own folder, with no bundler, and auto.mjs
 * imports its chunks by name. A changed chunk therefore needs a new name: under the old one, a cache
 * can pair the old chunk with the new entry, and auto.mjs keeps its digest in dist/integrity.json.
 *
 * tsdown 0.23.9 changed its default to names that follow the module paths, so tsdown.config.ts sets
 * `hash` itself. The first test builds a few small modules with that config, twice, each time in a
 * folder of its own; between the builds one shared module changes. The builds run in a child process,
 * because rolldown refuses the config's plugin object from the VM context core's tests run in.
 *
 * A language pack is loaded on demand and has a public entry, @beacio/core/detect/i18n/<tag>, whose
 * name is fixed. The other tests build a copy of the package with one language more, twice; between
 * the builds one sentence of that language changes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CORE = path.resolve(__dirname, '..');
const CONFIG = path.join(CORE, 'tsdown.config.ts');
const TSDOWN = createRequire(CONFIG).resolve('tsdown/run');

const folders: Array<string> = [];
afterAll(() => {
  for (const folder of folders) {rmSync(folder, { recursive: true, force: true });}
});

const newFolder = (): string => {
  const folder = mkdtempSync(path.join(tmpdir(), 'chunk-names-'));
  folders.push(folder);
  return folder;
};

/** The .js and .mjs files of a build in which the shared module `changed` returns `value`. */
function build(value: number): Array<string> {
  const cwd = newFolder();
  const files: Record<string, string> = {
    'changed.ts': `export const changed = (): number => ${value};\n`,
    'same.ts': 'export const same = (): number => 0;\n',
    'one.ts': "export { changed } from './changed';\nexport { same } from './same';\n",
    'two.ts': "export { changed } from './changed';\n",
    'three.ts': "export { same } from './same';\n",
    'tsdown.config.mjs': `import config from ${JSON.stringify(pathToFileURL(CONFIG).href)};\n` +
      "export default { ...config, entry: ['one.ts', 'two.ts', 'three.ts'], dts: false, tsconfig: false };\n",
  };
  for (const [name, text] of Object.entries(files)) {writeFileSync(path.join(cwd, name), text);}
  execFileSync(process.execPath, [TSDOWN], { cwd, stdio: 'pipe' });
  return readdirSync(path.join(cwd, 'dist')).filter((file) => /\.m?js$/.test(file)).sort();
}

it('a chunk gets a new name when its code changes, and only then', () => {
  const before = build(1);
  const after = build(2);
  const chunks = (name: string, files: Array<string>) => files.filter((file) => file.startsWith(`${name}-`));
  // One chunk for each format, .js and .mjs.
  expect(chunks('same', before)).toHaveLength(2);
  expect(chunks('same', after)).toEqual(chunks('same', before));
  expect(chunks('changed', after)).toHaveLength(2);
  expect(chunks('changed', after).filter((file) => before.includes(file))).toEqual([]);
});

/** What a chunk has in its name and an entry has not. */
const HASH = /-[0-9a-f]{8}\./;

/** A private-use tag, so no language of the package ever has it. */
const TAG = 'qaa';

/** The code files of the npm build of core with the pack `qaa`, whose one sentence is `sentence`: name to code. */
function buildWithPack(sentence: string): Map<string, string> {
  const packages = newFolder();
  const cwd = path.join(packages, 'core');
  for (const name of ['src', 'scripts', 'tsdown.config.ts', 'tsconfig.build.json', 'tsconfig.json', 'package.json']) {
    cpSync(path.join(CORE, name), path.join(cwd, name), { recursive: true });
  }
  cpSync(path.join(CORE, '..', 'tsconfig.base.json'), path.join(packages, 'tsconfig.base.json'));
  symlinkSync(path.resolve(TSDOWN.slice(0, TSDOWN.lastIndexOf('node_modules')), 'node_modules'), path.join(packages, 'node_modules'));
  const files: Record<string, string> = {
    [`src/detect/i18n/${TAG}.components.ts`]: 'export const components = {};\n',
    [`src/detect/i18n/${TAG}.ts`]: `import { components } from './${TAG}.components';\n` +
      `export const pack = { lang: '${TAG}', buttonText: ${JSON.stringify(sentence)}, components };\n`,
  };
  for (const [name, text] of Object.entries(files)) {writeFileSync(path.join(cwd, name), text);}
  execFileSync(process.execPath, [TSDOWN, '--no-dts'], { cwd, stdio: 'pipe' });
  const dist = path.join(cwd, 'dist');
  const names = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((file) => /\.m?js$/.test(file));
  return new Map(names.map((name) => [name, readFileSync(path.join(dist, name), 'utf8')]));
}

describe('a language pack that is loaded on demand', () => {
  let before: Map<string, string>;
  let after: Map<string, string>;
  beforeAll(() => {
    before = buildWithPack('The first sentence');
    after = buildWithPack('The second sentence');
  });

  const holding = (files: Map<string, string>, text: string): Array<string> =>
    [...files].filter(([, code]) => code.includes(text)).map(([name]) => name);

  it('stands in a chunk of its own in each format, and its public entry only points to the chunk', () => {
    const chunks = holding(before, 'The first sentence');
    expect(chunks.map((name) => name.replace(HASH, '-<hash>.')).sort()).toEqual([`${TAG}-<hash>.js`, `${TAG}-<hash>.mjs`]);
    for (const chunk of chunks) {
      expect(before.get(path.join('detect', 'i18n', TAG + path.extname(chunk)))).toContain(`../../${chunk}`);
    }
  });

  it('is loaded by the name of the chunk, not by that of the public entry', () => {
    const [chunk] = holding(before, 'The first sentence').filter((name) => name.endsWith('.mjs'));
    expect(holding(before, `import("./${chunk}")`)).toHaveLength(1);
    expect(holding(before, `detect/i18n/${TAG}`)).toEqual([]);
  });

  it('gives a new name to every file it changes, up to the entries, whose bytes change with it', () => {
    const changed = [...after].filter(([name, code]) => before.has(name) && before.get(name) !== code).map(([name]) => name);
    expect(changed.filter((name) => HASH.test(name))).toEqual([]);
    expect(changed).toEqual(expect.arrayContaining(['auto.mjs', 'auto.js', path.join('detect', 'index.mjs')]));
  });
});
