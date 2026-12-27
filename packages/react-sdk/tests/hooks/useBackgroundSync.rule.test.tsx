import React, { StrictMode } from 'react';
import { act } from '@testing-library/react';
import type { BackgroundRegistration, BackgroundRuleStatus } from '@beacio/core';
import { BeacioProvider } from '../../src/core/BeacioProvider';
import { useBackgroundSync } from '../../src/hooks/useBackgroundSync';
import { useBluetooth } from '../../src/hooks/useBluetooth';
import { renderHookSettled, settle } from '../helpers/settle';

// The page runtime keeps one status object per registration, changes it in place and fires `change`.
class RuleStatus extends EventTarget implements BackgroundRuleStatus {
  state: PermissionState = 'prompt';
  active = false;

  follow(state: PermissionState, active: boolean): void {
    if (state === this.state && active === this.active) {return;}
    this.state = state;
    this.active = active;
    this.dispatchEvent(new Event('change'));
  }
}

function registration(id: string, overrides: Partial<BackgroundRegistration> = {}): BackgroundRegistration {
  return {
    id,
    type: 'connection',
    createdAt: 1,
    unregister: async () => {},
    update: async () => {},
    ...overrides,
  };
}

function pendingLookup() {
  let resolve!: (registrations: Array<BackgroundRegistration>) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Array<BackgroundRegistration>>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const wrapper = ({ children }: { children: React.ReactNode }) => <BeacioProvider>{children}</BeacioProvider>;

const strictWrapper = ({ children }: { children: React.ReactNode }) => (
  <StrictMode><BeacioProvider>{children}</BeacioProvider></StrictMode>
);

describe('useBackgroundSync: a rule whose status changes', () => {
  const originalBeacio = Object.getOwnPropertyDescriptor(navigator, 'beacio');
  const getRegistrations = vi.fn<() => Promise<Array<BackgroundRegistration>>>();
  let rule: RuleStatus;
  let connection: BackgroundRegistration;

  beforeEach(() => {
    rule = new RuleStatus();
    connection = registration('conn', { rule });
    getRegistrations.mockReset().mockImplementation(async () => [connection]);
    Object.defineProperty(navigator, 'beacio', {
      value: {
        ...navigator.bluetooth,
        __beacio: true,
        backgroundSync: {
          getRegistrations,
          requestBackgroundConnection: async () => connection,
          registerCharacteristicNotifications: async () => registration('alert', { type: 'characteristic-notification' }),
        },
      },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    if (originalBeacio) {Object.defineProperty(navigator, 'beacio', originalBeacio);}
    else {Reflect.deleteProperty(navigator, 'beacio');}
  });

  // `shown` is what a component rendered: the status object itself changes with no render.
  async function offer(strict = false) {
    const hook = await renderHookSettled(() => {
      const sync = useBackgroundSync();
      return { ...sync, shown: sync.registrations.map((r) => `${r.id} ${r.rule?.state} ${r.rule?.active}`) };
    }, { wrapper: strict ? strictWrapper : wrapper });
    await act(async () => {
      await hook.result.current.requestBackgroundConnection({ deviceId: 'lamp' });
    });
    expect(hook.result.current.shown).toEqual(['conn prompt false']);
    expect(getRegistrations).not.toHaveBeenCalled();
    return hook;
  }

  it.each([{ strict: false }, { strict: true }])(
    'renders the answer and each later change, with one read each (strict mode: $strict)',
    async ({ strict }) => {
      const { result } = await offer(strict);

      await act(async () => { rule.follow('granted', false); });
      expect(result.current.shown).toEqual(['conn granted false']);
      expect(getRegistrations).toHaveBeenCalledTimes(1);

      await act(async () => { rule.follow('granted', true); });
      expect(result.current.shown).toEqual(['conn granted true']);
      expect(getRegistrations).toHaveBeenCalledTimes(2);
    },
  );

  it('drops a connection that ended with its rule', async () => {
    const { result } = await offer();
    await act(async () => { rule.follow('granted', true); });

    getRegistrations.mockResolvedValue([]);
    await act(async () => { rule.follow('granted', false); });

    expect(result.current.registrations).toEqual([]);
  });

  it('renders the answer before the lookup ends, and keeps the entries when it fails', async () => {
    const { result } = await offer();
    const lookup = pendingLookup();
    getRegistrations.mockReturnValue(lookup.promise);

    await act(async () => { rule.follow('granted', true); });
    expect(result.current.shown).toEqual(['conn granted true']);

    await act(async () => { lookup.reject(new Error('Background sync request timed out')); });
    expect(result.current.shown).toEqual(['conn granted true']);
    expect(result.current.error).toBeNull();
    expect(getRegistrations).toHaveBeenCalledTimes(1);
  });

  it('stops reading when the read itself brings a newer status', async () => {
    const { result } = await offer();
    getRegistrations.mockImplementation(async () => {
      rule.follow('granted', true);
      return [connection];
    });

    await act(async () => { rule.follow('granted', false); });

    expect(result.current.shown).toEqual(['conn granted true']);
    expect(getRegistrations).toHaveBeenCalledTimes(2);
  });

  it('keeps an alert registered while the list is read', async () => {
    const { result } = await offer();
    const lookup = pendingLookup();
    getRegistrations.mockReturnValueOnce(lookup.promise);
    await act(async () => { rule.follow('granted', true); });

    const alert = registration('alert', { type: 'characteristic-notification' });
    getRegistrations.mockResolvedValue([connection, alert]);
    await act(async () => {
      await result.current.registerCharacteristicNotifications({
        deviceId: 'lamp',
        serviceUUID: '180f',
        characteristicUUID: '2a19',
        template: { title: 'Low', body: 'Battery' },
        condition: { decode: 'uint8', operator: 'lt', threshold: 20 },
      });
    });
    await act(async () => { lookup.resolve([connection]); });

    expect(result.current.registrations.map((r) => r.id)).toEqual(['conn', 'alert']);
  });

  it('reads the status when the page is shown again, because iOS can restart the extension meanwhile', async () => {
    const shown = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    const { result, unmount } = await offer();
    getRegistrations.mockImplementation(async () => {
      rule.state = 'granted';
      rule.active = true;
      return [connection];
    });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await shown();
    expect(getRegistrations).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    await shown();
    expect(result.current.shown).toEqual(['conn granted true']);
    expect(getRegistrations).toHaveBeenCalledTimes(1);
    unmount();
    await shown();
    expect(getRegistrations).toHaveBeenCalledTimes(1);
    hidden.mockRestore();
  });

  // Both ways to read the list again: the hook's own, when the page is shown again, and the app's.
  describe.each([{ read: 'the return to the page' }, { read: 'list()' }])('after a restart of the extension, by $read', ({ read }) => {
    const readAgain = (hook: Awaited<ReturnType<typeof offer>>) => act(async () => {
      if (read === 'list()') {await hook.result.current.list();}
      else {document.dispatchEvent(new Event('visibilitychange'));}
    });

    it('keeps an open question that is listed without its rule, and learns the answer later', async () => {
      const hook = await offer();
      getRegistrations.mockImplementation(async () => [registration('conn')]);
      await readAgain(hook);
      expect(hook.result.current.shown).toEqual(['conn prompt false']);
      getRegistrations.mockImplementation(async () => {
        rule.state = 'granted';
        rule.active = true;
        return [connection];
      });
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      expect(hook.result.current.shown).toEqual(['conn granted true']);
    });

    it('keeps a declined answer too', async () => {
      const hook = await offer();
      await act(async () => { rule.follow('denied', false); });
      getRegistrations.mockImplementation(async () => [registration('conn')]);
      await readAgain(hook);
      expect(hook.result.current.shown).toEqual(['conn denied false']);
    });

    it('shows no rule once a plain connection has taken over the ID', async () => {
      const hook = await offer();
      // The website asked again, without a rule: the same ID, with a creation time of its own.
      getRegistrations.mockImplementation(async () => [registration('conn', { createdAt: 2 })]);
      await readAgain(hook);
      expect(hook.result.current.shown).toEqual(['conn undefined undefined']);
    });

    // beacio lists an approved rule after a restart too. One that is missing has ended, for example because the person
    // gave the device to another website, and then only the page can answer the device.
    it.each([
      { state: 'granted', active: true }, { state: 'granted', active: false }, { state: 'prompt', active: true },
    ] as const)('shows no rule when an approved one is missing in the list ($state, active $active)', async (status) => {
      const hook = await offer();
      Object.assign(rule, status);
      getRegistrations.mockImplementation(async () => [registration('conn')]);
      await readAgain(hook);
      expect(hook.result.current.shown).toEqual(['conn undefined undefined']);
    });
  });

  it('reads nothing after unmount', async () => {
    const { unmount } = await offer();
    const lookup = pendingLookup();
    getRegistrations.mockReturnValue(lookup.promise);
    await act(async () => { rule.follow('granted', false); });

    unmount();
    lookup.resolve([connection]);
    rule.follow('granted', true);
    await settle();

    expect(getRegistrations).toHaveBeenCalledTimes(1);
  });
});

describe('useBackgroundSync: the site is allowed on the Connect tap', () => {
  const requestBackgroundConnection = vi.fn<() => Promise<BackgroundRegistration>>();
  const backgroundSync = { requestBackgroundConnection };
  let originalBluetooth: PropertyDescriptor;

  // The extension has navigator.bluetooth and window.beacioIOS from the start. It adds navigator.beacio
  // when the person allows the site, here in the chooser call.
  beforeEach(() => {
    requestBackgroundConnection.mockReset().mockImplementation(async () => registration('conn', { rule: new RuleStatus() }));
    originalBluetooth = Object.getOwnPropertyDescriptor(navigator, 'bluetooth')!;
    const bluetooth = {
      ...navigator.bluetooth,
      backgroundSync,
      requestDevice: async () => {
        Object.defineProperty(navigator, 'beacio', { value: { ...bluetooth, __beacio: true }, configurable: true });
        return Object.assign(new EventTarget(), { id: 'lamp', name: 'Lamp' });
      },
    };
    Object.defineProperty(navigator, 'bluetooth', { value: bluetooth, writable: true, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'bluetooth', originalBluetooth);
    Reflect.deleteProperty(navigator, 'beacio');
    Reflect.deleteProperty(window, 'beacioIOS');
  });

  async function tapConnect() {
    const { result } = await renderHookSettled(() => ({ ...useBluetooth(), sync: useBackgroundSync() }), { wrapper });
    const { requestDevice, sync } = result.current;
    await act(async () => {
      const device = await requestDevice();
      if (device && sync.isSupported) {await sync.requestBackgroundConnection({ deviceId: device.id });}
    });
    return result;
  }

  it('offers the rule on that same tap', async () => {
    Object.defineProperty(window, 'beacioIOS', { value: { backgroundSync }, configurable: true });
    const result = await tapConnect();

    expect(requestBackgroundConnection).toHaveBeenCalledTimes(1);
    expect(requestBackgroundConnection).toHaveBeenCalledWith({ deviceId: 'lamp' });
    expect(result.current.sync.registrations.map((r) => r.rule?.state)).toEqual(['prompt']);
  });

  it('is not supported in a browser with its own Web Bluetooth and no beacio', async () => {
    const { result } = await renderHookSettled(() => useBackgroundSync(), { wrapper });
    expect(result.current.isSupported).toBe(false);
  });
});
