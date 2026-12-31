// S-027: «الإشارات», «الزبائن» and «ضاع هاتفه» in the panel. What makes a signal is tested on the server.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { fadi, openApplication } from '@nawaina/test-environment/captains';
import { drive, setTerms } from '@nawaina/test-environment/commission';
import { casesOf, complained } from '@nawaina/test-environment/complaints';
import { deleteAccount } from '@nawaina/test-environment/leaving';
import { ask } from '@nawaina/test-environment/phones';
import {
  type Captain,
  type Customer,
  good,
  newCaptain,
  newCustomer,
  openCity,
  rideIn,
} from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { test as base, dialog as named, row } from './money.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const test = base.extend<object, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await openCity(environment, await openAccount(environment, 'owner', 'مالك المدينة'));
      await setTerms(environment);
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
});
test.beforeEach(async ({ page, nawaina }) => {
  await page.setViewportSize(PC);
  await nawaina.query('set session_replication_role = replica; truncate signals, warnings cascade');
});

const main = (page: Page) => page.getByRole('main');
const dialog = (page: Page) => named(page, /./);
const menu = (page: Page) => page.getByRole('navigation', { name: 'الصفحات' }).first();
/** As the database writes one when it looks. */
async function signal(
  nawaina: TestEnvironment,
  pattern: string,
  whom: { captain: Captain } | { customer: Customer },
  evidence: object[],
): Promise<string> {
  const isCaptain = 'captain' in whom;
  const [made] = await nawaina.query<{ id: string }>(
    `insert into signals (pattern, ${isCaptain ? 'captain_id' : 'customer_id'}, evidence, newest_at)
     values ($1, $2, $3, clock_timestamp()) returning id`,
    [pattern, isCaptain ? whom.captain.id : whom.customer.id, JSON.stringify(evidence)],
  );
  return (made as { id: string }).id;
}
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

test('AC-4 from the list to the words that somebody writes, and the number in the menu follows', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'نادر الجاسم' });
  const customer = await newCustomer(nawaina, 'خالد');
  const { id: rideId } = await rideIn(nawaina, 'accepted', { captain, customer });
  const lines = [60, 40, 2].map((hours) => ({ at: ago(hours), rideId, metres: 2_340 }));
  await signal(nawaina, 'drives', { captain }, lines);
  await signal(nawaina, 'average', { customer }, [{ at: null, average: 3.4, counted: 27 }]);
  await inside('support', '/signals', 'ريم المجرّبة');
  await expect(main(page)).toContainText('الإشارة ليست تهمة. لا يتوقف أحد ولا يتغير ترتيبه حتى تقرر أنت.');
  await expect(menu(page)).toContainText('الإشارات2');
  await expect(row(page, 'تقييم منخفض')).toContainText('زبون');
  await row(page, 'رحلات أُلغيت عند الباب').getByRole('link').click();
  await expect(title(page, 'إشارة')).toBeVisible();
  await expect(main(page)).toContainText('أُلغيت عند الباب، ثم سارت السيارة 2.3 كم نحو الوجهة');
  await expect(main(page)).toContainText('ربما يأخذ الزبون خارج التطبيق.');
  // AC-3: a captain stays with the owner and the reviewer.
  await expect(main(page)).toContainText('إيقاف كابتن عند المالك أو مراجع الكباتن.');
  await expect(button(page, 'أوقفه')).toHaveCount(0);

  await button(page, 'اسأله في المحادثة').click();
  await expect(main(page)).toContainText('ويرى زملاؤك أنك سألته.');
  await expect(main(page)).toContainText('سأله ريم المجرّبة. ننتظر جوابه.');
  await expect(button(page, 'افتح المحادثة معه')).toBeVisible();
  await expect(menu(page)).toContainText('الإشارات1');

  await button(page, 'أرسل تنبيهًا إلى الكابتن').click();
  const words = 'الرحلة خارج التطبيق تلغي حمايتك وحماية الزبون';
  await dialog(page).getByText(words).click();
  await button(page, 'أرسل التنبيه').dblclick();
  await expect(main(page)).toContainText('وصل التنبيه.');
  await expect(main(page)).toContainText('أرسلنا تنبيهًا');
  await expect(main(page)).toContainText(words);
  expect((await casesOf(nawaina, captain, 'captain')).warning).toMatchObject({ words, ride: null });
  await button(page, 'افتح المحادثة معه').click();
  await expect(title(page, 'المحادثات')).toBeVisible();
  await expect(main(page)).toContainText('نادر الجاسم');
});

test('AC-4 «nothing in it» needs a reason, and leaves the open ones with it', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'نادر الجاسم' });
  const id = await signal(nawaina, 'place', { captain }, [
    { at: ago(1), kmh: 812, isFaked: false },
    { at: ago(0.5), kmh: null, isFaked: true },
  ]);
  await inside('captainReviewer', `/signals/${id}`, 'هبة المجرّبة');
  await expect(main(page)).toContainText('انتقل المكان بسرعة 812 كم في الساعة');
  await expect(main(page)).toContainText('يقول نظام هاتفه إن برنامجًا يحدد المكان');
  // The reviewer has no conversations.
  await expect(button(page, 'اسأله في المحادثة')).toHaveCount(0);
  await expect(button(page, 'أوقفه')).toBeVisible();
  await button(page, 'لا شيء فيها').click();
  await expect(dialog(page)).toContainText('لا يعرف صاحبها بها.');
  // Until then the button says what is missing.
  await expect(button(page, 'أغلقها')).toHaveCount(0);
  await dialog(page).getByText('عنده سبب مقنع').click();
  await button(page, 'أغلقها').click();
  await expect(main(page)).toContainText('أُغلقت الإشارة.');
  await expect(main(page)).toContainText('كتبه هبة المجرّبة.');
  await expect(button(page, 'أوقفه')).toHaveCount(0);
  await page.getByRole('button', { name: 'رجوع' }).click();
  await expect(row(page, 'مكان لا يتحرك كسيارة')).toContainText('لا شيء فيها');
});

test('AC-4 AC-5 of several accounts each is suspended by itself, and reads why', async ({
  page,
  nawaina,
  inside,
}) => {
  const [first, second] = [await newCustomer(nawaina, 'نادر'), await newCustomer(nawaina, 'سامي')];
  const evidence = [first, second].map(({ id }, at) => ({
    at: ago(30 - at),
    personId: id,
    side: 'customer',
  }));
  const id = await signal(nawaina, 'phone', { customer: second }, evidence);
  await inside('support', `/signals/${id}`, 'ريم المجرّبة');
  await expect(main(page)).toContainText('دخل أولًا');
  await main(page)
    .getByRole('listitem')
    .filter({ hasText: 'سامي' })
    .getByRole('button', { name: 'أوقفه' })
    .click();
  await expect(dialog(page)).toContainText('يقرأ السبب كما تكتبه. رحلته الجارية تكتمل.');
  await dialog(page).getByText('حساب مكرر').click();
  await button(page, 'أوقف الحساب').click();
  await expect(main(page)).toContainText('أُوقف الحساب، ووصله السبب.');
  await expect(main(page)).toContainText('أوقفناه');
  const { body } = await ask(nawaina, 'GET', 'rides/current', { token: second.token });
  expect(body).toMatchObject({ suspension: { reason: 'حساب مكرر' } });
  expect((await ask(nawaina, 'GET', 'rides/current', { token: first.token })).body).not.toHaveProperty(
    'suspension',
  );
});

test('AC-6 AC-7 a customer is found, suspended, brought back, and their lost phone is out', async ({
  page,
  nawaina,
  inside,
}) => {
  const customer = await newCustomer(nawaina, 'وليد');
  await inside('support', '/customers', 'ريم المجرّبة');
  // Before anybody looks for a name only those who are suspended stand here, and others may be.
  await expect(main(page)).toContainText(/لا زبون موقوف|زبائن أوقفناهم/);
  await expect(row(page, 'وليد')).toHaveCount(0);
  await page.getByLabel('ابحث عن زبون').fill('ولي');
  await row(page, 'وليد').getByRole('link').click();
  await expect(title(page, 'ملف زبون')).toBeVisible();
  await expect(main(page)).toContainText('رحلاته 0');
  await button(page, 'أوقفه').click();
  await dialog(page).getByText('لم تدفع أجرة أكثر من رحلة').click();
  await button(page, 'أوقف الحساب').dblclick();
  await expect(main(page)).toContainText('موقوف منذ اليوم');
  await expect(main(page)).toContainText('ما قرأه الزبون لم تدفع أجرة أكثر من رحلة');
  await page.getByRole('button', { name: 'رجوع' }).click();
  await page.getByLabel('ابحث عن زبون').fill('');
  await expect(row(page, 'وليد')).toContainText('موقوف');
  await row(page, 'وليد').getByRole('link').click();
  await button(page, 'أعد الحساب').click();
  await dialog(page).getByText('دفع ما عليه').click();
  await dialog(page).getByRole('button', { name: 'أعد الحساب' }).click();
  await expect(main(page)).toContainText('عاد الحساب، ووصله الخبر.');
  await expect(main(page)).toContainText('يعمل');

  await button(page, 'ضاع هاتفه').click();
  await button(page, 'أخرج ذلك الهاتف').click();
  await expect(main(page)).toContainText('خرج الهاتف القديم من الحساب.');
  expect(await ask(nawaina, 'GET', 'rides/current', { token: customer.token })).toMatchObject({
    status: 401,
  });
});

test('AC-8 whoever deleted the account has no name, no number and no button any more', async ({
  page,
  nawaina,
  inside,
}) => {
  const customer = await newCustomer(nawaina, 'سليم');
  const captain = await newCaptain(nawaina, { name: 'زياد المسافر' });
  good(await deleteAccount(nawaina, customer));
  good(await deleteAccount(nawaina, captain));

  await inside('owner', `/customers/${customer.id}`, 'المالك');
  await expect(main(page)).toContainText('زبون سابق');
  await expect(main(page)).toContainText('حُذف الحساب');
  await expect(main(page)).not.toContainText('سليم');
  await expect(button(page, 'أوقفه')).toHaveCount(0);
  await expect(button(page, 'ضاع هاتفه')).toHaveCount(0);

  // Nobody is left to be asked or suspended, and the signal can still be closed.
  const about = await signal(nawaina, 'average', { customer }, [{ at: null, average: 3.4, counted: 27 }]);
  await inside('support', `/signals/${about}`, 'ريم المجرّبة');
  await expect(main(page)).toContainText('حذف صاحبها حسابه، فلا يمكن سؤاله ولا إيقافه.');
  await expect(button(page, 'اسأله في المحادثة')).toHaveCount(0);
  await expect(button(page, 'أوقفه')).toHaveCount(0);
  await expect(button(page, 'لا شيء فيها')).toBeVisible();

  await inside('accountant', `/captains/${captain.id}?show=balance`, 'سهى المجرّبة');
  await expect(main(page)).toContainText('كابتن سابق');
  await expect(button(page, 'أضف أو اخصم')).toHaveCount(0);

  await inside('captainReviewer', `/captains/${captain.id}`, 'جمال');
  await expect(main(page)).toContainText('كابتن سابق');
  await expect(main(page)).toContainText('حُذف الحساب');
  await expect(main(page)).not.toContainText('زياد');
  await expect(button(page, 'أوقفه')).toHaveCount(0);
  await expect(button(page, 'ضاع هاتفه')).toHaveCount(0);
});

test('AC-12 the reviewer of an application reads why its number was suspended before', async ({
  page,
  nawaina,
  inside,
}) => {
  const customer = await newCustomer(nawaina, 'مروان');
  await nawaina.query(
    "insert into customer_suspensions (customer_id, reason, suspended_by) values ($1, 'لم تدفع أجرة أربع رحلات.', (select id from staff limit 1))",
    [customer.id],
  );
  good(await deleteAccount(nawaina, customer));
  const reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, reviewer, { ...fadi(), number: customer.number });
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await expect(main(page)).toContainText('كان لهذا الرقم حساب زبون موقوف، وحُذف.');
  await expect(main(page)).toContainText('السبب: لم تدفع أجرة أربع رحلات.');
});

test('AC-6 the complaint of a captain leads to the file, and the log tells who did what and why', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'سامر الأحمد' });
  const customer = await newCustomer(nawaina, 'خالد');
  const { rideId } = await drive(nawaina, { captain, customer });
  const { id } = await complained(nawaina, captain, rideId, {
    kind: 'customer_behaviour',
    words: 'كان مؤذيًا',
  });
  await inside('owner', `/complaints/${id}`, 'سليم المجرّب');
  await button(page, 'افتح ملف الزبون').click();
  await expect(main(page)).toContainText('رحلاته 1');
  await button(page, 'أوقفه').click();
  await dialog(page).getByText('تعامل مؤذٍ مع كابتن').click();
  await button(page, 'أوقف الحساب').click();
  await expect(main(page)).toContainText('موقوف منذ اليوم');
  await page.goto(new URL(`/captains/${captain.id}`, page.url()).href);
  await button(page, 'ضاع هاتفه').click();
  await expect(dialog(page)).toContainText('ويتوقف عن استقبال العروض');
  await button(page, 'أخرج ذلك الهاتف').click();
  await expect(main(page)).toContainText('خرج الهاتف القديم من الحساب.');
  await page.goto(new URL('/log', page.url()).href);
  await expect(main(page)).toContainText('أوقف حساب الزبون خالد');
  await expect(main(page)).toContainText('والسبب: تعامل مؤذٍ مع كابتن');
  await expect(main(page)).toContainText('أخرج هاتفًا ضائعًا من حساب سامر الأحمد');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the pages fit on a computer and on a small phone, ${scheme}`, async ({ page, nawaina, inside }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const captain = await newCaptain(nawaina, { name: 'نادر الجاسم' });
    const customer = await newCustomer(nawaina, 'خالد');
    const { id: rideId } = await rideIn(nawaina, 'accepted', { captain, customer });
    const pair = [70, 50, 20, 9, 2].map((hours) => ({ at: ago(hours), rideId, otherId: customer.id }));
    const id = await signal(nawaina, 'pair', { captain }, pair);
    const people = [captain, customer].map((one, at) => ({
      ...{ at: ago(30 - at), personId: one.id, side: at ? 'customer' : 'captain' },
    }));
    const phone = await signal(nawaina, 'phone', { customer }, people);
    await inside('owner', '/signals', 'سليم المجرّب');
    for (const [name, path, there] of [
      ['signals', '/signals', 'حسابات كثيرة من هاتف واحد'],
      ['signal', `/signals/${id}`, 'لا نحسب|مع خالد'],
      ['signal-phone', `/signals/${phone}`, 'دخل أولًا'],
      ['customers', '/customers', 'لا زبون موقوف|زبائن أوقفناهم'],
      ['customer', `/customers/${customer.id}`, 'خصم لم يستعمله'],
      ['captain', `/captains/${captain.id}`, 'ضاع هاتفه'],
    ] as const) {
      await page.goto(new URL(path, page.url()).href);
      await expect(main(page)).toContainText(new RegExp(there));
      for (const size of [PC, PHONE]) {
        await page.setViewportSize(size);
        await fits(page);
        const shot = `../../build/panel/${name}-${scheme}-${size.width}.png`;
        await page.screenshot({ path: shot, fullPage: true });
      }
    }
  });
}
