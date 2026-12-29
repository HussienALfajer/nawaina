// S-012, AC-20 and AC-21: the page «الرحلات» and the page of one ride.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  openCity,
  orderNow,
  rideIn,
  rideOf,
  ring,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import { openAccount, send } from '@nawaina/test-environment/staff';
import type { Locator, Page } from '@playwright/test';
import { fits, test as inCity, mapIsReady } from './city.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const test = inCity.extend<{ khaled: Customer; ahmad: Captain }, { environment: TestEnvironment }>({
  // Phones sign in here too, with codes that only a server in development shows.
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  // The prices and borders again, because every test begins with an empty city.
  khaled: async ({ nawaina, empty: _ }, use) => {
    await clearStreets(nawaina);
    await openCity(nawaina, await openAccount(nawaina, 'owner', 'مالك المدينة'));
    await use(await newCustomer(nawaina));
  },
  ahmad: async ({ nawaina }, use) => use(await newCaptain(nawaina)),
});

/** Longer than the page needs to look again, on a slow computer. */
const BY_ITSELF = { timeout: 15_000 };
const row = (page: Page, text: string): Locator => page.getByRole('row').filter({ hasText: text });
const choice = (page: Page, name: RegExp) => page.getByRole('radio', { name });

test('AC-20 a ride appears and changes on the page without a reload', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  await page.setViewportSize(PC);
  await inside('owner', '/rides');
  await expect(title(page, 'الرحلات')).toBeVisible();
  await expect(page.getByText('لا رحلات بهذا الاختيار.')).toBeVisible();
  let reloads = 0;
  page.on('framenavigated', () => {
    reloads += 1;
  });

  await works(nawaina, ahmad, HERE);
  const { id } = await orderNow(nawaina, khaled);
  const ride = row(page, 'خالد الحسن');
  await expect(ride).toContainText('يبحث عن كابتن', BY_ITSELF);
  await expect(ride).toContainText('لا أحد');
  await expect(ride).toContainText(/N-\d+/);
  good(await accept(nawaina, ahmad, (await ring(nawaina, ahmad)).id));
  await expect(ride).toContainText('الكابتن في الطريق', BY_ITSELF);
  await expect(ride).toContainText('أحمد العلي');
  good(await act(nawaina, ahmad, id, 'arrive'));
  await expect(ride).toContainText('وصل الكابتن', BY_ITSELF);
  const { code, price } = good(await rideOf(nawaina, khaled, id));
  good(await act(nawaina, ahmad, id, 'start', { code }));
  await expect(ride).toContainText('في الرحلة', BY_ITSELF);
  good(await act(nawaina, ahmad, id, 'finish', { place: THERE, received: price }));
  await expect(ride).toContainText('اكتملت', BY_ITSELF);
  await expect(ride).toContainText(String(Number(price) / 100));
  expect(reloads).toBe(0);
  await fits(page);
});

test('AC-20 the page shows only what was chosen: by state and by time', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  await page.setViewportSize(PC);
  const [huda, sami, rana] = await Promise.all(
    ['هدى', 'سامي', 'رنا'].map((name) => newCustomer(nawaina, name)),
  );
  if (!huda || !sami || !rana) throw new Error('three more customers');
  const done = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  good(await act(nawaina, ahmad, done.id, 'finish', { place: THERE, received: done.price }));
  good(await cancel(nawaina, huda, (await orderNow(nawaina, huda)).id));
  // Yesterday, whatever the time is now. Without a captain it ended by itself.
  const old = await orderNow(nawaina, sami);
  good(await cancel(nawaina, sami, old.id));
  await letTimePass(nawaina, old.id, 24 * 60 * 60);
  await orderNow(nawaina, rana);

  await inside('owner', '/rides');
  const names = async () => {
    const texts = await page.getByRole('row').allTextContents();
    return ['خالد', 'هدى', 'سامي', 'رنا'].filter((name) => texts.some((text) => text.includes(name)));
  };
  await expect.poll(names).toEqual(['خالد', 'هدى', 'رنا']);
  await choice(page, /^جارية/).click();
  await expect.poll(names).toEqual(['رنا']);
  await choice(page, /^اكتملت/).click();
  await expect.poll(names).toEqual(['خالد']);
  await choice(page, /^أُلغيت/).click();
  await expect.poll(names).toEqual(['هدى']);
  await page.getByLabel('المدة').selectOption({ label: 'أمس' });
  await expect.poll(names).toEqual(['سامي']);
  await choice(page, /^بلا سيارة/).click();
  await expect(page.getByText('لا رحلات بهذا الاختيار.')).toBeVisible();
  await choice(page, /^الكل/).click();
  await expect.poll(names).toEqual(['سامي']);

  // A search that ends without a captain.
  await page.getByLabel('المدة').selectOption({ label: 'اليوم' });
  const [running] = await nawaina.query<{ id: string }>(`select id from rides where state = 'searching'`);
  await letTimePass(nawaina, running?.id ?? '', 95);
  await choice(page, /^بلا سيارة/).click();
  await expect.poll(names, BY_ITSELF).toEqual(['رنا']);
});

test('AC-20 one ride: its price and how it came about, every step with its time, and the map', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  await page.setViewportSize(PC);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  good(await act(nawaina, ahmad, id, 'finish', { place: THERE, received: price }));
  await inside('owner', '/rides');
  await row(page, 'خالد الحسن').getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/rides/${id}$`));
  await expect(page.getByText('اكتملت', { exact: true }).first()).toBeVisible();

  const how = page.getByRole('region', { name: 'السعر وكيف حُسب' });
  const [quote] = await nawaina.query<{ metres: number; seconds: number }>(
    'select metres_inside + metres_outside as metres, seconds from ride_quotes where id = (select quote_id from rides where id = $1)',
    [id],
  );
  if (!quote) throw new Error('no quote');
  await expect(how).toContainText('الفتح');
  await expect(how).toContainText(String(Math.round(quote.metres / 100) / 10));
  await expect(how).toContainText(`${Math.ceil(quote.seconds / 60)}`);
  await expect(how).toContainText('أقل أجرة');
  await expect(how).toContainText('السعر المقفل');
  await expect(how).toContainText(String(price / 100));

  const what = page.getByRole('region', { name: 'ماذا حدث' });
  const steps = what.getByRole('listitem');
  for (const step of ['طلبها', 'عُرضت على', 'قبلها', 'وصل', 'بدأت', 'انتهت']) {
    await expect(steps.filter({ hasText: step }).first()).toContainText(/\d{1,2}:\d{2}/);
  }
  await mapIsReady(page);
  await expect(page.getByText(ahmad.plate)).toBeVisible();
  await fits(page);
  // The page of one ride opens by its address too, and tells of a ride that does not exist.
  await page.reload();
  await expect(how).toBeVisible();
  await page.goto(`${nawaina.webUrl}/rides/${crypto.randomUUID()}`);
  await expect(page.getByText('لا توجد رحلة بهذا العنوان.')).toBeVisible();
});

test('AC-20 a phone number is hidden until somebody asks for it, and that is in the log', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  const { id } = await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad });
  const answers: string[] = [];
  page.on('response', async (answer) => {
    if (answer.url().includes('/admin/rides')) answers.push(await answer.text().catch(() => ''));
  });
  const support = await inside('support', `/rides/${id}`, 'ريم المجرّبة');
  const digits = khaled.number.replace(/\D/g, '');
  const shown = page.getByText(new RegExp(digits.slice(3).split('').join('\\s*')));
  await expect(page.getByText('خالد الحسن').first()).toBeVisible();
  await expect(shown).toHaveCount(0);
  await expect(page.getByText(new RegExp(`•\\s*${digits.slice(-3)}`)).first()).toBeVisible();
  // Hidden by the server, not only by the page.
  expect(answers.length).toBeGreaterThan(0);
  expect(answers.join()).not.toContain(digits);
  const lines = () =>
    nawaina.query<{ who: string; subject: string; text: string }>(
      `select staff_id as who, audit_log::text as text from audit_log where action like '%umber%'`,
    );
  expect(await lines()).toEqual([]);

  await page.getByRole('button', { name: /^أظهر رقم الزبون/ }).click();
  await expect(shown.first()).toBeVisible();
  await expect(page.getByText('أظهرنا الرقم، وكتبنا ذلك في السجل.')).toBeVisible();
  const [line, ...more] = await lines();
  expect(more).toEqual([]);
  const [person] = await nawaina.query<{ id: string }>('select id from staff where email = $1', [
    support.email,
  ]);
  expect(line?.who).toBe(person?.id);
  // Which ride, and never the number itself.
  expect(line?.text).toContain(id);
  expect(line?.text).not.toContain(digits.slice(3));

  await page.context().clearCookies();
  await inside('owner', '/log');
  const written = page.getByRole('row').filter({ hasText: 'ريم المجرّبة' }).filter({ hasText: 'رقم الزبون' });
  await expect(written).toHaveCount(1);
});

test('AC-20 support, phone agent and accountant see the rides, a reviewer of captains does not', async ({
  page,
  nawaina,
  inside,
  khaled,
}) => {
  await orderNow(nawaina, khaled);
  for (const role of ['support', 'phoneAgent', 'accountant'] as const) {
    await inside(role, '/');
    await expect(title(page, 'الرحلات')).toBeVisible();
    await expect(row(page, 'خالد الحسن')).toBeVisible();
    await page.context().clearCookies();
  }
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'مراجع الكباتن');
  const refused = await send(nawaina, 'GET', 'admin/rides', { cookie: reviewer.cookie });
  expect(refused.status).toBe(403);
  await inside('captainReviewer', '/rides');
  await expect(title(page, 'الكباتن')).toBeVisible();
  await expect(page.getByText('الرحلات', { exact: true })).toHaveCount(0);
  await expect(row(page, 'خالد الحسن')).toHaveCount(0);
});

test('AC-20 without internet the last rides stay, with a word about it, also on a phone', async ({
  page,
  nawaina,
  inside,
  khaled,
}) => {
  await page.setViewportSize(PHONE);
  await orderNow(nawaina, khaled);
  await inside('owner', '/rides');
  const ride = page.getByText('خالد الحسن').first();
  await expect(ride).toBeVisible();
  await fits(page);
  await page.context().setOffline(true);
  await expect(page.getByText(/بلا إنترنت/).first()).toBeVisible(BY_ITSELF);
  await expect(ride).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText(/بلا إنترنت/)).toHaveCount(0, BY_ITSELF);
});

test('AC-21 all new orders stopped in the panel: the order of a customer hears the reason', async ({
  page,
  nawaina,
  inside,
  khaled,
}) => {
  await inside('owner', '/settings');
  await button(page, 'أوقف الطلبات').click();
  const sheet = page.getByRole('dialog', { name: 'توقف الطلبات في كل المدينة؟' });
  await sheet.getByText('الطرق غير آمنة').click();
  await sheet.getByRole('button', { name: 'أوقفها الآن', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(orderNow(nawaina, khaled)).rejects.toThrow(/409.*orders_paused.*roads_unsafe/);
  await button(page, 'أعد الطلبات').click();
  await expect
    .poll(async () => (await orderNow(nawaina, khaled).catch(() => ({ state: '' }))).state)
    .toBe('searching');
});
