# Changelog

All notable changes to `@beacio/core` will be documented in this file.

## 2.2.6

- **Languages.** The install banner, the ready toast, the `presentError` cards and the `@beacio/react` components
  take a pack per language, `@beacio/core/detect/i18n/<tag>`. English and German are part of `@beacio/core/detect`.
  `initBeacio()` and `@beacio/core/auto` load every other pack, for `lang` or the browser's language, as a chunk of
  your build. The name of that chunk follows its content, so a page that loads `dist/` without a bundler never gets an
  old pack from a cache.
- `showInstallBanner()`, `presentError()` and `resolveStrings()` are synchronous. In a language other than English and
  German they speak English until its pack is there: `await loadLanguagePack('fr')`, or `registerLanguagePack(pack)`
  with a pack you import yourself.
- **Changed:** with `lang`, the browser's language no longer counts: a `lang` without a pack gives English.
- English texts: the ready toast says connect, not pair; the setup steps say that you set the companion app up once.
- `zh-Hant-HK` and `zh-Hant-MO` select `zh-HK`, as `zh-HK` and `zh-MO` do.
- `describeError(error, strings)` gives the title and body `presentError()` shows, for a message you draw yourself.
  `fillSlots()` and `isolateName()` put a name into a sentence of `resolveStrings()`, and `scriptLineHeight()` is the
  line height that sentence needs where the font is tall: in Urdu and in the Indic scripts.
- Each surface sets `lang` and `dir`, and a page's `text-align:center` no longer centres it. If your `strings` are in
  another language, set both in them.
- `LocaleStrings` gains `lang`, `dir`, `barClose`, `toastDismiss`, `notAffiliated`, `privacyLine`, `error.heading` and
  `components`, the words of the `@beacio/react` components. `openInSafariFallback` has a slot `{address}`, `howBody` a
  slot `{guide}`; older copy still works.
- `dist/browser-auto.<tag>.global.js` is the script-tag bundle for one language, listed in `dist/integrity.json`.
  `dist/browser-auto.global.js` keeps English and German.
- Fixed: three texts of the German banner were English, and the toast showed `{device}` in your own `readyToast` as
  written.
- Fixed: the top of the sheet stays on the screen in landscape and while Safari shows its bars. It is 460 points wide at
  most, also on a page that sets `box-sizing: border-box` for everything.
- On a narrow screen the button of the bar (`mode: 'banner'`) stands below its text where it would leave the text less
  than 140 points. The close button stays beside the text and on the screen, and the icon keeps its size.
- Fixed: the retry button of the `presentError()` card has space around its label, in every language.
- Fixed: in the sheet of a Home Screen web app, the address to copy stands on one line when it fits, and no word of the
  sentence before it is torn.
- Titles and centred texts have lines of about the same length, and a message avoids a last line of one word, where the
  browser supports `text-wrap: balance` and `text-wrap: pretty`. Korean lines break at spaces, and no Japanese line
  starts with the long vowel mark.
- Fixed: the second line of a fold-out heading in the sheet starts below the first, not below the triangle.
- With the beacio app 2.2.6, the app itself keeps a page's device connected from iOS 27 on, also while the iPhone is
  locked or another app is in front.
- Released in lockstep with the beacio app 2.2.6. Every published `@beacio/*` package moves together.

## 2.2.5

- No API change. Only comments change in the source. `dist/auto.mjs` and `dist/browser-auto.global.js` come from a
  newer bundler and have new hashes. Refresh integrity hashes from `dist/integrity.json`.
- With the beacio app 2.2.5, `beacio:overflow` can also mark a gap after a long lock. That event has no counts. Read
  a missing `lostCount` as a gap of unknown size.
- Released in lockstep with the beacio app 2.2.5. Every published `@beacio/*` package moves together.

## 2.2.4

- `@beacio/core/devices` adds an optional `createWriteSession` for documented SwitchBot commands.
  The device catalog describes each operation's effect. Plug Mini power changes require fresh
  approval for every write. Missing approval produces a non-retriable `CONSENT_REQUIRED` error.
- Partial writes no longer carry a generic retry hint. Check device state before any new action.
- CDN and install URLs move to `@beacio/core@2.2.4` (see `onboarding-manifest.json`), in lockstep
  with App Store 2.2.4; every published `@beacio/*` package moves together.
- New type-only exports for a site's background rule include `BackgroundRuleInit`, `BackgroundRuleSendInit`,
  `BackgroundRuleSetupInit`, `BackgroundRuleStatus`, `BackgroundRuleStopInit` and `BackgroundRuleWhenInit`
  (`src/background-rule.ts`, `src/background-sync-types.ts`).
- A rule's optional `setup` lists 1 to 8 writes. The beacio app sends them in order each time
  it starts listening on a connection. The writes must be safe to repeat.
- Added `@beacio/core/devices` for optional BLE profile facts, local matching and packet examples.
  The package description now includes the Safari web app use case.
- Fixed types for `Navigator.beacio`, `Window.beacioIOS`, characteristic IDs and peripheral events.
  `BeacioPeripheralWriteRequest.value` is a required `DataView | null` matching the browser.
  Update callers that relied on an optional value, array or buffer. Check `decodeError` before using it.
  Await `stopAdvertising()` explicitly. `destroy()` releases listeners.
- Refresh integrity hashes from `dist/integrity.json`. The source fingerprint and the
  `dist/auto.mjs` and `dist/browser-auto.global.js` hashes changed.
- No 2.2.3 was published to npm: this package goes from 2.2.2 to 2.2.4.

## 2.2.3

- CDN and install URLs move to `@beacio/core@2.2.3` (see `onboarding-manifest.json`), in lockstep
  with App Store 2.2.3; every published `@beacio/*` package moves together.
- No source change to this package since 2.2.2: `dist/auto.mjs` and `dist/browser-auto.global.js`
  are byte-identical, so their SRI digests in `dist/integrity.json` are unchanged.

Release 2.2.2: [CHANGELOG-2.2.2.md](CHANGELOG-2.2.2.md). 2.2.0 and earlier: [CHANGELOG-2.2.0-and-earlier.md](CHANGELOG-2.2.0-and-earlier.md).
