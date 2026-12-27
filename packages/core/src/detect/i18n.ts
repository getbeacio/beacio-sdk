/**
 * The words of the install banner, the ready toast and the error card (presentError): one typed
 * pack per language, and the selection of the pack a call speaks. The English pack is here; every
 * other language is a file of its own, i18n/<BCP 47 tag>.ts, and pack-delivery.ts says which of
 * them a bundle holds and which it loads. The words of the @beacio/react components are a second
 * file per language, i18n/<BCP 47 tag>.components.ts, which the script-tag bundles leave out.
 *
 * Selection: an explicit `lang`, else the language the bundle was built for, each through
 * lookUpPack; `navigator.language` decides only when there is neither. English when none of them has
 * a pack. A caller's partial `strings` is then merged over the pack, so an operator can replace one
 * field in any language.
 *
 * Rules for the copy:
 *  - One wording on iPhone, iPad and Mac: it names the destination, Safari's extension settings,
 *    never a control or a route.
 *  - Neutral install-path framing only: no "App Store approved / cleared / reviewed".
 *  - A sentence with something inside it is one string with a `{slot}`: `{operator}`, `{device}`,
 *    `{address}`, `{guide}`, `{title}`, `{summary}`, `{body}`. The code adds no word, space or
 *    punctuation of its own.
 */

// The stable code contract, from the single taxonomy. Type-only, so nothing is
// emitted.
import type { BeacioErrorCode } from '../error-taxonomy';
import { components } from './i18n/en.components';
import type { ComponentStrings } from './i18n/en.components';
import { BUNDLED_PACKS, BUNDLE_LANG, PACK_LOADERS } from './pack-delivery';
import { lookUpPack } from './pack-lookup';

/** Funnel-state lead copy: a title + body shown at the top of the bottom sheet. */
export interface StateCopy {
  title: string;
  body: string;
}

/** A single setup step: the imperative label the user taps + its one-line "why". */
export interface SetupStepCopy {
  label: string;
  why: string;
}

/** A branded error card's headline + body. */
export interface ErrorCopy {
  title: string;
  body: string;
}

/** The error-presenter half of the pack — shared by presentError. */
export interface ErrorStrings {
  /** Headline of a card that names the site: `{operator}` is its name, `{title}` the error's title. */
  heading: string;
  /** Dismiss button label on the error card. */
  dismiss: string;
  /** Retry affordance label (retriable errors only). */
  retry: string;
  /** Per-code branded headline. EVERY BeacioErrorCode is present (parity-guarded). */
  titles: Record<BeacioErrorCode, string>;
  /** Per-code branded body. EVERY BeacioErrorCode is present (parity-guarded). */
  messages: Record<BeacioErrorCode, string>;
  /** Late-document activation needs a reload rather than another site grant. */
  reloadRequired: ErrorCopy;
  /** Fallback copy for an unrecognised error (bare string / unknown DOMException). */
  generic: ErrorCopy;
}

/**
 * Every visible string of @beacio/core/detect, with the language and direction they are written in.
 * Each pack is annotated with this type, so a pack that lacks a string does not compile.
 */
export interface LocaleStrings {
  /** BCP 47 tag of the language, set as `lang` on every surface so that a screen reader and the font choice follow it. */
  lang: string;
  /** Writing direction, set as `dir` on every surface: the page around it can have the other one. */
  dir: 'ltr' | 'rtl';
  /** Primary CTA label on the not-installed sheet + the lightweight bar. */
  buttonText: string;
  /** Sheet soft-dismiss ("Not now") label — short suppression (REQ-PRD-08). */
  dismiss: string;
  /**
   * REQ-PRD-08: the EXPLICIT "Don't show again" opt-out label — the long-suppression
   * control, distinct from the soft "Not now" {@link dismiss} above.
   */
  dontShowAgain: string;
  /** Per-funnel-state lead copy (the 'active' state renders the toast instead). */
  states: {
    'not-installed': StateCopy;
    'installed-inactive': StateCopy;
    denied: StateCopy;
    /**
     * REQ-SDK-17: Private Browsing dead end. iOS Safari disables web extensions in
     * Private Browsing (no per-extension opt-in), so beacio is inert and the app
     * may already be installed — the recovery is to reopen the page in a normal
     * tab, NOT to install anything. A distinct hint (no install CTA, no steps).
     */
    'private-browsing': StateCopy;
    /**
     * The Home Screen web-app dead end. A page opened from a Home Screen
     * icon added with "Open as Web App" ON runs standalone, and Safari extensions
     * NEVER load there — so beacio is inert even when the app IS installed (the
     * standalone UA even drops the `Safari/` token, so the page looks like an
     * unsupported browser). The recovery is Safari itself, NOT another install, so
     * this is a distinct hint: no install CTA, no steps, and the
     * {@link openInSafari} escape hatch below instead.
     */
    'home-screen-web-app': StateCopy;
  };
  /** The ordered first-run step list (install → … → return). */
  steps: Array<SetupStepCopy>;
  /** Visible "Return to {operator}" CTA label. */
  returnCta: string;
  /** Sub-line explaining the link was also copied to the clipboard. */
  clipboardHint: string;
  /** Label of the `x-safari-` CTA on the Home Screen web-app sheet. */
  openInSafari: string;
  /**
   * The copy/paste fallback line; `{address}` is the page's address. The `x-safari-` scheme can
   * silently no-op inside a web app, so the address is always visible (appended when a caller's
   * text has no slot for it) and the sheet never dead-ends.
   */
  openInSafariFallback: string;
  /** "Reload page to re-check" control label. */
  reload: string;
  /** "How does setup work?" <details> summary. */
  howSummary: string;
  /**
   * "How does setup work?" <details> body; `{guide}` is the link whose text is howLink (appended
   * when a caller's text has no slot for it).
   */
  howBody: string;
  /** The link to the setup guide, in the `{guide}` slot of howBody. */
  howLink: string;
  /**
   * Privacy heading ("Privacy: Bluetooth data stays on your device"): the
   * privacy <details> summary, or the `{summary}` of privacyLine on a themed
   * sheet.
   */
  privacySummary: string;
  /**
   * Privacy text under privacySummary. The built-in packs end it with
   * the privacy-policy pointer "beacio.com/privacy" instead of stating what is
   * or is not sent.
   */
  privacyBody: string;
  /** The visible privacy line of a themed sheet: `{summary}` is privacySummary, `{body}` the privacy text. */
  privacyLine: string;
  /** The line under it on a themed sheet: beacio does not belong to the maker of the device. */
  notAffiliated: string;
  /** "Still stuck? Open the setup guide" affordance. */
  stillStuck: string;
  /** Lightweight bar banner heading ("Enable Bluetooth"). */
  barTitle: string;
  /** Lightweight bar banner body text. */
  barText: string;
  /** Accessibility label of the bar's × button. */
  barClose: string;
  /** Once-only success toast text ("beacio is ready — select Connect …"). */
  readyToast: string;
  /** Accessibility label of the toast's × button. */
  toastDismiss: string;
  /** Error-presenter strings (shared with presentError). */
  error: ErrorStrings;
  /** The words of the @beacio/react components. */
  components: ComponentStrings;
}

/** The privacy policy's address (fastlane/metadata/en-US/privacy_url.txt without its scheme). */
type PrivacyPolicyPointer = 'beacio.com/privacy';

/** What iOS writes for Bluetooth in the languages where it does not write "Bluetooth". */
interface LocalBluetoothName {
  th: 'บลูทูธ';
  'zh-Hans': '蓝牙';
  'zh-Hant': '藍牙';
  'zh-HK': '藍牙';
}
type BluetoothName<Lang extends string> = 'Bluetooth' | (Lang extends keyof LocalBluetoothName ? LocalBluetoothName[Lang] : never);

/**
 * What a pack of this package must satisfy beyond LocaleStrings: its own tag, a privacyBody that
 * ends with the policy's address, and a privacySummary that names Bluetooth as iOS does in that
 * language, because the promise is about Bluetooth data only. Checked by the compiler through
 * `satisfies BuiltInPack<'<tag>'>`; tests/detect/privacy-copy.test.ts holds the rejected texts and
 * tests/detect/language-packs.test.ts the rules no type can state. A caller's `strings` and
 * BannerOptions.privacyBody are not checked. Not re-exported from @beacio/core/detect.
 */
export type BuiltInPack<Lang extends string> = LocaleStrings & {
  readonly lang: Lang;
  readonly privacyBody: `${string}${' ' | '：'}${PrivacyPolicyPointer}`;
  readonly privacySummary: `${string}${BluetoothName<Lang>}${string}`;
};

/** The English pack: the default, and the source every other pack is translated from. */
export const EN_STRINGS: LocaleStrings = {
  lang: 'en',
  dir: 'ltr',
  buttonText: 'Start Setup',
  dismiss: 'Not now',
  dontShowAgain: "Don't show again",
  states: {
    'not-installed': {
      title: 'Set Up Bluetooth in Safari',
      body: 'Follow the steps below to enable Bluetooth and return to {operator}.',
    },
    'installed-inactive': {
      title: 'Enable beacio in Safari',
      body: "beacio is installed but its Safari extension is off. Turn on beacio in Safari's extension settings, then return here.",
    },
    denied: {
      title: 'Allow beacio on this site',
      body: "beacio is enabled but not yet allowed here. Allow it on every website in Safari's extension settings.",
    },
    'private-browsing': {
      title: 'Private Browsing blocks extensions',
      body: 'Private Browsing disables Safari extensions, so beacio cannot run here — even if it is installed. Open this page in a normal tab to connect your device.',
    },
    'home-screen-web-app': {
      title: 'Open this page in Safari',
      body: 'This page is running as a Home Screen web app, where Safari extensions are unavailable — so beacio cannot run here even if it is installed. Open it in Safari, or re-add it to your Home Screen with “Open as Web App” turned off.',
    },
  },
  steps: [
    { label: 'Install beacio', why: 'A free companion app from the App Store. You set it up once.' },
    { label: 'Open the app once', why: 'This adds the beacio extension to Safari.' },
    {
      label: 'Enable in Safari Settings',
      why: "Turn on beacio in Safari's extension settings.",
    },
    {
      label: 'Allow website access',
      why: "In Safari's extension settings, allow beacio on every website.",
    },
    {
      label: 'Allow Bluetooth on first scan',
      why: "If you're asked to let beacio use Bluetooth, choose Allow — you're asked only once.",
    },
    { label: 'Return and reload', why: 'Come back to this page, reload, and select Connect.' },
  ],
  returnCta: 'Return to {operator}',
  clipboardHint: 'Link also copied — paste it into Safari if this link does not reopen {operator}.',
  openInSafari: 'Open in Safari',
  openInSafariFallback: 'If nothing happens, copy this address into Safari: {address}',
  reload: 'Reload page to re-check',
  howSummary: 'How does setup work?',
  howBody: "beacio uses a companion app, which you set up once, to enable its Safari extension. Once beacio is enabled in Safari's extension settings and allowed on every website, Bluetooth works in Safari. {guide}.",
  howLink: 'See the full setup guide',
  privacySummary: 'Privacy: Bluetooth data stays on your device',
  privacyBody: 'beacio processes all Bluetooth data locally on your device. Details: beacio.com/privacy',
  privacyLine: '{summary} — {body}',
  notAffiliated: 'beacio is an independent Safari extension and is not affiliated with the device maker.',
  stillStuck: 'Still stuck? Open the setup guide',
  barTitle: 'Enable Bluetooth',
  barText: 'Install beacio, open the app, enable the Safari extension, then return here.',
  barClose: 'Close',
  readyToast: 'beacio is ready — select Connect to connect your device to {operator}.',
  toastDismiss: 'Dismiss',
  error: {
    heading: '{operator} — {title}',
    dismiss: 'Dismiss',
    retry: 'Try again',
    titles: {
      INVALID_PARAMETER: 'Something went wrong',
      BLUETOOTH_UNAVAILABLE: 'Bluetooth is unavailable',
      EXTENSION_NOT_INSTALLED: 'Finish Bluetooth setup',
      EXTENSION_NOT_ENABLED: 'Allow beacio on this site',
      PERMISSION_DENIED: 'Allow Bluetooth to continue',
      CONSENT_REQUIRED: 'Action needs confirmation',
      DEVICE_NOT_FOUND: 'No device found',
      DEVICE_DISCONNECTED: 'Device disconnected',
      CONNECTION_TIMEOUT: 'Connection timed out',
      SERVICE_NOT_FOUND: 'Device feature unavailable',
      CHARACTERISTIC_NOT_FOUND: 'Device feature unavailable',
      CHARACTERISTIC_NOT_READABLE: 'Cannot read from device',
      CHARACTERISTIC_NOT_WRITABLE: 'Cannot send to device',
      CHARACTERISTIC_NOT_NOTIFIABLE: 'Live updates unavailable',
      GATT_OPERATION_FAILED: 'Connection interrupted',
      SCAN_ALREADY_IN_PROGRESS: 'Already searching',
      CONNECTION_LIMIT_REACHED: 'Too many devices connected',
      USER_CANCELLED: 'Connection cancelled',
      TIMEOUT: 'Operation timed out',
      WRITE_INCOMPLETE: 'Send incomplete',
    },
    messages: {
      INVALID_PARAMETER: 'The request could not be completed. Please reload the page and try again.',
      BLUETOOTH_UNAVAILABLE: 'Turn Bluetooth on, then try again.',
      EXTENSION_NOT_INSTALLED: 'Bluetooth is not enabled for this site yet. Finish setup, then try connecting again.',
      EXTENSION_NOT_ENABLED: "beacio is not allowed on this site yet. Allow it on every website in Safari's extension settings.",
      PERMISSION_DENIED: 'Bluetooth access was not granted. Select Connect yourself (Bluetooth starts only from your own action on the page), then allow access when asked.',
      CONSENT_REQUIRED: 'Check the connected device and confirm the intended action before sending it.',
      DEVICE_NOT_FOUND: 'No matching device was found. Switch your device on, keep it close, then try again.',
      DEVICE_DISCONNECTED: 'The connection to your device was lost. Reconnect to continue.',
      CONNECTION_TIMEOUT: 'Your device did not respond in time. Keep it close and powered on, then try again.',
      SERVICE_NOT_FOUND: 'A required feature was not found on this device. Check that it is the right device and try again.',
      CHARACTERISTIC_NOT_FOUND: 'A required feature was not found on this device. Check that it is the right device and try again.',
      CHARACTERISTIC_NOT_READABLE: 'This value cannot be read from your device. No action is needed for this control.',
      CHARACTERISTIC_NOT_WRITABLE: 'This value cannot be sent to your device. No action is needed for this control.',
      CHARACTERISTIC_NOT_NOTIFIABLE: 'This value does not support live updates on your device.',
      GATT_OPERATION_FAILED: 'Something interrupted the connection. Switch your device off and on, then try again.',
      SCAN_ALREADY_IN_PROGRESS: 'A device search is already running. Wait a moment, then try again.',
      CONNECTION_LIMIT_REACHED: 'Disconnect another device before connecting a new one.',
      USER_CANCELLED: 'No device was selected. Select Connect to try again whenever you are ready.',
      TIMEOUT: 'That took too long. Check your device is close and powered on, then try again.',
      WRITE_INCOMPLETE: 'The device may have received some data. Check its state before sending anything else.',
    },
    reloadRequired: {
      title: 'Reload this page',
      body: 'Reload this page and try again.',
    },
    generic: {
      title: 'Something went wrong',
      body: 'Something interrupted the connection. Please try again.',
    },
  },
  components,
} satisfies BuiltInPack<'en'>;

/** The packs this page can speak now, by tag. */
const PACKS: Record<string, LocaleStrings> = {};

/**
 * Adds a language to the ones showInstallBanner, presentError and resolveStrings can speak at once.
 * The npm package holds English and German; every other language is a file of its own, which
 * initBeacio loads when it needs it and these functions cannot wait for.
 *
 *   import { pack } from '@beacio/core/detect/i18n/<tag>';
 *   registerLanguagePack(pack);
 */
export function registerLanguagePack(pack: LocaleStrings): void {
  PACKS[pack.lang] = pack;
}

[EN_STRINGS, ...BUNDLED_PACKS].forEach(registerLanguagePack);

/** The runtime UI language, or undefined when navigator is unavailable (SSR). */
function navigatorLanguage(): string | undefined {
  if (typeof navigator === 'undefined') {return undefined;}
  return navigator.language;
}

/**
 * Deep-merge a caller-supplied partial pack OVER a base pack, producing a new
 * pack (the bases are never mutated). Only plain objects are recursed; arrays
 * and scalars are replaced wholesale by the override when present. This is the
 * narrow merge the seam needs (no array element-wise merge), kept dependency-free.
 */
function deepMerge<T>(base: T, override: DeepPartial<T> | undefined): T {
  if (override === undefined || override === null) {return base;}
  if (Array.isArray(base) || typeof base !== 'object' || base === null) {
    // Scalar / array leaf: an override of the right kind replaces it.
    return override as T;
  }
  const out: { [key: string]: string | number | boolean | object | null } = { ...(base as { [key: string]: string | number | boolean | object | null }) };
  for (const key of Object.keys(override)) {
    const o = (override as { [key: string]: string | number | boolean | object | null })[key];
    if (o === undefined) {continue;}
    out[key] = deepMerge((base as { [key: string]: string | number | boolean | object | null })[key], o as never);
  }
  return out as T;
}

/** A recursively-optional view of a type, for partial `strings` overrides. */
export type DeepPartial<T> = T extends Array<infer U>
  ? Array<U>
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/** Options shared by the banner + error presenter for selecting localized copy. */
export interface ResolveStringsOptions {
  /** Explicit BCP 47 language tag. The browser's language is not looked at, also when `lang` has no pack. */
  lang?: string;
  /** Partial overrides deep-merged over the selected pack (any field, any depth). */
  strings?: DeepPartial<LocaleStrings>;
}

/** The tag of the pack to speak, of those `available` (the selection in this file's header). */
function selectPack(lang: string | undefined, available: ReadonlyArray<string>): string {
  return lookUpPack([lang, BUNDLE_LANG ?? (lang ? undefined : navigatorLanguage())], available);
}

/**
 * The strings to speak now: the selected pack of those registered, with `strings` merged over it.
 * Never throws and never changes a pack. Without `strings` it is the pack object itself.
 */
export function resolveStrings(options: ResolveStringsOptions = {}): LocaleStrings {
  const pack = PACKS[selectPack(options.lang, Object.keys(PACKS))];
  return options.strings ? deepMerge(pack, options.strings) : pack;
}

/**
 * Loads and registers the pack `lang` (else the browser's language) selects when it is a file of its
 * own, so that the synchronous functions can speak it. Never rejects: a file that does not load
 * leaves the packs already here.
 */
export async function loadLanguagePack(lang?: string): Promise<void> {
  const tag = selectPack(lang, Object.keys({ ...PACKS, ...PACK_LOADERS }));
  if (tag in PACKS) {return;}
  try {
    registerLanguagePack((await PACK_LOADERS[tag]()).pack);
  } catch {
    /* The banner speaks English. */
  }
}
