// What the tests of the web applications share: each worker has a Nawaina of its own.
import { test as base } from '@playwright/test';
import { startTestEnvironment, type TestEnvironment, type WebApplication } from '../src/index.ts';

/** Every worker has a Nawaina of its own, so that a test may stop its server. */
export const testOf = (web: WebApplication, options: { development?: boolean; city?: boolean } = {}) =>
  base.extend<{ nawaina: TestEnvironment }, { environment: TestEnvironment }>({
    environment: [
      // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
      async ({}, use) => {
        const environment = await startTestEnvironment({ web, ...options });
        await use(environment);
        await environment.close();
      },
      { scope: 'worker', timeout: 90_000 },
    ],
    nawaina: async ({ environment }, use) => use(environment),
  });
