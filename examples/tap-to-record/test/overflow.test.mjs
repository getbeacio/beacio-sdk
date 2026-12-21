// Behavior tests for tap-to-record overflow latching and clearing.
// No packages to install: `node --test` from the example's folder (Node 22 or later).
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const Device = require('../device.js');
const Decoder = require('../voice-decoder.js');
const RECORD = require.resolve('../record.js');
const APP = require.resolve('../app.js');

const bytes = (text) => Uint8Array.from(text.replaceAll(' ', '').match(/../g), (h) => Number.parseInt(h, 16));
const concat = (...parts) => Uint8Array.from(parts.flatMap((p) => Array.from(p)));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const ON = bytes('3d0100 01');
const OFF = bytes('3d0100 00');
const AUDIO = concat(bytes('418000'), new Uint8Array(128).fill(0x80));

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

function load() {
  const notify = Object.assign(new Target(), {
    startNotifications: async () => {},
    stopNotifications: async () => {},
  });
  const write = {
    properties: { writeWithoutResponse: true },
    writeValueWithoutResponse: async () => {},
  };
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
    async connect() {
      device.gatt.connected = true;
    },
    disconnect() {
      if (!device.gatt.connected) return;
      device.gatt.connected = false;
      device.fire('gattserverdisconnected', { timeStamp: performance.now() });
    },
    async getPrimaryService() {
      return service;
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
    isSecureContext: true,
    VoiceDevice: Device,
    VoiceDecoder: Decoder,
    beacioIOS: { backgroundSync: { getRegistrations: async () => [], requestBackgroundConnection: async () => ({ id: 'r1', createdAt: 1, rule: new Target() }) } },
  });
  const storage = new Map();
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

  const note = (raw, age = 0) =>
    notify.fire('characteristicvaluechanged', {
      target: { value: new DataView(raw.buffer, raw.byteOffset, raw.byteLength) },
      timeStamp: performance.now() - age,
    });
  const overflow = (event) => notify.fire('beacio:overflow', event);
  const stretch = (age = 0) => { note(ON, age); note(AUDIO, age); note(OFF, age); };
  return { link: win.TapToRecord, document: page, device, elements, note, overflow, stretch };
}

test('M2: beacio:overflow arriving while recorder.current is null attaches to the next stretch only', async () => {
  const p = load();
  await p.link.connect();
  await settle();
  assert.equal(p.link.recorder.current, null);

  p.overflow({ detail: { lostCount: 12 } });
  p.stretch(4000);
  assert.equal(p.link.recorder.finished.length, 1);
  assert.equal(p.link.recorder.finished[0].overflow, true);
  assert.match(p.elements.get('stretches').innerHTML, /beacio reported values it could not keep/);

  p.stretch();
  assert.equal(p.link.recorder.finished.length, 2);
  assert.equal(Boolean(p.link.recorder.finished[1].overflow), false);
});

test('M2: latched overflow attaches even when ON, AUDIO, and OFF arrive in one packed notification', async () => {
  const p = load();
  await p.link.connect();
  await settle();

  p.overflow({});
  p.note(concat(ON, AUDIO, OFF), 5000);
  assert.equal(p.link.recorder.finished.length, 1);
  assert.equal(p.link.recorder.finished[0].overflow, true);
});

test('M2: CustomEvent with detail === null logs unknown count rather than "null"', async () => {
  const p = load();
  await p.link.connect();
  await settle();

  p.overflow({ detail: null });
  assert.match(p.elements.get('log').textContent, /some \(count not reported\)/);
  assert.doesNotMatch(p.elements.get('log').textContent, /could not keep null values/);
  p.stretch();
  assert.equal(p.link.recorder.finished[0].overflow, true);
});

test('M2: double overflow before ON marks stretch 1 only and overflow between stretches marks stretch 2 only', async () => {
  const p = load();
  await p.link.connect();
  await settle();

  p.overflow({ detail: { lostCount: 4 } });
  p.overflow({ detail: null });
  p.stretch();
  p.stretch();
  assert.equal(p.link.recorder.finished.length, 2);
  assert.equal(p.link.recorder.finished[0].overflow, true);
  assert.equal(Boolean(p.link.recorder.finished[1].overflow), false);

  // Overflow between stretch 2 (already closed) and stretch 3 marks stretch 3 only.
  p.overflow({ detail: { lostCount: 7 } });
  p.stretch();
  p.stretch();
  assert.equal(p.link.recorder.finished.length, 4);
  assert.equal(p.link.recorder.finished[2].overflow, true);
  assert.equal(Boolean(p.link.recorder.finished[3].overflow), false);
});

test('M2: beacio:overflow arriving during an open stretch marks that stretch without staining the next', async () => {
  const p = load();
  await p.link.connect();
  await settle();

  p.note(ON);
  p.note(AUDIO);
  assert.ok(p.link.recorder.current);
  p.overflow({ detail: { lostCount: 3 } });
  p.note(OFF);
  p.stretch();

  assert.equal(p.link.recorder.finished.length, 2);
  assert.equal(p.link.recorder.finished[0].overflow, true);
  assert.equal(Boolean(p.link.recorder.finished[1].overflow), false);
});

test('M2: pending overflow clears cleanly on disconnect, Stop, and Clear', async () => {
  // 1. Disconnect
  {
    const p = load();
    await p.link.connect();
    await settle();
    p.overflow({ detail: { lostCount: 5 } });
    p.document.visibilityState = 'hidden';
    p.device.gatt.disconnect();
    p.document.visibilityState = 'visible';
    await p.link.attach();
    p.stretch();
    assert.equal(Boolean(p.link.recorder.finished[0].overflow), false);
  }
  // 2. Stop
  {
    const p = load();
    await p.link.connect();
    await settle();
    p.overflow({ detail: { lostCount: 5 } });
    p.elements.get('stop').fire('click');
    await settle();
    await p.link.connect();
    p.stretch();
    assert.equal(Boolean(p.link.recorder.finished[0].overflow), false);
  }
  // 3. Clear
  {
    const p = load();
    await p.link.connect();
    await settle();
    p.stretch();
    p.overflow({ detail: { lostCount: 5 } });
    p.elements.get('clear').fire('click');
    await settle();
    p.stretch();
    assert.equal(Boolean(p.link.recorder.finished[1].overflow), false);
  }
});
