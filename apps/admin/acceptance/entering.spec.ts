// S-008, AC-1 to AC-4 and AC-8 in the panel itself.
import {
  addStaff,
  atTheStartOfACode,
  changingCode,
  openAccount,
  PASSWORD,
} from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { button, code, email, expect, fillIn, password, test, title } from './panel.ts';

const SIGN_IN = 'ادخل إلى حسابك';
const WRONG = 'لم ندخلك. البريد أو كلمة السر أو الرمز غير صحيح.';

/** Every address the browser asks for or shows. */
function addresses(page: Page): () => string {
  const seen: string[] = [];
  page.on('request', (request) => seen.push(request.url(), request.headers().referer ?? ''));
  page.on('framenavigated', (frame) => seen.push(frame.url()));
  return () => [...seen, page.url()].join('\n');
}

test('AC-1 AC-8 behind the link the person chooses a password, connects the phone and sees ten paper codes once', async ({
  page,
  nawaina,
}) => {
  const { link, token } = await addStaff(nawaina, 'owner', 'سليم');
  expect(link.startsWith(nawaina.webUrl)).toBe(true);
  await page.goto(link);
  await expect(page.locator('main')).toContainText('سليم');
  // What is after the # never leaves the browser, and does not stay in its bar or its history either.
  expect(page.url()).not.toContain(token);

  const secret = (await page.getByTestId('secret').innerText()).replace(/\s/g, '');
  expect(secret).toMatch(/^[A-Z2-7]{32,}$/);
  await password(page).fill('قصيرة');
  await atTheStartOfACode();
  await code(page).fill(changingCode(secret));
  await expect(button(page, 'افتح الحساب')).toHaveCount(0);
  await password(page).fill(PASSWORD);

  const seen = addresses(page);
  await button(page, 'افتح الحساب').click();
  const papers = page.getByTestId('paper-codes').getByRole('listitem');
  await expect(papers).toHaveCount(10);
  const first = (await papers.first().innerText()).trim();
  for (const hidden of [
    token,
    secret,
    PASSWORD,
    encodeURIComponent(PASSWORD),
    first,
    first.replace(/\D/g, ''),
  ]) {
    expect(seen()).not.toContain(hidden);
  }
  await button(page, 'حفظتها، افتح اللوحة').click();
  await expect(title(page, 'الرحلات')).toBeVisible();
  await page.reload();
  await expect(title(page, 'الرحلات')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(first);

  await page.goto(link);
  await expect(page.locator('main')).toContainText('هذا الرابط لم يعد يعمل');
});

test('AC-2 the right data opens the panel, and the wrong ones say how many tries are left', async ({
  page,
  nawaina,
}) => {
  await atTheStartOfACode();
  const owner = await openAccount(nawaina);
  await page.goto(nawaina.webUrl);
  await expect(title(page, SIGN_IN)).toBeVisible();
  for (const [data, digits, left] of [
    [owner, changingCode(owner.secret, 100), 'بقيت 4 محاولات.'],
    [{ ...owner, password: 'wrong wrong wrong' }, changingCode(owner.secret), 'بقيت 3 محاولات.'],
  ] as const) {
    await fillIn(page, data, digits);
    await button(page, 'ادخل').click();
    await expect(page.getByRole('status').filter({ hasText: WRONG })).toHaveText(`${WRONG} ${left}`);
    // A code that was wrong is not typed over: it goes.
    await expect(code(page)).toHaveValue('');
  }
  await fillIn(page, owner, changingCode(owner.secret));
  await button(page, 'ادخل').click();
  await expect(title(page, 'الرحلات')).toBeVisible();
  await page.goBack().catch(() => {});
  await expect(title(page, SIGN_IN)).toHaveCount(0);
});

test('AC-2 the button says what is missing, one after the other', async ({ page, nawaina }) => {
  await page.goto(nawaina.webUrl);
  await expect(button(page, 'اكتب بريدك')).toBeVisible();
  await email(page).fill('owner@example.com');
  await expect(button(page, 'اكتب كلمة السر')).toBeVisible();
  await password(page).fill('x');
  await expect(button(page, 'اكتب الرمز من هاتفك')).toBeVisible();
  // Arabic digits, and the space that some apps show in the middle.
  await code(page).pressSequentially('١٢٣ 456');
  await expect(code(page)).toHaveValue('123456');
  await expect(button(page, 'ادخل')).toBeVisible();
  await expect(password(page)).toHaveAttribute('type', 'password');
  await button(page, 'أظهرها').click();
  await expect(password(page)).toHaveAttribute('type', 'text');
  await button(page, 'نسيت كلمة السر أو ضاع هاتفي').click();
  await expect(page.locator('main')).toContainText('الموظف: اطلب من المالك أن يعيد تفعيل حسابك.');
});

test('AC-3 after 5 wrong tries the form says until when to wait, and a paper code opens the panel later', async ({
  page,
  nawaina,
}) => {
  await atTheStartOfACode(20_000);
  const owner = await openAccount(nawaina);
  await page.goto(nawaina.webUrl);
  for (let at = 0; at < 5; at += 1) {
    await fillIn(page, owner, changingCode(owner.secret, 100));
    await button(page, 'ادخل').click();
    await expect(code(page)).toHaveValue('');
  }
  await expect(page.locator('main')).toContainText(/انتظر حتى \d\d:\d\d/);

  await nawaina.query(`update staff_tries set last_at = last_at - interval '15 minutes'`);
  await button(page, 'نسيت كلمة السر أو ضاع هاتفي').click();
  await button(page, 'أدخل برمز ورقي').click();
  await page.getByLabel('الرمز الورقي', { exact: true }).fill(owner.paperCodes[0] as string);
  await button(page, 'ادخل').click();
  await expect(title(page, 'الرحلات')).toBeVisible();
});

test('AC-4 «تسجيل الخروج» shows the sign-in, and the session is gone for the server too', async ({
  page,
  nawaina,
  inside,
}) => {
  const owner = await inside();
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(title(page, 'الرحلات')).toBeVisible();
  await button(page, 'تسجيل الخروج').click();
  await expect(title(page, SIGN_IN)).toBeVisible();
  // Whoever pressed it knows that they are out.
  await expect(page.locator('main')).not.toContainText('انتهى دخولك');
  await page.reload();
  await expect(title(page, SIGN_IN)).toBeVisible();
  const open = await nawaina.query('select from staff_sessions where staff_id = $1 and ended_at is null', [
    owner.id,
  ]);
  // The one that the link opened is on another device.
  expect(open).toHaveLength(1);
});

test('AC-4 12 hours without use: the next press shows the sign-in, and afterwards the page that was open', async ({
  page,
  nawaina,
  inside,
}) => {
  const owner = await inside('owner', '/log');
  await button(page, 'الدخول').click();
  await expect(button(page, 'الدخول')).toHaveAttribute('aria-pressed', 'true');
  const open = page.url();
  // The open page says every few seconds that it is here and would find out first (S-023). Here the press does.
  await page.route('**/v1/admin/{presence,alarms/live}*', (route) => route.abort());
  await nawaina.query(
    `update staff_sessions set last_used_at = now() - interval '12 hours 1 second' where staff_id = $1`,
    [owner.id],
  );
  await button(page, 'الإعدادات').click();
  await expect(title(page, SIGN_IN)).toBeVisible();
  await expect(page.locator('main')).toContainText('انتهى دخولك. ادخل من جديد.');
  await expect(page.getByRole('table')).toHaveCount(0);

  // The current code opened the session above, so the next one is used.
  await fillIn(page, owner, changingCode(owner.secret, 1));
  await button(page, 'ادخل').click();
  await expect(title(page, 'السجل')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(new URL(open).pathname);
  // With its filter, not from the beginning.
  await expect(button(page, 'الكل')).toHaveAttribute('aria-pressed', 'false');
});
