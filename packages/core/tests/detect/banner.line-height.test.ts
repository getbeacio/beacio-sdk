/**
 * The system font asks for a line of about 1.5 for the Indic scripts and of 2.5 for Nastaliq (Urdu),
 * more than the line heights the surfaces set, so their lines run into each other there.
 * `line-height: normal` is the font's own line.
 *
 * jsdom has no layout and its getComputedStyle ignores specificity, so the line height is resolved
 * here from the declared CSS. Tests/e2e-popup/sdk-surfaces-layout.spec.ts reads it in a browser.
 *
 * Run: npm test -w packages/core -- detect/banner.line-height
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EN_STRINGS, registerLanguagePack } from '../../src/detect/i18n';
import { cascaded, styleRules } from './__testsupport__/banner-style-cascade';
import { installBannerHooks } from './__testsupport__/banner-fixture';
import { SURFACES, textElements } from './__testsupport__/surfaces';

/** The line height that applies to `el`: its own, else that of the nearest ancestor with one. */
function lineHeight(el: Element | null): string {
  if (el === null) {return 'normal';}
  return cascaded(el, ['line-height'], 'light', styleRules([...document.styleSheets], 'light')) ?? lineHeight(el.parentElement);
}

/** The line height of every text in `root` but the signs of the close buttons. */
const lineHeights = (root: HTMLElement): Array<string> =>
  textElements(root).filter((el) => el.firstChild?.textContent !== '×').map((el) => lineHeight(el));

describe('the line height of a script whose font is tall', () => {
  installBannerHooks();
  beforeEach(() => {
    document.getElementById('beacio-error')?.remove();
    document.body.style.lineHeight = '1.2';
  });
  afterEach(() => {document.body.style.lineHeight = '';});

  describe.each(SURFACES)('%s', (_name, show) => {
    it.each(['bn', 'gu', 'hi', 'kn', 'ml', 'mr', 'or', 'pa', 'ta', 'te', 'ur', 'ur-PK'])('%s: is the font’s own, whatever the page sets', (lang) => {
      registerLanguagePack({ ...EN_STRINGS, lang });
      const heights = lineHeights(show({ lang })!);
      expect(heights.length).toBeGreaterThan(0);
      expect(new Set(heights)).toEqual(new Set(['normal']));
    });

    it.each(['en', 'de', 'th', 'org'])('%s: is not changed', (lang) => {
      registerLanguagePack({ ...EN_STRINGS, lang });
      expect(lineHeights(show({ lang })!)).not.toContain('normal');
    });
  });
});
