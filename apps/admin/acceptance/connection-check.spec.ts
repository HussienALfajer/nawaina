import type { Page } from '@playwright/test';
import { expect, test } from './environment.ts';

const TRY = 'جرّب الاتصال';
const RETRY = 'أعد المحاولة';
const NOT_REACHABLE = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';
const DATABASE_DOWN = 'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.';
const SLOW = 'الاتصال بطيء، ما زلنا نحاول…';
const SUCCESS = /وصل طلبك وحُفظ برقم (\d+) عند الساعة (\d\d:\d\d) بتوقيت سوريا\./;

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function success(page: Page) {
  await expect(page.locator('body')).toContainText(SUCCESS, { timeout: 15_000 });
  const [, number, time] = SUCCESS.exec(await page.locator('body').innerText()) ?? [];
  return { number: Number(number), time };
}

/** Syria is three hours ahead of UTC all year. Written without the time zone data the page uses. */
const syrianTime = (moment: Date) => new Date(moment.getTime() + 3 * 3_600_000).toISOString().slice(11, 16);

test('AC-1 a press shows the number and Syrian time of the saved record, a second press a greater number', async ({
  page,
  nawaina,
}) => {
  await expect(page.getByText('لم تجرّب الاتصال بعد.')).toBeVisible();
  await press(page, TRY);
  const first = await success(page);
  const saved = (await nawaina.connectionChecks()).find(({ number }) => number === first.number);
  expect(saved?.app).toBe('admin');
  expect(first.time).toBe(syrianTime(saved?.received_at as Date));

  await press(page, TRY);
  await expect.poll(async () => (await success(page)).number).toBeGreaterThan(first.number);
});

test('AC-2 INV-11 a retry after a lost answer shows the number that was already saved', async ({
  page,
  nawaina,
}) => {
  const before = (await nawaina.connectionChecks()).length;
  await page.route(
    '**/v1/connection-checks',
    async (route) => {
      await route.fetch(); // The server saves the request…
      await route.abort('connectionreset'); // …and its answer never arrives.
    },
    { times: 1 },
  );
  await press(page, TRY);
  await expect(page.getByText(NOT_REACHABLE)).toBeVisible();
  const saved = await nawaina.connectionChecks();
  expect(saved.length).toBe(before + 1);

  await press(page, RETRY);
  expect((await success(page)).number).toBe(saved.at(-1)?.number);
  expect(await nawaina.connectionChecks()).toEqual(saved);
});

test('AC-5 a stopped database has its own message, and a retry succeeds without restarting the server', async ({
  page,
  nawaina,
}) => {
  await press(page, TRY);
  await success(page);
  await nawaina.stopDatabase();
  try {
    await press(page, TRY);
    await expect(page.getByText(DATABASE_DOWN)).toBeVisible({ timeout: 15_000 });
  } finally {
    await nawaina.startDatabase();
  }
  await press(page, RETRY);
  const { number } = await success(page);
  expect((await nawaina.connectionChecks()).at(-1)?.number).toBe(number);
});

test('AC-6 a stopped server shows the "not reachable" message and no endless progress', async ({
  page,
  nawaina,
}) => {
  await nawaina.stopServer();
  try {
    await press(page, TRY);
    await expect(page.getByText(NOT_REACHABLE)).toBeVisible({ timeout: 16_000 });
    await expect(page.getByText('جارٍ الاتصال…')).toHaveCount(0);
    await expect(page.getByRole('button', { name: RETRY })).toBeEnabled();
  } finally {
    await nawaina.startServer();
  }
  await press(page, RETRY);
  await success(page);
});

test('AC-6 an answer that takes 5 seconds: the slow message appears before the result', async ({
  page,
  nawaina,
}) => {
  const before = (await nawaina.connectionChecks()).length;
  await page.route('**/v1/connection-checks', async (route) => {
    await new Promise((done) => setTimeout(done, 5_000));
    await route.continue();
  });
  await press(page, TRY);
  await expect(page.getByText(SLOW)).toBeVisible({ timeout: 4_500 });
  await expect(page.locator('body')).not.toContainText(SUCCESS);
  await success(page);
  await expect(page.getByText(SLOW)).toHaveCount(0);
  expect((await nawaina.connectionChecks()).length).toBe(before + 1);
});

for (const timezoneId of ['Pacific/Auckland', 'America/Los_Angeles']) {
  test.describe(`on a computer set to ${timezoneId}`, () => {
    test.use({ timezoneId });

    test('AC-7 the time shown is still Syrian', async ({ page, nawaina }) => {
      await press(page, TRY);
      const { number, time } = await success(page);
      const saved = (await nawaina.connectionChecks()).find((record) => record.number === number);
      expect(time).toBe(syrianTime(saved?.received_at as Date));
    });
  });
}
