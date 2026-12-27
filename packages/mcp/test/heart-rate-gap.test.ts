import { parse as parseHTML } from 'parse5';
import type { DefaultTreeAdapterMap } from 'parse5';
import { describe, expect, it } from 'vitest';
import { runExample } from '../src/tools/example.js';
import { runVerifyIntegration } from '../src/tools/verify-integration.js';
import { central, open } from './support/generated-pages.js';

function findElementById(html: string, id: string) {
  const stack: Array<DefaultTreeAdapterMap['node']> = [parseHTML(html)];
  while (stack.length) {
    const node = stack.pop();
    if (!node) {break;}
    if ('childNodes' in node) {stack.push(...node.childNodes);}
    if ('attrs' in node && node.attrs.some(a => a.name === 'id' && a.value === id)) {
      return node;
    }
  }
}

describe('heart-rate page: reported gaps', () => {
  it('announces the gap line and passes the static check', () => {
    const { html } = runExample({ profile: 'heart-rate' });
    expect(findElementById(html, 'gap')?.attrs).toContainEqual({ name: 'role', value: 'status' });
    expect(runVerifyIntegration({ source: html, format: 'html', intent: 'connect' })).toMatchObject({
      status: 'static_only',
      operations: ['central'],
      findings: [],
    });
  });

  it('reports no gap for a workout on a band that sends Energy Expended', async () => {
    const { bluetooth, notify } = central();
    const { fields } = open(runExample({ profile: 'heart-rate' }).html, bluetooth);
    await fields.start.onclick();
    // Accumulated kilojoules, a uint16 that a band may send with only some readings.
    // It rises by any amount, stays at 65535 when full and restarts at 0 on a reset.
    const workout: Array<[bpm: number, packet: Array<number>]> = [
      [140, [0x08, 140, 100, 0]],
      [142, [0x00, 142]],
      [145, [0x08, 145, 112, 0]],
      [300, [0x09, 0x2c, 0x01, 0xff, 0xff]],
      [150, [0x08, 150, 0xff, 0xff]],
      [120, [0x08, 120, 0, 0]],
      [118, [0x18, 118, 9, 0, 0x00, 0x04]],
    ];
    for (const [bpm, packet] of workout) {
      notify(...packet);
      expect(fields.status.textContent).toBe('Last reading · ' + bpm + ' bpm · delayed 7 s');
      expect(fields.gap.textContent).toBe('');
    }
  });

  it('rejects a reading whose Energy Expended field is cut short', async () => {
    const { bluetooth, notify } = central();
    const { fields } = open(runExample({ profile: 'heart-rate' }).html, bluetooth);
    await fields.start.onclick();
    for (const packet of [[0x08, 72, 1], [0x09, 44, 1, 1]]) {
      notify(0, 70);
      notify(...packet);
      expect(fields.status.textContent).toBe('Incomplete reading');
    }
  });

  it('shows a counted and an uncounted loss until the session ends', async () => {
    const { bluetooth, device, measurement, notify } = central();
    const { fields } = open(runExample({ profile: 'heart-rate' }).html, bluetooth);
    await fields.start.onclick();
    measurement.emit('beacio:overflow', { detail: { lostCount: 5 } });
    expect(fields.gap.textContent).toBe('Data gap. Reported loss count 5');
    // A gap after a longer lock has no count.
    for (const detail of [{ timestamp: 9500 }, { lostCount: Number.NaN }, null]) {
      measurement.emit('beacio:overflow', { detail });
      expect(fields.gap.textContent).toBe('Data gap while paused or locked. Reported loss count unknown');
    }
    notify(0, 74);
    expect(fields.status.textContent).toContain('74 bpm');
    expect(fields.gap.textContent).toContain('unknown');
    device.emit('gattserverdisconnected');
    expect(fields.gap.textContent).toBe('');
  });
});
