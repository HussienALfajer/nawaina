// S-021: «العمولة والحدود», the free period, and the captains whose balance runs out, as the office sees them.

import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { good, office } from '@nawaina/test-environment/captains';
import { drive, priceIs, setTerms, type Terms } from '@nawaina/test-environment/commission';
import { topUp } from '@nawaina/test-environment/money';
import { ask } from '@nawaina/test-environment/phones';
import { type Captain, newCaptain, newCustomer, openCity } from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { test as base, chip, dialog, row } from './money.ts';
import { button, expect, PC, PHONE } from './panel.ts';

type Announced = { from: string; isFree: boolean; terms: Terms };
type Statement = {
  terms: Terms;
  announced: Announced[];
  standing: { state: string; freeUntil: string | null };
};

const test = base.extend<
  {
    /** Forgets every announcement of the tests before, and starts with these terms. */
    begins: (terms?: Partial<Terms> & { isFree?: boolean }) => Promise<void>;
    /** What a captain reads in «رصيدي». */
    reads: (captain: Captain) => Promise<Statement>;
    /** One whole ride for this price. */
    rides: (captain: Captain, price: number) => Promise<void>;
  },
  { environment: TestEnvironment }
>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await openCity(environment, await openAccount(environment, 'owner', 'مالك المدينة'));
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  begins: async ({ nawaina }, use) =>
    use(async (terms) => {
      await nawaina.query(`begin; set local session_replication_role = replica;
        delete from commission_terms where starts_at > '-infinity'
          and not exists (select from ride_quotes where terms_id = commission_terms.id); commit;`);
      await setTerms(nawaina, terms);
    }),
  reads: async ({ nawaina }, use) =>
    use(
      async ({ token }) =>
        good(await ask(nawaina, 'GET', 'captain/balance', { token })) as unknown as Statement,
    ),
  rides: async ({ nawaina, boss }, use) =>
    use(async (captain, price) => {
      await priceIs(nawaina, boss, price);
      await drive(nawaina, { captain, customer: await newCustomer(nawaina) });
    }),
});

const main = (page: Page) => page.getByRole('main');
const field = (page: Page, name: string) => main(page).getByLabel(new RegExp(`^${name}`));
const go = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);
const RATE = 'العمولة من كل رحلة';
const DAY = 'أعلى خصم لليوم';
const MARGIN = 'ينزل رصيده تحت الصفر حتى';
const REVIEW = 'راجع ثم اعتمد';
const AGREE = 'تعتمد هذا التغيير؟';
const press = (page: Page, sheet: string, name: string) =>
  dialog(page, sheet).getByRole('button', { name, exact: true }).click();
/** The sheet has risen. A press that does not wait for it looks for its button below the window. */
const stands = (page: Page, sheet: string) =>
  dialog(page, sheet).evaluate((it) => Promise.all(it.getAnimations().map(({ finished }) => finished)));

test.beforeEach(({ page }) => page.setViewportSize(PC));

test('AC-7 terms that cost more are announced for a week later, captains read them, and they can be taken back', async ({
  page,
  nawaina,
  inside,
  begins,
  reads,
}) => {
  await begins();
  const captain = await newCaptain(nawaina);
  await inside('owner', '/money?show=settings');
  await expect(field(page, RATE)).toHaveValue('10');
  await expect(field(page, 'أعلى خصم للرحلة')).toHaveValue('100');
  await expect(field(page, DAY)).toHaveValue('200');
  await expect(field(page, 'أعلى خصم للشهر')).toHaveValue('3,750');
  await expect(field(page, MARGIN)).toHaveValue('200');
  await expect(main(page)).toContainText(/رحلة 150\sل\.س، يبقى للكابتن\s*135/);
  await expect(main(page)).toContainText(/12 رحلة بـ 150\sل\.س، يدفع في اليوم\s*180/);
  await expect(button(page, REVIEW)).toHaveCount(0);

  await field(page, RATE).fill('12.5');
  await field(page, DAY).fill('250');
  await expect(main(page)).toContainText(/يبقى للكابتن\s*131\.25/);
  await expect(main(page)).toContainText(/يدفع في اليوم\s*225/);
  await expect(main(page)).toContainText('قد يترك الكباتن التطبيق');
  await button(page, REVIEW).click();
  const review = dialog(page, AGREE);
  await expect(review).toContainText('12.5% بدل 10%');
  await expect(review).toContainText(/250\sل\.س بدل 200\sل\.س/);
  await expect(review).toContainText('ما يخص الكباتن نعلنه لهم الآن، ويبدأ');
  await expect(review).not.toContainText('ما يخص الوكلاء');
  await press(page, AGREE, 'اعتمده وأعلنه');
  await expect(page.getByText('أُعلن لكل الكباتن.')).toBeVisible();
  await expect(main(page)).toContainText(/أُعلن التغيير، ويبدأ .+: .*12\.5% بدل 10%/);
  await expect(main(page)).toContainText('يراه كل الكباتن في صفحة رصيدهم.');
  await expect(main(page)).toContainText(/اليوم 10%، ويبدأ هذا/);
  await expect(button(page, REVIEW)).toHaveCount(0);

  const told = await reads(captain);
  expect(told.terms.rate).toBe(1_000);
  expect(told.announced.map(({ terms }) => [terms.rate, terms.capDay])).toEqual([[1_250, 250_00]]);
  const days = (Date.parse(told.announced[0]?.from ?? '') - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThanOrEqual(7);
  expect(days).toBeLessThan(8.1);

  await button(page, 'اسحب الإعلان').click();
  await expect(dialog(page, 'تسحب هذا الإعلان؟')).toContainText(
    'يبقى كل شيء كما هو اليوم، ويختفي الخبر من صفحات الكباتن.',
  );
  await press(page, 'تسحب هذا الإعلان؟', 'اسحبه');
  await expect(page.getByText('سُحب الإعلان. لم يتغير شيء.')).toBeVisible();
  await expect(main(page)).not.toContainText('أُعلن التغيير');
  await expect(field(page, RATE)).toHaveValue('10');
  expect((await reads(captain)).announced).toEqual([]);
});

test('AC-7 terms that cost less begin at once, and a smaller margin counts as costing more', async ({
  page,
  nawaina,
  inside,
  begins,
  reads,
}) => {
  await begins();
  const captain = await newCaptain(nawaina);
  await inside('owner', '/money?show=settings');
  await field(page, RATE).fill('8');
  await button(page, REVIEW).click();
  await expect(dialog(page, AGREE)).toContainText('ما يخص الكباتن لا يأخذ منهم أكثر، فيبدأ الآن.');
  await press(page, AGREE, 'اعتمده');
  await expect(page.getByText('بدأ الآن.', { exact: true })).toBeVisible();
  await expect(main(page)).not.toContainText('أُعلن التغيير');
  const told = await reads(captain);
  expect([told.terms.rate, told.announced]).toEqual([800, []]);

  await field(page, MARGIN).fill('100');
  await button(page, REVIEW).click();
  await expect(dialog(page, AGREE)).toContainText('نعلنه لهم الآن');
  await press(page, AGREE, 'اعتمده وأعلنه');
  await expect(main(page)).toContainText('أُعلن التغيير');
  expect((await reads(captain)).terms.margin).toBe(200_00);
});

test('AC-7 what an agent keeps and what a captain pays are agreed to together', async ({
  page,
  nawaina,
  inside,
  begins,
  boss,
}) => {
  await begins();
  await inside('owner', '/money?show=settings');
  await field(page, RATE).fill('9');
  await field(page, 'حصة الوكيل من كل شحن').fill('2.5');
  await button(page, REVIEW).click();
  await expect(dialog(page, AGREE)).toContainText('فيبدأ الآن. ما يخص الوكلاء يبدأ من الشحن التالي.');
  await press(page, AGREE, 'اعتمده');
  await expect(page.getByText('بدأ الآن.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(field(page, RATE)).toHaveValue('9');
  await expect(field(page, 'حصة الوكيل من كل شحن')).toHaveValue('2.5');
  good(await office(nawaina, boss, 'POST', 'agent-settings', { share: 20 }));
});

test('AC-7 a number out of range is said beside its field, and what somebody else changed is not written over', async ({
  page,
  nawaina,
  inside,
  begins,
}) => {
  await begins();
  await inside('owner', '/money?show=settings');
  await field(page, RATE).fill('31');
  await button(page, REVIEW).click();
  await expect(main(page)).toContainText('من 0 إلى 30');
  await expect(dialog(page, AGREE)).toHaveCount(0);
  // Part of a number is none.
  await field(page, RATE).fill('.');
  await button(page, REVIEW).click();
  await expect(main(page)).toContainText('من 0 إلى 30');
  await expect(dialog(page, AGREE)).toHaveCount(0);
  await field(page, RATE).fill('9');
  await button(page, REVIEW).click();
  await setTerms(nawaina, { capRide: 90_00 });
  await press(page, AGREE, 'اعتمده');
  await expect(dialog(page, AGREE)).toContainText('غيّر شخص آخر العمولة');
  const [terms] = await nawaina.query<{ rate: number }>('select rate from terms_at()');
  expect(terms?.rate).toBe(1_000);
  await page.keyboard.press('Escape');
  await expect(field(page, 'أعلى خصم للرحلة')).toHaveValue('90');
  // What was typed is still there, to be agreed to again.
  await expect(field(page, RATE)).toHaveValue('9');
  await button(page, REVIEW).click();
  await press(page, AGREE, 'اعتمده');
  await expect(page.getByText('بدأ الآن.', { exact: true })).toBeVisible();
});

test('AC-7 near the end of the free period cheaper terms are not taken back, and the reason is said', async ({
  page,
  nawaina,
  inside,
  begins,
}) => {
  await begins({ isFree: true });
  // Announced nine days ago, and free for three more days.
  await nawaina.query(`begin; set local session_replication_role = replica;
    insert into commission_terms (rate, cap_ride, cap_day, cap_month, margin, is_waived, starts_at, made_at, reason)
      select 1000, 8000, 20000, 375000, 20000, waived, clock_timestamp() + days * interval '1 day',
        clock_timestamp() - interval '9 days', 'a test' from (values (true, 2), (false, 3)) as line (waived, days);
    commit;`);
  await inside('owner', '/money?show=settings');
  await button(page, 'اسحب الإعلان').click();
  await press(page, 'تسحب هذا الإعلان؟', 'اسحبه');
  const question = dialog(page, 'تسحب هذا الإعلان؟');
  await expect(question).toContainText('تنتهي الفترة المجانية بعد أقل من 7 أيام');
  await expect(question).not.toContainText('غيّر شخص آخر');
  await page.keyboard.press('Escape');
  await expect(main(page)).toContainText('أُعلن التغيير');
});

test('AC-6 AC-7 only the owner is reminded to set the end of the free period, and it only moves away', async ({
  page,
  nawaina,
  inside,
  begins,
  reads,
}) => {
  // Two people sign in, and a code of the authenticator counts once.
  test.slow();
  await begins({ isFree: true });
  const captain = await newCaptain(nawaina, { name: 'سامر العلي' });
  const REMINDER = 'حدّد نهاية الفترة المجانية قبل أول كابتن حقيقي. يرى كل كابتن الموعد من أول يوم.';
  await inside('accountant', '/money');
  await expect(row(page, 'سامر العلي').first()).toContainText('مجاني');
  await expect(main(page)).toContainText(/كانت ستكون \d/);
  await expect(main(page)).not.toContainText(REMINDER);

  await page.context().clearCookies();
  await inside('owner', '/money');
  await expect(main(page)).toContainText(REMINDER);
  await button(page, 'حدّد النهاية').click();
  const question = dialog(page, 'متى تنتهي الفترة المجانية؟');
  await expect(question).toContainText('يصل الموعد إلى كل الكباتن. تستطيع تمديده بعدها، ولا تستطيع تقصيره.');
  await expect(question.getByRole('button', { name: 'اعتمده وأعلنه', exact: true })).toHaveCount(0);
  const choices = question.getByRole('radio');
  await stands(page, 'متى تنتهي الفترة المجانية؟');
  await choices.nth(1).check({ force: true });
  await expect(choices.nth(1)).toBeChecked();
  await press(page, 'متى تنتهي الفترة المجانية؟', 'اعتمده وأعلنه');
  await expect(page.getByText(/^مجانية حتى .+\. وصل الخبر إلى الكباتن\.$/)).toBeVisible();
  await expect(main(page)).not.toContainText(REMINDER);
  const first = Date.parse((await reads(captain)).standing.freeUntil ?? '');
  expect(first).toBeGreaterThan(Date.now() + 7 * 86_400_000);

  await chip(page, 'العمولة والحدود').check();
  await expect(main(page)).toContainText(
    'يرى كل كابتن هذا التاريخ والعمولة التي بعده. تستطيع تمديدها، ولا تستطيع تقصيرها.',
  );
  await button(page, 'مدّدها').click();
  await stands(page, 'إلى متى تمدّدها؟');
  await dialog(page, 'إلى متى تمدّدها؟').getByRole('radio').first().check({ force: true });
  await press(page, 'إلى متى تمدّدها؟', 'مدّدها');
  // The word about the first one may still stand above it.
  await expect(page.getByText(/وصل الخبر إلى الكباتن/).last()).toBeVisible();
  // The soonest that is offered is later than what was announced.
  await expect
    .poll(async () => Date.parse((await reads(captain)).standing.freeUntil ?? ''))
    .toBeGreaterThan(first);

  await go(page, `/captains/${captain.id}?show=balance`);
  await expect(main(page)).toContainText(/العمولة\s*مجانية حتى/);
});

test('AC-13 whoever is paused stands first, then below zero and low, each with a filter', async ({
  page,
  nawaina,
  inside,
  begins,
  rides,
  shop,
}) => {
  test.slow();
  await begins();
  const agent = await shop({ shop: 'مكتبة الترتيب' });
  const called = (name: string) => newCaptain(nawaina, { name });
  const [enough, low, below, paused] = [
    await called('غسان الكافي'),
    await called('رامي القليل'),
    await called('هاني السالب'),
    await called('فراس المتوقف'),
  ];
  await topUp(nawaina, agent, enough, 500_00);
  await rides(enough, 150_00);
  await topUp(nawaina, agent, low, 30_00);
  await rides(low, 150_00);
  await rides(below, 150_00);
  await begins({ capRide: 1_000_00, capDay: 1_000_00 });
  await rides(paused, 2_000_00);
  await begins();
  await inside('accountant', '/money');
  const names = main(page).getByRole('row').locator('.person b');
  await expect(row(page, 'فراس المتوقف')).toContainText('توقفت الطلبات');
  await expect(row(page, 'فراس المتوقف')).toContainText(/−200/);
  await expect(row(page, 'هاني السالب')).toContainText('تحت الصفر');
  await expect(row(page, 'رامي القليل')).toContainText('قليل');
  await expect(row(page, 'غسان الكافي')).toContainText('يكفي');
  await expect(row(page, 'غسان الكافي')).toContainText('15');
  const all = await names.allTextContents();
  const places = ['فراس المتوقف', 'هاني السالب', 'رامي القليل', 'غسان الكافي'].map((one) => all.indexOf(one));
  expect(places).toEqual([...places].sort((one, other) => one - other));
  expect(places[0]).toBe(0);
  // Captains of the other tests may be in the list too.
  for (const [state, name] of [
    ['توقفت الطلبات', 'فراس المتوقف'],
    ['تحت الصفر', 'هاني السالب'],
    ['قليل', 'رامي القليل'],
  ] as const) {
    const filter = chip(page, new RegExp(`^${state} \\d+$`));
    await filter.check();
    await expect(names.filter({ hasNotText: name }).filter({ hasText: /فراس|هاني|رامي|غسان/ })).toHaveCount(
      0,
    );
    await expect(names.filter({ hasText: name })).toHaveCount(1);
    const shown = await names.count();
    await expect(main(page).getByRole('row').filter({ hasText: state })).toHaveCount(shown);
    await expect(filter).toHaveAccessibleName(`${state} ${shown}`);
  }
});

test('AC-13 the page of a captain says how near the caps are, and every commission can be worked out again', async ({
  page,
  nawaina,
  inside,
  begins,
  rides,
}) => {
  await begins();
  const captain = await newCaptain(nawaina, { name: 'منير الحساب' });
  await rides(captain, 1_200_00);
  await inside('accountant', `/captains/${captain.id}?show=balance`);
  await expect(main(page)).toContainText(/عمولة اليوم\s*100 من 200\sل\.س/);
  await expect(main(page)).toContainText(/عمولة هذا الشهر\s*100 من 3,750\sل\.س/);
  await expect(main(page)).toContainText(/تتوقف الطلبات عند\s*−200/);
  await main(page)
    .getByRole('button', { name: /عمولة 10% من 1,200/ })
    .click();
  const line = page.getByRole('dialog');
  await expect(line).toContainText(/سعر الرحلة\s*1,200/);
  await expect(line).toContainText(/عمولتنا 10%\s*120/);
  await expect(line).toContainText(/أعلى خصم للرحلة\s*100/);
  await expect(line).toContainText(/خُصم من رصيده\s*−100/);
  await expect(line).toContainText(/رصيده بعدها\s*−100/);
});

test('AC-14 the terms by day and night, wide and narrow, loading, with an error and offline', async ({
  page,
  inside,
  begins,
}) => {
  test.slow();
  for (const isFree of [false, true]) {
    await begins({ isFree });
    await page.setViewportSize(PC);
    await page.context().clearCookies();
    await inside('owner', '/money?show=settings');
    // With everything that takes room: an announcement of all five, and numbers that are not saved yet.
    for (const [name, value] of [
      [RATE, '12.75'],
      ['أعلى خصم للرحلة', '1,250'],
      [DAY, '2,500'],
      ['أعلى خصم للشهر', '37,500'],
      [MARGIN, '100'],
    ] as const) {
      await field(page, name).fill(value);
    }
    await button(page, REVIEW).click();
    await page.setViewportSize(PHONE);
    await expect(dialog(page, AGREE)).toBeVisible();
    await fits(page);
    await press(page, AGREE, 'اعتمده وأعلنه');
    await expect(main(page)).toContainText('أُعلن التغيير');
    await field(page, RATE).fill('29.99');

    let answer = () => {};
    const answered = new Promise<void>((done) => {
      answer = done;
    });
    const request = '**/v1/admin/commission-terms';
    await page.route(request, async (route) => {
      await answered;
      await route.fulfill({ status: 500, body: '' });
    });
    await page.reload();
    await expect(page.getByText('جارٍ التحميل…').first()).toBeAttached();
    await fits(page);
    answer();
    await expect(button(page, 'أعد المحاولة').first()).toBeVisible();
    await fits(page);
    await page.unroute(request);
    await button(page, 'أعد المحاولة').first().click();
    await expect(field(page, RATE)).toHaveValue('12.75');
    for (const size of [PC, PHONE]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme });
        await expect(main(page)).toContainText('الفترة المجانية');
        await fits(page);
      }
    }
    await field(page, RATE).fill('9');
    await page.context().setOffline(true);
    await expect(page.getByText(/بلا إنترنت\. ترى آخر ما وصل/)).toBeVisible();
    await expect(field(page, RATE)).toHaveValue('9');
    await fits(page);
    await page.context().setOffline(false);
    await expect(page.getByText(/بلا إنترنت/)).toHaveCount(0);
    await expect(field(page, RATE)).toHaveValue('9');
  }
});

test('a sheet begins below the window and never stands in its place before it has risen', async ({
  page,
  inside,
  begins,
}) => {
  await begins();
  await inside('owner', '/money?show=settings');
  await field(page, RATE).fill('11');
  const places = await page.evaluate(async (name) => {
    [...document.querySelectorAll('button')].find((one) => one.textContent === name)?.click();
    const seen: number[] = [];
    while (seen.length < 12) {
      await new Promise(requestAnimationFrame);
      const sheet = document.querySelector('dialog[open]');
      if (sheet) seen.push(sheet.getBoundingClientRect().y);
    }
    return seen;
  }, REVIEW);
  // From frame to frame it only rises.
  expect(places).toEqual([...places].sort((one, other) => other - one));
  expect(places[0]).toBeGreaterThan(places.at(-1) as number);
});

test('AC-7 an answer that takes five seconds is waited for, and one press sends once', async ({
  page,
  inside,
  begins,
}) => {
  await begins();
  await inside('owner', '/money?show=settings');
  await field(page, RATE).fill('11');
  await button(page, REVIEW).click();
  let sent = 0;
  await page.route('**/v1/admin/commission-terms', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    sent += 1;
    await new Promise((done) => setTimeout(done, 5_000));
    await route.continue();
  });
  await stands(page, AGREE);
  const go = dialog(page, AGREE).getByRole('button', { name: /اعتمده وأعلنه/ });
  await go.click();
  await go.click({ force: true });
  await expect(page.getByText('أُعلن لكل الكباتن.')).toHaveCount(0);
  await expect(page.getByText('أُعلن لكل الكباتن.')).toBeVisible({ timeout: 10_000 });
  expect(sent).toBe(1);
});

test('the log says who announced terms, took them back and set the end of the free period', async ({
  page,
  nawaina,
  inside,
  begins,
}) => {
  await begins({ isFree: true });
  const owner = await inside('owner', '/log', 'سليم المجرّب');
  const terms = async () =>
    good(await office(nawaina, owner, 'GET', 'commission-terms')) as unknown as {
      seen: number;
      earliestLastDay: string;
    };
  const numbers = { capRide: 100_00, capDay: 200_00, capMonth: 3_750_00, margin: 200_00 };
  const send = async (path: string, body: object) =>
    good(
      await office(nawaina, owner, 'POST', `commission-terms${path}`, {
        ...body,
        seen: (await terms()).seen,
      }),
    );
  await send('', { ...numbers, rate: 1_100 });
  await send('/take-back', {});
  await send('/free-until', { day: (await terms()).earliestLastDay });
  await page.reload();
  await button(page, 'المال').last().click();
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.nth(0)).toContainText(/حدّد نهاية الفترة المجانية أو مدّدها.*آخر يوم مجاني: \d+ /);
  await expect(rows.nth(1)).toContainText(/سحب إعلان العمولة والحدود.*10% بدل 11%/);
  await expect(rows.nth(2)).toContainText(/غيّر العمولة والحدود.*11% بدل 10%.*تبدأ/);
  await page.setViewportSize(PHONE);
  const what = rows.nth(2).getByRole('cell').last();
  expect(await what.evaluate((cell) => cell.scrollWidth - cell.clientWidth)).toBeLessThanOrEqual(0);
});
