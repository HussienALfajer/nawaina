// S-010: an Azaz of its own for every worker, with its map and its ways, empty before every test.
import { startTestEnvironment } from '@nawaina/test-environment';
import { emptyCity } from '@nawaina/test-environment/city';
import { expect, type Page } from '@playwright/test';
import { test as base } from './panel.ts';

export const test = base.extend<{ empty: undefined }, object>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  empty: [
    async ({ nawaina }, use) => {
      await emptyCity(nawaina);
      await use(undefined);
    },
    { auto: true },
  ],
});

export const map = (page: Page) => page.getByRole('region', { name: 'خريطة أعزاز', exact: true });
/** Its streets are there and it stands still. */
export const mapIsReady = async (page: Page) => {
  await expect(map(page)).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
};

export const fits = async (page: Page) => {
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(content).toBeLessThanOrEqual(screen as number);
};
