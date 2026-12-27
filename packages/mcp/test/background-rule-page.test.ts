import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonCommand } from '../src/cli/discovery.js';
import { cliResult } from '../src/cli/result.js';
import { backgroundRulePage } from '../src/tools/background-rule-page.js';
import { runInstallPlan } from '../src/tools/install-plan.js';
import { guideSchema, runIOSExtrasGuide } from '../src/tools/ios-extras-guide.js';
import { open } from './support/generated-pages.js';
import { beacioWithRules, buttonDevices } from './support/rule-model.js';

type Beacio = ReturnType<typeof beacioWithRules>;
const { html } = backgroundRulePage();

/** One document of the website. A later visit or another page passes the same storage. */
function visit(beacio: Beacio, { devices = buttonDevices(), storage = new Map<string, string>(), path = '/app/' } = {}) {
  const page = open(html, devices.bluetooth, { backgroundSync: beacio.backgroundSync }, storage, path);
  return { ...page, devices, storage, request: beacio.backgroundSync.requestBackgroundConnection };
}

/** A website whose person has approved the lamp's rule and left. */
async function approvedLamp() {
  const beacio = beacioWithRules();
  const { fields, storage } = visit(beacio);
  await fields.start.onclick();
  beacio.add('lamp');
  beacio.leave();
  beacio.backgroundSync.requestBackgroundConnection.mockClear();
  return { beacio, storage };
}

describe('the generated rule page', () => {
  const dirs: Array<string> = [];
  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of dirs.splice(0)) {rmSync(dir, { recursive: true, force: true });}
  });

  it('is what the CLI and the guide hand out, and passes the project check for background work', async () => {
    const guide = guideSchema.parse(runIOSExtrasGuide({ api: 'backgroundRule' }));
    expect(guide.example).toBe(html);
    expect(await jsonCommand(['guide', 'backgroundRule', '--json'], 'test'))
      .toMatchObject({ ok: true, api: 'backgroundRule', intent: 'background-rule', example: html });
    const dir = mkdtempSync(join(tmpdir(), 'beacio-rule-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'index.html'), html);
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    const report = await cliResult('check', ['--intent', 'background-rule']);
    // The page's own reply is a write the check asks the author to look at. Nothing else is open.
    expect(report).toMatchObject({ ok: true, status: 'review', findings: [{ code: 'unguarded_write', severity: 'review' }] });
    expect('operations' in report && [...report.operations].sort()).toEqual(['central', 'connection', 'rules']);
  });

  it('connects, subscribes and offers in one tap, then follows the answer given in beacio', async () => {
    const beacio = beacioWithRules();
    const { fields, devices, request } = visit(beacio);
    await fields.start.onclick();
    const { button, light } = devices.get('lamp');
    expect(button.startNotifications).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
    const { deviceId, rule } = request.mock.calls[0][0];
    expect(deviceId).toBe('lamp');
    expect(rule.when.characteristic).toBe(button);
    expect([...rule.when.dataPrefix]).toEqual([1]);
    expect(rule.send.characteristic).toBe(light);
    expect(rule.send.values.map(value => [...value])).toEqual([[1], [0]]);
    expect(fields.again.hidden).toBe(true);
    expect(fields.rule.textContent).toMatch(/Open beacio.*Keep this page open and connected/);
    beacio.add('lamp');
    expect(fields.rule.textContent).toMatch(/^On\..*Safari closed.*open beacio and tap Stop/);
  });

  it('needs no question and no fresh tap on a later visit', async () => {
    const { beacio, storage } = await approvedLamp();
    beacio.site.tapAge = 60_000;
    const { fields, request } = visit(beacio, { storage });
    await fields.start.onclick();
    expect(request).toHaveBeenCalledOnce();
    expect(fields.again.hidden).toBe(true);
    expect(fields.rule.textContent).toMatch(/^On\./);
  });

  it('asks for one more tap when the first one is too old', async () => {
    const beacio = beacioWithRules();
    beacio.site.tapAge = 6000;
    const { fields, request } = visit(beacio);
    await fields.start.onclick();
    expect(fields.again.hidden).toBe(false);
    expect(fields.rule.textContent).toContain('Tap once more');
    beacio.site.tapAge = 0;
    await fields.again.onclick();
    expect(request).toHaveBeenCalledTimes(2);
    expect(fields.again.hidden).toBe(true);
    expect(fields.rule.textContent).toContain('Open beacio');
  });

  it.each(['/app/', '/door/'])('warns before another device takes over an approved rule, also on the page %s', async (path) => {
    const { beacio, storage } = await approvedLamp();
    const { fields, devices, request } = visit(beacio, { storage, path });
    devices.pick.id = 'door';
    await fields.start.onclick();
    expect(request).not.toHaveBeenCalled();
    expect(fields.again.hidden).toBe(false);
    expect(fields.rule.textContent).toMatch(/another device.*that rule can end/);
    await fields.again.onclick();
    expect(request.mock.calls[0][0].deviceId).toBe('door');
    beacio.add('door');
    expect(fields.rule.textContent).toMatch(/^On\./);
  });

  it('offers at once after a wrong pick or Not Now, since no rule was approved', async () => {
    const beacio = beacioWithRules();
    const { fields, devices, request } = visit(beacio);
    devices.pick.id = 'wrong';
    await fields.start.onclick();
    beacio.decline('wrong');
    await fields.stop.onclick();
    devices.pick.id = 'lamp';
    await fields.start.onclick();
    expect(request).toHaveBeenCalledTimes(2);
    expect(fields.again.hidden).toBe(true);
  });

  it('offers at once when the browser blocks storage', async () => {
    const { fields, localStorage, request } = visit(beacioWithRules());
    for (const method of ['getItem', 'setItem'] as const) {
      vi.spyOn(localStorage, method).mockImplementation(() => { throw new Error('blocked'); });
    }
    await fields.start.onclick();
    expect(request).toHaveBeenCalledOnce();
    expect(fields.rule.textContent).toContain('Open beacio');
  });

  it('says when beacio can ask again after Not Now', async () => {
    const beacio = beacioWithRules();
    const { fields } = visit(beacio);
    await fields.start.onclick();
    beacio.decline('lamp');
    expect(fields.rule.textContent).toMatch(/Declined.*24 hours/);
    expect(fields.again.hidden).toBe(true);
  });

  it('keeps an earlier rule in view when a changed one is declined', async () => {
    const beacio = beacioWithRules();
    const { fields, request } = visit(beacio);
    await fields.start.onclick();
    const made = await request.mock.results[0].value;
    Object.assign(made.rule, { state: 'denied', active: true });
    made.rule.emit('change');
    expect(fields.rule.textContent).toMatch(/Declined.*earlier rule keeps running/);
  });

  it('never claims that a stopped rule runs or reconnects', async () => {
    const beacio = beacioWithRules();
    const { fields, devices } = visit(beacio);
    await fields.start.onclick();
    beacio.add('lamp');
    beacio.stop();
    expect(fields.rule.textContent).toMatch(/not running right now.*Turn On/);
    devices.get('lamp').device.emit('gattserverdisconnected');
    expect(fields.status.textContent).toMatch(/Connection lost\. A rule that is on in beacio goes on/);
    await fields.start.onclick();
    expect(fields.rule.textContent).toMatch(/not running right now.*Turn On/);
    beacio.turnOn();
    expect(fields.rule.textContent).toMatch(/^On\./);
  });

  it('offers to ask again when the answer is gone', async () => {
    const beacio = beacioWithRules();
    const { fields, request } = visit(beacio);
    await fields.start.onclick();
    beacio.add('lamp');
    beacio.lose();
    expect(fields.rule.textContent).toContain('no answer for this rule any more');
    expect(fields.again.hidden).toBe(false);
    await fields.again.onclick();
    expect(request).toHaveBeenCalledTimes(2);
    expect(fields.rule.textContent).toContain('Open beacio');
    beacio.add('lamp');
    expect(fields.rule.textContent).toMatch(/^On\./);
    expect(fields.again.hidden).toBe(true);
  });

  it('stays quiet after Disconnect, also when the reply arrives late', async () => {
    const beacio = beacioWithRules();
    const { fields, devices, request } = visit(beacio);
    let reply!: () => void;
    const held = new Promise<void>(resolve => { reply = resolve; });
    const real = request.getMockImplementation()!;
    request.mockImplementationOnce(async (options) => { const made = await real(options); await held; return made; });
    const tap = fields.start.onclick();
    await vi.waitFor(() => expect(request).toHaveBeenCalled());
    expect(fields.rule.textContent).toBe('Asking beacio…');
    await fields.stop.onclick();
    reply();
    await tap;
    beacio.add('lamp');
    expect(fields.rule.textContent).toBe('');
    expect(fields.status.textContent).toMatch(/^Disconnected\. A rule that is on in beacio goes on without this page/);
    expect(devices.get('lamp').device.gatt.disconnect).toHaveBeenCalledOnce();
    expect(beacio.unregister).not.toHaveBeenCalled();
  });

  it('removes the plain connection that a beacio without rules makes', async () => {
    const beacio = beacioWithRules({ rules: false });
    const { fields } = visit(beacio);
    await fields.start.onclick();
    expect(beacio.unregister).toHaveBeenCalledOnce();
    expect(fields.rule.textContent).toContain('Update beacio');
  });

  it('gives the reason and no button where rules cannot work, and stays connected', async () => {
    const beacio = beacioWithRules();
    beacio.site.reject = new DOMException('Background rules need iOS 26.', 'NotSupportedError');
    const { fields, devices } = visit(beacio);
    await fields.start.onclick();
    expect(fields.rule.textContent).toBe('This page answers while it is open. No rule here: Background rules need iOS 26.');
    expect(fields.again.hidden).toBe(true);
    expect(fields.status.textContent).toBe('Connected to lamp.');
    expect(devices.get('lamp').device.gatt.disconnect).not.toHaveBeenCalled();
  });

  it.each([
    [new DOMException('', 'InvalidStateError'), /another website uses this device/],
    [new DOMException('No reply from beacio.', 'TimeoutError'), /^No reply from beacio\.$/],
  ])('stays connected and offers a retry after %s', async (error, text) => {
    const beacio = beacioWithRules();
    beacio.site.reject = error;
    const { fields, devices } = visit(beacio);
    await fields.start.onclick();
    expect(fields.rule.textContent).toMatch(text);
    expect(devices.get('lamp').device.gatt.disconnect).not.toHaveBeenCalled();
    beacio.site.reject = null;
    await fields.again.onclick();
    expect(fields.rule.textContent).toContain('Open beacio');
  });

  it('says that rules are missing where there is no background support, and stays connected', async () => {
    const devices = buttonDevices();
    const { fields } = open(html, devices.bluetooth, {});
    await fields.start.onclick();
    expect(fields.status.textContent).toBe('Connected to lamp.');
    expect(fields.rule.textContent).toMatch(/answers while it is open.*iOS 26 or later/);
  });

  it('is the first answer for its goal, and React projects learn of their own component', () => {
    const plan = runInstallPlan({ intent: 'background-rule' });
    expect(plan.actions.files_to_edit[0].insert).toBe(html);
    expect(plan.capabilities[0]).toMatchObject({ api: 'backgroundRule', intent: 'background-rule' });
    const steps = (framework: 'html' | 'react' | 'next') => runInstallPlan({ intent: 'background-rule', framework }).steps.join(' ');
    expect(steps('html')).not.toContain('@beacio/react');
    for (const framework of ['react', 'next'] as const) {expect(steps(framework)).toMatch(/@beacio\/react.*mounted until/);}
  });

  it('answers a press itself, in turn, only while no rule runs', async () => {
    const beacio = beacioWithRules();
    const { fields, devices } = visit(beacio);
    await fields.start.onclick();
    const { button, light } = devices.get('lamp');
    // The page's clock stands at 10 s.
    const press = (byte = 1, timeStamp = 9900) => button.emit('characteristicvaluechanged', { target: { value: new DataView(Uint8Array.of(byte).buffer) }, timeStamp });
    const sent = () => light.writeValueWithResponse.mock.calls.map(([value]) => [...value]);
    press(); press(); press();
    expect(sent()).toEqual([[1], [0], [1]]);
    expect(fields.status.textContent).toBe('Button pressed.');
    press(7);
    press(1, 3000);
    expect(sent()).toHaveLength(3);
    beacio.add('lamp');
    press();
    expect(sent()).toHaveLength(3);
    beacio.stop();
    press();
    expect(sent()).toHaveLength(4);
    beacio.turnOn();
    beacio.lose();
    press();
    expect(sent()).toHaveLength(5);
  });

  it('reads the answer on return when iOS restarted beacio meanwhile', async () => {
    const beacio = beacioWithRules();
    const { fields, document } = visit(beacio);
    await fields.start.onclick();
    beacio.restart();
    beacio.add('lamp');
    expect(fields.rule.textContent).toMatch(/Open beacio and answer/);
    document.emit('visibilitychange');
    await vi.waitFor(() => expect(fields.rule.textContent).toMatch(/^On\./));
  });

  describe('beside a rule approved on an earlier visit', () => {
    async function connect(change: (beacio: Beacio) => void) {
      const { beacio, storage } = await approvedLamp();
      change(beacio);
      const { fields, devices } = visit(beacio, { storage });
      const connected = fields.start.onclick();
      const { button, light } = devices.get('lamp');
      await vi.waitFor(() => expect(button.startNotifications).toHaveBeenCalled());
      const press = () => {
        button.emit('characteristicvaluechanged', { target: { value: new DataView(Uint8Array.of(1).buffer) }, timeStamp: 9900 });
        return light.writeValueWithResponse.mock.calls.length;
      };
      return { beacio, fields, press, connected };
    }
    const refuse = (beacio: Beacio) => {beacio.site.reject = new DOMException('Not available here.', 'NotSupportedError');};

    it('writes nothing before beacio has replied', async () => {
      const { press } = await connect(beacio => {
        beacio.backgroundSync.requestBackgroundConnection.mockImplementationOnce(() => new Promise(() => {}));
      });
      expect(press()).toBe(0);
    });

    it('stays silent when beacio takes no offer, until the person asks this page to answer', async () => {
      const { fields, press, connected } = await connect(refuse);
      await connected;
      expect(press()).toBe(0);
      expect(fields.rule.textContent).toContain('may still answer');
      await fields.again.onclick();
      expect(press()).toBe(1);
    });

    it('follows the rule itself when the list still has it', async () => {
      const { beacio, fields, press, connected } = await connect(site => {
        refuse(site);
        site.site.listed = true;
      });
      await connected;
      expect(fields.rule.textContent).toMatch(/^On\./);
      expect(press()).toBe(0);
      beacio.stop();
      expect(press()).toBe(1);
    });

    it('waits for the one tap when beacio has to ask, because the earlier rule may still run', async () => {
      const { beacio, fields, press, connected } = await connect(site => {
        site.lose();
        site.site.tapAge = 6000;
      });
      await connected;
      expect(press()).toBe(0);
      beacio.site.tapAge = 0;
      await fields.again.onclick();
      expect(press()).toBe(1);
    });
  });

  it('answers while it is open where there is no background support', async () => {
    const devices = buttonDevices();
    const { fields } = open(html, devices.bluetooth, {});
    await fields.start.onclick();
    const { button, light } = devices.get('lamp');
    button.emit('characteristicvaluechanged', { target: { value: new DataView(Uint8Array.of(1).buffer) }, timeStamp: 9900 });
    expect(light.writeValueWithResponse).toHaveBeenCalledOnce();
  });
});
