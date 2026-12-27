import { describe, expect, it } from 'vitest';
import { runPatchExistingApp } from '../src/tools/patch-existing-app.js';
import { runVerifyIntegration } from '../src/tools/verify-integration.js';

const SENSOR = '6dc33a10-34f0-420b-9379-a9fb5a66bfbd';
const connect = (options: string, service: string) => `const device = await navigator.bluetooth.requestDevice({ ${options} });
const server = await device.gatt.connect();
const service = await server.getPrimaryService(${service});`;
const check = (source: string) => runVerifyIntegration({ source });

describe('services named by a constant', () => {
  it.each([
    [`const SENSOR = '${SENSOR}';`, 'acceptAllDevices: true, optionalServices: [SENSOR]', 'SENSOR'],
    ['const HEART = 0x180d;', 'filters: [{ services: [HEART] }]', 'HEART'],
    ["const HEART = 'heart_rate';", 'filters: [{ services: [HEART] }]', "'heart_rate'"],
    [`const SENSOR = '${SENSOR}'; const SERVICES = [SENSOR, 0x180f];`, 'acceptAllDevices: true, optionalServices: SERVICES', 'SENSOR'],
    [`const optionalServices = ['${SENSOR}'];`, 'acceptAllDevices: true, optionalServices', `'${SENSOR}'`],
    [`const SERVICES = ['${SENSOR}']; panel.SERVICES = 1;`, 'filters: [{ services: SERVICES }]', `'${SENSOR}'`],
    [`const SENSOR = '${SENSOR}' as const;`, 'filters: [{ namePrefix: "Board" }], optionalServices: [SENSOR]', 'SENSOR'],
  ])('reads %s', (declared, options, service) => {
    expect(check(declared + '\n' + connect(options, service))).toMatchObject({ status: 'static_only', findings: [] });
  });

  it('names a missing grant by its value and proposes the edit in a literal list', () => {
    const source = `const SENSOR = '${SENSOR}';\n` + connect('acceptAllDevices: true, optionalServices: [0x180f]', 'SENSOR');
    expect(check(source).findings).toEqual([expect.objectContaining({ code: 'missing_grant', severity: 'error', service_uuids: [SENSOR] })]);
    const { files_to_edit } = runPatchExistingApp({ js_path: 'app.js', entry_js: source });
    expect(files_to_edit).toHaveLength(1);
    expect(files_to_edit[0].insert).toContain(SENSOR);
  });

  it('leaves a named list to its author', () => {
    const source = `const SERVICES = [0x180f];\n` + connect('acceptAllDevices: true, optionalServices: SERVICES', `'${SENSOR}'`);
    expect(check(source).findings).toEqual([expect.objectContaining({ code: 'missing_grant', service_uuids: [SENSOR] })]);
    expect(runPatchExistingApp({ js_path: 'app.js', entry_js: source }).files_to_edit).toEqual([]);
  });

  it.each([
    'SERVICES.push(extra);', 'SERVICES[1] = extra;', 'extend(SERVICES);', 'const all = SERVICES; all.push(extra);', 'SERVICES.splice(0, 1, extra);',
    'const state = { list: SERVICES }; state.list.push(extra);', 'extend({ SERVICES });', 'function all() { return SERVICES; } all().push(extra);',
  ])('claims nothing about a list that can change: %s', change => {
    const source = `const SERVICES = [0x180f];\n${change}\n` + connect('acceptAllDevices: true, optionalServices: SERVICES', `'${SENSOR}'`);
    expect(check(source)).toMatchObject({ status: 'review', findings: [{ code: 'dynamic_service' }] });
  });

  it('keeps two lists with the same name in different functions apart', () => {
    const part = (list: string, service: string) => `async function open${list.length}() {\n  const SERVICES = [${list}];\n  ${connect('acceptAllDevices: true, optionalServices: SERVICES', service)}\n}`;
    expect(check(part('0x180d', '0x180d') + '\nfunction other() { const SERVICES = []; SERVICES.push(1); }'))
      .toMatchObject({ status: 'static_only', findings: [] });
  });

  it('refuses a blocked service behind a constant', () => {
    const source = 'const KEYS = 0x1812;\n' + connect('acceptAllDevices: true, optionalServices: [KEYS]', 'KEYS');
    expect(check(source).findings).toContainEqual(expect.objectContaining({ code: 'blocked_service', severity: 'error' }));
  });

  it.each([
    ['reassigned', `let service = '${SENSOR}'; service = other;`, 'service'],
    ['chosen at run time', 'const service = field.value;', 'service'],
    ['a parameter', '', 'id'],
    ['imported', "import { service } from './board.js';", 'service'],
    ['a constant in another function', `function unused() { const id = '${SENSOR}'; }`, 'id'],
  ])('stays unsure about a service that is %s', (_reason, declared, service) => {
    const source = `${declared}\nasync function open(id) {\n${connect('acceptAllDevices: true, optionalServices: [0x180f]', service)}\n}`;
    expect(check(source)).toMatchObject({ status: 'review', findings: [{ code: 'dynamic_service' }] });
  });
});
