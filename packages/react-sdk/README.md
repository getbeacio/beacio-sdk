<p align="center">
  <a href="https://beacio.com"><img src="https://beacio.com/img/logo.png" alt="beacio" width="84" height="84"></a>
</p>

# @beacio/react

[![npm version](https://img.shields.io/npm/v/@beacio/react.svg)](https://www.npmjs.com/package/@beacio/react)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)

React hooks and components for Web Bluetooth. Safari has no built-in Web Bluetooth. The free **beacio Safari extension** provides `navigator.bluetooth` on iPhone and iPad. Existing Web Bluetooth apps can work with no code changes. The SDK is optional. Keep native support on other platforms and preserve the user's framework, visual design and BLE protocol.

For a plain React app see the [SDK-free example](https://beacio.com/docs-md/quickstart-react.md).

## Installation

```bash
npm install @beacio/react @beacio/core
```

## Quick Start

In a browser component, mount the provider above hooks. In the Next.js App Router put `'use client'` on the first line of that file. Trigger the chooser from a tap. Do not hide Connect if an availability query returns false. Approval can happen on that first tap.

```tsx
import { BeacioProvider, useConnection } from '@beacio/react';

function Band() {
  const { connect, disconnect, device, status, isConnected, error } = useConnection({
    filters: [{ services: ['heart_rate'] }],
  });
  const pending = status === 'requesting' || status === 'connecting';
  return (
    <section>
      {!isConnected && <button type="button" disabled={pending}
        onClick={() => void connect()}>Connect band</button>}
      {device && <button type="button" onClick={disconnect}>Disconnect</button>}
      <p role="status">{error?.suggestion ?? (isConnected ? 'Connected' : status)}</p>
      <a href="https://beacio.com/setup" rel="noreferrer">Safari setup</a>
    </section>
  );
}

export default function App() {
  return <BeacioProvider><Band /></BeacioProvider>;
}
```

The hook's device is a `BeacioDevice`. For notifications use its `subscribeAsync` method or the hooks below. Clean up when the device changes or the component unmounts. No side-effect import is required.

## Hooks

Use hook snippets inside a component under the provider. Run actions from event handlers. Handle a null device or a failed operation before continuing.

### `useBluetooth()`

Main hook for Bluetooth availability and device requests.

```tsx
import { useBluetooth } from '@beacio/react';

const {
  isAvailable,          // Web Bluetooth available?
  isExtensionInstalled, // beacio extension installed?
  requestDevice,        // Request device (must be called from user gesture)
  getDevices,           // Get previously paired devices
  ble,                  // Core beacio instance
  backgroundSync,       // Background sync API
  peripheral,           // Peripheral mode API
  error,
} = useBluetooth();
```

Background sync and peripheral mode need a website pass: see https://beacio.com/docs#registered-websites.

### `useDevice(device, options?)`

Manage a device's connection lifecycle with optional auto-reconnect.

```tsx
import { useDevice } from '@beacio/react';

const {
  connectionState,   // 'disconnected' | 'connecting' | 'connected' | 'disconnecting'
  isConnected,
  isConnecting,
  connect,
  disconnect,
  services,          // Discovered GATT services
  error,
  autoReconnect,     // Current auto-reconnect state
  setAutoReconnect,  // Toggle auto-reconnect
  reconnectAttempt,  // Current reconnect attempt number (0 = not reconnecting)
} = useDevice(device, {
  autoReconnect: true,
  reconnectAttempts: 3,
  reconnectDelay: 1000,
  reconnectBackoffMultiplier: 2,
  onReconnectAttempt: (attempt, delayMs) => {},
  onReconnectSuccess: (attempt) => {},
  onReconnectFailure: (error, attempt, willRetry) => {},
});
```

### `useCharacteristic(device, serviceUUID, characteristicUUID)`

Read, write, and subscribe to a BLE characteristic. All operations delegate to the core SDK.

```tsx
import { useCharacteristic } from '@beacio/react';

const {
  value,              // Latest DataView value
  isNotifying,        // Currently subscribed?
  read,               // () => Promise<DataView | null>
  write,              // (value: BufferSource) => Promise<void>
  writeWithoutResponse,
  subscribe,          // (handler: (value: DataView) => void) => Promise<void>
  unsubscribe,
  error,
} = useCharacteristic(device, 'heart_rate', 'heart_rate_measurement');

// Heart Rate Measurement supports notifications. Use a documented
// readable or writable characteristic for other operations.
const begin = () => subscribe(handleReading); // use as a button handler
```

Use the [packet checks](https://beacio.com/examples-md/heart-rate.md) in `handleReading`. Explicitly confirm actuator writes for the selected device and session and critical writes individually.

### `useNotifications(device, service, characteristic, options?)`

Subscribe to characteristic notifications with a rolling history.

```tsx
import { useNotifications } from '@beacio/react';

const {
  value,          // Latest DataView
  history,        // Array<{ timestamp: Date, value: DataView }>
  isSubscribed,
  subscribe,      // () => Promise<void>
  unsubscribe,
  clear,          // Clear history
  error,
} = useNotifications(device, 'heart_rate', 'heart_rate_measurement', {
  autoSubscribe: true,
  maxHistory: 100,
});
```

The history timestamp marks delivery to the callback. For a timeline that can include delayed values, use the [raw event time and gap example](https://beacio.com/examples-md/heart-rate.md). Keep health data local.

### `useScan()`

Scan for nearby BLE advertisements in the foreground on supporting browsers. Call `start` directly from a tap. Stop on request and when the page is hidden. A provider owns one pending or live scan. Stop also cancels a pending request, though the browser may keep the permission sheet open.

```tsx
import { useEffect } from 'react';
import { useScan } from '@beacio/react';

function Nearby() {
  const { scanState, devices, start, stop, error } = useScan();
  const scanning = scanState === 'scanning';
  const message = error?.code === 'PERMISSION_DENIED'
    ? 'Tap Scan nearby and allow Bluetooth access.'
    : error?.suggestion ?? scanState;
  useEffect(() => {
    const hide = () => { if (document.hidden && scanning) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [scanning, stop]);

  return (
    <section>
      <button type="button" disabled={scanning}
        onClick={() => void start({ acceptAllAdvertisements: true })}>Scan nearby</button>
      <button type="button" disabled={!scanning} onClick={stop}>Stop</button>
      <p role="status">{message} · {devices.length} devices</p>
    </section>
  );
}
```

### `useBackgroundSync()`

Background connections, rules, alerts, beacon scans and timed writes (`declareProgram`) on iPhone and iPad. The [iOS extras](https://beacio.com/docs-md/premium.md) list what each one needs.

After the person approves a website's rule for a device, beacio answers that device with Safari closed and the iPhone locked, and reconnects by itself. This pauses while Bluetooth is off and after the person swipes the beacio app away. Opening beacio starts it again. Offer the rule in the same tap as Connect. beacio asks the person in its own sheet.

```tsx
import { useEffect, useRef, useState } from 'react';
import { useBackgroundSync, useBluetooth } from '@beacio/react';
import type { BackgroundConnectionOptions } from '@beacio/react';

// LAMP_SERVICE, BUTTON and LIGHT are your device's UUIDs. A press sends 01.
const REPLIES = [Uint8Array.of(1), Uint8Array.of(0)]; // on, off, in turn

function Lamp() {
  const { requestDevice, error: pickError } = useBluetooth();
  const { isSupported, registrations, requestBackgroundConnection, unregister, error } = useBackgroundSync();
  const [offer, setOffer] = useState<BackgroundConnectionOptions | null>(null);
  const [current, setCurrent] = useState(''); // the registration that this connection's offer made
  const [problem, setProblem] = useState('');
  const rule = registrations.find(({ id }) => id === current)?.rule;
  const live = useRef(rule);
  useEffect(() => { live.current = rule; }, [rule]);
  const disconnect = useRef(() => {});
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; disconnect.current(); };
  }, []);
  const turn = useRef(0);
  // The last tap is more than 5 seconds old. One more tap offers again.
  const tapAgain = offer && error?.code === 'PERMISSION_DENIED';
  const failure = pickError?.suggestion ?? (problem || (tapAgain ? undefined : error?.message));

  const makeOffer = async (options: BackgroundConnectionOptions) => {
    setOffer(options);
    const made = await requestBackgroundConnection(options);
    if (made?.rule) setCurrent(made.id);
    if (!made || made.rule) return;
    await unregister(made.id); // An older beacio made a plain background connection.
    setProblem('Update beacio, then connect again.');
  };

  const connect = async () => {
    setProblem('');
    const device = await requestDevice({ filters: [{ services: [LAMP_SERVICE] }] });
    if (!device || gone.current) return; // The person closed the chooser, or pickError has the reason.
    disconnect.current();
    const end = disconnect.current = () => device.disconnect();
    device.on('disconnected', () => {
      if (disconnect.current !== end) return; // A newer attempt has taken over.
      setCurrent('');
      setOffer(null);
      setProblem('Disconnected. A rule that is on in beacio goes on without this page.');
    });
    setCurrent('');
    await device.connect();
    setProblem(''); // Also the message of an attempt that this tap has ended.
    const service = await device.raw.gatt!.getPrimaryService(LAMP_SERVICE);
    const button = await service.getCharacteristic(BUTTON);
    const light = await service.getCharacteristic(LIGHT);
    await button.startNotifications();
    if (isSupported) await makeOffer({
      deviceId: device.id,
      rule: {
        when: { characteristic: button, dataPrefix: Uint8Array.of(1) },
        send: { characteristic: light, values: REPLIES },
        name: 'Lamp button',
      },
    });
    // After the offer: its reply says whether a rule approved on an earlier visit is running. A refused offer does not.
    button.oncharacteristicvaluechanged = (event: Event) => {
      if (live.current?.active) return; // beacio answers, also with this page open.
      const late = performance.now() - event.timeStamp > 2000; // pressed while the page was paused
      if (late || button.value?.getUint8(0) !== 1) return;
      light.writeValueWithResponse(REPLIES[turn.current % 2]).catch((e: Error) => setProblem(e.message));
      turn.current += 1;
    };
  };

  const answer = rule && (rule.state === 'prompt'
    ? 'Open beacio and answer there. Keep this page open until then.'
    : `Rule ${rule.state}${rule.active ? ' and running' : ''}`);
  return (
    <section>
      <button type="button"
        onClick={() => void connect().catch((e: Error) => setProblem(e.message))}>Connect lamp</button>
      {tapAgain && <button type="button"
        onClick={() => void makeOffer(offer)}>Answer with Safari closed</button>}
      <p role="status">{failure ?? answer}</p>
    </section>
  );
}
```

- Rules need iOS 26 or iPadOS 26 (iPhone and iPad only, not macOS), the beacio app and a website pass. They need neither Live Activities nor beacio opened first.
- Use a rule only for an effect that is harmless when it comes late, twice or not at all.
- While `rule.active` is true beacio answers, also with the page open, so the page must not write the reply then. While it is false only the page can answer. The hook renders again when either changes.
- A run lasts up to 8 hours. The next press then starts again with the first value, so a lamp that is still on needs a second press.
- Until the person has answered in beacio, keep the page open, connected and subscribed, and the component mounted. On every later visit the same handler makes the same offer again. Once the person has answered, the reply is `granted` or `denied` at once. If beacio refuses that later offer, the approved rule can still be answering beside this page. The complete page below checks that.
- The person stops an approved rule in beacio. It runs on after `unregister()`, `disconnect()` and page closure. An unanswered or declined offer leaves nothing running.
- A website has one background connection and one rule, for one device. Offering a rule for another device can end the first device's rule. If the person has approved a rule for another device before, say so and wait for a tap before the offer. This component does not check it. The [complete page](https://beacio.com/docs-md/recipes.md#answer-a-device-with-safari-closed) does, with the approved `device.id` in `localStorage`.

For every background call:

- A failed request returns null and a failed `list()` returns `[]`. Every failed call sets `error`. Show `error.message`: it carries beacio's own reason. `error.suggestion` is a general text.
- On a Mac `isSupported` is true, but these requests reject. Check `isMacSafari(navigator)` from `@beacio/core/detect` and hide the controls there.
- `registrations` is one hook call's own copy, so call the hook once and pass the result down. It starts empty. `{ autoFetch: true }` reads it on mount but ignores a failed read. Before you say that no connection, alert or scan is running, call `list()` and check `error`. An empty list does not mean that no rule runs.

## Components

### `<BeacioProvider>`

Required context provider. Optionally accepts a pre-configured `beacio` instance.

```tsx
import { BeacioProvider } from '@beacio/react';

// Auto-creates beacio instance
<BeacioProvider config={{ installPrompt: true, operatorName: 'MyApp' }}>
  <App />
</BeacioProvider>

// Or pass an existing instance (useful for testing)
<BeacioProvider ble={existingBleInstance}>
  <App />
</BeacioProvider>
```

Use a guided install banner only on a public route with a shareable URL. On activation the banner can save or copy the complete URL and pass it to the setup page. For a private path, query or fragment show a plain [setup link](https://beacio.com/setup) with `rel="noreferrer"` and ask the user to return manually.

Config options

| Option | Type | Default | Description |
|---|---|---|---|
| `installPrompt` | `boolean` | `false` | Shows the iOS Safari install prompt when the extension is missing. |
| `operatorName` | `string` | — | Your app's name, shown in the install prompt. |
| `startOnboardingUrl` | `string` | beacio setup flow | The prompt's setup link. |
| `appStoreUrl` | `string` | beacio App Store listing | The prompt's App Store link. |

Passing a different `ble` instance later starts over for that instance: the old instance's scan is
stopped, and `devices`, `isScanning`, `isAvailable`, `isLoading` and `error` (and `useScan()`'s state)
describe only the new one. Calls still in flight on the old instance are dropped when they settle.

### `<DeviceScanner>`

List nearby advertisements. Selecting an advertisement does not grant GATT access. For a connection, use `useConnection` or `requestDevice` from a tap and include the services your app needs.

```tsx
import { DeviceScanner } from '@beacio/react';

<DeviceScanner
  filters={[{ services: ['heart_rate'] }]}
  onDeviceSelected={(device) => setDevice(device)}
  autoConnect={false}
  maxDevices={10}
  scanDuration={30000}
/>
```

### `<InstallationWizard>`

Guides users through beacio extension installation on Safari iOS.

```tsx
import { InstallationWizard } from '@beacio/react';

<InstallationWizard
  onComplete={() => console.log('Extension installed!')}
/>
```

### Language

`<InstallationWizard>`, `<DeviceScanner>` and `<ServiceExplorer>` take `lang` and `strings`, as `showInstallBanner()` does. Without `lang` they follow the browser's language. English and German are built in; every other [language pack](https://github.com/getbeacio/beacio-sdk/tree/main/packages/core/detect#languages) is a chunk of your own build, and the component speaks English until it is loaded.

```tsx
<DeviceScanner lang="de" strings={{ components: { scanner: { title: 'Meine Geräte' } } }} />
```

A failure is shown in the pack's words for its code. The error itself goes to `console.warn`.

## Error Handling

All hooks return a `BeacioError` with `.code` and `.suggestion` fields:

```tsx
const { error } = useDevice(device);

if (error) {
  console.log(error.code);       // e.g. 'GATT_OPERATION_FAILED'
  console.log(error.suggestion);  // e.g. 'Check that the device is in range'
}
```

## TypeScript

Types are re-exported from `@beacio/core` for convenience:

```tsx
import type { BeacioDevice, BeacioError, RequestDeviceOptions } from '@beacio/react';
import type { ConnectionState, UseDeviceReturn } from '@beacio/react';
```

## Migrating from Vanilla Web Bluetooth

Wrap your app with `<BeacioProvider>` (see Quick Start), then replace direct
`navigator.bluetooth` calls with the hooks. The hooks own the connection and
subscription lifecycle and clean up automatically on unmount, so manual
`gattserverdisconnected` listeners and teardown code can be deleted.

Keep working native Web Bluetooth code when you prefer. With hooks, call `connect` from a tap and react to the connected state. Never chain `device.gatt.connect()` onto a hook's wrapper. Compare the [native example](https://beacio.com/examples-md/heart-rate.md) and [typed component](#quick-start).

### Migration map

| Vanilla Web Bluetooth | @beacio/react |
|---|---|
| `navigator.bluetooth.requestDevice(options)` | `useBluetooth().requestDevice(options)` |
| `navigator.bluetooth.getDevices()` | `useBluetooth().getDevices()` |
| `device.gatt.connect()` / `.disconnect()` | `useDevice(device).connect()` / `.disconnect()` |
| `gattserverdisconnected` listener + manual retry | `useDevice(device)` and `connect()` on the next tap |
| `server.getPrimaryServices()` | `useDevice(device).services` |
| `characteristic.readValue()` | `useCharacteristic(...).read()` |
| `characteristic.writeValue(data)` | `useCharacteristic(...).write(data)` |
| `startNotifications()` + `characteristicvaluechanged` | `useNotifications(...)` or `useCharacteristic(...).subscribe(handler)` |
| `navigator.bluetooth.requestLEScan(options)` | `useScan().start(options)` |

Migration gotchas:

- `requestDevice` must still be called from a user gesture (button click) —
  the hook does not lift that platform requirement.
- Hook state replaces module-level `device` / `server` variables; keep the
  `BeacioDevice` in React state and pass it to the other hooks.
- Errors surface both from the thrown promise and the hook's `error` field
  (a `BeacioError` with `.code` / `.suggestion`).
- Custom service classes wrapping raw characteristics usually collapse into a
  small custom hook composed from `useCharacteristic` / `useNotifications`.

## Browser Support

In Safari on iPhone or iPad, use the beacio extension. Chrome on Android and supported desktop browsers can provide standard Web Bluetooth. Check methods individually, including foreground scanning and [iOS background and peripheral features](https://beacio.com/docs-md/premium.md).

## License

MIT
