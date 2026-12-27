import { showInstallBanner } from '../../../src/detect/banner';
import type { BannerOptions } from '../../../src/detect/banner';
import { presentError } from '../../../src/detect/error-presenter';

export const OPERATOR = 'ACME AUDIO';
export const THEME: BannerOptions = { accentColor: '#c8102e', deviceName: 'ACME SPEAKER' };

/** Each surface, drawn with its root returned. */
export const SURFACES: ReadonlyArray<readonly [string, (options: BannerOptions) => HTMLElement | null]> = [
  ['sheet', (options) => showInstallBanner({ operatorName: OPERATOR, ...options })],
  ['themed sheet', (options) => showInstallBanner({ operatorName: OPERATOR, ...THEME, ...options })],
  ['web-app sheet', (options) => showInstallBanner({ operatorName: OPERATOR, state: 'home-screen-web-app', ...options })],
  ['bar', (options) => showInstallBanner({ operatorName: OPERATOR, mode: 'banner', ...options })],
  ['toast', (options) => showInstallBanner({ operatorName: OPERATOR, state: 'active', ...options })],
  ['error card', ({ lang }) => presentError({ code: 'TIMEOUT' }, { operatorName: OPERATOR, lang })],
];

/** The elements of `root` that hold a text of their own. */
export const textElements = (root: HTMLElement): Array<Element> =>
  [...root.querySelectorAll('*')].filter(
    (el) => !el.matches('style') && [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
  );
