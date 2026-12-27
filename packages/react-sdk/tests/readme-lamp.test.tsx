import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ScriptTarget } from 'typescript/ast';
import { JsxEmit, ModuleKind } from 'typescript/sync';
import type { BackgroundRuleStatus } from '@beacio/core';
import { native } from '../../core/tests/__testsupport__/typescript.mjs';
import { BeacioProvider, useBackgroundSync, useBluetooth } from '../src';

// Runs the component that the README offers for copying, against a lamp and a beacio made for the test.
const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');
const source = readme.split('### `useBackgroundSync()`')[1].split('```tsx\n')[1].split('```')[0];
const { outputText } = native.transpileModule(source, {
  fileName: 'lamp.tsx',
  compilerOptions: { jsx: JsxEmit.ReactJSX, module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
});
const modules: Record<string, unknown> = {
  react: React, 'react/jsx-runtime': { Fragment, jsx, jsxs }, '@beacio/react': { useBackgroundSync, useBluetooth },
};
const [SERVICE, BUTTON, LIGHT] = ['10', '11', '12'].map((n) => `6dc33a${n}-34f0-420b-9379-a9fb5a66bfbd`);
const Lamp = new Function('require', 'exports', 'LAMP_SERVICE', 'BUTTON', 'LIGHT', `${outputText}\nreturn Lamp;`)(
  (id: string) => modules[id], {}, SERVICE, BUTTON, LIGHT,
) as React.ComponentType;

class Status extends EventTarget implements BackgroundRuleStatus {
  state: PermissionState = 'prompt';
  active = false;
}

class Button extends EventTarget {
  value?: DataView;
  oncharacteristicvaluechanged: ((event: Pick<Event, 'timeStamp'>) => void) | null = null;
  startNotifications = vi.fn(async () => this);
  press(byte = 1, age = 0) {
    this.value = new DataView(Uint8Array.of(byte).buffer);
    this.oncharacteristicvaluechanged?.({ timeStamp: performance.now() - age });
  }
}

/** One lamp: its button, what was written to its light, and the device the chooser returns. */
function lamp(id: string) {
  const button = new Button();
  const written: Array<number> = [];
  const light = { writeValueWithResponse: async (value: Uint8Array) => { written.push(value[0]); } };
  const server = { getPrimaryService: async () => ({ getCharacteristic: async (uuid: string) => (uuid === BUTTON ? button : light) }) };
  const gatt = {
    ...server, connected: false, disconnect: vi.fn(() => { gatt.connected = false; }),
    connect: async () => { gatt.connected = true; return gatt; },
  };
  return { button, written, gatt, device: Object.assign(new EventTarget(), { id, name: id, gatt }) };
}

describe('the lamp component in the README', () => {
  const originalBeacio = Object.getOwnPropertyDescriptor(navigator, 'beacio');
  let rule: Status | undefined;
  let first: ReturnType<typeof lamp>;
  let second: ReturnType<typeof lamp>;
  let choose: () => Promise<unknown>;
  const unregister = vi.fn(async () => {});
  const request = vi.fn(async (_options: unknown) => connection());
  const connection = () => ({ id: 'conn', type: 'connection' as const, createdAt: 1, unregister, update: async () => {}, rule });

  beforeEach(() => {
    rule = new Status();
    first = lamp('first');
    second = lamp('second');
    const chosen = [first.device, second.device];
    choose = async () => chosen.shift();
    unregister.mockClear();
    request.mockReset().mockImplementation(async () => connection());
    Object.defineProperty(navigator, 'beacio', {
      value: {
        ...navigator.bluetooth, __beacio: true, requestDevice: () => choose(),
        backgroundSync: { getRegistrations: async () => [connection()], requestBackgroundConnection: request, unregister },
      },
      writable: true, configurable: true,
    });
  });

  afterEach(() => {
    if (originalBeacio) {Object.defineProperty(navigator, 'beacio', originalBeacio);}
    else {Reflect.deleteProperty(navigator, 'beacio');}
  });

  async function tapConnect() {
    await act(async () => { render(<BeacioProvider><Lamp /></BeacioProvider>); });
    await act(async () => { fireEvent.click(screen.getByText('Connect lamp')); });
  }

  it('offers the rule in the Connect tap and answers itself only while no rule runs', async () => {
    const { button, written } = first;
    await tapConnect();
    expect(button.startNotifications).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Open beacio and answer there');
    await act(async () => { button.press(); button.press(); button.press(7); button.press(1, 5000); });
    expect(written).toEqual([1, 0]);

    await act(async () => {
      Object.assign(rule!, { state: 'granted', active: true });
      rule!.dispatchEvent(new Event('change'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Rule granted and running');
    await act(async () => { button.press(); });
    expect(written).toEqual([1, 0]);

    rule!.active = false;
    await act(async () => { button.press(); });
    expect(written).toEqual([1, 0, 1]);
  });

  it('shows one button when the last tap is too old', async () => {
    request.mockRejectedValueOnce(new DOMException('Must be handling a user gesture.', 'SecurityError'));
    await tapConnect();
    await act(async () => { fireEvent.click(screen.getByText('Answer with Safari closed')); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]).toEqual(request.mock.calls[0]);
    expect(screen.queryByText('Answer with Safari closed')).toBeNull();
  });

  it('answers a second lamp itself while the first lamp has the rule, and leaves the first one', async () => {
    await tapConnect();
    await act(async () => {
      Object.assign(rule!, { state: 'granted', active: true });
      rule!.dispatchEvent(new Event('change'));
    });
    request.mockRejectedValueOnce(new DOMException('Must be handling a user gesture.', 'SecurityError'));
    await act(async () => { fireEvent.click(screen.getByText('Connect lamp')); });
    expect(first.gatt.disconnect).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByText('Answer with Safari closed')).toBeInTheDocument();
    await act(async () => { second.button.press(); });
    expect(second.written).toEqual([1]);
  });

  it('withdraws its question from the screen when the link is lost', async () => {
    await tapConnect();
    expect(screen.getByRole('status')).toHaveTextContent('Open beacio and answer there');
    first.gatt.connected = false;
    await act(async () => { first.device.dispatchEvent(new Event('gattserverdisconnected')); });
    expect(screen.getByRole('status')).toHaveTextContent(/^Disconnected/);
  });

  it('does not connect a lamp that is picked after the component is gone', async () => {
    let pick!: (device: unknown) => void;
    choose = () => new Promise((resolve) => { pick = resolve; });
    await tapConnect();
    await act(async () => { cleanup(); });
    await act(async () => { pick(first.device); });
    expect(first.gatt.connected).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it('forgets the message of an attempt that a second tap ended', async () => {
    first.gatt.connect = () => new Promise(() => {});
    await tapConnect();
    await act(async () => { fireEvent.click(screen.getByText('Connect lamp')); });
    expect(first.gatt.disconnect).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Open beacio and answer there');
  });

  it('writes nothing before beacio has replied, because an earlier rule may be answering', async () => {
    request.mockImplementation(() => new Promise(() => {}));
    await tapConnect();
    await act(async () => { first.button.press(); });
    expect(first.written).toEqual([]);
  });

  it('removes the plain connection that an older beacio makes', async () => {
    rule = undefined;
    await tapConnect();
    expect(unregister).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Update beacio');
  });
});
