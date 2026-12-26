// What the acceptance criteria do not name: answers that are wrong, and an impatient user. The office
// system shows the same check. Both lose it with S-009.
import { testOf } from '@nawaina/test-environment/web-application';
import { expect } from '@playwright/test';

const test = testOf('customer-web');
test.beforeEach(({ page, nawaina }) => page.goto(nawaina.webUrl).then(() => {}));

const ADDRESS = '**/v1/connection-checks';
const NOT_REACHABLE = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';

test('an unexpected error shows the code of the request', async ({ page }) => {
  const problem = {
    type: 'about:blank',
    title: '',
    status: 500,
    code: 'from_the_future',
    requestId: 'abc-123',
  };
  await page.route(ADDRESS, (route) =>
    route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify(problem) }),
  );
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText(
    'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز: abc-123',
  );
});

test('the page of a network that wants a sign-in is not taken for our answer', async ({ page }) => {
  await page.route(ADDRESS, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Welcome</h1>' }),
  );
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
});

test('two presses at once and one while waiting send a single request', async ({ page, nawaina }) => {
  const before = (await nawaina.connectionChecks()).length;
  let answer = () => {};
  const pressed = new Promise<void>((done) => {
    answer = done;
  });
  await page.route(ADDRESS, async (route) => {
    await pressed;
    await route.continue();
  });
  const button = page.getByRole('button');
  await button.evaluate((element: HTMLButtonElement) => {
    element.click();
    element.click();
  });
  await expect(button).toBeDisabled();
  await button.evaluate((element: HTMLButtonElement) => element.click());
  answer();
  await expect(page.getByRole('status')).toContainText('وصل طلبك');
  expect((await nawaina.connectionChecks()).length).toBe(before + 1);
});

test('a request without any answer ends after 15 seconds', async ({ page }) => {
  await page.route(ADDRESS, () => {});
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText('الاتصال بطيء، ما زلنا نحاول…', { timeout: 5_000 });
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE, { timeout: 14_000 });
  await expect(page.getByRole('button', { name: 'أعد المحاولة' })).toBeEnabled();
});

test('on a small phone with text twice as large nothing is cut off, right to left', async ({ page }) => {
  await page.addStyleTag({ content: ':root { font-size: 200% }' });
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toContainText('وصل طلبك');
  await expect(page.locator('html')).toHaveCSS('direction', 'rtl');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test('a browser that cannot limit the wait still ends in a message', async ({ page, nawaina }) => {
  await page.addInitScript(() => Reflect.deleteProperty(AbortSignal, 'timeout'));
  await page.goto(nawaina.webUrl);
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
});

test('the button keeps its name while a retry is under way', async ({ page }) => {
  await page.route(ADDRESS, (route) => route.abort(), { times: 1 });
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
  await page.route(ADDRESS, () => {});
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText('جارٍ الاتصال…');
  await expect(page.getByRole('button')).toHaveText('أعد المحاولة');
});

test('a page whose script does not arrive says so', async ({ page, nawaina }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto(nawaina.webUrl);
  await expect(page.getByText('إن بقيت هكذا فأعد تحميلها')).toBeVisible();
});

test('INV-11 a retry after a lost answer shows the number that was already saved', async ({
  page,
  nawaina,
}) => {
  await page.route(
    ADDRESS,
    async (route) => {
      await route.fetch(); // The server saves the request…
      await route.abort('connectionreset'); // …and its answer never arrives.
    },
    { times: 1 },
  );
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
  const saved = await nawaina.connectionChecks();
  await page.getByRole('button').click();
  await expect(page.getByRole('status')).toContainText(`وصل طلبك وحُفظ برقم ${saved.at(-1)?.number} `);
  expect(await nawaina.connectionChecks()).toEqual(saved);
});

test.describe('on a computer set to New Zealand', () => {
  test.use({ timezoneId: 'Pacific/Auckland' });

  test('the time shown is still Syrian', async ({ page }) => {
    const receivedAt = '2026-12-24T22:05:00.000Z';
    const body = { id: crypto.randomUUID(), number: 12, app: 'customer-web', receivedAt };
    await page.route(ADDRESS, (route) =>
      route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(body) }),
    );
    await page.getByRole('button').click();
    await expect(page.getByRole('status')).toContainText('عند الساعة 01:05 بتوقيت سوريا');
  });
});
