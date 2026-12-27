import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { ParsedFlags } from '../src/modes.js';
import { buildServer } from '../src/server.js';

/** What a client holds after the handshake, before it loads a tool. */
async function handshake(flags?: ParsedFlags) {
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'instructions-test', version: '1' });
  const server = buildServer({ flags });
  await Promise.all([server.connect(far), client.connect(near)]);
  const { tools } = await client.listTools();
  return { client, instructions: client.getInstructions() ?? '', names: tools.map(tool => tool.name) };
}

describe('server instructions', () => {
  it('reach the client whole and open with the task in plain words', async () => {
    const { instructions } = await handshake();
    expect(instructions.length).toBeLessThanOrEqual(2048);
    const opening = instructions.slice(0, 200);
    for (const word of ['web app', 'Bluetooth', 'iPhone', 'iPad']) {expect(opening).toContain(word);}
  });

  it.each<[string, ParsedFlags]>([
    ['consumer', { mode: 'consumer', readOnly: false, localOnly: false, experimentalTools: [] }],
    ['read-only and local-only', { mode: 'consumer', readOnly: true, localOnly: true, experimentalTools: [] }],
    ['developer', { mode: 'developer', readOnly: false, localOnly: false, experimentalTools: [] }],
  ])('name only tools that a %s server offers', async (_mode, flags) => {
    const { instructions, names } = await handshake(flags);
    const named = instructions.match(/beacio_[a-z_]+/g) ?? [];
    expect(named.length).toBeGreaterThan(1);
    for (const name of named) {expect(names).toContain(name);}
  });

  it('name only goals that the install plan accepts', async () => {
    const { client, instructions } = await handshake();
    const goals = /for one goal: ([a-z, -]+)\./.exec(instructions)?.[1].split(', ') ?? [];
    expect(goals.length).toBeGreaterThan(5);
    for (const intent of goals) {
      const plan = await client.callTool({ name: 'beacio_install_plan', arguments: { intent } });
      expect(plan.isError).toBeFalsy();
      expect(plan.structuredContent).toMatchObject({ intent });
    }
  });
});
