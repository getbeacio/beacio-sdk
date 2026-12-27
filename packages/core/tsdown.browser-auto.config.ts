import { defineConfig, type UserConfig } from 'tsdown';
import { onlyPack, packTags, withoutComponents } from './scripts/language-packs.mjs';

// REQ-SDK-02 (Part A): the consolidated CLASSIC auto-installing browser bundle.
//
// Unlike tsdown.browser.config.ts (browser.global.js — a non-auto LIBRARY global
// `BeacioCore` that surfaces the SDK classes but neither installs the polyfill
// nor surfaces detect/banner), this entry is the drop-in for a vanilla
// script-tag site: it runs the polyfill on load AND attaches
// window.beacioDetect.{showInstallBanner,initBeacio,…} AND auto-shows the banner
// on DOMContentLoaded.
//
// The detect surface (install banner / initBeacio / presentError) now lives
// INSIDE @beacio/core (src/detect/), so browser-auto.ts imports it with a plain
// intra-package `./detect` specifier and it bundles straight into this single
// self-contained IIFE — no bare module specifiers left to resolve, so no
// external/noExternal juggling and no `@beacio/core` self-alias. The detect
// modules reach only core's minimal platform/events/urls modules (never the full
// BLE wrapper graph), so the classic drop-in stays lean without the former
// `_auto-core.ts` alias trick (deleted in B10-d).
//
// browser-auto.global.js holds English and German and follows the browser's language. Beside it,
// each language pack gets a file of the same shape that holds English and that language and speaks
// it: a site picks the file of its page's language, so no pack is requested at run time.
// None of them holds the words of the React components.
const classicBundle = (name: string, ...delivery: Array<ReturnType<typeof onlyPack>>): UserConfig => ({
  entry: { [name]: 'src/browser-auto.ts' },
  format: ['iife'],
  target: 'es2020',
  platform: 'browser',
  globalName: 'beacioDetect',
  tsconfig: 'tsconfig.build.json',
  plugins: [withoutComponents(), ...delivery],
  outputOptions: { entryFileNames: '[name].global.js', intro: '"use strict";', sourcemapExcludeSources: true },
  clean: false,
  minify: true,
  sourcemap: true,
  treeshake: true,
  dts: false,
  splitting: false,
});

export default defineConfig([
  classicBundle('browser-auto'),
  // No source map: it would be the map of browser-auto.global.js again, once per language.
  ...packTags.map((tag) => ({ ...classicBundle(`browser-auto.${tag}`, onlyPack(tag)), sourcemap: false })),
]);
