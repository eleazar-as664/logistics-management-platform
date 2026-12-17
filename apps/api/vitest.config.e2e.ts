import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Separate config (not mergeConfig): mergeConfig concatenates `include`,
// which would also run the unit tests here.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/**/*.e2e-spec.ts'],
    // One PostgreSQL container (Testcontainers) for the whole run; requires Docker.
    globalSetup: ['test/support/global-setup.ts'],
    setupFiles: ['test/support/setup-env.ts'],
    // Files share the database and truncate it: run them one at a time.
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
