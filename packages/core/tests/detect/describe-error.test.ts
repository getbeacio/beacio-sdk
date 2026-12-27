/**
 * describeError gives a page that draws its own message the words presentError shows: for each kind
 * of thrown value the same title and body as the card, in the pack's language, and never the
 * error's own message.
 *
 * Run: npm test -w packages/core -- detect/describe-error
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ACTIVATION_RELOAD_REQUIRED } from '../../src/error-conditions';
import { BeacioError } from '../../src/errors';
import { EN_STRINGS, describeError, presentError, resolveStrings } from '../../src/detect/index';
import type { BeacioErrorCode } from '../../src/detect/index';

const RAW = 'GATT operation failed at characteristic.ts:12';

const THROWN: ReadonlyArray<readonly [string, unknown]> = [
  ...(Object.keys(EN_STRINGS.error.titles) as Array<BeacioErrorCode>).map((code) => [code, new BeacioError(code, RAW)] as const),
  ['an error without a code', new Error(RAW)],
  ['a DOMException', new DOMException(RAW, 'NetworkError')],
  ['a page that must be reloaded', new BeacioError('EXTENSION_NOT_ENABLED', ACTIVATION_RELOAD_REQUIRED.message)],
  ['nothing', null],
];

describe('describeError', () => {
  afterEach(() => document.getElementById('beacio-error')?.remove());

  it.each(THROWN)('%s: the title and body of the card, in English and German', (_name, error) => {
    for (const lang of ['en', 'de']) {
      document.getElementById('beacio-error')?.remove();
      const card = presentError(error, { lang })!;
      const words = describeError(error, resolveStrings({ lang }).error);
      expect([words.title, words.body]).toEqual(['.bce-tt', '.bce-bd'].map((part) => card.querySelector(part)?.textContent));
      expect(Object.values(words).join(' ')).not.toContain(RAW);
    }
  });

  it('the reload case has its own words', () => {
    const { title, body } = describeError(THROWN.at(-2)![1], EN_STRINGS.error);
    expect({ title, body }).toEqual(EN_STRINGS.error.reloadRequired);
  });
});
