import { vi } from 'vitest';
import { events } from './generated-pages.js';

type State = 'prompt' | 'granted' | 'denied';
type Status = ReturnType<typeof events> & { state: State; active: boolean };
interface Offer { deviceId: string; rule: { when: { characteristic: unknown; dataPrefix: Uint8Array }; send: { characteristic: unknown; values: Array<Uint8Array> } } }

/**
 * What one website sees of beacio's rules, as docs/state-machines/user-rule-offer.md and standing-hold.md state it.
 * The person's answer outlives the page. An answer on record is given at once, without a tap. A stopped rule stays
 * approved and is not active. Another website can replace a rule, which takes the answer away.
 */
export function beacioWithRules({ rules = true } = {}) {
  const site = {
    approved: null as null | string,
    declined: null as null | string,
    stopped: false,
    tapAge: 0,
    reject: null as null | DOMException,
    /** The website's registration outlived the last page, so the list of a new page has it. */
    listed: false,
  };
  // A page answered before iOS restarted the extension is told nothing more, until it reads the list.
  let deaf = false;
  // One status object per document and registration. Later offers hand out the same one.
  let status: Status | null = null;
  let offered: string | null = null;
  const unregister = vi.fn(async () => {});
  function read(): { state: State; active: boolean } {
    if (offered !== null && site.approved === offered) {return { state: 'granted', active: !site.stopped };}
    return { state: offered !== null && site.declined === offered ? 'denied' : 'prompt', active: false };
  }
  function tell() {
    if (!status || deaf) {return;}
    const { state, active } = read();
    if (status.state === state && status.active === active) {return;}
    Object.assign(status, { state, active });
    status.emit('change');
  }
  const backgroundSync = {
    getRegistrations: vi.fn(async () => {
      if (site.listed) {offered ??= site.approved;}
      if (offered === null) {return [];}
      const entry = { id: 'site', type: 'connection', createdAt: 1, unregister };
      if (!rules) {return [entry];}
      status ??= Object.assign(events(), read());
      deaf = false;
      tell();
      return [{ ...entry, rule: status }];
    }),
    requestBackgroundConnection: vi.fn(async ({ deviceId }: Offer) => {
      if (site.reject) {throw site.reject;}
      const answer = site.approved === deviceId || site.declined === deviceId;
      if (!answer && site.tapAge >= 5000) {throw new DOMException('Must be handling a user gesture.', 'SecurityError');}
      offered = deviceId;
      const made = { id: 'site', type: 'connection', createdAt: 1, unregister };
      if (!rules) {return made;}
      status ??= Object.assign(events(), read());
      Object.assign(status, read());
      return { ...made, rule: status };
    }),
  };
  return {
    site, backgroundSync, unregister,
    /** The person taps Add Rule or Replace Rule in beacio. */
    add(deviceId: string) { Object.assign(site, { approved: deviceId, declined: null, stopped: false }); tell(); },
    /** The person taps Not Now in beacio. */
    decline(deviceId: string) { site.declined = deviceId; tell(); },
    /** The person taps Stop in beacio, which also ends the page's link. */
    stop() { site.stopped = true; tell(); },
    /** The person taps Turn On in beacio. */
    turnOn() { site.stopped = false; tell(); },
    /** Another website's rule replaces this one, or the person removes it. */
    lose() { site.approved = null; tell(); },
    /** iOS ends beacio's extension and starts it again. */
    restart() { deaf = true; },
    /** The document is gone. The answers stay. */
    leave() { status = null; offered = null; },
  };
}

/** Devices with one notifying and one writable characteristic. The person picks `pick`. */
export function buttonDevices() {
  const made = new Map<string, ReturnType<typeof build>>();
  function build(id: string) {
    const button = { ...events(), startNotifications: vi.fn(async () => {}) };
    const light = { ...events(), writeValueWithResponse: vi.fn(async (_value: Uint8Array) => {}) };
    const server = {
      connected: true,
      getPrimaryService: vi.fn(async () => ({
        getCharacteristic: async (uuid: string) => (uuid.startsWith('6dc33a11') ? button : light),
      })),
    };
    const device = { ...events(), id, name: id, gatt: { connected: true, connect: vi.fn(async () => server), disconnect: vi.fn() } };
    return { button, light, device };
  }
  const bluetooth = { requestDevice: vi.fn(async () => get(pick.id).device), getAvailability: vi.fn() };
  const pick = { id: 'lamp' };
  function get(id: string) {
    const known = made.get(id) ?? build(id);
    made.set(id, known);
    return known;
  }
  return { bluetooth, get, pick };
}
