// S-020, AC-14: the page of the shops while it loads, when it fails, without internet, by day and
// night and on a small phone with the largest text.
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { homeOf, offerSettlement, topUp } from '@nawaina/test-environment/money';
import { newCaptain } from '@nawaina/test-environment/rides';
import type { Page } from '@playwright/test';
import { button, expect, fits, lookUp, send, test, words } from './world.ts';

/** Mobile data is slow and expensive here (F019). Raise it only on purpose, in a pull request that says why. */
const LIMIT = 150_000;

test('the first visit loads at most 150 KB of compressed files, and nothing from another address', async ({
  page,
  nawaina,
}) => {
  const responses: Promise<{ url: URL; bytes: number }>[] = [];
  page.on('response', (response) => {
    if (response.url().startsWith('data:')) return;
    const size = response.body().then((body) => gzipSync(body).length);
    responses.push(size.then((bytes) => ({ url: new URL(response.url()), bytes })));
  });
  await page.goto(nawaina.webUrl, { waitUntil: 'networkidle' });
  await expect(page.getByLabel('رقم الهاتف', { exact: true })).toBeVisible();
  const files = await Promise.all(responses);
  expect(files.some(({ url }) => url.pathname.endsWith('.js'))).toBe(true);
  for (const { url } of files) expect(url.origin).toBe(new URL(nawaina.webUrl).origin);
  const total = files.reduce((sum, { bytes }) => sum + bytes, 0);
  expect(total, files.map(({ url, bytes }) => `${url.pathname}: ${bytes}`).join('\n')).toBeLessThanOrEqual(
    LIMIT,
  );
  // The measure itself would notice.
  expect(gzipSync(randomBytes(LIMIT)).length).toBeGreaterThan(LIMIT);
});

test('the account while it loads, when it fails, and after trying again', async ({ page, atShop }) => {
  const agent = await atShop();
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route('**/v1/agent/live', (route) => route.abort());
  await page.route('**/v1/agent/home', async (route) => {
    await answered;
    await route.abort();
  });
  await page.reload();
  await expect(page.getByText('جارٍ التحميل…').first()).toBeAttached();
  answer();
  await expect(words(page, 'لم نستطع فتح حسابك. كل ما سجلته محفوظ.')).toBeVisible();
  await page.unroute('**/v1/agent/home');
  await button(page, 'أعد المحاولة').click();
  await expect(page.getByRole('heading', { name: agent.shop })).toBeVisible();
});

test('an agent whose session has ended is asked for the number again', async ({ page, atShop, nawaina }) => {
  const agent = await atShop();
  await nawaina.query('update phone_sessions set ended_at = now(), ended_why = $2 where agent_id = $1', [
    agent.id,
    'left',
  ]);
  await button(page, 'اشحن لكابتن').click();
  await page.getByLabel('رقم هاتف الكابتن').fill('0944000999');
  await button(page, 'التالي').click();
  await expect(page.getByLabel('رقم الهاتف', { exact: true })).toBeVisible();
});

/** Everything of a page can be reached: nothing is cut off at the side, and the last button by scrolling. */
async function reaches(page: Page, name: string | RegExp) {
  const last = button(page, name).last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.9 });
  await fits(page);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`AC-14 every page fits a small phone with text twice as large, ${scheme}`, async ({
    page,
    atShop,
    world: { nawaina, owner },
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 360, height: 640 });
    const larger = () => page.addStyleTag({ content: ':root { font-size: 200% }' });
    await page.goto(nawaina.webUrl);
    await larger();
    await reaches(page, /اكتب رقمك أولًا/);
    const agent = await atShop({ shop: 'مكتبة الأمل الكبيرة للقرطاسية والهدايا' });
    await larger();
    await reaches(page, 'اشحن لكابتن');
    const captain = await newCaptain(nawaina, { name: 'عبد الرحمن الحلبي' });
    await lookUp(page, captain.number);
    await expect(words(page, 'عبد الرحمن الحلبي')).toBeVisible();
    await reaches(page, 'اكتب المبلغ أولًا');
    await send(page, 5000, 'عبد الرحمن');
    await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
    await reaches(page, 'ألغِ الطلب');
    await button(page, 'ألغِ الطلب').click();
    await expect(page.getByRole('heading', { name: 'ألغيت الطلب' })).toBeVisible();
    await reaches(page, 'أعدت له المال');
    await button(page, 'أعدت له المال').click();
    await topUp(nawaina, agent, captain, 4_990_00);
    await expect(words(page, /أخذت 4,990، حصتك/)).toBeVisible();
    await reaches(page, /عبد الرحمن الحلبي/);
    await offerSettlement(nawaina, owner, agent, 4_000_00);
    await reaches(page, 'لا، ليس هذا المبلغ');
    expect((await homeOf(nawaina, agent)).settlement?.state).toBe('waiting');
  });
}
