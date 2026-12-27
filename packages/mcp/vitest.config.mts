import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Many of these tests start the built command line, some of them many times. On a busy machine that takes far
    // longer than Vitest's own 5 s, so a test or a hook gets two minutes, in a developer's own run too. One that hangs
    // still fails.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
