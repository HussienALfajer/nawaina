// S-024, AC-3, AC-5, AC-6 and AC-12: «المحادثات» in the panel, and the chat of a ride from an alarm.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  type Captain,
  type Customer,
  clearStreets,
  good,
  newCaptain,
  newCustomer,
  openCity,
  rideIn,
} from '@nawaina/test-environment/rides';
import { press, quiet } from '@nawaina/test-environment/safety';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { teamChatOf, wordsIn, write, writeToTeam } from '@nawaina/test-environment/writing';
import type { Page } from '@playwright/test';
import { fits, test as inCity } from './city.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const test = inCity.extend<
  { owner: Staff; layla: Customer; khaled: Customer; ahmad: Captain },
  { environment: TestEnvironment }
>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  owner: async ({ nawaina, empty: _ }, use) => {
    await clearStreets(nawaina);
    await quiet(nawaina);
    await nawaina.query('set session_replication_role = replica; truncate conversations cascade');
    const owner = await openAccount(nawaina, 'owner', 'مالك المدينة');
    await openCity(nawaina, owner);
    await use(owner);
  },
  layla: async ({ nawaina, owner: _ }, use) => use(await newCustomer(nawaina, 'ليلى')),
  khaled: async ({ nawaina, owner: _ }, use) => use(await newCustomer(nawaina, 'خالد')),
  ahmad: async ({ nawaina, owner: _ }, use) => use(await newCaptain(nawaina, { name: 'أحمد العلي' })),
});
test.use({ viewport: PC });

const SOON = { timeout: 15_000 };
const list = (page: Page) => page.getByRole('list', { name: 'المحادثات' });
const rows = (page: Page) => list(page).getByRole('listitem');
const talk = (page: Page) => page.getByRole('log');
const field = (page: Page) => page.getByRole('textbox', { name: 'اكتب رسالة' });
const answer = async (page: Page, words: string) => {
  await field(page).fill(words);
  await button(page, 'أرسل').click();
};

test('AC-5 whoever waits longest stands first, and the answer reaches the phone with a first name', async ({
  page,
  nawaina,
  inside,
  layla,
  khaled,
  ahmad,
}) => {
  good(await writeToTeam(nawaina, layla, 'نسيت حقيبتي'));
  good(await writeToTeam(nawaina, ahmad, 'لا تصلني طلبات'));
  await inside('support', '/conversations', 'ريم المجرّبة');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('ليلى الحسن');
  await expect(rows(page).nth(0)).toContainText('ينتظر الرد');
  await expect(rows(page).nth(1)).toContainText('أحمد العلي');
  await expect(rows(page).nth(1)).toContainText('كابتن');
  await expect(page.getByRole('navigation', { name: 'الصفحات' })).toContainText('2');
  // Comes by itself, below those who wait longer.
  good(await writeToTeam(nawaina, khaled, 'سؤال عن السعر'));
  await expect(rows(page).nth(2)).toContainText('خالد الحسن', SOON);

  await rows(page).nth(0).getByRole('button').click();
  await expect(title(page, 'ليلى الحسن')).toBeVisible();
  await expect(talk(page)).toContainText('نسيت حقيبتي');
  await answer(page, 'سنبحث عنها الآن.');
  await expect(talk(page)).toContainText('سنبحث عنها الآن.');
  await expect(field(page)).toHaveValue('');
  expect((await teamChatOf(nawaina, layla)).messages.at(-1)).toMatchObject({
    text: 'سنبحث عنها الآن.',
    from: 'ريم',
  });
  // Nobody waits there any more, so the others stand above. The open conversation stays open.
  await expect(rows(page).nth(0)).toContainText('أحمد العلي', SOON);
  await expect(rows(page).nth(2)).not.toContainText('ينتظر الرد');
  await expect(title(page, 'ليلى الحسن')).toBeVisible();

  await rows(page).nth(0).getByRole('button').click();
  await button(page, 'أهلًا أحمد، كيف نساعدك؟').click();
  await expect(talk(page)).toContainText('أهلًا أحمد، كيف نساعدك؟');
  expect(wordsIn(await teamChatOf(nawaina, ahmad))).toEqual(['لا تصلني طلبات', 'أهلًا أحمد، كيف نساعدك؟']);
});

test('AC-5 two who answer at once see the answer of each other', async ({
  page,
  browser,
  nawaina,
  inside,
  layla,
}) => {
  good(await writeToTeam(nawaina, layla, 'سؤال عن السعر'));
  await inside('support', '/conversations', 'ريم المجرّبة');
  await rows(page).first().getByRole('button').click();
  await expect(talk(page)).toContainText('سؤال عن السعر');
  const cookies = await page.context().cookies();
  const other = await browser.newContext({ viewport: PC, storageState: { cookies, origins: [] } });
  const second = await other.newPage();
  await second.goto(page.url());
  await expect(talk(second)).toContainText('سؤال عن السعر');
  await Promise.all([answer(page, 'الجواب الأول'), answer(second, 'الجواب الثاني')]);
  for (const one of [page, second]) {
    for (const words of ['الجواب الأول', 'الجواب الثاني']) {
      await expect(talk(one).getByText(words)).toHaveCount(1, SOON);
    }
  }
  await other.close();
});

test('AC-6 and AC-5 code and links are words, and what was typed survives a lost connection', async ({
  page,
  nawaina,
  inside,
  layla,
}) => {
  const words = `<img src=x onerror="document.title='hacked'"> https://example.com`;
  good(await writeToTeam(nawaina, layla, words));
  await inside('support', '/conversations', 'ريم المجرّبة');
  await rows(page).first().getByRole('button').click();
  await expect(talk(page).getByText(words)).toBeVisible();
  await expect(talk(page).locator('img, a')).toHaveCount(0);
  await expect(page).not.toHaveTitle('hacked');

  await field(page).fill('أهلًا ليلى');
  await page.context().setOffline(true);
  await expect(page.getByText(/بلا إنترنت/).first()).toBeVisible();
  await expect(button(page, 'أرسل')).toBeDisabled();
  await page.context().setOffline(false);
  await expect(field(page)).toHaveValue('أهلًا ليلى');
  await button(page, 'أرسل').click();
  await expect(talk(page)).toContainText('أهلًا ليلى');
  // 500 can be sent, and one more says why it cannot.
  await field(page).fill('ا'.repeat(501));
  await expect(button(page, 'أرسل')).toBeDisabled();
  await expect(page.getByText('الرسالة أطول من 500 حرف.')).toBeVisible();
  expect((await teamChatOf(nawaina, layla)).messages).toHaveLength(2);
});

test('AC-3 the chat of a ride opens only by a press on the page of an alarm, and stands in the log', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  const { id } = await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad });
  good(await write(nawaina, khaled, id, 'أنا عند المدخل الخلفي'));
  const alarm = good(await press(nawaina, khaled, { rideId: id }));
  await inside('owner', `/alarms/${alarm.id}`, 'سليم المجرّب');
  await expect(title(page, 'المحادثة بينهما')).toBeVisible();
  await expect(page.getByText('فتحك للمحادثة يُكتب في السجل.')).toBeVisible();
  await expect(page.getByText('أنا عند المدخل الخلفي')).toHaveCount(0);
  const lines = () => nawaina.query(`select 1 from audit_log where action = 'ride_chat_read'`);
  expect(await lines()).toHaveLength(0);
  await button(page, 'افتح المحادثة').click();
  await expect(page.getByText('أنا عند المدخل الخلفي')).toBeVisible();
  expect(await lines()).toHaveLength(1);
  await page.goto(new URL('/log', page.url()).href);
  await expect(page.getByRole('table')).toContainText('قرأ محادثة رحلة من نداء طوارئ');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`AC-12 ${scheme}: list and conversation fit a phone of 360 and a computer`, async ({
    page,
    nawaina,
    inside,
    layla,
    ahmad,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await inside('support', '/conversations', 'ريم المجرّبة');
    await expect(page.getByText('لم يكتب أحد بعد.')).toBeVisible();
    good(await writeToTeam(nawaina, layla, 'كلام طويل بلا نهاية '.repeat(20)));
    good(await writeToTeam(nawaina, ahmad, `https://example.com/${'a'.repeat(200)}`));
    await expect(rows(page)).toHaveCount(2, SOON);
    for (const size of [PC, PHONE]) {
      await page.setViewportSize(size);
      await page.goto(new URL('/conversations', page.url()).href);
      await expect(rows(page)).toHaveCount(2);
      await fits(page);
      for (const at of [0, 1]) {
        await rows(page).nth(at).getByRole('button').click();
        await expect(talk(page)).toBeVisible();
        await fits(page);
        await expect(field(page)).toBeInViewport();
        // One writes below what was said.
        const [said, writes] = await Promise.all([talk(page).boundingBox(), field(page).boundingBox()]);
        expect(writes?.y).toBeGreaterThanOrEqual((said?.y ?? 0) + (said?.height ?? 0));
        if (size === PHONE) await button(page, 'كل المحادثات').click();
      }
    }
  });
}
