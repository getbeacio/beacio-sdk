import { page } from './app-page.js';

/**
 * One tap connects, subscribes and offers the rule. beacio itself asks the person, once. On a later visit the
 * same tap offers the same rule again, and beacio answers from the person's earlier decision without asking.
 */
export function backgroundRulePage() {
  return page(
    'Answer a device with Safari closed',
    `<p>Demo protocol: the device sends 01 when its button is pressed, and gets 01, then 00, in turn. This page answers while it is open. With your approval beacio answers, also with Safari closed and the iPhone locked. Replace the UUIDs and bytes with your device’s documented protocol. Use a rule only for an effect that is harmless when it comes late, twice or not at all.</p>
<p>The rule needs iOS 26 or iPadOS 26 and the beacio app. beacio asks you once. To stop the rule later, open beacio and tap Stop. A website has one rule, for one device.</p>
<button id="start">Connect device</button>
<button id="stop" disabled>Disconnect</button>
<button id="again" hidden></button>
<button id="demo">Simulate a press</button>
<output id="rule" aria-live="polite"></output>`,
    `function supported() { return typeof navigator.bluetooth?.requestDevice === 'function'; }
const SERVICE = '6dc33a10-34f0-420b-9379-a9fb5a66bfbd';
const BUTTON = '6dc33a11-34f0-420b-9379-a9fb5a66bfbd'; // notifies 01 on a press
const LIGHT = '6dc33a12-34f0-420b-9379-a9fb5a66bfbd'; // 01 switches on, 00 switches off
const PRESS = 0x01;
const REPLIES = [Uint8Array.of(1), Uint8Array.of(0)];
// Which notification counts, and what is written back, in turn. Both characteristics are on the same device.
const ruleFor = (button, light) => ({
  when: { characteristic: button, dataPrefix: Uint8Array.of(PRESS) },
  send: { characteristic: light, values: REPLIES },
  name: 'Demo button',
});
const again = byId('again');
const say = text => { byId('rule').textContent = text; };
const key = 'beacio.rule-device'; // One for the whole website, as its rule is.
let device, cleanup, unfollow, running;
let session = 0;

byId('demo').onclick = () => show('Simulated · Button pressed. beacio would send 01, after the next press 00.');

const HERE = 'This page answers while it is open.';
function describe({ state, active }) {
  if (state === 'granted') {
    return active ? 'On. beacio answers this device, also with Safari closed. To stop it, open beacio and tap Stop.'
      : 'Approved, not running right now. ' + HERE + ' If you stopped it, tap Turn On in beacio, then connect here again.';
  }
  return (state === 'denied' ? 'Declined in beacio. beacio can ask again after 24 hours. '
    : 'Open beacio and answer its question. Keep this page open and connected until then. ') +
    (active ? 'The earlier rule keeps running.' : HERE);
}
function askForTap(label, reason, action) {
  say(reason);
  again.textContent = label;
  again.onclick = action;
  again.hidden = false;
}
// The device whose rule the person approved. Without storage the page forgets it and never asks first.
function ruleDevice(id) {
  try {
    if (id) localStorage.setItem(key, id);
    return localStorage.getItem(key);
  } catch { return null; }
}

async function offer(run, target, button, light, confirmed = false) {
  const sync = window.beacioIOS?.backgroundSync;
  if (typeof sync?.requestBackgroundConnection !== 'function') {
    return say(HERE + ' With Safari closed it takes the beacio app on an iPhone or iPad with iOS 26 or later.');
  }
  const retry = () => offer(run, target, button, light, true);
  const other = ruleDevice();
  if (!confirmed && other && other !== target.id) {
    return askForTap('Use this device instead', 'Your rule may still be on for another device. If you go on, that rule can end.', retry);
  }
  again.hidden = true;
  say('Asking beacio…');
  const follow = rule => {
    let answered = false;
    const update = () => {
      running = rule.active;
      if (answered && rule.state === 'prompt') {
        return askForTap('Ask again', 'beacio has no answer for this rule any more. ' + HERE, retry);
      }
      answered = rule.state !== 'prompt';
      if (rule.state === 'granted') ruleDevice(target.id);
      again.hidden = true;
      say(describe(rule));
    };
    unfollow?.();
    rule.addEventListener('change', update);
    unfollow = () => rule.removeEventListener('change', update);
    update();
  };
  try {
    const made = await sync.requestBackgroundConnection({ deviceId: target.id, rule: ruleFor(button, light) });
    if (!made.rule) made.unregister().catch(() => {}); // An older beacio made a plain background connection instead.
    if (run !== session) return;
    if (made.rule) return follow(made.rule);
    say(HERE + ' This version of beacio has no rules. Update beacio, then connect again.');
  } catch (err) {
    // A rule approved for this device earlier can go on although beacio takes no new offer. Then follow it.
    const list = running && err.name !== 'SecurityError' ? await sync.getRegistrations().catch(() => []) : [];
    if (run !== session) return;
    const earlier = list.find(item => item.rule)?.rule;
    if (earlier) return follow(earlier);
    switch (err.name) {
      // Only an offer that asks the person needs a tap, and the last one is more than 5 seconds old.
      case 'SecurityError': return askForTap('Let beacio answer', 'Connected. Tap once more, so that beacio can ask you.', retry);
      case 'NotSupportedError':
        if (running) return askForTap('Answer from this page', 'The rule you approved may still answer. ' + err.message, () => { running = false; again.hidden = true; say(HERE); });
        return say(HERE + ' No rule here: ' + (err.message || 'it needs iOS 26 or later and a website pass.'));
      case 'InvalidStateError': return askForTap('Try again', 'Not ready yet, or another website uses this device in the background. Try again in a moment. If that does not help, remove the other website in beacio.', retry);
      default: return askForTap('Try again', err.message || failure(err, 'the offer'), retry);
    }
  }
}
function release() {
  ++session;
  cleanup?.();
  cleanup = null;
  unfollow?.();
  unfollow = null;
  running = false;
  device = null;
  again.hidden = true;
  say('');
  start.disabled = false;
  stop.disabled = true;
  byId('demo').disabled = false;
}
function disconnect(message = 'Disconnected. A rule that is on in beacio goes on without this page. To stop it, open beacio and tap Stop.') {
  const current = device;
  release();
  show(current ? message : 'Selection ended. Tap again to choose a device.');
  current?.gatt?.disconnect();
}
stop.onclick = () => disconnect();
// iOS can restart beacio while the person answers there. One read on return brings the rule's status.
document.addEventListener('visibilitychange', () => {
  if (unfollow && !document.hidden) window.beacioIOS.backgroundSync.getRegistrations().catch(() => {});
});
window.addEventListener('pagehide', () => {
  if (start.disabled) disconnect();
});

start.onclick = async () => {
  if (!refresh() || start.disabled) return;
  start.disabled = true;
  byId('demo').disabled = true;
  const run = ++session;
  let stage = 'chooser';
  try {
    const selected = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [SERVICE] });
    if (run !== session) return;
    stage = 'connection';
    device = selected;
    const lost = () => {
      if (run !== session) return;
      release();
      show('Connection lost. A rule that is on in beacio goes on without this page. Tap Connect device to connect again.');
    };
    device.addEventListener('gattserverdisconnected', lost);
    cleanup = () => selected.removeEventListener('gattserverdisconnected', lost);
    stop.disabled = false;
    show('Connecting…');
    const server = await selected.gatt.connect();
    if (run !== session) {
      const reused = device === selected || device?.gatt === selected.gatt || device?.gatt === server ||
        (selected.id && device?.id === selected.id);
      if (!reused && server.connected) selected.gatt.disconnect();
      return;
    }
    stage = 'service discovery';
    const service = await server.getPrimaryService(SERVICE);
    if (run !== session) return;
    const button = await service.getCharacteristic(BUTTON);
    if (run !== session) return;
    const light = await service.getCharacteristic(LIGHT);
    if (run !== session) return;
    stage = 'subscription';
    let turn = 0;
    running = ruleDevice() === selected.id; // A rule approved on an earlier visit may be answering already.
    const pressed = event => {
      if (run !== session || event.target.value?.getUint8(0) !== PRESS) return;
      show('Button pressed.');
      // beacio answers while its rule runs, also with this page open. A press from before a return is too old.
      if (running || performance.now() - event.timeStamp > 2000) return;
      // The person connected the device for this harmless reply. A critical write needs its own confirmation.
      light.writeValueWithResponse(REPLIES[turn++ % REPLIES.length])
        .catch(err => { if (run === session) show(failure(err, 'the reply')); });
    };
    button.addEventListener('characteristicvaluechanged', pressed);
    cleanup = () => {
      selected.removeEventListener('gattserverdisconnected', lost);
      button.removeEventListener('characteristicvaluechanged', pressed);
    };
    await button.startNotifications();
    if (run !== session) return;
    if (!server.connected) return lost();
    show('Connected to ' + (selected.name || 'the device') + '.');
    await offer(run, selected, button, light);
  } catch (err) {
    if (run !== session) return;
    if (device) disconnect();
    show(failure(err, stage));
  } finally {
    if (run === session && !device) release();
  }
};`,
    { unavailable: 'Bluetooth device selection is unavailable here. Simulate a press to try it.' },
  );
}
