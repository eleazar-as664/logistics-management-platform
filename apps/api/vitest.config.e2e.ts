import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Separate config (not mergeConfig): mergeConfig concatenates `include`,
// which would also run the unit tests here.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/**/*.e2e-spec.ts'],
    // e2e suites share real infrastructure (Testcontainers later): run files one at a time.
    fileParallelism: false,
  },
});
