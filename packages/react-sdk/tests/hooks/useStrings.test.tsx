/**
 * The language of a component: which pack it speaks, when a pack that is a file of its own arrives,
 * and that a server and the browser draw the same first words. pack-delivery.ts of @beacio/core is
 * the module each build fills in its own way; here it holds German and loads test packs, as the npm
 * build loads every language but German. A registered pack stays, so each test has a tag of its own.
 *
 * Run: npm test -w packages/react-sdk -- tests/hooks/useStrings
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import type { LocaleStrings } from '@beacio/core/detect';
import { useStrings } from '../../src/hooks/useStrings';
import { settle } from '../helpers/settle';

const delivery = vi.hoisted(() => ({ load: vi.fn<() => Promise<{ pack: LocaleStrings }>>() }));
vi.mock('../../../core/src/detect/pack-delivery', async () => ({
  BUNDLED_PACKS: [(await import('../../../core/src/detect/i18n/de')).pack],
  PACK_LOADERS: { ar: delivery.load, he: delivery.load, ur: delivery.load, ps: delivery.load },
  BUNDLE_LANG: undefined,
}));

const setLanguage = (value: string): void => {
  Object.defineProperty(navigator, 'language', { configurable: true, get: () => value });
};
/** The marked pack as `tag`, which arrives when the test says so. */
async function pendingPack(tag: string): Promise<() => Promise<void>> {
  const { MARKED } = await import('../components/__testsupport__/marked-pack');
  let arrive!: (module: { pack: LocaleStrings }) => void;
  const file = new Promise<{ pack: LocaleStrings }>((resolve) => {arrive = resolve;});
  delivery.load.mockReturnValue(file);
  return async () => {
    arrive({ pack: { ...MARKED, lang: tag } });
    await settle();
  };
}

function Probe(props: Parameters<typeof useStrings>[0]) {
  const t = useStrings(props);
  return <p lang={t.lang}>{t.components.scanner.start}</p>;
}
const said = (root: ParentNode): Array<string | null | undefined> => {
  const p = root.querySelector('p');
  return [p?.lang, p?.textContent];
};
const ENGLISH = ['en', 'Start Scan'];
const GERMAN = ['de', 'Suche starten'];
const marked = (tag: string): Array<string> => [tag, '[components.scanner.start]'];

describe('useStrings', () => {
  beforeEach(() => {delivery.load.mockReset();});
  afterEach(() => {Reflect.deleteProperty(navigator, 'language');});

  it.each([
    ['English for an English browser', 'en-US', {}, ENGLISH],
    ['the browser’s language', 'de-AT', {}, GERMAN],
    ['`lang` before the browser’s language', 'de-DE', { lang: 'en' }, ENGLISH],
    ['English for a `lang` without a pack', 'de-DE', { lang: 'zz' }, ENGLISH],
    ['`strings` over the pack', 'en-US', { lang: 'de', strings: { components: { scanner: { start: 'Los' } } } }, ['de', 'Los']],
  ])('speaks %s, with nothing to load', async (_name, browser, props, expected) => {
    setLanguage(browser);
    const { container } = render(<Probe {...props} />);
    expect(said(container)).toEqual(expected);
    await settle();
    expect(said(container)).toEqual(expected);
    expect(delivery.load).not.toHaveBeenCalled();
  });

  it('speaks English until its pack has arrived, in every component that waits for it and in a German browser', async () => {
    setLanguage('de-DE');
    const arrive = await pendingPack('ar');
    const { container } = render(<><Probe lang="ar-EG" /><div><Probe lang="ar" strings={{ lang: 'fa' }} /></div></>);
    expect(said(container)).toEqual(ENGLISH);
    await arrive();
    expect(said(container)).toEqual(marked('ar'));
    expect(said(container.querySelector('div')!)).toEqual(marked('fa'));
  });

  it('a pack that arrives after `lang` has changed is not spoken, and is there for the next component', async () => {
    const arrive = await pendingPack('he');
    const { container, rerender } = render(<Probe lang="he" />);
    rerender(<Probe lang="de" />);
    render(<Probe lang="he" />).unmount();
    await arrive();
    expect(said(container)).toEqual(GERMAN);
    expect(said(render(<Probe lang="he" />).container)).toEqual(marked('he'));
  });

  it('a pack that does not load leaves English', async () => {
    delivery.load.mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'));
    const { container } = render(<Probe lang="ur" />);
    await settle();
    expect(delivery.load).toHaveBeenCalledTimes(1);
    expect(said(container)).toEqual(ENGLISH);
  });

  /** The Probe drawn by an English server and taken over by a German browser, without a mismatch. */
  async function hydrated(props: Parameters<typeof useStrings>[0]): Promise<HTMLElement> {
    const container = document.createElement('div');
    setLanguage('en-US');
    container.innerHTML = renderToString(<Probe {...props} />);
    expect(said(container)).toEqual(ENGLISH);
    setLanguage('de-DE');
    const onRecoverableError = vi.fn();
    await act(async () => {hydrateRoot(container, <Probe {...props} />, { onRecoverableError });});
    expect(onRecoverableError).not.toHaveBeenCalled();
    return container;
  }

  it.each([{}, { lang: '' }])('a server and the browser draw the same first words with %o, then the browser’s language follows', async (props) => {
    expect(said(await hydrated(props))).toEqual(GERMAN);
  });

  it('a server and the browser draw the same first words with `lang`, then its pack follows', async () => {
    const arrive = await pendingPack('ps');
    const container = await hydrated({ lang: 'ps' });
    expect(said(container)).toEqual(ENGLISH);
    await arrive();
    expect(said(container)).toEqual(marked('ps'));
  });
});
