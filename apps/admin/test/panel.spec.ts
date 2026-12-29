// What the acceptance criteria do not name: answers that are lost or strange, an impatient person,
// very large letters, and what every web application of ours has to keep.
import { readFileSync } from 'node:fs';
import {
  addStaff,
  atTheStartOfACode,
  changingCode,
  openAccount,
  PASSWORD,
} from '@nawaina/test-environment/staff';
import { button, code, expect, fillIn, PHONE, password, test, title } from '../acceptance/panel.ts';

const SESSIONS = '**/v1/staff/sessions';
const NOT_REACHABLE = 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.';

test('INV-11 the answer to a sign-in is lost: the next press opens the panel with the same code', async ({
  page,
  nawaina,
}) => {
  await atTheStartOfACode();
  const person = await openAccount(nawaina);
  const keys: (string | undefined)[] = [];
  await page.route(SESSIONS, async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.goto(nawaina.webUrl);
  await fillIn(page, person, changingCode(person.secret));
  await button(page, 'ادخل').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
  await button(page, 'ادخل').click();
  await expect(title(page, 'الرحلات')).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

test('INV-11 the answer to opening an account is lost: the next code of the phone still shows the paper codes', async ({
  page,
  nawaina,
}) => {
  const { link } = await addStaff(nawaina, 'owner');
  let sent = 0;
  await page.route('**/v1/staff/links/use', async (route) => {
    sent += 1;
    if (sent > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.goto(link);
  const secret = (await page.getByTestId('secret').innerText()).replace(/\s/g, '');
  await password(page).fill(PASSWORD);
  await atTheStartOfACode();
  await code(page).fill(changingCode(secret));
  await button(page, 'افتح الحساب').click();
  await expect(page.getByRole('status')).toHaveText(NOT_REACHABLE);
  await code(page).fill(changingCode(secret, 1));
  await button(page, 'افتح الحساب').click();
  await expect(page.getByTestId('paper-codes').getByRole('listitem')).toHaveCount(10);
});

test('the paper codes are copied, and downloaded as a file that does not say whose they are', async ({
  page,
  context,
  nawaina,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { link, email } = await addStaff(nawaina, 'owner');
  await page.goto(link);
  const secret = (await page.getByTestId('secret').innerText()).replace(/\s/g, '');
  await password(page).fill(PASSWORD);
  await atTheStartOfACode();
  await code(page).fill(changingCode(secret));
  await button(page, 'افتح الحساب').click();
  const items = page.getByTestId('paper-codes').getByRole('listitem');
  await expect(items).toHaveCount(10);
  const codes = await items.allInnerTexts();

  await button(page, 'انسخ الرموز').click();
  await expect(button(page, 'نُسخت')).toBeVisible();
  // Windows ends the lines of its clipboard in its own way.
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replaceAll('\r\n', '\n')).toBe(codes.join('\n'));

  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'نزّلها ملفًا').click()]);
  expect(file.suggestedFilename()).toBe('nawaina-paper-codes.txt');
  const written = readFileSync(await file.path(), 'utf8');
  for (const one of codes) expect(written).toContain(one);
  expect(written).not.toContain(email);
  await expect(button(page, 'نُزّل الملف')).toBeVisible();

  // A browser that refuses to copy is not called a success.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'));
  });
  await button(page, 'نُسخت').click();
  await expect(button(page, 'لم تُنسخ، نزّلها')).toBeVisible();
});

test('presses while the answer is on its way send one request', async ({ page, nawaina }) => {
  let sent = 0;
  let answer = () => {};
  const pressed = new Promise<void>((done) => {
    answer = done;
  });
  await page.route(SESSIONS, async (route) => {
    sent += 1;
    await pressed;
    await route.continue();
  });
  await page.goto(nawaina.webUrl);
  await fillIn(page, { email: 'nobody@example.com', password: 'x' }, '123456');
  await button(page, 'ادخل').evaluate((element: HTMLButtonElement) => {
    element.click();
    element.click();
  });
  await expect.poll(() => sent).toBe(1);
  await page.getByLabel('البريد', { exact: true }).press('Enter');
  answer();
  await expect(page.getByRole('status')).toContainText('لم ندخلك.');
  expect(sent).toBe(1);
});

test('the page of a network that wants a sign-in is not taken for our answer', async ({ page, nawaina }) => {
  await page.route('**/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Welcome</h1>' }),
  );
  await page.goto(nawaina.webUrl);
  await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
  await page.unroute('**/v1/**');
  await button(page, 'أعد المحاولة').click();
  await expect(title(page, 'ادخل إلى حسابك')).toBeVisible();
});

test('leaving says that it is under way, and on a phone why it failed', async ({ page, inside }) => {
  await page.setViewportSize(PHONE);
  await inside();
  // Who is inside is asked at the same address, so that answer has to be there before the line is held.
  await expect(title(page, 'الرحلات')).toBeVisible();
  let answer = () => {};
  const seen = new Promise<void>((done) => {
    answer = done;
  });
  await page.route('**/v1/staff/sessions/current', async (route) => {
    await seen;
    await route.abort();
  });
  await button(page, 'المزيد').click();
  await button(page, 'تسجيل الخروج').click();
  await expect(button(page, 'جارٍ الخروج…')).toBeVisible();
  answer();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText(NOT_REACHABLE)).toBeInViewport();
  await expect(title(page, 'الرحلات')).toBeVisible();
});

test('a log longer than one page goes on below, and a filter begins at its top', async ({
  page,
  nawaina,
  inside,
}) => {
  const person = await inside('owner', '/log');
  await nawaina.query(
    `insert into audit_log (staff_id, channel, kind, action)
     select $1, 'panel', 'access', 'signed_in' from generate_series(1, 120)`,
    [person.id],
  );
  await page.reload();
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  const first = await rows.count();
  await button(page, 'اعرض الأقدم').click();
  await expect.poll(() => rows.count()).toBeGreaterThan(first);
  // The page moves, not a table inside it.
  const moves = await page.locator('.table-card').evaluate((card) => card.scrollHeight - card.clientHeight);
  expect(moves).toBe(0);
  await button(page, 'الدخول').click();
  await expect(rows).toHaveCount(first);
});

test('on a small phone with text twice as large nothing is cut off, right to left', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PHONE);
  const large = ':root { font-size: 200% }';
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  await page.goto(nawaina.webUrl);
  await page.addStyleTag({ content: large });
  await button(page, 'نسيت كلمة السر أو ضاع هاتفي').click();
  await expect(page.locator('html')).toHaveCSS('direction', 'rtl');
  expect(await width()).toBeLessThanOrEqual(PHONE.width);
  const outside = await page.locator('main *').evaluateAll((all) =>
    all
      .map((element) => element.getBoundingClientRect())
      .filter(({ left, right }) => left < 0 || right > innerWidth)
      .map(({ left, right }) => `${left}–${right}`),
  );
  expect(outside).toEqual([]);

  await inside('owner', '/log');
  await page.addStyleTag({ content: large });
  await expect(page.getByRole('table')).toBeVisible();
  expect(await width()).toBeLessThanOrEqual(PHONE.width);
});

test('nothing comes from another address, and the licences have one', async ({ page, nawaina }) => {
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(nawaina.webUrl) && !request.url().startsWith('data:'))
      elsewhere.push(request.url());
  });
  await page.goto(nawaina.webUrl);
  await expect(title(page, 'ادخل إلى حسابك')).toBeVisible();
  expect(elsewhere).toEqual([]);
  await page.goto(`${nawaina.webUrl}/licences.html`);
  await expect(page.locator('body')).toContainText('SIL OPEN FONT LICENSE Version 1.1');
  // The map of S-010 asks for the same.
  for (const owner of ['MapLibre contributors', 'Protomaps LLC', 'Arjun Barrett']) {
    await expect(page.locator('body')).toContainText(owner);
  }
});

test('a page whose script does not arrive says so', async ({ page, nawaina }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto(nawaina.webUrl);
  await expect(page.getByText('إن بقيت هكذا فأعد تحميلها')).toBeVisible();
});
