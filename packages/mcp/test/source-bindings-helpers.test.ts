import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runVerifyIntegration } from '../src/tools/verify-integration.js';

describe('local helper functions returning backgroundSync (M4)', () => {
  it.each([
    [
      'function declaration returning window.beacioIOS?.backgroundSync',
      'function background() { return window.beacioIOS?.backgroundSync; } const sync = background(); sync.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'function declaration with early guard return and ?? fallback to navigator.bluetooth?.backgroundSync',
      'function background() { if (window.top !== window || !window.isSecureContext) return; return window.beacioIOS?.backgroundSync ?? navigator.bluetooth?.backgroundSync; } const sync = background(); sync.requestBackgroundConnection({ deviceId, program: { deviceId, characteristicId, cycle } });',
      'programs',
      ['connection', 'programs'],
    ],
    [
      'concise arrow function returning window.beacioIOS?.backgroundSync',
      'const ruleApi = () => window.beacioIOS?.backgroundSync; const sync = ruleApi(); sync.requestBackgroundConnection({ deviceId, rule });',
      'background',
      ['connection', 'rules'],
    ],
    [
      'direct optional call on helper return value for declareProgram',
      'const ruleApi = () => window.beacioIOS?.backgroundSync; ruleApi()?.declareProgram({ deviceId, characteristicId, cycle });',
      'programs',
      ['programs'],
    ],
    [
      'hoisted function declaration defined after its caller',
      'const sync = background(); sync.requestBackgroundConnection({ deviceId }); function background() { return window.beacioIOS?.backgroundSync; }',
      'background',
      ['connection'],
    ],
    [
      'function expression assigned to const and aliased',
      'const getBg = function () { return navigator.bluetooth?.backgroundSync ?? null; }; const alias = getBg; alias()?.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'helper guarded with && (scripts/ci/cuj-legs/pages/notify-page.html)',
      'function backgroundSync() { return window.beacioIOS && window.beacioIOS.backgroundSync; } const bs = backgroundSync(); if (bs) bs.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'helper that returns false without a secure context',
      'function background() { if (!window.isSecureContext) return false; return window.beacioIOS?.backgroundSync; } const sync = background(); if (sync) sync.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'awaited async helper',
      'async function background() { await ready; return window.beacioIOS?.backgroundSync; } const sync = await background(); sync?.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'ambient TypeScript declaration of window',
      'declare const window: any; const background = () => window.beacioIOS?.backgroundSync; background()?.requestBackgroundConnection({ deviceId });',
      'background',
      ['connection'],
    ],
    [
      'program built by a function',
      'const background = () => window.beacioIOS?.backgroundSync; background()?.requestBackgroundConnection({ deviceId, program: blinkProgram(deviceId) });',
      'programs',
      ['connection', 'programs'],
    ],
    [
      'options and program in a const',
      'const background = () => window.beacioIOS?.backgroundSync; const options = { deviceId, program }; background()?.requestBackgroundConnection(options);',
      'programs',
      ['connection', 'programs'],
    ],
    [
      'rule in the call',
      'const background = () => window.beacioIOS?.backgroundSync; background()?.requestBackgroundConnection({ deviceId, rule: { when, send } });',
      'background-rule',
      ['connection', 'rules'],
    ],
    [
      'rule whose options arrive as a parameter',
      'const background = () => window.beacioIOS?.backgroundSync; const offer = options => background()?.requestBackgroundConnection(options); offer({ deviceId, rule: { when, send } });',
      'background-rule',
      ['connection', 'rules'],
    ],
    [
      'program that is explicitly undefined',
      'const background = () => window.beacioIOS?.backgroundSync; background()?.requestBackgroundConnection({ deviceId, program: undefined });',
      'background',
      ['connection'],
    ],
  ] as const)('traces %s', (_label, source, intent, expectedOps) => {
    const report = runVerifyIntegration({ source, intent });
    expect(report.operations).toEqual(expectedOps);
    expect(report.findings).toEqual([]);
    expect(report.status).toBe('static_only');
  });

  it.each([
    'const options = { deviceId }; options.rule = { when, send }; sync.requestBackgroundConnection(options);',
    'const lamp = { rule: { when, send } }; sync.requestBackgroundConnection({ deviceId, ...lamp });',
    'sync.requestBackgroundConnection({ deviceId, ...(wanted && { rule: { when, send } }) });',
  ])('finds the rule in %s', code => {
    const source = 'const sync = window.beacioIOS.backgroundSync; ' + code;
    expect(runVerifyIntegration({ source, intent: 'background-rule' }).findings).toEqual([]);
  });

  it('does not take a rule that is only read from the reply for an offer', () => {
    const source = 'const keep = async options => { const { rule } = await window.beacioIOS.backgroundSync.requestBackgroundConnection(options); return rule; }; keep({ deviceId });';
    expect(runVerifyIntegration({ source, intent: 'background-rule' }).findings.map(f => f.code)).toEqual(['unsupported_role']);
  });

  it('asks when the rule can be in another file, and refuses a page without a background connection', () => {
    const other = "import { lampRule } from './rule.js'; window.beacioIOS.backgroundSync.requestBackgroundConnection(lampRule(deviceId));";
    const report = runVerifyIntegration({ source: other, intent: 'background-rule' });
    expect(report).toMatchObject({ status: 'review', findings: [{ code: 'unsupported_role', severity: 'review' }] });
    const none = runVerifyIntegration({ source: 'navigator.bluetooth.requestDevice({ acceptAllDevices: true });', intent: 'background-rule' });
    expect(none).toMatchObject({ status: 'issues_found', findings: [{ code: 'unsupported_role', severity: 'error' }] });
  });

  it.each(['{ deviceId }', '{ deviceId, rule: undefined }', '{ deviceId, program }'])('finds no rule in %s', options => {
    const source = `window.beacioIOS.backgroundSync.requestBackgroundConnection(${options});`;
    expect(runVerifyIntegration({ source, intent: 'background' }).findings).toEqual([]);
    expect(runVerifyIntegration({ source, intent: 'background-rule' }).findings.map(f => f.code)).toEqual(['unsupported_role']);
  });

  it('accepts idiomatic sdk-public examples led-continuity/blink.js and tap-to-record/record.js without unsupported_role', () => {
    const repoRoot = join(import.meta.dirname, '../../..');
    const resolveExample = (rel: string) => {
      const match = [join(repoRoot, 'sdk-public', rel), join(repoRoot, rel)].find(existsSync);
      if (!match) {throw new Error(`Missing example: ${rel}`);}
      return readFileSync(match, 'utf8');
    };
    const blink = resolveExample('examples/led-continuity/blink.js');
    const record = resolveExample('examples/tap-to-record/record.js');

    for (const intent of ['background', 'programs'] as const) {
      const report = runVerifyIntegration({ source: blink, intent });
      expect(report.operations).toContain('connection');
      expect(report.operations).toContain('programs');
      expect(report.findings.map(f => f.code)).not.toContain('unsupported_role');
    }

    const recordReport = runVerifyIntegration({ source: record, intent: 'background' });
    expect(runVerifyIntegration({ source: record, intent: 'background-rule' }).findings.map(f => f.code)).not.toContain('unsupported_role');
    expect(recordReport.operations).toContain('connection');
    expect(recordReport.findings.map(f => f.code)).not.toContain('unsupported_role');
  });

  it.each([
    [
      'helper returning an unrelated binding',
      'function background() { return marketing; } background().requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'helper returning peripheral instead of backgroundSync',
      'const ruleApi = () => window.beacioIOS?.peripheral; ruleApi().requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'helper with a non-backgroundSync return branch alongside a valid branch',
      'function background(useMock) { if (useMock) return mockSync; return window.beacioIOS?.backgroundSync; } background(false).requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'helper coalescing backgroundSync with a non-backgroundSync fallback object',
      'const ruleApi = () => window.beacioIOS?.backgroundSync ?? mockSync; ruleApi().requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'helper with conditional expression returning a non-backgroundSync branch',
      'const ruleApi = (ok) => (ok ? window.beacioIOS?.backgroundSync : fakeSync); ruleApi(true).declareProgram({});',
      'programs',
    ],
    [
      'async helper returning a Promise instead of backgroundSync directly',
      'async function background() { return window.beacioIOS?.backgroundSync; } background().requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'reassigned helper variable',
      'let ruleApi = () => window.beacioIOS?.backgroundSync; ruleApi = () => other; ruleApi().requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'shadowed helper parameter',
      'const ruleApi = () => window.beacioIOS?.backgroundSync; function run(ruleApi) { ruleApi().requestBackgroundConnection({ deviceId }); }',
      'background',
    ],
    [
      'helper shadowing window as a parameter',
      'function background(window) { return window.beacioIOS?.backgroundSync; } background(fake).requestBackgroundConnection({ deviceId });',
      'background',
    ],
    [
      'outer helper containing a nested backgroundSync helper while returning something else',
      'function outer() { const inner = () => window.beacioIOS?.backgroundSync; return other; } outer().requestBackgroundConnection({ deviceId });',
      'background',
    ],
  ] as const)('rejects %s', (_label, source, intent) => {
    const report = runVerifyIntegration({ source, intent });
    expect(report.operations).not.toContain('connection');
    expect(report.operations).not.toContain('programs');
    expect(report.findings.map(f => f.code)).toContain('unsupported_role');
  });
});
