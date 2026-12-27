import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    environment: 'jsdom',
    pool: 'vmThreads',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    maxWorkers: 4,
    // A busy CI runner can stand still for longer than Vitest's own 5 s, so a test or a hook gets two minutes there.
    // One that hangs still fails.
    ...(process.env.CI ? { testTimeout: 120_000, hookTimeout: 120_000 } : {}),
  },
});
