// S-025, AC-11: when the two of a ride cannot reach each other, the team passes the words on and writes that down.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { type Call, call, end, openCalls, step } from '@nawaina/test-environment/calls';
import {
  act,
  type Captain,
  type Customer,
  clearStreets,
  good,
  newCaptain,
  newCustomer,
  openCity,
  rideIn,
  THERE,
} from '@nawaina/test-environment/rides';
import { panelSays } from '@nawaina/test-environment/safety';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, test as inCity } from './city.ts';
import { dialog } from './money.ts';
import { button, expect, PC, PHONE } from './panel.ts';

const test = inCity.extend<
  { khaled: Customer; ahmad: Captain; ride: { id: string; price: number } },
  { environment: TestEnvironment }
>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({
        admin: true,
        city: true,
        development: true,
        calls: true,
      });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  khaled: async ({ nawaina, empty: _ }, use) => {
    await clearStreets(nawaina);
    await openCity(nawaina, await openAccount(nawaina, 'owner', 'مالك المدينة'));
    await openCalls(nawaina);
    await use(await newCustomer(nawaina, 'خالد'));
  },
  ahmad: async ({ nawaina, khaled: _ }, use) => use(await newCaptain(nawaina, { name: 'أحمد العلي' })),
  ride: async ({ nawaina, khaled, ahmad }, use) =>
    use(await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad })),
});
test.use({ viewport: PC });

const SOON = { timeout: 15_000 };
const between = (page: Page) => page.getByRole('region', { name: 'لا يصل أحدهما إلى الآخر؟' });
const PASSED_ON = 'أحمد على الطريق ويصل بعد دقائق';

test('AC-11 a call that failed: the team sees who called whom and why it failed, and calls both', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
  ride,
}) => {
  await inside('support', `/rides/${ride.id}`, 'ريم المجرّبة');
  const part = between(page);
  await expect(part).toContainText(
    'اتصل بكل منهما من هاتف نوينا، وانقل الكلام بينهما. لا تعطِ رقم أحدهما للآخر.',
  );
  await expect(part).not.toContainText('آخر محاولة');
  good(await call(nawaina, khaled, ride.id));
  await expect(part).toContainText(/آخر محاولة\s*\d{1,2}:\d{2}، خالد اتصل بأحمد/, SOON);
  await expect(part).toContainText('لم نصل إلى هاتف أحمد', SOON);
  await expect(part).toContainText('آخر مكان لأحمد');
  // Ahmad calls back, and Khaled does not answer.
  const { id } = good(await call(nawaina, ahmad, ride.id)) as Call;
  good(await step(nawaina, khaled, id, 'rings'));
  good(await end(nawaina, ahmad, id));
  await expect(part).toContainText('أحمد اتصل بخالد', SOON);
  await expect(part).toContainText('لم يجب خالد');
  await fits(page);
});

test('AC-11 what was passed on is written down once, stays with the ride, and names who wrote it', async ({
  page,
  nawaina,
  inside,
  ahmad,
  ride,
}) => {
  await inside('support', `/rides/${ride.id}`, 'ريم المجرّبة');
  await button(page, 'اكتب ما نقلته').click();
  const sheet = dialog(page, 'ماذا نقلت بينهما؟');
  await expect(sheet).toContainText('يبقى مع الرحلة ليعرفه من يأتي بعدك.');
  for (const words of [PASSED_ON, 'خالد غيّر مكان الالتقاء', 'لم يجب أي منهما']) {
    await expect(sheet.getByText(words)).toBeVisible();
  }
  await sheet.getByText(PASSED_ON).click();
  await button(page, 'احفظ').dblclick();
  await expect(page.getByText('حُفظ مع الرحلة.')).toBeVisible();
  await expect(page.getByRole('main')).toContainText(PASSED_ON, SOON);
  await expect(page.getByRole('main')).toContainText('ريم المجرّبة');

  // Words of one's own, for whoever comes after.
  await button(page, 'اكتب ما نقلته').click();
  await sheet.getByRole('textbox').fill('ينتظر خالد عند الباب الثاني');
  await button(page, 'احفظ').click();
  await expect(page.getByRole('main')).toContainText('ينتظر خالد عند الباب الثاني', SOON);

  good(await act(nawaina, ahmad, ride.id, 'arrive'));
  await page.reload();
  await expect(page.getByRole('main').getByText(PASSED_ON)).toHaveCount(1);
  await expect(page.getByRole('main')).toContainText('ينتظر خالد عند الباب الثاني');
});

test('AC-11 it stays after the ride, when nobody has to be reached any more', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  await clearStreets(nawaina);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  await inside('support', `/rides/${id}`, 'ريم المجرّبة');
  await button(page, 'اكتب ما نقلته').click();
  await dialog(page, 'ماذا نقلت بينهما؟').getByText('لم يجب أي منهما').click();
  await button(page, 'احفظ').click();
  await expect(page.getByText('حُفظ مع الرحلة.')).toBeVisible();
  good(await act(nawaina, ahmad, id, 'finish', { place: THERE, received: price }));
  await page.reload();
  await expect(page.getByRole('main')).toContainText('لم يجب أي منهما');
  await expect(button(page, 'اكتب ما نقلته')).toHaveCount(0);
});

test('AC-11 the captain gives the ride back while somebody writes: the words are still there, and are kept', async ({
  page,
  nawaina,
  inside,
  ahmad,
  ride,
}) => {
  await inside('support', `/rides/${ride.id}`, 'ريم المجرّبة');
  await button(page, 'اكتب ما نقلته').click();
  const sheet = dialog(page, 'ماذا نقلت بينهما؟');
  await sheet.getByRole('textbox').fill('ينتظر خالد عند الباب الثاني');
  good(await act(nawaina, ahmad, ride.id, 'withdraw'));
  await expect(page.getByText('لا يصل أحدهما إلى الآخر؟')).toHaveCount(0, SOON);
  await expect(sheet.getByRole('textbox')).toHaveValue('ينتظر خالد عند الباب الثاني');
  await button(page, 'احفظ').click();
  await expect(page.getByRole('main')).toContainText('ينتظر خالد عند الباب الثاني', SOON);
});

test('AC-11 whoever may not see the rides writes nothing', async ({ nawaina, ride }) => {
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'مراجع مخترع');
  const answer = await panelSays(nawaina, reviewer, 'POST', `rides/${ride.id}/passed-on`, { words: 'كلام' });
  expect(answer.status).toBe(403);
  expect(await nawaina.query('select 1 from passed_on')).toHaveLength(0);
});

for (const size of [PC, PHONE]) {
  for (const night of [false, true]) {
    test(`AC-12 the part on the page of the ride, ${size.width} wide, by ${night ? 'night' : 'day'}`, async ({
      page,
      nawaina,
      inside,
      khaled,
      ride,
    }, info) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: night ? 'dark' : 'light' });
      good(await call(nawaina, khaled, ride.id));
      await inside('support', `/rides/${ride.id}`);
      await expect(between(page)).toContainText('لم نصل إلى هاتف أحمد', SOON);
      await between(page).scrollIntoViewIfNeeded();
      await fits(page);
      await page.screenshot({ path: info.outputPath('between.png'), fullPage: true });
      await button(page, 'اكتب ما نقلته').click();
      await expect(dialog(page, 'ماذا نقلت بينهما؟')).toBeVisible();
      await fits(page);
      await page.screenshot({ path: info.outputPath('passed-on.png') });
    });
  }
}
