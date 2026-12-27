import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { parseFlags } from '../src/flags.js';

interface Manifest { bin: Record<string, string> }
const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as Manifest;

it('installs only commands that carry the name beacio', () => {
  // `npx -y @beacio/mcp` would need a command named mcp, and that one takes the place of @eslint/mcp's and others'
  // in the same project. The small npm packages beacio-mcp and beacio start these two instead.
  expect(manifest.bin).toEqual({ 'beacio-mcp': './dist/cli.js', beacio: './dist/cli/index.js' });
});

const entry = join(import.meta.dirname, '../dist/cli.js');
const start = (...args: Array<string>) => spawnSync(process.execPath, [entry, ...args], { encoding: 'utf8', input: '', timeout: 20_000 });

it.runIf(existsSync(entry))('names the right command instead of waiting when a project command follows the short form', () => {
  for (const args of [['beacio', 'check'], ['check']]) {
    const { status, stdout, stderr } = start(...args);
    expect({ status, stdout }).toEqual({ status: 2, stdout: '' });
    expect(stderr).toContain('npx -y beacio <command>');
  }
  // Older registry entries pass the server's own name, and some launchers an empty argument.
  for (const word of ['beacio-mcp', '']) {expect(start(word, '--version').status).toBe(0);}
});

it('points to the help once when the server gets an option it does not know, and never repeats the option', () => {
  const hint = vi.spyOn(console, 'error').mockImplementation(() => {});
  const flags = (...args: Array<string>) => parseFlags(['node', 'cli.js', ...args]);
  try {
    // Older registry entries pass the server's own name, and some launchers an empty argument.
    for (const args of [['--consumer', '--read-only', '--local-only'], ['-E', 'x'], ['beacio-mcp', '--read-only'], ['']]) {
      flags(...args);
      expect(hint, args.join(' ')).not.toHaveBeenCalled();
    }
    expect(flags('--localonly', '--transport', 'stdio', '--read-only')).toMatchObject({ localOnly: false, readOnly: true });
    expect(hint.mock.calls).toEqual([['[beacio-mcp] Ignored an unknown option. See beacio-mcp --help.']]);
  } finally {hint.mockRestore();}
});
