import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{acceptance,test}/**/*.test.ts'],
    // Starting a real PostgreSQL takes a few seconds.
    hookTimeout: 90_000,
    // Some wait for the next changing code of a phone, up to 30 seconds, and only then begin.
    testTimeout: 90_000,
  },
});
