import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { test as base } from '@playwright/test';

/** Every worker has a Nawaina of its own, so that a test may stop its database or its server. */
export const test = base.extend<{ nawaina: TestEnvironment }, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  nawaina: async ({ environment, page }, use) => {
    await page.goto(environment.adminUrl);
    await use(environment);
  },
});

export { expect } from '@playwright/test';
