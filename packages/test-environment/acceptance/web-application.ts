// S-002: what the office system and the customer web version have in common. Each of them calls
// `connectionCheckIn` from its own acceptance folder. The admin panel has its own file since S-001.
import { test as base, expect, type Page } from '@playwright/test';
import { startTestEnvironment, type TestEnvironment, type WebApplication } from '../src/index.ts';

const TRY = 'جرّب الاتصال';
const RETRY = 'أعد المحاولة';
const NOTHING_YET = 'لم تجرّب الاتصال بعد.';
const NOT_REACHABLE = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';
const SUCCESS = /وصل طلبك وحُفظ برقم (\d+) عند الساعة (\d\d:\d\d) بتوقيت سوريا\./;

/** Every worker has a Nawaina of its own, so that a test may stop its server. */
export const testOf = (web: WebApplication) =>
  base.extend<{ nawaina: TestEnvironment }, { environment: TestEnvironment }>({
    environment: [
      // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
      async ({}, use) => {
        const environment = await startTestEnvironment({ web });
        await use(environment);
        await environment.close();
      },
      { scope: 'worker', timeout: 90_000 },
    ],
    nawaina: async ({ environment }, use) => use(environment),
  });

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function success(page: Page) {
  await expect(page.locator('body')).toContainText(SUCCESS, { timeout: 15_000 });
  const [, number, time] = SUCCESS.exec(await page.locator('body').innerText()) ?? [];
  return { number: Number(number), time };
}

/** Syria is three hours ahead of UTC all year. Written without the time zone data the page uses. */
const syrianTime = (moment: Date) => new Date(moment.getTime() + 3 * 3_600_000).toISOString().slice(11, 16);

export function connectionCheckIn(web: WebApplication, arabicName: string): void {
  const test = testOf(web);
  test.beforeEach(({ page, nawaina }) => page.goto(nawaina.webUrl).then(() => {}));

  test('AC-1 a press shows the number and Syrian time of the record saved under this application, a second press a greater number', async ({
    page,
    nawaina,
  }) => {
    await expect(page).toHaveTitle(new RegExp(arabicName));
    await expect(page.locator('main')).toContainText(arabicName);
    await expect(page.getByText(NOTHING_YET)).toBeVisible();
    await press(page, TRY);
    const first = await success(page);
    const saved = (await nawaina.connectionChecks()).find(({ number }) => number === first.number);
    expect(saved?.app).toBe(web);
    expect(first.time).toBe(syrianTime(saved?.received_at as Date));

    await press(page, TRY);
    await expect.poll(async () => (await success(page)).number).toBeGreaterThan(first.number);
  });

  test('AC-2 a stopped server shows the "not reachable" message, and a retry succeeds once it is back', async ({
    page,
    nawaina,
  }) => {
    await nawaina.stopServer();
    try {
      await press(page, TRY);
      await expect(page.getByText(NOT_REACHABLE)).toBeVisible({ timeout: 16_000 });
    } finally {
      await nawaina.startServer();
    }
    await press(page, RETRY);
    const { number } = await success(page);
    expect((await nawaina.connectionChecks()).at(-1)).toMatchObject({ number, app: web });
  });

  test('on a small phone with text twice as large nothing is cut off, right to left', async ({ page }) => {
    await page.addStyleTag({ content: ':root { font-size: 200% }' });
    await press(page, TRY);
    await success(page);
    await expect(page.locator('html')).toHaveCSS('direction', 'rtl');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}
