# Background work and peripheral mode on iPhone

Use `window.beacioIOS` after site activation. Check the exact method with optional chaining. For example, `typeof window.beacioIOS?.peripheral?.advertise === 'function'`. A successful `getCapabilities()` cannot tell you whether the companion app is running or a website pass is active. Handle the actual rejection. Keep standard Web Bluetooth independent of these checks.

Use a top-level Safari tab at a stable HTTPS domain and port. The four extras below need a [website pass](https://beacio.com/docs#registered-websites). An unregistered website can try them for 30 days from the first request for its pass. The trial needs no email or form. Active registration covers the extras listed for that website. Use a domain name. An IP address, localhost or embedded page cannot use the four extras. Never submit contact details or a site without permission.

All of a website's background registrations end 30 days after its first one. Registering more does not move that date. An approved rule in use does. The website pass follows a separate schedule.

## Keep a session alive

An automatic Lock Screen hold and Live Activity can follow an open connection, with no JavaScript switch. It needs iOS 26 or iPadOS 26, Live Activities on, and the page connected within 10 minutes of leaving the beacio app.

For explicit continuity (iPhone and iPad only, not macOS) use `window.beacioIOS.backgroundSync`, called `sync` below. Pass `{ deviceId }` for a connection or `{ deviceId, program }` for a companion program. Explicit background connections and companion programs need iOS 26 or iPadOS 26, Live Activities on for beacio, and a request made within 10 minutes of leaving the beacio app.

1. Before `sync.requestBackgroundConnection({ deviceId: device.id })`, reconcile `await sync.getRegistrations()` with the app's local record of approved actions, registration IDs and target. Handles may omit device and program details. A connection-only request can retain a previous program for that device or replace another device's connection. If ownership is unclear, leave existing registrations alone and stay in the foreground.
2. Keep the connection's `createdAt` with that record. Registrations can outlive a tab. Show pending, active and stopped states. All tabs on an origin share a connection. A replacement can reuse its ID. Recheck `getRegistrations()` just before Stop. Compare type, ID and timestamp. A timestamp can repeat and removal by ID is separate from listing. If a change or concurrent tab makes ownership uncertain, use background settings in beacio. Otherwise offer Stop via `await handle.unregister()` and verify removal.
3. On return, reread state. Reacquire services, characteristics and subscriptions after reconnecting. While the page is paused, beacio keeps at most the last hour and 16 MB per site. Not every loss is reported, and a value can arrive twice. If order or completeness matters, have the device number its messages. Show missing measurements as gaps. Test lock, radio loss, return and Stop on a real phone.

## Reply to a GATT notification

After the person approves a website's rule for a device, beacio answers that device with Safari closed and the iPhone locked, and reconnects by itself. This pauses while Bluetooth is off and after the person swipes the beacio app away. Opening beacio starts it again. The rule ends when the person removes it, or after 30 days with no use and no connection.

Rules need iOS 26 or iPadOS 26 (iPhone and iPad only, not macOS), the beacio app and a website pass. They need neither Live Activities nor beacio opened first. Use a rule only for an effect that is harmless when it comes late, twice or not at all.

Offer the rule in the same tap as Connect: after `await button.startNotifications()` call `await answerWithSafariClosed(device, button, light)`. A refused offer never ends the connection.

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

`button` and `light` are characteristic objects, not UUID strings. `again` is a hidden button and `answer` a text element.

- **Who answers.** While `rule.active` is true beacio answers, also with the page open, so the page must not write the reply then. While it is false only your page can answer.
- **Tap.** Picking the device in beacio's chooser counts as a tap. Offer again only after a new one.
- **Until the person answers,** stay open, connected and subscribed. `stopNotifications()`, `disconnect()`, a reload or closing the tab withdraws the question.
- **On every later visit** make the same offer. It reads `granted`, or `denied` for 24 hours after Not Now, at once and without a tap.
- **Stop is in beacio.** An approved rule runs on after `unregister()`, `disconnect()` and page closure. An empty `getRegistrations()` does not mean that no rule runs.
- **Without approval** nothing runs, but `getRegistrations()` lists an entry. If a changed rule is declined, the earlier one goes on: `rule.active` stays true.
- **One device.** A website has one background connection and one rule, for one device. Offering a rule for another device can end the first device's rule. Keep the `device.id` of an approved rule in `localStorage`. If the person connects another device, say so and offer only when they tap `again`. Safari can delete `localStorage` after 7 days without a visit.
- **After a trial.** After the 30 days a website that is not registered can offer or change no background rule. Stop and Remove in beacio always work.
- **Errors.** `InvalidStateError`: the website pass check is pending, notifications on the trigger are not started, or another website's program (up to beacio 2.2.5 also its rule) holds the device.
- **Limits.** `dataPrefix` has 1–32 bytes, `name` 1–40 characters and `values` 1–8 different values of 1–512 bytes, written in turn. A match during a write or within `minimumInterval` (500 ms by default) is skipped.
- **Runs.** Without `stop` a run lasts up to 8 hours. The next match starts a new run at the first value. With an on/off pair, a lamp that is still on then needs a second press, so set no short limits there.
- **Set-up.** If the device needs a command after each connection, send it from the page after `startNotifications()` and put it in the rule for beacio: `setup: [{ characteristic, value }]`. It must be safe to repeat.

[Complete page](https://beacio.com/docs-md/recipes.md#answer-a-device-with-safari-closed) · [All fields](https://beacio.com/docs-md/api-reference.md#background-rules)

## Alert on data or proximity

In a user action, check `await sync.requestPermission()` for `'granted'`. Registration can succeed while delivery is suppressed. Verify delivery separately. The beacio app must be running when you register. Provide a foreground indicator when alerts are unavailable.

- **Data** — use `sync.registerCharacteristicNotifications({ deviceId, serviceUUID, characteristicUUID, condition, template })`. For a documented unsigned byte starting at offset zero, a threshold condition could be `{ decode: 'uint8', byteOffset: 0, operator: 'lt', threshold: 20 }`. A variable-width heart-rate packet cannot use this decoder reliably.
- **Proximity** — use `sync.registerBeaconScanning({ filters: [{ services: [advertisedService] }], template })`. Use a service actually advertised by that device. A name prefix alone is insufficient.
- For both, `template` includes `title` and `body`. Avoid sensitive lock-screen text. Omit the optional URL or use a clean same-origin route. Retain each registration's handle for `unregister()`.

## Schedule approved writes

For noncritical actions require explicit approval of the effect, device, timing, duration and Stop behavior. Use the live `characteristic.id` as `characteristicId`. A UUID cannot replace that handle. Supply only verified frames.

- Short runs while hidden can use `sync.declareProgram(program)` in the extension without the companion. Choose `activeWhen: 'pageHidden'`, bound `stop.afterWrites` and `stop.afterDurationMs`, and set `stop.onReturn` to `'end'` to avoid resuming on the next hide. Five minutes is the ceiling. Safari may suspend much sooner. A disconnect ends the program. The reply indicates an armed program and has no `unregister()` method.
- For a longer session, the running companion supports `sync.requestBackgroundConnection({ deviceId, program })` with `activeWhen: 'always'`, a uniform or split timer and a bounded stop. The companion writes at most once every two seconds, best effort. Explain foreground behavior too. Cancel the registration via its handle.

Confirm the [program fields and limits](https://beacio.com/docs-md/premium.md) against the shipping version before enabling writes.

## Advertise a custom service

The [offline example](quickstart.md) shows a service a second device can read. No chooser is needed. If the site is inactive, use the [activation steps](troubleshooting.md).

- Use `window.beacioIOS.peripheral`. Define the service with `addService`, then `advertise` the service UUID. Exclude private information from advertising and public reads.
- For writes, listen for `writerequest` and validate the sender, protocol, length and `event.detail.value` DataView. Reject malformed data when the value is null or `event.detail.decodeError` is set. A zero-length DataView is a distinct case.
- Track `subscriptionchange`. Use `send({ serviceUuid, characteristicUuid, value })` for subscribers. `accepted` can be true without a subscriber. `sent` means iOS accepted the update immediately. `queued` can refer to older updates. Treat `notificationready` as a chance to retry. Verify the expected bytes on the receiving central.
- Stop outgoing sends and command handling as well as calling `stopAdvertising()`. Existing connections may remain. Verify with a second central before and after Stop.
