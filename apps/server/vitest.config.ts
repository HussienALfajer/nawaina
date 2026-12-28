import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{acceptance,test}/**/*.test.ts'],
    // One PostgreSQL and one routing server for the run (D-060). Every file has a database of its own in it.
    globalSetup: ['test/shared.ts'],
    setupFiles: ['test/alone.ts'],
    // More of them only wait for each other. GitHub's computer has 4 processors.
    maxWorkers: Math.max(1, Math.min(availableParallelism() - 1, 12)),
    // Starting a real PostgreSQL takes a few seconds.
    hookTimeout: 90_000,
    // Some wait for the next changing code of a phone, up to 30 seconds, and only then begin.
    testTimeout: 90_000,
  },
});
