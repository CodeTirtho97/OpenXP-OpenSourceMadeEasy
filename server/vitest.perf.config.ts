import { defineConfig } from 'vitest/config';

// Performance and stress tests: slow and machine-dependent, so they stay out of `npm test`. Run with `npm run perf`.
export default defineConfig({
  test: { include: ['test/perf/**/*.perf.ts'], testTimeout: 300000, hookTimeout: 120000, fileParallelism: false },
});
