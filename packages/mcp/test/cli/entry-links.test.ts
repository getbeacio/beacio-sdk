import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cliResult } from '../../src/cli/result.js';

let root: string;
function write(file: string, text: string) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const background = 'window.beacioIOS.backgroundSync.requestBackgroundConnection({deviceId});';
const role = ['--intent', 'background'];
const stale = "function choose(){ if(!navigator.bluetooth) { alert('Web Bluetooth is unavailable on iOS Safari'); return; } navigator.bluetooth.requestDevice({acceptAllDevices:true}); }";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'beacio-entry-'));
  vi.spyOn(process, 'cwd').mockImplementation(() => root);
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network request'));
});
afterEach(() => {
  expect(globalThis.fetch).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe('static BLE entry evidence', () => {
  it('preserves a reconnect-only app and asks for a local grant check', async () => {
    const js = 'const [d] = await navigator.bluetooth.getDevices(); if (d?.gatt) await d.gatt.connect();';
    write('index.html', '<script type="module" src="./saved.js"></script>');
    write('saved.js', js);
    expect(await cliResult('check', ['--intent', 'connect'])).toMatchObject({
      ok: true, status: 'review', operations: ['central'], hardwareVerified: false,
      findings: [{ path: 'saved.js', code: 'existing_grant' }],
      next: { action: 'review_findings' },
    });
    expect(await cliResult('migrate', ['--dry-run', '--intent', 'connect'])).toMatchObject({
      changed: false, files: [],
    });
    expect(readFileSync(join(root, 'saved.js'), 'utf8')).toBe(js);
  });

  it.each([
    '<main>App</main>',
    '<template><script src="./session.js"></script></template>',
    '<script type="application/json" src="./session.js"></script>',
    '<script nomodule src="./session.js"></script>',
    '<base href="https://other.example/"><script src="session.js"></script>',
    '<script src="https://other.example/../../session.js"></script>',
    '<script src="//other.example/../../session.js"></script>',
    '<script src="../session.js"></script>',
    '<script type="module">import("session.js")</script>',
    '<script type="module">import "session.js"</script>',
    '<script type="module">import "./session"</script>',
    '<script type="module">import type { Start } from "./session.js"</script>',
    '<script type="module">import { type Start } from "./session.js"</script>',
    '<script type="module">export type { Start } from "./session.js"</script>',
    '<script type="module">export { type Start } from "./session.js"</script>',
    '<script type="module">// import "./session.js"\n</script>',
    '<script type="module">const example = \'import "./session.js"\'</script>',
    '<script>import "./session.js"</script>',
  ])('does not infer an active role from an unresolved or inert reference %#', async html => {
    write('index.html', html);
    write('session.js', background);
    const result = await cliResult('check', role);
    expect(result).toMatchObject({
      ok: true, status: 'review', operations: [], hardwareVerified: false,
      findings: [{ path: 'session.js', code: 'unverified_link', unlinkedOperations: ['connection'] }],
      next: { action: 'review_findings' },
      recheck: { argv: ['beacio', 'check', ...role, '--json'] },
    });
    expect(result).not.toHaveProperty('next.argv');
  });

  it('walks linked static imports and reexports exactly once through cycles', async () => {
    write('index.html', '<script type="module" src="/src/main.tsx?v=3"></script>');
    write('src/main.tsx', 'import "./routes.js"; const app = <div />');
    write('src/routes.js', 'export * from "../session.js"; import "./main.tsx";');
    write('session.js', background);
    expect(await cliResult('check', role)).toMatchObject({
      ok: true, status: 'static_only', operations: ['connection'], findings: [],
      next: { action: 'review_build' },
    });
  });

  it('resolves an inline module from the correct nested directory', async () => {
    write('public/index.html', '<script type="module">import "./session.js?version=1#start";</script>');
    write('public/session.js', background);
    write('session.js', stale);
    expect(await cliResult('check', role)).toMatchObject({
      ok: true, status: 'review', operations: ['connection'],
      findings: [{ path: 'session.js', code: 'unverified_link', unlinkedOperations: ['central'] }],
    });
  });

  it('follows a decorated TypeScript component only through a runtime import', async () => {
    write('index.html', '<script type="module" src="./app.ts"></script>');
    write('session.ts', background);
    const component = '@Component({ template: "Bluetooth" }) export class App {}';
    write('app.ts', 'import "./session.ts"; ' + component);
    expect(await cliResult('check', role)).toMatchObject({
      ok: true, status: 'static_only', operations: ['connection'], findings: [],
    });
    write('app.ts', 'import type { Start } from "./session.ts"; ' + component);
    expect(await cliResult('check', role)).toMatchObject({
      status: 'review', operations: [], findings: [{ path: 'session.ts', code: 'unverified_link' }],
    });
  });

  it('bounds the number of links and never follows file aliases', async () => {
    write('session.js', background);
    symlinkSync(join(root, 'session.js'), join(root, 'alias.js'));
    for (const html of [
      '<script src="alias.js"></script>',
      '<script src="other.js"></script>'.repeat(512) + '<script src="session.js"></script>',
    ]) {
      write('index.html', html);
      expect(await cliResult('check', role)).toMatchObject({
        status: 'review', operations: [], findings: [{ path: 'session.js', code: 'unverified_link' }],
      });
    }
  });

  it('keeps framework code reviewable when a browser entry cannot be established', async () => {
    write('src/view.tsx', 'export function View() { return <main/>; }');
    write('src/session.ts', background);
    expect(await cliResult('check', role)).toMatchObject({
      ok: true, status: 'review', operations: [],
      findings: [{ path: 'src/session.ts', code: 'unverified_link', unlinkedOperations: ['connection'] }],
      next: { action: 'review_findings' },
    });
    write('src/session.ts', stale);
    expect(await cliResult('check', ['--intent', 'connect'])).toMatchObject({
      ok: false, status: 'issues_found', operations: [],
      findings: [{ path: 'src/session.ts', code: 'browser_message', unlinkedOperations: ['central'] }],
      next: { action: 'manual_edit' },
    });
  });

  it('requires review when a linked HTML entry cannot be inspected', async () => {
    write('session.js', background);
    symlinkSync(join(root, 'absent.html'), join(root, 'index.html'));
    expect(await cliResult('check', role)).toMatchObject({
      status: 'review', findings: [{ code: 'incomplete' }], next: { action: 'review_findings' },
    });
  });
});

describe('imports without a file extension', () => {
  const session = 'export function start() { ' + background + ' }';

  it.each(Object.entries({
    'a React app': {
      'index.html': '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
      'src/main.tsx': 'import "./style.css"; import App from "./App"; render(<App/>);',
      'src/App.tsx': 'import { start } from "./lib"; export default () => <button onClick={start}>Go</button>;',
      'src/lib/index.js': 'export { start } from "../ble.session";',
      'src/ble.session.js': session,
    },
    'a Vue app in JavaScript': {
      'index.html': '<div id="app"></div><script type="module" src="/src/main.js"></script>',
      // Only the second import tells that a build tool prepares this page.
      'src/main.js': 'import router from "./router"; import App from "./App.vue"; createApp(App).use(router);',
      'src/App.vue': '<template><RouterView /></template>',
      'src/router/index.js': 'export default [{ path: "/", component: () => import("../Lamp.vue") }];',
      'src/Lamp.vue': '<script setup lang="ts">\nimport { start } from "./session";\n</script>\n<template><button @click="start">Go</button></template>',
      'src/session.ts': session,
    },
    'a Svelte app': {
      'index.html': '<script type="module" src="/src/main.ts"></script>',
      'src/main.ts': 'import App from "./App.svelte"; mount(App);',
      'src/App.svelte': '<script lang="ts">\n  import { start } from "./session";\n</script>\n<button onclick={start}>Go</button>',
      'src/session.ts': session,
    },
  }))('are followed in %s', async (_, files) => {
    for (const [file, text] of Object.entries(files)) {write(file, text);}
    expect(await cliResult('check', role)).toMatchObject({
      ok: true, status: 'static_only', operations: ['connection'], findings: [],
    });
  });

  it('lead to the same findings as imports that name the file', async () => {
    write('index.html', '<script type="module" src="/src/main.tsx"></script>');
    write('src/App.tsx', `export default function App() {
      async function go() {
        const device = await navigator.bluetooth.requestDevice({ filters: [{ services: ['battery_service'] }] });
        const server = await device.gatt.connect();
        await server.getPrimaryService('heart_rate');
      }
      return <button onClick={go}>Go</button>;
    }`);
    const check = async (from: string) => {
      write('src/main.tsx', `import App from "${from}"; render(<App/>);`);
      return cliResult('check', ['--intent', 'connect']);
    };
    const named = await check('./App.tsx');
    expect(named).toMatchObject({
      operations: ['central'], findings: [{ path: 'src/App.tsx', service_uuids: ['0000180d-0000-1000-8000-00805f9b34fb'] }],
    });
    expect(await check('./App')).toEqual(named);
  });

  it('take the first file that Vite takes', async () => {
    write('index.html', '<script type="module" src="./main.ts"></script>');
    write('main.ts', 'import "./session";');
    write('session.js', background);
    write('session.tsx', stale);
    write('session/index.js', stale);
    expect(await cliResult('check', role)).toMatchObject({
      operations: ['connection'],
      findings: expect.arrayContaining(['session.tsx', 'session/index.js']
        .map(path => expect.objectContaining({ path, code: 'unverified_link' }))),
    });
  });

  it('stay unresolved in a plain page, as in the browser', async () => {
    write('index.html', '<script type="module" src="./main.js"></script>');
    write('main.js', 'import "./view.js"; import "./session";');
    write('view.js', 'export const view = 1;');
    write('session.js', background);
    // The page never reaches this file, so it is no sign of a build tool.
    write('tools/notes.ts', 'export const notes = 1;');
    expect(await cliResult('check', role)).toMatchObject({
      status: 'review', operations: [],
      findings: [{ path: 'session.js', code: 'unverified_link', unlinkedOperations: ['connection'] }],
    });
  });
});

describe('manual repair before a recheck', () => {
  const check = ['--brownfield', '--intent', 'connect'];
  const recheck = { argv: ['beacio', 'check', ...check, '--json'] };

  it.each(['no_entry', 'unchanged'])('offers no automatic edit or retry loop for %s', async status => {
    write('src/main.js', stale);
    if (status === 'no_entry') {
      write('package.json', JSON.stringify({ dependencies: { react: '*', vite: '*' } }));
    } else {
      // Statically linked module imports are checked but never automatic migration targets.
      write('index.html', '<script type="module">import "./src/main.js"</script>');
    }
    const result = await cliResult('check', check);
    expect(result).toMatchObject({
      ok: false, findings: [{ path: 'src/main.js', code: 'browser_message' }],
      next: { action: 'manual_edit' }, recheck,
    });
    expect(result).not.toHaveProperty('next.argv');
    const migration = await cliResult('migrate', ['--dry-run', '--intent', 'connect']);
    expect(migration).toMatchObject({
      ok: true, status, changed: false, files: [], next: { action: 'manual_edit' }, recheck,
    });
    expect(migration).not.toHaveProperty('next.argv');
    expect(readFileSync(join(root, 'src/main.js'), 'utf8')).toBe(stale);
    write('src/main.js', stale.replace('unavailable on iOS Safari', 'available with beacio on iOS Safari'));
    expect(await cliResult('check', check)).toMatchObject({ ok: true, status: 'static_only', findings: [] });
  });
});
