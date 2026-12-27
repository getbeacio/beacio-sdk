import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonCommand } from '../src/cli/discovery.js';
import { cliResult } from '../src/cli/result.js';
import { runExample } from '../src/tools/example.js';
import { runInstallPlan } from '../src/tools/install-plan.js';
import { guideSchema, runIOSExtrasGuide } from '../src/tools/ios-extras-guide.js';
import { runVerifyIntegration } from '../src/tools/verify-integration.js';
import { open } from './support/generated-pages.js';

describe('the read-only peripheral page', () => {
  const dirs: Array<string> = [];
  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of dirs.splice(0)) {rmSync(dir, { recursive: true, force: true });}
  });

  it('advertises read-only byte 42, verifies stop, and passes beacio check --intent peripheral --json', async () => {
    const cliGuide = await jsonCommand(['guide', 'peripheralRead', '--json'], 'test');
    const guide = guideSchema.parse(runIOSExtrasGuide({ api: 'peripheralRead' }));
    expect(cliGuide).toMatchObject({ ok: true, api: 'peripheralRead', intent: 'peripheral', example: guide.example });

    const dir = mkdtempSync(join(tmpdir(), 'beacio-periph-read-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'index.html'), guide.example);
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    expect(await cliResult('check', ['--intent', 'peripheral'])).toMatchObject({
      ok: true,
      intent: 'peripheral',
      status: 'static_only',
      operations: ['peripheral'],
      findings: [],
    });
    expect(runVerifyIntegration({ source: guide.example, format: 'html', intent: 'peripheral' })).toMatchObject({
      status: 'static_only',
      operations: ['peripheral'],
      findings: [],
    });

    const peripheral = {
      advertising: false,
      addService: vi.fn(async () => {}),
      advertise: vi.fn(async () => { peripheral.advertising = true; }),
      stopAdvertising: vi.fn(async () => { peripheral.advertising = false; }),
      onadvertisingstatechange: null as ((event: unknown) => void) | null,
    };
    const { fields } = open(guide.example, undefined, { peripheral });
    expect(fields.readService.textContent).toBe('6dc33a01-34f0-420b-9379-a9fb5a66bfbd');
    expect(fields.readCharacteristic.textContent).toBe('6dc33a02-34f0-420b-9379-a9fb5a66bfbd');

    await fields.demo.onclick();
    expect(fields.status.textContent).toContain('Simulated · Read byte 42');

    await fields.start.onclick();
    expect(peripheral.addService).toHaveBeenCalledOnce();
    const serviceDef = (peripheral.addService.mock.calls[0] as unknown as [{
      uuid: string;
      characteristics: Array<{ uuid: string; properties: Array<string>; value: ArrayBufferView }>;
    }])[0];
    expect(serviceDef.uuid).toBe('6dc33a01-34f0-420b-9379-a9fb5a66bfbd');
    expect(serviceDef.characteristics).toHaveLength(1);
    expect(serviceDef.characteristics[0].uuid).toBe('6dc33a02-34f0-420b-9379-a9fb5a66bfbd');
    expect(serviceDef.characteristics[0].properties).toEqual(['read']);
    expect(ArrayBuffer.isView(serviceDef.characteristics[0].value)).toBe(true);
    expect([...new Uint8Array(serviceDef.characteristics[0].value.buffer)]).toEqual([42]);
    expect(peripheral.advertise).toHaveBeenCalledWith({
      serviceUUIDs: ['6dc33a01-34f0-420b-9379-a9fb5a66bfbd'],
    });
    expect(fields.status.textContent).toContain('byte 42');

    await fields.stop.onclick();
    expect(peripheral.stopAdvertising).toHaveBeenCalledOnce();
    expect(fields.status.textContent).toContain('Advertising stopped');
    expect(fields.start.disabled).toBe(false);
    expect(fields.stop.disabled).toBe(true);
  });
});

it('names the preparation of a background connection, and keeps it away from rules', () => {
  const connection = runIOSExtrasGuide({ api: 'backgroundSync' });
  const hold = runIOSExtrasGuide({ api: 'liveActivity' });
  for (const text of [[connection.description, ...connection.prerequisites].join(' '), connection.example, hold.description]) {
    expect(text).toContain('iOS 26 and later');
    expect(text).toContain('Live Activities');
    expect(text).toContain('10 minutes');
  }
  const rule = runIOSExtrasGuide({ api: 'backgroundRule' });
  expect(rule.description).toMatch(/iOS 26 and later on iPhone and iPad \(not macOS\).*neither Live Activities nor beacio opened first/);
  expect(rule.example).not.toMatch(/10 minutes|Live Activities/);
});

it('tells the person how to end advertising that outlived a reload', async () => {
  const { example } = runIOSExtrasGuide({ api: 'peripheralRead' });
  const peripheral = {
    advertising: false,
    addService: vi.fn(async () => { throw new Error('Service already registered'); }),
    advertise: vi.fn(async () => {}), stopAdvertising: vi.fn(async () => {}),
  };
  const { fields } = open(example, undefined, { peripheral });
  await fields.start.onclick();
  expect(peripheral.advertise).not.toHaveBeenCalled();
  expect(fields.status.textContent).toMatch(/already registered.*Close this tab/);
  expect(fields.start.disabled).toBe(false);
});

it('asks for the running beacio app for alerts and beacon scans, not for peripheral mode', () => {
  // With the app closed the extension advertises and serves by itself (docs/state-machines/shared-peripheral-server.md).
  const running = /(?:run|open) the beacio (?:companion )?app|companion app running/i;
  for (const api of ['peripheral', 'peripheralRead'] as const) {
    const { requires_companion, description, prerequisites, example } = runIOSExtrasGuide({ api });
    expect(requires_companion).toBe(false);
    expect([description, ...prerequisites, example].join(' ')).not.toMatch(running);
  }
  expect(runExample({ profile: 'peripheral-chat' }).preconditions.join(' ')).not.toMatch(running);
  expect(runInstallPlan({ intent: 'peripheral' }).steps.join(' ')).not.toMatch(/companion app supports[^.]*peripheral/);
  for (const api of ['notifications', 'beacons'] as const) {
    expect(runIOSExtrasGuide({ api })).toMatchObject({ requires_companion: true, prerequisites: expect.arrayContaining([expect.stringMatching(running)]) });
  }
  expect(runExample({ profile: 'beacon' }).preconditions.join(' ')).toMatch(running);
});
