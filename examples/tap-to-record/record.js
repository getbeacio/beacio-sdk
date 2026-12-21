// Tap to record: Bluetooth layer (standard Web Bluetooth + beacio backgroundSync and beacio:overflow).
// app.js draws the page; device.js holds the board's wire format; voice-decoder.js decodes audio stretches.
'use strict';
(function () {
  const Device = window.VoiceDevice;
  const D = window.VoiceDecoder;

  const START = Device.writes.start([1, 0, 0]); // microphone on, LED red
  const STOP = Device.writes.stop([0, 1, 0]); // microphone off, LED green
  const RULE_MAX_WRITES = 100;
  const RULE_MAX_DURATION_MS = 60 * 60 * 1000;
  const NOT_ENABLED = 'User has not enabled Web Bluetooth for this origin.';
  const REG_KEY = 'voice-registration';
  const OTHER_SITE_MSG = "Another page on this site already holds this site's background connection. Stop it there or remove it in beacio's Settings, then try again.";

  const readStore = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const writeStore = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const removeStore = (k) => {
    try {
      if (typeof localStorage.removeItem === 'function') localStorage.removeItem(k);
      else localStorage.setItem(k, '');
    } catch {}
  };

  let chosen = Device.CODINGS[readStore('voice-khz') === '16' ? 16 : 8];

  let device = null;
  let notify = null;
  let write = null;
  let attaching = false;
  let stopping = false;
  let offering = false;
  let board = null; // microphone: true on, false off, null unknown
  let rule = null; // rule status ({ state, active })
  let ruleFrom = '';
  let ruleListener = null;
  let ownRegistration = null;
  let ownKey = null; // in-memory "<id> <createdAt>" ownership key (also works if localStorage throws)
  let otherConnection = null;
  let refused = null; // { name, message, local? }
  let stopError = null;
  let notEnabled = false;
  let pendingOverflow = false; // latched when beacio:overflow arrives with recorder.current === null
  let taps = 0;
  let pendingTap = null;
  let lastDelivery = 0;
  let lastAudio = 0;
  let lastAsk = 0;
  const recorder = new D.Recorder(chosen);

  const $ = (id) => document.getElementById(id);
  const ruleApi = () => window.beacioIOS?.backgroundSync;
  const ruleActive = () => !!(rule && rule.active);
  const linked = () => !!(device && device.gatt.connected && notify && write);
  const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour12: false });
  const isNotEnabled = (error) => error?.name === 'NotFoundError' && error?.message === NOT_ENABLED;
  const hasValidId = (r) =>
    !!(r && typeof r.id === 'string' && r.id.length > 0 && Number.isSafeInteger(r.createdAt) && r.createdAt >= 0);
  const page = { paint() {} };
  const paint = () => page.paint();

  const savedKey = () => readStore(REG_KEY) || null;
  const hasOwnRecord = () => !!(savedKey() || ownKey || ownRegistration);
  const isMine = (r) => {
    const key = savedKey() || ownKey;
    return !!(key && r && r.type === 'connection' && hasValidId(r) && key === `${r.id} ${r.createdAt}`);
  };
  function setupReason() {
    if (!window.isSecureContext) return 'insecure';
    if (typeof navigator.bluetooth?.requestDevice !== 'function') return 'unavailable';
    return notEnabled ? 'not-enabled' : null;
  }
  const canStop = () => !!(linked() || device || attaching || hasOwnRecord());
  const clearOverflow = () => { pendingOverflow = false; };

  function log(text) {
    const el = $('log');
    el.textContent = `${clock(Date.now())}  ${text}\n${el.textContent}`.slice(0, 8000);
  }

  // Connect & Stop

  async function connect() {
    if (!window.isSecureContext || typeof navigator.bluetooth?.requestDevice !== 'function') {
      log(`connect: ${!window.isSecureContext ? 'HTTPS required' : 'navigator.bluetooth unavailable'}`);
      paint();
      return;
    }
    try {
      device = await navigator.bluetooth.requestDevice({ filters: [{ services: [Device.SERVICE] }] });
      notEnabled = false;
    } catch (error) {
      if (isNotEnabled(error)) notEnabled = true;
      paint();
      throw error;
    }
    device.addEventListener('gattserverdisconnected', onDisconnected);
    $('coding').disabled = true;
    await attach();
  }

  async function detachNotify(n) {
    if (!n) return;
    n.removeEventListener('characteristicvaluechanged', onValue);
    n.removeEventListener('beacio:overflow', onOverflow);
    if (typeof n.stopNotifications === 'function') await n.stopNotifications().catch(() => {});
  }

  // Also reconnects the page's link (no chooser: the board is already granted).
  async function attach() {
    if (attaching || !device) return;
    const target = device;
    attaching = true;
    try {
      await target.gatt.connect();
      if (device !== target) return;
      const service = await target.gatt.getPrimaryService(Device.SERVICE);
      if (device !== target) return;
      const n = await service.getCharacteristic(Device.NOTIFY);
      const w = await service.getCharacteristic(Device.WRITE);
      if (device !== target) return;
      n.removeEventListener('characteristicvaluechanged', onValue);
      n.addEventListener('characteristicvaluechanged', onValue); // listen before startNotifications: nothing is missed
      n.removeEventListener('beacio:overflow', onOverflow);
      n.addEventListener('beacio:overflow', onOverflow);
      await n.startNotifications();
      if (device !== target) { await detachNotify(n); return; }
      notify = n;
      write = w;
      await send(Device.writes.tapOn());
      await send(Device.writes.coding(chosen)); // a running microphone refuses it, and the board says its own coding
      await ask();
      await syncRegistrations({ passive: false }).catch(() => {});
      log(`link connected; asked the board for ${chosen.label}`);
    } finally {
      attaching = false;
      paint();
    }
  }

  async function send(bytes) {
    if (!write) throw new Error('not connected');
    if (write.properties.writeWithoutResponse) await write.writeValueWithoutResponse(bytes);
    else await write.writeValueWithResponse(bytes);
  }

  async function ask() {
    lastAsk = performance.now();
    await send(Device.writes.questions());
  }

  // The page's own link ended. With an active rule, beacio's app keeps its own connection to the board.
  function onDisconnected(event) {
    recorder.close(event.timeStamp, 'link ended');
    pendingOverflow = false;
    notify = null;
    write = null;
    board = null;
    log(`link ended (${Math.round(performance.now() - event.timeStamp)} ms ago)`);
    paint();
    if (document.visibilityState === 'visible' && device && !stopping) attach().catch(() => paint());
  }

  async function listConnections(sync, reportDormant) {
    let list;
    try {
      list = await sync.getRegistrations();
      notEnabled = false;
    } catch (error) {
      if (isNotEnabled(error) && reportDormant) notEnabled = true;
      paint();
      throw error;
    }
    const connections = list.filter((r) => r.type === 'connection');
    return {
      mine: connections.find(isMine) ?? null,
      foreign: connections.find((r) => !isMine(r)) ?? null,
    };
  }

  function clearOwnState() {
    removeStore(REG_KEY);
    ownKey = null;
    ownRegistration = null;
    otherConnection = null;
    refused = null;
    stopError = null;
    unfollow();
  }

  function adoptForeign(foreign) {
    clearOwnState();
    otherConnection = foreign;
    if (foreign.rule) follow(foreign.rule, 'offered earlier on this site, maybe by another page');
  }

  async function unregisterOwn() {
    const sync = ruleApi();
    let target = ownRegistration;
    if (typeof sync?.getRegistrations === 'function') {
      const { mine, foreign } = await listConnections(sync, true);
      if (mine) target = mine;
      else if (foreign) {
        adoptForeign(foreign);
        log("background connection belongs to another page on this site; check beacio's Settings");
        return;
      }
    } else if (typeof target?.unregister !== 'function') {
      throw new Error('background sync unavailable');
    }
    if (typeof target?.unregister === 'function') await target.unregister();
    clearOwnState();
  }

  async function stop() {
    if (stopping) return;
    stopping = true;
    stopError = null;
    paint();
    let backgroundFailed = false;
    try {
      recorder.close(performance.now(), 'stopped');
      pendingOverflow = false;
      pendingTap = null;
      const n = notify;
      const d = device;
      notify = null;
      write = null;
      board = null;
      device = null;
      $('coding').disabled = false;
      await detachNotify(n);
      if (d) {
        d.removeEventListener('gattserverdisconnected', onDisconnected);
        if (typeof d.gatt?.disconnect === 'function') d.gatt.disconnect();
      }
      if (hasOwnRecord()) {
        try { await unregisterOwn(); }
        catch (error) {
          backgroundFailed = true;
          if (isNotEnabled(error)) notEnabled = true;
          stopError = isNotEnabled(error)
            ? "Could not stop the background connection: enable Web Bluetooth for this site in Safari, then tap Stop again, or check beacio's Settings."
            : `Could not stop the background connection (${error.message || error.name}). Tap Stop again or check beacio's Settings.`;
          log(`stop: could not unregister background connection: ${error.name} ${error.message}`);
        }
      } else {
        refused = null;
      }
      if (!backgroundFailed) log('stopped');
    } finally {
      stopping = false;
      paint();
    }
  }

  document.addEventListener('visibilitychange', () => {
    log(`page ${document.visibilityState}`);
    if (document.visibilityState !== 'visible' || !device) return;
    if (!device.gatt.connected) attach().catch(() => paint());
    else if (write) ask().catch(() => {});
  });

  // Background rule

  async function offerRule() {
    const sync = ruleApi();
    if (offering || !linked() || typeof sync?.requestBackgroundConnection !== 'function') return;
    const targetDevice = device;
    const targetNotify = notify;
    const targetWrite = write;
    const sameLink = () => linked() && device === targetDevice && notify === targetNotify && write === targetWrite;
    offering = true;
    refused = null;
    stopError = null;
    paint();
    try {
      if (typeof sync.getRegistrations === 'function') {
        let foreign;
        try { ({ foreign } = await listConnections(sync, true)); }
        catch (error) {
          if (!sameLink()) return;
          refused = {
            name: error.name,
            local: true,
            message: "Could not check this site's existing background connections. Check beacio's Settings and try again.",
          };
          log(`the rule was not offered: ${error.name} ${error.message}`);
          return;
        }
        if (!sameLink()) return;
        if (foreign) {
          otherConnection = foreign;
          if (foreign.rule && !rule) follow(foreign.rule, 'offered earlier on this site, maybe by another page');
          refused = { name: 'OriginConflict', local: true, message: OTHER_SITE_MSG };
          log('the rule was not offered: another page on this site already holds a background connection');
          return;
        }
        otherConnection = null;
      }
      if (!sameLink()) return;
      // The rule writes its values in turn, from the first ("start"): have the board not recording when it begins.
      if (board) send(STOP).catch(() => {});
      const init = {
        deviceId: targetDevice.id,
        rule: {
          when: { characteristic: targetNotify, dataPrefix: Device.tapFilter.dataPrefix, mask: Device.tapFilter.mask },
          send: { characteristic: targetWrite, values: [START, STOP] },
          stop: { afterWrites: RULE_MAX_WRITES, afterDuration: RULE_MAX_DURATION_MS },
          setup: [
            { characteristic: targetWrite, value: Device.writes.tapOn() },
            { characteristic: targetWrite, value: Device.writes.coding(chosen) },
          ],
          name: 'Tap to record',
        },
      };
      let registration;
      try {
        registration = await sync.requestBackgroundConnection(init);
        notEnabled = false;
      } catch (error) {
        if (!sameLink()) return;
        if (isNotEnabled(error)) notEnabled = true;
        if (error.name === 'SecurityError') log('the offer needs a fresh tap: tap the button again');
        else {
          refused = { name: error.name, message: String(error.message) };
          log(`the rule was not offered: ${error.name} ${error.message}`);
        }
        return;
      }
      const key = hasValidId(registration) ? `${registration.id} ${registration.createdAt}` : null;
      if (key) { ownKey = key; writeStore(REG_KEY, key); }
      ownRegistration = registration;
      otherConnection = null;
      follow(registration.rule, 'offered by this page');
      log('rule offered: answer "Add a Rule?" in beacio');
    } finally {
      offering = false;
      paint();
    }
  }

  function unfollow() {
    if (rule && ruleListener) rule.removeEventListener('change', ruleListener);
    rule = null;
    ruleFrom = '';
    ruleListener = null;
  }

  function follow(status, from) {
    if (!status || (rule === status && ruleFrom === from)) return;
    unfollow();
    rule = status;
    ruleFrom = from;
    refused = null;
    ruleListener = () => {
      refused = null;
      log(`rule ${status.state}, ${status.active ? 'active' : 'not active'}`);
      paint();
    };
    status.addEventListener('change', ruleListener);
    log(`rule ${status.state}, ${status.active ? 'active' : 'not active'} (${from})`);
  }

  async function syncRegistrations({ passive = false } = {}) {
    const sync = ruleApi();
    if (typeof sync?.getRegistrations !== 'function') return;
    const { mine, foreign } = await listConnections(sync, !passive || hasOwnRecord());
    if (mine) {
      ownRegistration = mine;
      ownKey = `${mine.id} ${mine.createdAt}`;
      otherConnection = null;
      stopError = null;
      if (mine.rule) follow(mine.rule, 'offered by this page');
      else unfollow();
    } else if (foreign) {
      adoptForeign(foreign);
    } else if (hasOwnRecord() || otherConnection || rule) {
      clearOwnState();
    }
    paint();
  }

  syncRegistrations({ passive: true }).catch(() => {});
  window.addEventListener('beacio:extension:ready', () => {
    notEnabled = false;
    syncRegistrations({ passive: true }).catch(() => {});
    paint();
  });

  // Notifications

  function onValue(event) {
    const v = event.target.value;
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    const time = event.timeStamp; // when beacio received it, on this page's clock
    const late = performance.now() - time;
    lastDelivery = performance.now();
    if (pendingTap && time - pendingTap.time > 1500) settleTap();
    const events = Device.parse(bytes);
    for (const e of events) {
      recorder.push(time, late, [e]);
      if (recorder.current) {
        if (recorder.current.wallStart === undefined) recorder.current.wallStart = Date.now() - late;
        if (pendingOverflow) {
          recorder.current.overflow = true;
          pendingOverflow = false;
        }
      }
    }
    for (const e of events) {
      if (e.kind === 'tap') onTap(time, late);
      else if (e.kind === 'microphone') setBoard(e.streaming, time);
      else if (e.kind === 'audio') { lastAudio = performance.now(); if (board !== true) setBoard(true, time); }
    }
  }

  function onOverflow(event) {
    const n = event.detail?.lostCount;
    log(`beacio could not keep ${n == null ? 'some (count not reported)' : n} values while the page was paused`);
    if (recorder.current) recorder.current.overflow = true;
    else pendingOverflow = true;
  }

  function setBoard(streaming, time) {
    if (board === streaming) return;
    board = streaming;
    if (pendingTap && time >= pendingTap.time) {
      const ms = Math.round(time - pendingTap.time);
      log(`tap ${pendingTap.n}: the board went ${streaming ? 'Recording' : 'Connected'} ${ms} ms after it${pendingTap.by}`);
      pendingTap = null;
    }
    paint();
  }

  function onTap(time, late) {
    taps += 1;
    if (pendingTap) settleTap();
    const old = late > D.KEPT_AFTER_MS;
    pendingTap = { n: taps, time, before: board, by: ruleActive() ? " (beacio's app answered)" : old ? '' : ' (this page answered)' };
    // 1. While the rule is active, beacio's app has already written start or stop for this tap, whether this page
    //    is open or not. Writing here as well would undo it.
    if (ruleActive()) return;
    // 2. A tap made while the page was paused, with no active rule, reaches the page late: nobody answered it then,
    //    and answering it now would act on an old tap.
    if (old) {
      log(`tap ${taps}: made ${(late / 1000).toFixed(0)} s ago while the page was paused and no rule was active: not answered`);
      pendingTap = null;
      return;
    }
    // 3. A tap made just now, with no active rule: the page writes the same values the rule would.
    send(board ? STOP : START).catch((error) => log(`write: ${error.name} ${error.message}`));
  }

  // A tap after which the board's state did not change: say so.
  function settleTap() {
    const t = pendingTap;
    pendingTap = null;
    if (!t) return;
    const state = board === null ? 'unknown' : board ? 'Recording' : 'Connected';
    log(`tap ${t.n}: the board stayed ${state}${ruleActive() ? '. The rule writes start and stop in turn, so it was out of step with the board; the next tap is in step again' : ''}`);
  }

  setInterval(() => {
    const now = performance.now();
    const drained = now - lastDelivery > 1000; // the page is not being handed a backlog right now
    if (pendingTap && drained && now - pendingTap.time > 1500) settleTap();
    // Microphone on but no audio for 3 s: ask the board rather than assume.
    if (linked() && board && drained && now - lastAudio > 3000 && now - lastAsk > 3000 && document.visibilityState === 'visible') ask().catch(() => {});
    paint();
  }, 500);

  // What app.js reads and calls. The getters read this file's state as it is now.
  window.TapToRecord = {
    page,
    recorder,
    connect,
    attach,
    stop,
    offerRule,
    clearOverflow,
    log,
    clock,
    linked,
    canStop,
    setupReason,
    ruleActive,
    ruleApi,
    get device() { return device; },
    get attaching() { return attaching; },
    get stopping() { return stopping; },
    get offering() { return offering; },
    get board() { return board; },
    get rule() { return rule; },
    get ruleFrom() { return ruleFrom; },
    get otherConnection() { return otherConnection; },
    get refused() { return refused; },
    get stopError() { return stopError; },
    get chosen() { return chosen; },
    set chosen(c) { chosen = c; },
  };
})();
