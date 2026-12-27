import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      '@beacio/core/detect': resolve(import.meta.dirname, '../core/src/detect/index.ts'),
      '@beacio/core': resolve(import.meta.dirname, '../core/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    pool: 'vmThreads',
    environmentOptions: { jsdom: { url: 'https://localhost:3000/' } },
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    maxWorkers: 4,
    // A busy CI runner can stand still for longer than Vitest's own 5 s, so a test or a hook gets two minutes there.
    // One that hangs still fails.
    ...(process.env.CI ? { testTimeout: 120_000, hookTimeout: 120_000 } : {}),
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/index.ts', 'src/**/*.stories.tsx'],
      thresholds: { branches: 80, lines: 80, statements: 80 },
    },
  },
});
