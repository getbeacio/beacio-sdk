// Behavior tests for tap-to-record dormant-site handling, origin-conflict checks,
// offerRule() disconnect/re-entrancy guards, rule.stop bounds, and setup recovery visibility.
// No packages to install: `node --test` from the example's folder (Node 22 or later).
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Device = require('../device.js');
const Decoder = require('../voice-decoder.js');
const RECORD = require.resolve('../record.js');
const APP = require.resolve('../app.js');

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const NOT_ENABLED = () => new DOMException('User has not enabled Web Bluetooth for this origin.', 'NotFoundError');

class Target {
  #listeners = new Map();
  addEventListener(type, listener) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set());
    this.#listeners.get(type).add(listener);
  }
  removeEventListener(type, listener) {
    this.#listeners.get(type)?.delete(listener);
  }
  fire(type, event = {}) {
    for (const listener of [...(this.#listeners.get(type) ?? [])]) listener(event);
  }
}

const setGlobal = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

function load({
  registrations = [],
  storageEntries = [],
  isSecureContext = true,
  bluetooth = true,
  requestDeviceError = null,
  getRegistrationsError = null,
} = {}) {
  const offers = [];
  const activeRegistrations = [...registrations];
  let nextGetRegErr = getRegistrationsError;
  let nextReqDevErr = requestDeviceError;
  let customGetReg = null;

  const notify = Object.assign(new Target(), {
    startNotifications: async () => {},
    stopNotifications: async () => {},
  });
  const write = { properties: { writeWithoutResponse: true }, writeValueWithoutResponse: async () => {} };
  const service = {
    async getCharacteristic(uuid) {
      if (uuid === Device.NOTIFY) return notify;
      if (uuid === Device.WRITE) return write;
      throw new Error(`no characteristic ${uuid}`);
    },
  };
  const device = Object.assign(new Target(), { id: 'board-1' });
  device.gatt = {
    connected: false,
    async connect() { device.gatt.connected = true; },
    disconnect() {
      if (!device.gatt.connected) return;
      device.gatt.connected = false;
      device.fire('gattserverdisconnected', { timeStamp: performance.now() });
    },
    async getPrimaryService() { return service; },
  };

  const rule = Object.assign(new Target(), { state: 'prompt', active: false });
  const createdReg = {
    id: 'reg-1', createdAt: 1, type: 'connection', rule,
    async unregister() {
      const i = activeRegistrations.indexOf(createdReg);
      if (i >= 0) activeRegistrations.splice(i, 1);
    },
  };
  const backgroundSync = {
    async requestBackgroundConnection(init) {
      offers.push(init);
      activeRegistrations.length = 0;
      activeRegistrations.push(createdReg);
      return createdReg;
    },
    async getRegistrations() {
      if (customGetReg) return customGetReg();
      if (nextGetRegErr) throw nextGetRegErr;
      return [...activeRegistrations];
    },
  };

  const elements = new Map();
  const makeEl = (id) =>
    Object.assign(new Target(), {
      id, textContent: '', innerHTML: '', disabled: false, hidden: false, paused: true, href: '', value: '8',
      removeAttribute() {}, load() {},
    });
  const page = Object.assign(new Target(), {
    visibilityState: 'visible',
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
  });
  const win = Object.assign(new Target(), {
    isSecureContext, VoiceDevice: Device, VoiceDecoder: Decoder,
    beacioIOS: { backgroundSync },
  });
  const storage = new Map(storageEntries);
  const realInterval = globalThis.setInterval;
  setGlobal('window', win);
  setGlobal('document', page);
  setGlobal('confirm', () => true);
  setGlobal('localStorage', {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  });
  setGlobal('indexedDB', { open: () => ({}) });
  setGlobal('navigator', bluetooth
    ? { bluetooth: { async requestDevice() { if (nextReqDevErr) throw nextReqDevErr; return device; } } }
    : {});

  globalThis.setInterval = () => {};
  try {
    delete require.cache[RECORD];
    require(RECORD);
    delete require.cache[APP];
    require(APP);
  } finally {
    globalThis.setInterval = realInterval;
  }

  return {
    link: win.TapToRecord, window: win, activeRegistrations, offers, elements,
    setGetRegistrationsError: (e) => { nextGetRegErr = e; },
    setRequestDeviceError: (e) => { nextReqDevErr = e; },
    setGetRegistrationsImpl: (fn) => { customGetReg = fn; },
  };
}

test('dormant initial load keeps #setup hidden; dormant reload with saved registration shows #setup', async () => {
  const first = load({ getRegistrationsError: NOT_ENABLED() });
  await settle();
  assert.equal(first.elements.get('setup').hidden, true);

  const wrongName = load({ requestDeviceError: new Error('User has not enabled Web Bluetooth for this origin.') });
  await settle();
  await assert.rejects(() => wrongName.link.connect());
  assert.equal(wrongName.elements.get('setup').hidden, true);

  let unregisters = 0;
  const savedRule = Object.assign(new Target(), { state: 'granted', active: true });
  const savedReg = { id: 'reg-late', createdAt: 77, type: 'connection', rule: savedRule, async unregister() { unregisters += 1; } };
  const reload = load({
    registrations: [savedReg],
    storageEntries: [['voice-registration', 'reg-late 77']],
    getRegistrationsError: NOT_ENABLED(),
  });
  await settle();
  assert.equal(reload.elements.get('setup').hidden, false);
  assert.equal(reload.elements.get('stop').hidden, false);

  reload.setGetRegistrationsError(null);
  await reload.link.connect();
  await settle();
  assert.equal(reload.link.rule, savedRule);
  assert.equal(reload.elements.get('setup').hidden, true);
  reload.elements.get('stop').fire('click');
  await settle();
  assert.equal(unregisters, 1);
});

test('offerRule() aborts if Stop/disconnect occurs during getRegistrations() and prevents re-entry', async () => {
  let resolveListing;
  const p = load();
  await p.link.connect();
  await settle();
  p.setGetRegistrationsImpl(() => new Promise((resolve) => { resolveListing = resolve; }));

  const firstOffer = p.link.offerRule();
  const secondOffer = p.link.offerRule();
  assert.equal(p.elements.get('offer').disabled, true);
  p.elements.get('stop').fire('click');
  await settle();
  resolveListing([]);
  await Promise.all([firstOffer, secondOffer]);

  assert.equal(p.offers.length, 0);
  assert.equal(p.link.linked(), false);
});

test('foreign connection hides #offer, refuses overwrite, and clears stale own rule on replacement', async () => {
  let foreignUnregisters = 0;
  const ledConn = { id: 'led-1', createdAt: 100, type: 'connection', async unregister() { foreignUnregisters += 1; } };
  const p = load({ registrations: [ledConn] });
  await settle();
  await p.link.connect();
  await settle();

  assert.equal(p.elements.get('offer').hidden, true);
  assert.match(p.elements.get('rule').textContent, /another page on this site/i);
  await p.link.offerRule();
  assert.equal(p.offers.length, 0);
  assert.match(p.elements.get('rule').textContent, /^Rule: not added\./);

  p.elements.get('stop').fire('click');
  await settle();
  assert.equal(foreignUnregisters, 0);

  const p2 = load();
  await p2.link.connect();
  await settle();
  await p2.link.offerRule();
  assert.ok(p2.link.rule);
  p2.activeRegistrations.length = 0;
  p2.activeRegistrations.push(ledConn);
  p2.window.fire('beacio:extension:ready');
  await settle();
  assert.equal(p2.link.rule, null);
  assert.equal(p2.link.otherConnection, ledConn);
  assert.equal(p2.elements.get('offer').hidden, true);
  assert.match(p2.elements.get('rule').textContent, /another page on this site/i);
});

test('offerRule() includes explicit rule.stop bounds matching BackgroundRuleStopInit', async () => {
  const p = load();
  await p.link.connect();
  await settle();
  await p.link.offerRule();
  assert.equal(p.offers.length, 1);
  const { stop } = p.offers[0].rule;
  assert.deepEqual(stop, { afterWrites: 100, afterDuration: 3_600_000 });
  assert.equal(Object.hasOwn(stop, 'afterDurationMs'), false);
});

test('setup recovery visibility: hidden when ready; visible with beacio.com/setup for insecure, missing API, and NotFoundError', async () => {
  const ok = load();
  await settle();
  assert.equal(ok.elements.get('setup').hidden, true);

  const http = load({ isSecureContext: false });
  await settle();
  assert.equal(http.elements.get('setup').hidden, false);
  assert.match(http.elements.get('setup-text').textContent, /HTTPS/i);
  assert.equal(http.elements.get('setup-link').href, 'https://beacio.com/setup');
  await http.link.connect();
  assert.equal(http.link.linked(), false);

  const noBt = load({ bluetooth: false });
  await settle();
  assert.equal(noBt.elements.get('setup').hidden, false);
  assert.match(noBt.elements.get('setup-text').textContent, /Safari/i);
  assert.equal(noBt.elements.get('setup-link').href, 'https://beacio.com/setup');
  await noBt.link.connect();
  assert.equal(noBt.link.linked(), false);

  const dormant = load({ requestDeviceError: NOT_ENABLED() });
  await settle();
  assert.equal(dormant.elements.get('setup').hidden, true);
  await assert.rejects(() => dormant.link.connect(), /User has not enabled Web Bluetooth for this origin\./);
  assert.equal(dormant.elements.get('setup').hidden, false);
  assert.match(dormant.elements.get('setup-text').textContent, /Enable Web Bluetooth/);
  assert.equal(dormant.elements.get('setup-link').href, 'https://beacio.com/setup');
  dormant.setRequestDeviceError(null);
  await dormant.link.connect();
  await settle();
  assert.equal(dormant.elements.get('setup').hidden, true);
});
