// Behavior tests for tap-to-record Stop/unregister lifecycle, Swift post-reload shapes,
// storage-blocked ownership, and background-stop error handling.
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

class Target {
  #listeners = new Map();
  addEventListener(type, listener) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set());
    this.#listeners.get(type).add(listener);
  }
  removeEventListener(type, listener) {
    this.#listeners.get(type)?.delete(listener);
  }
  listenerCount(type) {
    return this.#listeners.get(type)?.size ?? 0;
  }
  fire(type, event = {}) {
    for (const listener of [...(this.#listeners.get(type) ?? [])]) listener(event);
  }
}

const setGlobal = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

function load({
  registrations = [],
  storageEntries = [],
  throwingStorage = false,
  sync = true,
  unregisterError = null,
} = {}) {
  const offers = [];
  let stopNotificationsCalls = 0;
  let disconnectCalls = 0;
  let connectCalls = 0;
  let unregisterCalls = 0;
  const activeRegistrations = [...registrations];

  const notify = Object.assign(new Target(), {
    startNotifications: async () => {},
    async stopNotifications() { stopNotificationsCalls += 1; },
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
    async connect() { connectCalls += 1; device.gatt.connected = true; },
    disconnect() {
      disconnectCalls += 1;
      if (!device.gatt.connected) return;
      device.gatt.connected = false;
      device.fire('gattserverdisconnected', { timeStamp: performance.now() });
    },
    async getPrimaryService() { return service; },
  };

  let nextUnregErr = unregisterError;
  const rule = Object.assign(new Target(), { state: 'prompt', active: false });
  const createdReg = {
    id: 'reg-1', createdAt: 1, type: 'connection', rule,
    async unregister() {
      unregisterCalls += 1;
      if (nextUnregErr) throw nextUnregErr;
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
    isSecureContext: true, VoiceDevice: Device, VoiceDecoder: Decoder,
    beacioIOS: sync ? { backgroundSync } : undefined,
  });
  const storage = new Map(storageEntries);
  const blocked = () => { throw new DOMException('Blocked', 'SecurityError'); };
  const realInterval = globalThis.setInterval;
  setGlobal('window', win);
  setGlobal('document', page);
  setGlobal('confirm', () => true);
  setGlobal('localStorage', throwingStorage
    ? { getItem: blocked, setItem: blocked, removeItem: blocked }
    : { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) });
  setGlobal('indexedDB', { open: () => ({}) });
  setGlobal('navigator', { bluetooth: { requestDevice: async () => device } });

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
    link: win.TapToRecord, device, notify, rule, offers, elements, storage,
    setUnregisterError: (e) => { nextUnregErr = e; },
    counts: () => ({
      stopNotifications: stopNotificationsCalls, disconnect: disconnectCalls,
      connect: connectCalls, unregister: unregisterCalls,
    }),
  };
}

test('Stop stops notifications, disconnects without reconnecting, unregisters, and clears state', async () => {
  const p = load();
  await settle();
  assert.equal(p.elements.get('stop').hidden, true);
  await p.link.connect();
  await settle();
  assert.equal(p.elements.get('stop').hidden, false);

  await p.link.offerRule();
  p.rule.state = 'granted';
  p.rule.active = true;
  p.rule.fire('change');
  const connectsBefore = p.counts().connect;

  p.elements.get('stop').fire('click');
  await settle();

  assert.equal(p.counts().stopNotifications, 1);
  assert.equal(p.counts().disconnect, 1);
  assert.equal(p.counts().connect, connectsBefore);
  assert.equal(p.counts().unregister, 1);
  assert.equal(p.notify.listenerCount('characteristicvaluechanged'), 0);
  assert.equal(p.notify.listenerCount('beacio:overflow'), 0);
  assert.equal(p.link.linked(), false);
  assert.equal(p.link.device, null);
  assert.equal(p.link.rule, null);
  assert.equal(p.storage.has('voice-registration'), false);
  assert.equal(p.elements.get('coding').disabled, false);
  assert.equal(p.elements.get('stop').hidden, true);
  assert.equal(p.elements.get('connect').textContent, 'Connect');
});

test('post-reload registration without rule field (Swift prompt/denied/lapsed shape) is recognized as own', async () => {
  let unregisters = 0;
  const savedReg = { id: 'reg-prompt', createdAt: 42, type: 'connection', async unregister() { unregisters += 1; } };
  const p = load({ registrations: [savedReg], storageEntries: [['voice-registration', 'reg-prompt 42']] });
  await settle();

  assert.equal(p.link.otherConnection, null);
  assert.equal(p.link.rule, null);
  assert.equal(p.elements.get('stop').hidden, false);

  await p.link.connect();
  await settle();
  assert.equal(p.elements.get('offer').hidden, false);
  await p.link.offerRule();
  assert.equal(p.offers.length, 1);

  const p2 = load({ registrations: [savedReg], storageEntries: [['voice-registration', 'reg-prompt 42']] });
  await settle();
  p2.elements.get('stop').fire('click');
  await settle();
  assert.equal(unregisters, 1);
  assert.equal(p2.storage.has('voice-registration'), false);
  assert.equal(p2.elements.get('stop').hidden, true);
});

test('after reload with active rule field, Stop unregisters and detaches change listener', async () => {
  let unregisters = 0;
  const savedRule = Object.assign(new Target(), { state: 'granted', active: true });
  const savedReg = { id: 'reg-saved', createdAt: 42, type: 'connection', rule: savedRule, async unregister() { unregisters += 1; } };
  const p = load({ registrations: [savedReg], storageEntries: [['voice-registration', 'reg-saved 42']] });
  await settle();
  assert.equal(p.link.rule, savedRule);
  assert.equal(p.elements.get('stop').hidden, false);

  p.elements.get('stop').fire('click');
  await settle();
  assert.equal(unregisters, 1);
  assert.equal(p.link.rule, null);
  assert.equal(p.storage.has('voice-registration'), false);
  assert.equal(p.elements.get('stop').hidden, true);
  assert.equal(savedRule.listenerCount('change'), 0);
});

test('post-reload Stop when beacioIOS is unavailable keeps saved key, keeps #stop visible, and shows visible error', async () => {
  const p = load({ sync: false, storageEntries: [['voice-registration', 'reg-1 1']] });
  await settle();
  assert.equal(p.elements.get('stop').hidden, false);

  p.elements.get('stop').fire('click');
  await settle();

  assert.equal(p.storage.get('voice-registration'), 'reg-1 1');
  assert.equal(p.elements.get('stop').hidden, false);
  assert.match(p.elements.get('rule').textContent, /Could not stop the background connection/i);
  assert.doesNotMatch(p.elements.get('log').textContent, /  stopped\n/);
});

test('throwing localStorage still lets same-session Stop recognize own registration and call unregister()', async () => {
  const p = load({ throwingStorage: true });
  await settle();
  await p.link.connect();
  await settle();
  await p.link.offerRule();
  assert.equal(p.offers.length, 1);
  assert.equal(p.elements.get('stop').hidden, false);

  p.elements.get('stop').fire('click');
  await settle();
  assert.equal(p.counts().unregister, 1);
  assert.equal(p.link.rule, null);
  assert.equal(p.elements.get('stop').hidden, true);
});

test('failed unregister() keeps Stop visible, surfaces visible failure on #rule, and does not log stopped', async () => {
  const p = load({ unregisterError: new Error('IPC failed') });
  await p.link.connect();
  await settle();
  await p.link.offerRule();

  p.elements.get('stop').fire('click');
  await settle();

  assert.equal(p.storage.get('voice-registration'), 'reg-1 1');
  assert.equal(p.elements.get('stop').hidden, false);
  assert.match(p.elements.get('rule').textContent, /Could not stop the background connection/);
  assert.doesNotMatch(p.elements.get('log').textContent, /  stopped\n/);

  p.setUnregisterError(null);
  p.elements.get('stop').fire('click');
  await settle();
  assert.equal(p.storage.has('voice-registration'), false);
  assert.equal(p.elements.get('stop').hidden, true);
  assert.match(p.elements.get('log').textContent, /  stopped\n/);
});
