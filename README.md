<p align="center">
  <a href="https://beacio.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="design-assets/brand/banner-dark.svg">
      <img src="design-assets/brand/banner.svg" alt="beacio — Web Bluetooth for iPhone Safari" width="820">
    </picture>
  </a>
</p>

# Build a Bluetooth LE app with beacio

Safari has no built-in Web Bluetooth. The free **beacio Safari extension** provides `navigator.bluetooth` on iPhone and iPad. Existing Web Bluetooth apps can work with no code changes. The SDK is optional. Keep native support on other platforms and preserve the user's framework, visual design and BLE protocol.

[Copy the guide for your agent](https://beacio.com/docs#build-with-an-agent) · [Runnable HTML](https://beacio.com/docs-md/quickstart.md) · [Custom protocols](https://beacio.com/docs-md/recipes.md) · [Agent instructions](AGENTS.md)

For a wearable, a light or a custom controller, choose the behavior first. Stream live values from GATT or observe advertisements without connecting. For [iOS features](https://beacio.com/docs-md/premium.md), consider a connection that continues while locked, a [rule that answers the device with Safari closed](#offer-a-rule), a local alert, a bounded sequence of background writes or a phone acting as a GATT peripheral. Feature-test each method. Check the companion and [website pass](https://beacio.com/docs#registered-websites) before relying on an extra.

**Working with a device?** Check the [protocol guide and sample packets](packages/core/src/devices/README.md) for sensors, Nordic UART, blinds, lights, plugs and curtains, or bring your own documented protocol. [Try the curtain simulator](examples/curtain/). You can inspect a service locally without sending readings to an agent. The examples distinguish documented commands and synthetic tests from verified hardware.

## Zero-config with no code changes

1. [Install beacio](https://apps.apple.com/app/id6761301368) and enable the extension in Safari.
2. Allow site access on an HTTPS page and tap the app's action. Return and reload if needed.
3. For a known Heart Rate Service, subscribe to measurements after connecting. Validate each packet. Keep health readings local. [Complete page with recovery and disconnect](https://beacio.com/examples-md/heart-rate.md).

```js
// In a Connect handler. The device must be in heart-rate broadcast mode.
const device = await navigator.bluetooth.requestDevice({
  filters: [{ services: ['heart_rate'] }],
});
const server = await device.gatt.connect();
const service = await server.getPrimaryService('heart_rate');
const char = await service.getCharacteristic('heart_rate_measurement');
char.addEventListener('characteristicvaluechanged', onReading);
await char.startNotifications();
// When finished, remove onReading and call device.gatt.disconnect().
```

While Safari is in the background, iOS pauses the page. beacio keeps the values
it receives, up to a limit per tab, and the page gets them when it
runs again. If beacio had to drop values, the characteristic fires
a `beacio:overflow` event. After a longer lock, iOS may stop beacio's own
listening while the beacio app keeps the device connected. The values the device
sends meanwhile are not kept unless the site has a background registration for
the device. When the page runs again, each characteristic that missed values
fires one `beacio:overflow` event without `detail.lostCount` (the number is
unknown). `detail.lostCount` counts values beacio dropped, also to
make room for newer ones of the same characteristic. After a return it can
include values that still arrive. `event.timeStamp` is when
beacio received each value, on the page's `performance.now()` clock, so a page
can skip a value that is no longer recent:

```js
char.addEventListener('characteristicvaluechanged', (ev) => {
  if (performance.now() - ev.timeStamp < 1000) handle(ev.target.value); // skip values older than 1 s
});
```

Compare a value's time with `performance.now()` read in the handler, or with
other values' times: after the phone slept, a held value's time can lie before
a reading the page took before it was hidden.

Not every loss is reported, and a value can arrive twice. If order or completeness matters, have the device number its messages.

The other events a device causes carry their time the same way:
`advertisementreceived` (when beacio's scan received the advertisement),
`serviceadded`, `servicechanged` and `serviceremoved` (when the device's change
notice reached beacio, the same for every event of one change; after its link
was lost and restored, when beacio began checking the services), and
`gattserverdisconnected` (when the connection ended, even if the page learns of
it only when it runs again; if iOS restarted beacio meanwhile, when beacio
started again). Three ends keep the time their event was created, because the
page itself learns of them at that moment: its own `disconnect()`, a write that
could not be sent (one whose promise had resolved, or one that rejects because
beacio could not pass it on), and its own check of its connections when it is
shown again or its channel to beacio is restored, if that check finds the end
before beacio's event arrives (the page gets whichever comes first). The
`characteristicvaluechanged` that `readValue()` fires also keeps the time it
was created. Events arrive in the order beacio delivers them, not by
`timeStamp`: a service event can read earlier than a value of the same device
that arrived before it.

## LED example

Blink a Bluetooth LED from a web page, and keep it blinking with the phone locked.
[Open the demo](https://getbeacio.github.io/beacio-sdk/?v=2.2.5.1) on an iPhone with [beacio](https://beacio.com).

Use the example's LED emulator or your own documented protocol. Check the service, characteristic and command bytes for that device. Start read-only. Confirm the selected device and actions once per connection session. Persistent programs need separate consent, a duration limit and a way to stop the registration after reload. Avoid running two timers for the same light. Never use a blinking demo to control a critical device.

Use one tab: this site’s pages share one background connection. If you have an older tab open, close it and check this site’s background settings in beacio before starting again. Look for **Use one tab** under **Good to know** on the new page. After a reload, Stop removes only a background connection that matches the demo's saved lamp record. The LED keeps its last state. If the record is missing or the connection has changed, review the registrations in beacio before stopping anything.

This uses background sync, an iOS extra that needs the beacio app and a website pass for the website that calls it. Explicit background connections and companion programs need iOS 26 or iPadOS 26, Live Activities on for beacio, and a request made within 10 minutes of leaving the beacio app. See https://beacio.com/docs#api-background-sync.

A website’s 30 days start with the first request for its website pass. A private preview and a separate production origin have independent periods. Offer registration only for the exact stable production origin. Follow the [registration guide](https://beacio.com/docs#registered-websites) while intake is closed or uncertain. Send only after verifying intake is open and obtaining explicit operator approval. Email confirmation, proof of control and staff review precede activation.

The whole demo, a step-by-step guide and a Bluetooth LED emulator for a Mac or Linux computer are in
[`examples/led-continuity`](examples/led-continuity). For a background-rule page on the same site, see
[`examples/tap-to-record`](examples/tap-to-record/).

## Offer a rule

After the person approves a website's rule for a device, beacio answers that device with Safari closed and the iPhone locked, and reconnects by itself. This pauses while Bluetooth is off and after the person swipes the beacio app away. Opening beacio starts it again. The rule ends when the person removes it, or after 30 days with no use and no connection.

Rules need iOS 26 or iPadOS 26 (iPhone and iPad only, not macOS), the beacio app and a website pass. They need neither Live Activities nor beacio opened first. Use a rule only for an effect that is harmless when it comes late, twice or not at all.

Offer the rule in the same tap as Connect: after `await button.startNotifications()` call `await answerWithSafariClosed(device, button, light)`. A refused offer never ends the connection. [Complete page](https://beacio.com/docs-md/recipes.md#answer-a-device-with-safari-closed)

The page needs no consent step of its own. beacio shows the notification “Review a rule from {site}”. With its notifications off, the question waits until the person opens beacio. Say so on the page while `rule.state` is `prompt`.

```js
async function answerWithSafariClosed(device, button, light) {
  const sync = window.beacioIOS?.backgroundSync;
  if (!sync) return; // No beacio here.
  again.hidden = true;
  try {
    const made = await sync.requestBackgroundConnection({
      deviceId: device.id,
      rule: {
        when: { characteristic: button, dataPrefix: Uint8Array.of(1) },
        send: { characteristic: light, values: [Uint8Array.of(1), Uint8Array.of(0)] },
        name: 'Lamp button',
      },
    });
    const { rule } = made;
    if (!rule) { // An older beacio made a plain connection.
      await made.unregister();
      answer.textContent = 'Update beacio, then connect again.';
      return;
    }
    const show = () => { answer.textContent = rule.state + (rule.active ? ' and running' : ''); };
    rule.addEventListener('change', show);
    document.addEventListener('visibilitychange', () => { // iOS can restart beacio meanwhile. Read the status again.
      if (!document.hidden) sync.getRegistrations().catch(() => {});
    });
    show();
  } catch (error) { // No rule yet. The connection and the page go on.
    const oldTap = error.name === 'SecurityError'; // The last tap is more than 5 seconds old.
    answer.textContent = oldTap ? 'Tap once more, then answer in beacio.' : error.message;
    again.hidden = !oldTap && error.name !== 'InvalidStateError'; // The pass check may still run.
    again.onclick = () => answerWithSafariClosed(device, button, light);
  }
}
```

`button` and `light` are characteristic objects, not UUID strings. Use the bytes your device documents. `again` is a hidden button and `answer` a text element.

- **Who answers.** While `rule.active` is true beacio answers, also with the page open, so the page must not write the reply then. While it is false only your page can answer.
- **Tap.** Picking the device in beacio's chooser counts as a tap. Offer again only after a new one.
- **Until the person answers,** stay open, connected and subscribed. `stopNotifications()`, `disconnect()`, a reload or closing the tab withdraws the question.
- **On every later visit** make the same offer. It reads `granted`, or `denied` for 24 hours after Not Now, at once and without a tap.
- **Stop is in beacio.** An approved rule runs on after `unregister()`, `disconnect()` and page closure. An empty `getRegistrations()` does not mean that no rule runs.
- **Without approval** nothing runs, but `getRegistrations()` lists an entry. If a changed rule is declined, the earlier one goes on: `rule.active` stays true.
- **One device.** A website has one background connection and one rule, for one device. Offering a rule for another device can end the first device's rule. Keep the `device.id` of an approved rule in `localStorage`. If the person connects another device, say so and offer only when they tap `again`.
- **Runs.** A match writes the next value. One that comes during a write or less than 500 ms after the last one (`minimumInterval`) is skipped. Without `rule.stop` a run lasts up to 8 hours with no write limit. The next match starts a new run at the first value. With an on/off pair, a lamp that is still on then needs a second press, so set no short limits there.

A rule needs the device to itself. Where another website's rule is on the device, beacio after 2.2.5 asks the person whether to replace that rule, and the offer reads `prompt`; after Not Now, every rule offer from your site for that device reads `denied` for 24 hours while that rule stays. Where another website's program is registered for the device, the offer rejects with `InvalidStateError`. `InvalidStateError` can also mean that the website pass check is pending, that the page has not started notifications on the trigger or, up to beacio 2.2.5, that another website's rule is on the device. `NotSupportedError` carries the reason in `error.message`. See [all fields and limits](https://beacio.com/docs-md/api-reference.md#background-rules).

### Set-up writes

Some devices need a command to enable button reports after each connection. Send it from the page after
`startNotifications()` and put the same write in `rule.setup`: beacio sends it only for an approved rule. For
example, if the device needs `A0 01`, define this list at the top of the function and add `setup,` next to `when`
and `send`.

```js
const setup = [{ characteristic: light, value: Uint8Array.of(0xa0, 0x01), response: 'required' }];
```

- Supply 1 to 8 writes of 1 to 512 bytes each, within the device's write limit. `response` is `'required'` or
  `'never'`. Without it the characteristic's properties decide.
- beacio sends the whole list, in order, each time it starts listening, also after a reconnect or a device error.
  Every write must be safe to repeat. Exclude commands that toggle state, start recording, unlock a device or
  depend on a time, counter or challenge.
- If you add or change `setup`, beacio asks again. The approved rule can keep running until the person answers.

## Optional enhancements

The SDK is optional. Add it only if you want one of these:

- **Install detection and prompt.** `initBeacio` from `@beacio/core/detect`
  shows an install prompt in Safari on iPhone when the extension is missing.
  Use a guided install banner only on a public route with a shareable URL. On activation the banner can save or copy the complete URL and pass it to the setup page. For a private path, query or fragment show a plain [setup link](https://beacio.com/setup) with `rel="noreferrer"` and ask the user to return manually.

  ```ts
  import { initBeacio } from '@beacio/core/detect';

  // Only prompt when the standard API is missing.
  if (navigator.bluetooth === undefined) {
    initBeacio({ operatorName: 'YourApp' });
  }
  ```

- **Auto-reconnect.** Request the device through the `Beacio` class from
  `@beacio/core` and call `device.connect({ autoReconnect: true })`. After an
  unexpected disconnect it reconnects with backoff and restores the
  subscriptions made with `device.subscribe()`.
- **React bindings.** `@beacio/react` provides `BeacioProvider` and hooks such
  as `useBluetooth`, `useDevice` and `useCharacteristic`.

Install from npm.

```bash
npm install @beacio/core
# For the React bindings, add @beacio/react as well:
npm install @beacio/core @beacio/react
```

For TypeScript, add `@types/web-bluetooth` as a dev dependency. This SDK revision types `window.beacioIOS` and `characteristic.id` with `import type {} from '@beacio/core/global'`. Check your installed declarations and feature-detect the methods at runtime.

## Packages and imports

If older type comments suggest a separate detector package, install `@beacio/core` and import `initBeacio` from `@beacio/core/detect`. Both detection and profiles ship with core.

| Install | Import or launch |
| --- | --- |
| [`@beacio/core`](packages/core) | `Beacio`, `@beacio/core/profiles` and `@beacio/core/detect` |
| [`@beacio/react`](packages/react-sdk) | `BeacioProvider` and hooks with `@beacio/core` |
| [`@beacio/mcp`](packages/mcp) | `beacio-mcp` for stdio, `beacio` for the CLI |
| [`@beacio/skill`](packages/skill) | The named skill and offline references |

## Coding agent setup

Start with [AGENTS.md](AGENTS.md) and the [offline skill](skills/web-bluetooth-device-app/SKILL.md) or send the [quickstart](https://beacio.com/docs-md/quickstart.md) to your own agent. No server is required in your app.

**CLI availability** · For a new setup, list commands with `npx -y beacio --json`. Keep a CLI or MCP version that you already use (`beacio-mcp` → `beacio`). Reuse the launcher through `beacio`.

```bash
# Optional local MCP client command
npx -y beacio-mcp
# Optional local project check
npx -y beacio check
```

Start with [`beacio --json`](packages/mcp/README.md#local-cli). Read a matching example such as `beacio guide peripheral --json` and check for the requested role with `beacio check --intent peripheral --json`. An agent can review finished files with `beacio preview dist --json` without uploading anything.

For clients using the skills CLI, review the [skill](skills/web-bluetooth-device-app/SKILL.md) before installation. This command opts out of that CLI's anonymous telemetry.

```bash
DISABLE_TELEMETRY=1 npx skills add getbeacio/beacio-sdk --skill web-bluetooth-device-app
```

Claude Code and Codex can also load the same skill as a plugin. Check your client's `plugin --help` and ask before adding a marketplace or changing installed plugins. Pick one setup path.

```bash
# Claude Code
claude plugin install beacio --marketplace getbeacio/beacio-sdk

# Codex
codex plugin marketplace add getbeacio/beacio-sdk
codex plugin add beacio@beacio
```

Source versions track the beacio application. Check the published package release before using a new feature. If your version asks for an SDK in an otherwise working site, verify the site directly in Safari.

### Run the tools from this checkout

This repository mirrors the SDK source. Install released packages from npm. Each package keeps its `prepublishOnly` hook, which requires checks available only in the release repository.

To try a feature ahead of the published CLI, build the local tools once. From the repository root with Node.js 26 and npm, run the following commands.

```sh
npm install
npm run build:packages
node packages/mcp/dist/cli/index.js --json
```

For project commands, launch Node with the absolute path to that same file and the app directory as the working directory. Check that each returned `argv` starts with `beacio` and pass the remaining arguments individually to this launcher. No global installation is needed. The [CLI contract](packages/mcp/README.md#local-cli) covers approval and recovery.

To check the SDK itself, run `npm run typecheck:packages` and `npm run test:packages` from the repository root after building. If tests time out on a busy machine, try `VITEST_MAX_WORKERS=2 npm run test:packages`. You can also use the [standalone examples](examples/) without building the SDK.

This checkout resolves build dependencies independently, so local bundle hashes can differ from a release. For `auto.mjs` or `browser-auto.global.js`, use the matching hash from `dist/integrity.json` in the exact `@beacio/core` npm release.

## Reporting an issue

**Problem report** · Use only Docs URL, beacio version, Browser and version, OS and version, Stage, Error code, Next action. Mark missing facts as `unknown`. Preview locally before sharing. Omit private URLs, device names, identifiers, readings, payloads, user input, credentials, logs and exception text. If listed, `beacio report --help --json` shows the options for a local draft. Ask before opening its prefilled link, which sends the draft to GitHub. Ask separately before posting to the [public tracker](https://github.com/getbeacio/beacio-sdk/issues).

## License

See each package's license.
