/**
 * Every word of the wizard, the scanner and the explorer comes from the language pack, and each of
 * them is drawn in the pack's language and direction.
 *
 * MARKED is a right-to-left pack whose texts are the names of their own fields. Each component is
 * drawn with it in every state it has; what is left of a text without fields and isolated names is
 * a word no translator can reach. English stands in the other suites of this folder, which draw the
 * components without `lang`.
 *
 * jsdom has no layout: the inline CSS is checked as declared. styles.test.ts checks styles.css.
 *
 * Run: npm test -w packages/react-sdk -- tests/components/language
 */
import React from 'react';
import type { ReactElement } from 'react';
import type { MockedFunction } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import { BeacioError } from '@beacio/core';
import type { BeacioDevice } from '@beacio/core';
import { registerLanguagePack, resolveStrings } from '@beacio/core/detect';
import { sidedDeclarations } from '../../../core/tests/detect/__testsupport__/sided-css';
import { DeviceScanner } from '../../src/components/DeviceScanner';
import { InstallationWizard, navigationController } from '../../src/components/InstallationWizard';
import { ServiceExplorer } from '../../src/components/ServiceExplorer';
import { useCharacteristic } from '../../src/hooks/useCharacteristic';
import { useDevice } from '../../src/hooks/useDevice';
import { useScan } from '../../src/hooks/useScan';
import { renderSettled } from '../helpers/settle';
import { installationWizardFixture } from './__testsupport__/installation-wizard';
import { MARKED, fieldsIn, outsidePack, readable } from './__testsupport__/marked-pack';

vi.mock('../../src/core/ExtensionDetector');
vi.mock('../../src/hooks/useScan');
vi.mock('../../src/hooks/useDevice');
vi.mock('../../src/hooks/useCharacteristic');

const LAMP = { id: 'lamp-1==', name: 'ACME LAMP (2)' } as unknown as BeacioDevice;
const NAMELESS = { id: 'device-2' } as unknown as BeacioDevice;
const FAILURE = new BeacioError('DEVICE_DISCONNECTED', 'GATT Server is disconnected.');

const scan = (state: Partial<ReturnType<typeof useScan>>): void => {
  (useScan as MockedFunction<typeof useScan>).mockReturnValue({
    scanState: 'idle', devices: [], start: vi.fn(), stop: vi.fn(), clear: vi.fn(), error: null, ...state,
  });
};
const device = (state: Record<string, unknown>): void => {
  (useDevice as MockedFunction<typeof useDevice>).mockReturnValue({
    device: LAMP, services: [], connectionState: 'disconnected', isConnected: false, isConnecting: false,
    connect: vi.fn(), disconnect: vi.fn(), error: null, ...state,
  } as unknown as ReturnType<typeof useDevice>);
};
const characteristic = (state: Partial<ReturnType<typeof useCharacteristic>>): void => {
  (useCharacteristic as MockedFunction<typeof useCharacteristic>).mockReturnValue({
    device: LAMP, serviceUUID: null, characteristicUUID: null, value: null, read: vi.fn(async () => null), write: vi.fn(),
    writeWithoutResponse: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn(), isNotifying: false, error: null, ...state,
  });
};

const ALL_PROPERTIES = { read: true, write: true, writeWithoutResponse: true, notify: true, indicate: true };
const service = (isPrimary: boolean, getCharacteristics: () => Promise<Array<unknown>>): BluetoothRemoteGATTService =>
  ({ uuid: isPrimary ? '0000180d-0000-1000-8000-00805f9b34fb' : 'f000aa00-0451-4000-b000-000000000000', isPrimary, getCharacteristics, device: LAMP }) as unknown as BluetoothRemoteGATTService;
const HEART_RATE = service(true, async () => [{ uuid: '00002a37-0000-1000-8000-00805f9b34fb', properties: ALL_PROPERTIES }]);

/** The props every component takes for its language. */
type LanguageProps = Pick<React.ComponentProps<typeof DeviceScanner>, 'lang' | 'strings'>;
interface State {
  name: string;
  arrange: () => void;
  draw: (language: LanguageProps) => ReactElement;
  then?: (view: RenderResult) => Promise<void>;
}

const click = (selector: string) => async ({ container }: RenderResult): Promise<void> => {
  await act(async () => {fireEvent.click(container.querySelector(selector)!);});
};
const explorer = (language: LanguageProps): ReactElement => <ServiceExplorer device={LAMP} {...language} />;
const scanner = (language: LanguageProps): ReactElement => <DeviceScanner {...language} />;

describe('the words of the components', () => {
  const fixture = installationWizardFixture();
  const install = (state: string) => (): void => {fixture.mockDetector.detectInstallState.mockResolvedValue(state);};

  const WIZARD: ReadonlyArray<State> = [
    { name: 'wizard', arrange: install('not-installed'), draw: (l) => <InstallationWizard operatorName="ACME" {...l} /> },
    { name: 'wizard for a device', arrange: install('installed-inactive'), draw: (l) => <InstallationWizard operatorName="ACME" deviceName="ACME LAMP" {...l} /> },
    { name: 'wizard without a name', arrange: install('not-installed'), draw: (l) => <InstallationWizard {...l} />, then: click('[data-beacio-wizard-action]') },
    { name: 'wizard for a device without a name', arrange: install('not-installed'), draw: (l) => <InstallationWizard deviceName="ACME LAMP" {...l} /> },
    { name: 'wizard after the copy', arrange: install('not-installed'), draw: (l) => <InstallationWizard operatorName="ACME" {...l} />, then: click('[data-beacio-wizard-action]') },
  ];
  const SCANNER: ReadonlyArray<State> = [
    { name: 'scanner', arrange: () => scan({}), draw: scanner },
    { name: 'scanner at work', arrange: () => scan({ scanState: 'scanning' }), draw: scanner },
    { name: 'scanner with devices', arrange: () => scan({ scanState: 'stopped', devices: [LAMP, NAMELESS] }), draw: scanner },
    ...(['connecting', 'connected'] as const).map((connectionState): State => ({
      name: `scanner, ${connectionState}`,
      arrange: () => {scan({ devices: [LAMP] }); device({ connectionState });},
      draw: scanner,
      then: click('[data-beacio-device-button]'),
    })),
    { name: 'scanner after a failure', arrange: () => scan({ error: FAILURE }), draw: scanner },
  ];
  const EXPLORER: ReadonlyArray<State> = [
    { name: 'explorer without a device', arrange: () => device({ device: null }), draw: explorer },
    { name: 'explorer', arrange: () => device({}), draw: explorer },
    { name: 'explorer of a nameless device', arrange: () => device({ device: NAMELESS, isConnecting: true }), draw: explorer },
    { name: 'explorer before the services', arrange: () => device({ isConnected: true }), draw: explorer },
    { name: 'explorer after a failure', arrange: () => device({ error: FAILURE }), draw: explorer },
    { name: 'explorer with services', arrange: () => device({ isConnected: true, services: [HEART_RATE, service(false, async () => [])] }), draw: explorer },
    {
      name: 'explorer while a service loads',
      arrange: () => device({ isConnected: true, services: [service(true, () => new Promise(() => {}))] }),
      draw: explorer,
      then: click('[data-beacio-service-header]'),
    },
    ...[{ value: new DataView(Uint8Array.of(72, 105).buffer), isNotifying: true }, { error: FAILURE }].map((state): State => ({
      name: `explorer with a characteristic, ${Object.keys(state)[0]}`,
      arrange: () => {device({ isConnected: true, services: [HEART_RATE] }); characteristic(state);},
      draw: explorer,
      then: async (view) => {
        await click('[data-beacio-service-header]')(view);
        await click('.control-button.read')(view);
      },
    })),
  ];
  const STATES = [...WIZARD, ...SCANNER, ...EXPLORER];

  const show = async ({ arrange, draw, then }: State, language: LanguageProps): Promise<HTMLElement> => {
    arrange();
    const view = await renderSettled(draw(language));
    await then?.(view);
    return view.container;
  };

  beforeAll(() => registerLanguagePack(MARKED));
  beforeEach(() => {
    scan({});
    device({});
    characteristic({});
    vi.spyOn(navigationController, 'navigateToUrl').mockImplementation(() => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
    vi.restoreAllMocks();
  });

  it.each(STATES)('$name: shows nothing that is not in the pack, but names, numbers and property letters', async (state) => {
    const texts = readable(await show(state, { lang: 'ar' }));
    expect(fieldsIn(texts).length).toBeGreaterThan(0);
    expect(outsidePack(texts).filter((text) => !/^(\d+|R|W|WNR|N|I)$/.test(text))).toEqual([]);
    expect(texts.join(' ')).not.toContain(FAILURE.message);
  });

  it('the pack holds no word for the components that none of them shows', async () => {
    const shown = new Set<string>();
    for (const state of STATES) {
      const view = await show(state, { lang: 'ar' });
      fieldsIn(readable(view)).forEach((field) => shown.add(field));
      view.remove();
    }
    const fields = fieldsIn(JSON.stringify(MARKED.components).split('"'));
    expect(fields.length).toBeGreaterThan(40);
    expect(fields.filter((field) => !shown.has(field))).toEqual([]);
  });

  it.each(STATES)('$name: its root says the language and direction of its pack, whatever the page says', async (state) => {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    const attributes = async (lang: string): Promise<Array<string>> => {
      const root = (await show(state, { lang })).firstElementChild as HTMLElement;
      return [root.lang, root.dir];
    };
    expect(await attributes('ar-EG')).toEqual(['ar', 'rtl']);
    expect(await attributes('de-AT')).toEqual(['de', 'ltr']);
    expect(await attributes('en')).toEqual(['en', 'ltr']);
    document.documentElement.removeAttribute('lang');
    document.documentElement.removeAttribute('dir');
  });

  it.each(STATES)('$name: `strings` replaces one text and keeps the others', async (state) => {
    const strings = { components: { wizard: { title: 'OWN' }, scanner: { title: 'OWN' }, explorer: { title: 'OWN', noDevice: 'OWN' } } };
    const texts = readable(await show(state, { lang: 'ar', strings }));
    expect(texts).toContain('OWN');
    expect(fieldsIn(texts)).not.toContain('components.scanner.title');
  });

  it.each(STATES)('$name: German says no English word', async (state) => {
    const english = readable(await show(state, { lang: 'en' }));
    const german = readable(await show(state, { lang: 'de' }));
    expect(german).toHaveLength(english.length);
    const same = german.filter((text, i) => text === english[i] && / |^[A-Z][a-z]+$/.test(text));
    expect(same.filter((text) => ![LAMP.name, 'Heart Rate', 'Heart Rate Measurement', 'Hex: 48 69', 'Text: Hi'].includes(text))).toEqual([]);
  });

  it('a failure is said in the words for its code, and its own message goes to the console', async () => {
    const { messages } = resolveStrings({ lang: 'de' }).error;
    const failed = STATES.filter(({ name }) => /failure|, error/.test(name));
    expect(failed).toHaveLength(3);
    for (const state of failed) {
      // React says some things once, to whichever test of the file draws first. The first drawing takes them, the second is counted.
      await show(state, { lang: 'de' });
      vi.mocked(console.warn).mockClear();
      const alert = (await show(state, { lang: 'de' })).querySelector('[role="alert"]')!;
      expect(alert.textContent).toBe(`${state.name.endsWith('error') ? 'Fehler: ' : ''}${messages.DEVICE_DISCONNECTED}`);
      expect(vi.mocked(console.warn).mock.calls).toEqual([['[beacio]', FAILURE]]);
    }
  });

  it('names stand isolated in a right-to-left sentence and unmarked in a left-to-right one', async () => {
    const [, forDevice] = WIZARD;
    const withDevices = SCANNER[2];
    expect(readable(await show(forDevice, { lang: 'ar' }))).toContain('[components.wizard.bodyWithDevice \u2068ACME\u2069 \u2068ACME LAMP\u2069]');
    expect(readable(await show(withDevices, { lang: 'ar' }))).toEqual(
      expect.arrayContaining(['\u2068ACME LAMP (2)\u2069', '\u2068lamp-1==\u2069', '[components.scanner.select \u2068ACME LAMP (2)\u2069]']),
    );
    for (const state of STATES) {
      expect(readable(await show(state, { lang: 'de' })).join('')).not.toMatch(/[\u2066-\u2069]/);
    }
  });

  it('the arrow of a closed service points along the reading direction, and down when it is open', async () => {
    const state = EXPLORER.find(({ name }) => name === 'explorer with services')!;
    const arrow = (root: Element): string | null | undefined => root.querySelector('.expand-icon path')?.getAttribute('d');
    const open = async (root: Element): Promise<string | null | undefined> => {
      await act(async () => {fireEvent.click(root.querySelector('[data-beacio-service-header]')!);});
      return arrow(root);
    };
    const ltr = await show(state, { lang: 'en' });
    const rtl = await show(state, { lang: 'ar' });
    expect([arrow(ltr), arrow(rtl)]).toEqual(['M8 5v14l11-7z', 'M16 5v14L5 12z']);
    expect([await open(ltr), await open(rtl)]).toEqual(['M5 8h14l-7 11z', 'M5 8h14l-7 11z']);
  });

  it.each(STATES)('$name: no inline style names one side', async (state) => {
    const root = await show(state, { lang: 'ar' });
    const styles = [...root.querySelectorAll('[style]')].map((element) => `{${element.getAttribute('style')!.replaceAll(': ', ':')}}`);
    expect(sidedDeclarations(styles.join('\n'))).toEqual([]);
  });

  // The font's own line is about 1.5 for the Indic scripts and 2.5 for Nastaliq (Urdu), more than any line height set here.
  it.each(STATES)('$name: in Urdu and Hindi every line has the height of its font, and in English its own', async (state) => {
    const heights = async (lang: string): Promise<Array<string>> => {
      const page = await show(state, { lang });
      const lineHeight = (element: HTMLElement): string =>
        element === page ? 'from the page' : element.style.lineHeight || lineHeight(element.parentElement!);
      return [...page.querySelectorAll<HTMLElement>('*')].map((element) => lineHeight(element));
    };
    for (const lang of ['ur', 'hi']) {
      registerLanguagePack({ ...MARKED, lang });
      expect(new Set(await heights(lang))).toEqual(new Set(['normal']));
    }
    expect(await heights('en')).not.toContain('normal');
  });

  it('the wizard’s line on the device maker is the one of the banner, also when `strings` replaces it', async () => {
    const strings = { notAffiliated: 'OWN' };
    expect(readable(await show(WIZARD[1], { lang: 'en' }))).toContain(resolveStrings({ lang: 'en' }).notAffiliated);
    expect(readable(await show(WIZARD[1], { lang: 'en', strings }))).toContain('OWN');
  });

  it('the wizard’s steps keep their number at the start of the first line, and its text follows its own direction', async () => {
    const root = await show(WIZARD[0], { lang: 'ar' });
    const step = root.querySelector<HTMLElement>('[data-beacio-wizard-steps] li')!;
    expect([step.style.display, step.style.alignItems]).toEqual(['grid', 'baseline']);
    expect([...step.children].map((part) => (part as HTMLElement).style.gridColumn)).toEqual(['1', '2', '2']);
    expect(root.querySelector<HTMLElement>('[data-beacio-wizard-sheet]')!.style.textAlign).toBe('start');
  });
});
