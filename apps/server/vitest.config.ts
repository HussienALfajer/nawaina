import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{acceptance,test}/**/*.test.ts'],
    // Starting a real PostgreSQL takes a few seconds.
    hookTimeout: 90_000,
    testTimeout: 30_000,
  },
});
