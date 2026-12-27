import { useEffect, useLayoutEffect, useReducer, useState } from 'react';
import { describeError, loadLanguagePack, resolveStrings } from '@beacio/core/detect';
import type { LocaleStrings, ResolveStringsOptions } from '@beacio/core/detect';

// useLayoutEffect on the client; useEffect on the server, where layout effects
// never run and React warns about them. Same pattern as useConnection.ts.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * The words a component speaks: the pack `lang` selects, else the browser's language, with `strings`
 * merged over it. A pack that is a file of its own is loaded, and the component speaks English until
 * it is there. Without `lang` the first render is English on a server and in the browser alike, so
 * that the two agree; the browser's language follows before the page is painted.
 */
export function useStrings({ lang, strings }: ResolveStringsOptions): LocaleStrings {
  const [mounted, setMounted] = useState(false);
  useIsomorphicLayoutEffect(() => setMounted(true), []);
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  const wanted = lang || (mounted ? undefined : 'en');
  const pack = resolveStrings({ lang: wanted });

  useEffect(() => {
    let current = true;
    void loadLanguagePack(wanted).then(() => {
      if (current && resolveStrings({ lang: wanted }) !== pack) {redraw();}
    });
    return () => {current = false;};
  }, [wanted, pack]);

  return strings ? resolveStrings({ lang: wanted, strings }) : pack;
}

/** What a person reads about `error`: the pack's text for its code. The error itself goes to the console, for developers. */
export function useErrorText(error: Error | null, { error: words }: LocaleStrings): string | null {
  useEffect(() => {
    if (error) {console.warn('[beacio]', error);}
  }, [error]);
  return error && describeError(error, words).body;
}
