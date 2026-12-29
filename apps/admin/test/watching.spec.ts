// What the reviews of S-018 found on the pages of captains, so that it stays repaired.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { dayFromNow, fadi, good, setWords } from '@nawaina/test-environment/captains';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import {
  acceptChange,
  anotherCar,
  appeal,
  carChangeOf,
  changesOf,
  endsIn,
  judge,
  letAppealWait,
  newWorking,
  nowOf,
  sendNewer,
  suspend,
} from '@nawaina/test-environment/working';
import type { Page } from '@playwright/test';
import { fits } from '../acceptance/city.ts';
import { expect, test as inPanel, PC, PHONE } from '../acceptance/panel.ts';

const test = inPanel.extend<{ jamal: Staff }, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, development: true });
      await withoutSharedLimits(environment);
      await setWords(environment, 'officeAddress', 'شارع مخترع 1');
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  jamal: async ({ nawaina }, use) => use(await openAccount(nawaina, 'captainReviewer', 'جمال')),
});

const sheet = (page: Page) => page.getByRole('dialog');
const answer = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true }).click();
const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name }).first();
async function typeDate(page: Page, date: string) {
  const [year = '', month = '', day = ''] = date.split('-');
  await sheet(page).getByLabel('اليوم', { exact: true }).fill(day);
  await sheet(page).getByLabel('الشهر', { exact: true }).fill(month);
  await sheet(page).getByLabel('السنة', { exact: true }).fill(year);
}
const named = (firstName: string) => ({ ...fadi(), firstName, lastName: 'المخترع' });

test('AC-9 an accepted paper that a suspension was not for brings no question', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await newWorking(nawaina, jamal, named('سنمار'));
  await endsIn(nawaina, captain, 'insurance', -1);
  good(await suspend(nawaina, jamal, captain));
  await sendNewer(nawaina, captain, 'insurance');
  await inside('captainReviewer', '/captains?show=ending', 'جمال');
  // AC-2: that it has ended stays to be seen beside the newer one.
  await expect(row(page, captain.name)).toContainText('انتهت أمس، وهو موقوف');
  await expect(row(page, captain.name)).toContainText('أرسل الجديدة');
  await row(page, captain.name).getByRole('button', { name: 'راجعها' }).click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await typeDate(page, await dayFromNow(nawaina, 300));
  await answer(page, 'اقبلها');
  await expect(row(page, captain.name)).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  expect((await nowOf(nawaina, captain)).suspension).not.toBeNull();
});

test('AC-6 of two ended papers the captain reads which one', async ({ page, nawaina, inside, jamal }) => {
  const captain = await newWorking(nawaina, jamal, named('كنان'));
  await endsIn(nawaina, captain, 'insurance', -1);
  await endsIn(nawaina, captain, 'drivingLicence', -4);
  await inside('captainReviewer', `/captains/${captain.id}`, 'جمال');
  await page.getByRole('button', { name: 'أوقفه', exact: true }).click();
  await sheet(page).getByText('وثيقة منتهية: رخصة القيادة', { exact: true }).click();
  // Written on, it stays about its paper.
  const why = 'وثيقة منتهية: رخصة القيادة. أرسل الجديدة من التطبيق.';
  await sheet(page).getByLabel('أو اكتب بكلماتك').fill(why);
  await answer(page, 'أوقفه');
  await expect(sheet(page)).toHaveCount(0);
  await expect
    .poll(async () => (await nowOf(nawaina, captain)).suspension)
    .toMatchObject({ reason: why, paper: 'drivingLicence' });
});

test('AC-10 the date of an accepted paper of another car is corrected before the car is', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await newWorking(nawaina, jamal, named('ليث'));
  await anotherCar(nawaina, jamal, captain, { ...fadi().car, isOwn: true }, { accepts: false });
  await acceptChange(nawaina, jamal, captain);
  await inside('captainReviewer', '/captains?show=changes', 'جمال');
  await card(page, captain.name)
    .getByRole('button', { name: /التأمين/ })
    .click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  const right = await dayFromNow(nawaina, 40);
  await typeDate(page, right);
  await answer(page, 'احفظ التاريخ');
  await expect(page.getByText('حُفظ التاريخ.')).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  const papers = (await carChangeOf(nawaina, jamal, captain)).papers as { kind: string; date?: string }[];
  expect(papers.find(({ kind }) => kind === 'insurance')?.date).toBe(right);
});

test('AC-11 the history tells in Arabic that the portrait changed', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await newWorking(nawaina, jamal, named('وائل'));
  await sendNewer(nawaina, captain, 'portrait');
  const his = (await changesOf(nawaina, jamal)).portraits.find((one) => one.captain.id === captain.id);
  good(await judge(nawaina, jamal, his?.newer ?? { id: null, version: null }, {}));
  await inside('captainReviewer', `/captains/${captain.id}`, 'جمال');
  await page.getByText('ما حدث معه', { exact: true }).click();
  await expect(page.getByText('قبل صورته الشخصية الجديدة')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('_');
});

test('AC-7 whoever answers after the time reads whose the answer is now', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await newWorking(nawaina, jamal, named('زيد'));
  good(await suspend(nawaina, jamal, captain));
  good(await appeal(nawaina, captain, 'الزبون أضاف محطة في الطريق.'));
  await inside('captainReviewer', '/captains?show=suspended', 'جمال');
  await card(page, captain.name).getByRole('button', { name: 'أعده إلى العمل' }).click();
  await expect(sheet(page)).toBeVisible();
  await letAppealWait(nawaina, captain, 48 * 60 + 5);
  await answer(page, 'أعده إلى العمل');
  await expect(sheet(page)).toHaveCount(0);
  await expect(card(page, captain.name)).toContainText('مرت 48 ساعة، فانتقل الجواب إلى المالك.');
  await expect(page.getByText('خطأ')).toHaveCount(0);

  // The hours are a setting, and the panel names those of this appeal.
  await page.route('**/v1/admin/suspensions', async (route) => {
    const whole = await route.fetch();
    const body = (await whole.json()) as {
      suspensions: { appeal: { at: string; answerBy: string } | null }[];
    };
    for (const { appeal: one } of body.suspensions) {
      if (one) one.answerBy = new Date(Date.parse(one.at) + 24 * 3_600_000).toISOString();
    }
    await route.fulfill({ response: whole, json: body });
  });
  await page.reload();
  await expect(card(page, captain.name)).toContainText('مرت 24 ساعة، فانتقل الجواب إلى المالك.');
});

test('CAP-20 the panel says when the app warns as the settings have it', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const warnBefore = (days: string) =>
    nawaina.query(
      `insert into setting_changes (name, value, made_by, reason)
       values ('documentWarningDays', $1::jsonb, gen_random_uuid(), 'a test')`,
      [days],
    );
  const captain = await newWorking(nawaina, jamal, named('أنس'));
  await endsIn(nawaina, captain, 'drivingLicence', 45);
  await warnBefore('[60, 14, 2]');
  try {
    await inside('captainReviewer', '/captains?show=ending', 'جمال');
    await expect(page.getByText('نذكّر الكابتن وحدنا قبل 60 يومًا وقبل 14 يومًا وقبل يومين.')).toBeVisible();
    await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
    await page.getByText('وثائقه', { exact: true }).click();
    await expect(row(page, 'رخصة القيادة')).toContainText('بعد 45 يومًا');
  } finally {
    await warnBefore('[30, 7, 1]');
  }
});

test('AC-13 every sheet by day and night, wide and on a small phone', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  test.setTimeout(120_000);
  const captain = await newWorking(nawaina, jamal, {
    ...fadi(),
    ...{ firstName: 'عبد الرحمن', lastName: 'محيي الدين الشيخ إبراهيم' },
  });
  await endsIn(nawaina, captain, 'insurance', -1);
  await endsIn(nawaina, captain, 'drivingLicence', -4);
  await sendNewer(nawaina, captain, 'insurance');
  await sendNewer(nawaina, captain, 'portrait');
  await anotherCar(nawaina, jamal, captain, { ...fadi().car, isOwn: false }, { accepts: false });
  await inside('captainReviewer', '/captains', 'جمال');
  const looks = async (path: string, open: () => Promise<unknown>) => {
    await page.setViewportSize(PC);
    await page.goto(nawaina.webUrl + path);
    await open();
    await expect(sheet(page)).toBeVisible();
    for (const size of [PC, PHONE]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme });
        await fits(page);
        const { cut, within } = await sheet(page).evaluate((one) => {
          const { left, right } = one.getBoundingClientRect();
          return {
            cut: one.scrollWidth - one.clientWidth,
            within: left >= -0.5 && right <= innerWidth + 0.5,
          };
        });
        expect(cut).toBeLessThanOrEqual(1);
        expect(within).toBe(true);
      }
    }
  };
  const his = `/captains/${captain.id}`;
  await looks(his, () => page.getByRole('button', { name: 'أوقفه', exact: true }).click());
  await looks('/captains?show=ending', () =>
    row(page, captain.name).getByRole('button', { name: 'راجعها' }).click(),
  );
  const changes = '/captains?show=changes';
  await looks(changes, () =>
    card(page, captain.name)
      .getByRole('button', { name: /التأمين/ })
      .click(),
  );
  await looks(changes, () =>
    card(page, captain.name).getByRole('button', { name: 'ارفض', exact: true }).click(),
  );
  await looks(changes, () =>
    page
      .getByRole('listitem')
      .filter({ hasText: captain.name })
      .last()
      .getByRole('button', { name: 'افتح الصورتين' })
      .click(),
  );
  good(await suspend(nawaina, jamal, captain, 'وثيقة منتهية: التأمين', 'insurance'));
  good(await appeal(nawaina, captain, 'كلام طويل يكتبه الكابتن من هاتفه ليشرح ما حدث معه. '.repeat(8)));
  const suspended = '/captains?show=suspended';
  await looks(suspended, () =>
    card(page, captain.name).getByRole('button', { name: 'أعده إلى العمل', exact: true }).click(),
  );
  await looks(suspended, () =>
    card(page, captain.name).getByRole('button', { name: 'أجب وأبقِ الإيقاف' }).click(),
  );
});
