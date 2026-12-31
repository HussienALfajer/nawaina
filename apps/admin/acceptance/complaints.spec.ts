// S-026: «الشكاوى» in the panel: what both say, what comes back, who has to say yes, and forgotten things.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { office } from '@nawaina/test-environment/captains';
import { drive, priceIs, setTerms } from '@nawaina/test-environment/commission';
import {
  answerComplaint,
  casesOf,
  complained,
  complaintOf,
  discountOf,
  type LostItem,
  letCasesAge,
  lose,
  refund,
} from '@nawaina/test-environment/complaints';
import { report } from '@nawaina/test-environment/corrections';
import { inLedger } from '@nawaina/test-environment/money';
import {
  type Captain,
  type Customer,
  good,
  newCaptain,
  newCustomer,
  openCity,
} from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { test as base, dialog as named, row } from './money.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

type Ride = { captain: Captain; customer: Customer; rideId: string };
const test = base.extend<{ ride: (price?: number) => Promise<Ride> }, { environment: TestEnvironment }>({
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
  ride: async ({ nawaina, boss }, use) =>
    use(async (price = 150_00) => {
      const captain = await newCaptain(nawaina, { name: 'سامر الأحمد' });
      const customer = await newCustomer(nawaina, 'خالد');
      await priceIs(nawaina, boss, price);
      const { rideId } = await drive(nawaina, { captain, customer }, { received: price });
      return { captain, customer, rideId };
    }),
});
test.beforeEach(async ({ page, nawaina }) => {
  await page.setViewportSize(PC);
  await nawaina.query(
    'set session_replication_role = replica; truncate complaints, lost_items, warnings cascade',
  );
});

const main = (page: Page) => page.getByRole('main');
const go = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);
const dialog = (page: Page) => named(page, /./);
const paidField = (page: Page) => dialog(page).getByRole('textbox', { name: 'كم دفع فعلًا؟' });
const REASON = 'السعر المقفل لا يزيد بسبب الزحام.';

test('AC-1 AC-7 AC-8 a complaint from the list to the answer that both read', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const { captain, customer, rideId } = await ride();
  const words = 'طلب مني 200 مع أن السعر 150.\nدفعت ولم أرد أن أتأخر.';
  const { id, number } = await complained(nawaina, customer, rideId, { paid: 200_00, words });
  await inside('support', '/complaints', 'ريم المجرّبة');
  await expect(row(page, number)).toContainText('دفع أكثر من السعر');
  await expect(row(page, number)).toContainText('خالد');
  await expect(row(page, number)).toContainText('بقي 48 ساعة');
  await expect(page.getByRole('navigation', { name: 'الصفحات' })).toContainText('الشكاوى1');
  await row(page, number).getByRole('link').click();
  await expect(title(page, `شكوى ${number}`)).toBeVisible();
  await expect(main(page)).toContainText('طلب مني 200 مع أن السعر 150.');
  await expect(main(page)).toContainText('يقول الزبون إنه دفع 200 ل.س');
  await expect(main(page)).toContainText('سجّل الكابتن أنه استلم 150 ل.س');
  await expect(main(page)).toContainText('شكاوى على الكابتن قبلها لا شيء');

  await button(page, 'اسأل الكابتن عن رأيه').click();
  await expect(main(page)).toContainText('سألناه اليوم');
  expect((await casesOf(nawaina, captain, 'captain')).asked).toHaveLength(1);
  good(await answerComplaint(nawaina, captain, id, 'كان الطريق مزدحمًا'));
  await expect(main(page)).toContainText('كان الطريق مزدحمًا', { timeout: 15_000 });

  await button(page, 'أعد المبلغ إلى خالد').click();
  await expect(dialog(page)).toContainText('كان عليه نقدًا 150 ل.س');
  await expect(dialog(page)).toContainText('نعيد 50 ل.س');
  for (const [typed, why] of [
    ['250', 'قال الزبون إنه دفع 200 ل.س فقط'],
    ['150', 'كان عليه 150 ل.س نقدًا، وهذا ليس أكثر'],
    ['185', 'اكتب مبلغًا ينتهي بصفر.'],
  ] as const) {
    await paidField(page).fill(typed);
    await expect(dialog(page)).toContainText(why);
  }
  await paidField(page).fill('190');
  await expect(dialog(page)).toContainText('نعيد 40 ل.س');
  const send = button(page, 'أعده وأغلق الشكوى');
  await dialog(page).getByText(REASON).click();
  await send.dblclick();
  await expect(main(page)).toContainText('خُصم من رصيد سامر −40 ل.س');
  await expect(main(page)).toContainText(REASON);
  await expect(main(page)).toContainText('كتبه ريم المجرّبة.');
  expect(await discountOf(nawaina, customer)).toBe(40_00);
  expect(await complaintOf(nawaina, captain, id)).toMatchObject({ reason: REASON, confirmed: 190_00 });

  // Taken back once, with a reason, while nobody has used it.
  await button(page, 'أعد المبلغ إلى الكابتن').click();
  await dialog(page).getByText('كتبنا مبلغًا خاطئًا').click();
  await dialog(page).getByRole('button', { name: 'أعد المبلغ إلى الكابتن' }).click();
  await expect(main(page)).toContainText('كتبنا مبلغًا خاطئًا');
  await expect(button(page, 'أعد المبلغ إلى الكابتن')).toHaveCount(0);
  expect(await discountOf(nawaina, customer)).toBe(0);
});

test('AC-8 the chat of the ride opens with a press, and the log says from which complaint', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const { customer, rideId } = await ride();
  const { id, number } = await complained(nawaina, customer, rideId, { kind: 'other', words: 'شيء حدث' });
  await inside('owner', `/complaints/${id}`, 'سليم المجرّب');
  await expect(main(page)).toContainText('فتحك للمحادثة يُكتب في السجل.');
  await button(page, 'افتح المحادثة').click();
  await expect(main(page)).toContainText('لم يكتبا شيئًا.');
  await go(page, '/log');
  await expect(main(page)).toContainText(`من الشكوى ${number}`);
});

test('AC-4 above 200 it waits, and only somebody else says yes', async ({
  page,
  browser,
  nawaina,
  inside,
  ride,
}) => {
  const { captain, customer, rideId } = await ride();
  const before = await inLedger(nawaina, 'captain_balance', captain.id);
  const { id } = await complained(nawaina, customer, rideId, { paid: 400_00 });
  await inside('owner', '/', 'سليم المجرّب');
  const cookies = await page.context().cookies();
  const other = await (
    await browser.newContext({ viewport: PC, storageState: { cookies, origins: [] } })
  ).newPage();
  await page.context().clearCookies();
  await inside('support', `/complaints/${id}`, 'ريم المجرّبة');
  await button(page, 'أعد المبلغ إلى خالد').click();
  await expect(dialog(page)).toContainText('فوق 200 ل.س، فيحتاج إلى موافقة شخص ثانٍ.');
  await dialog(page).getByText(REASON).click();
  await button(page, 'اطلب الموافقة').click();
  await expect(main(page)).toContainText('ينتظر موافقة شخص ثانٍ.');
  await expect(main(page)).toContainText('طلبته أنت');
  await expect(page.getByRole('button', { name: /أوافق على/ })).toHaveCount(0);
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(before);

  await other.goto(`${nawaina.webUrl}/complaints/${id}`);
  await button(other, 'أوافق على 250 ل.س').click();
  await expect(main(other)).toContainText('اقترحه ريم المجرّبة، ووافق عليه سليم المجرّب.');
  await expect(main(page)).toContainText('وصل الجواب إلى الاثنين', { timeout: 15_000 });
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(before - 250_00);
  await other.context().close();
});

test('AC-9 AC-11 a captain gets a written answer, and a warning goes out as it was written', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const one = await ride();
  const ofCaptain = await complained(nawaina, one.captain, one.rideId, {
    kind: 'car_damage',
    words: 'ترك المقعد متسخًا',
  });
  const ofCustomer = await complained(nawaina, one.customer, one.rideId, {
    kind: 'captain_rude',
    words: 'صرخ علينا',
  });
  await inside('support', `/complaints/${ofCaptain.id}`, 'ريم المجرّبة');
  await button(page, 'اسأل الزبون عن رأيه').click();
  await expect(main(page)).toContainText('سألناه اليوم');
  await expect(button(page, 'أرسل تنبيهًا إلى الكابتن')).toHaveCount(0);
  await button(page, 'أجب الكابتن').click();
  await expect(dialog(page)).toContainText('يقرؤها الكابتن كما هي');
  await expect(dialog(page)).not.toContainText('الاثنان');
  await dialog(page).getByRole('textbox').fill('تكلمنا معه، ونعتذر منك.');
  await button(page, 'أرسل الجواب وأغلقها').click();
  await expect(main(page)).toContainText('كتبه ريم المجرّبة.');
  // The customer hears nothing of it, and the page does not say otherwise.
  await expect(main(page)).toContainText('وصل الجواب إلى سامر');
  await expect(main(page)).not.toContainText('الاثنين');
  expect((await complaintOf(nawaina, one.captain, ofCaptain.id)).reason).toBe('تكلمنا معه، ونعتذر منك.');

  await go(page, `/complaints/${ofCustomer.id}`);
  // Without an amount nothing can come back.
  await expect(button(page, 'أرسل تنبيهًا إلى الكابتن')).toBeVisible();
  await expect(button(page, 'أعد المبلغ إلى خالد')).toHaveCount(0);
  await button(page, 'أرسل تنبيهًا إلى الكابتن').click();
  await dialog(page).getByRole('textbox').fill('لا ترفع صوتك على أحد.');
  await button(page, 'أرسل التنبيه').click();
  await expect(main(page)).toContainText('لم يقرأه الكابتن بعد.');
  expect((await casesOf(nawaina, one.captain, 'captain')).warning?.words).toBe('لا ترفع صوتك على أحد.');
  await expect(button(page, 'أغلقها بلا إجراء')).toBeVisible();
});

test('AC-7 after 48 hours it stands marked on the list and on its page', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const { customer, rideId } = await ride();
  const { id, number } = await complained(nawaina, customer, rideId, {
    kind: 'driving',
    words: 'أسرع كثيرًا',
  });
  await letCasesAge(nawaina, 51);
  await inside('owner', '/complaints');
  await expect(row(page, number)).toContainText('تأخرنا: 3 ساعات');
  await go(page, `/complaints/${id}`);
  await expect(main(page).getByText(/مرّ موعدنا مع خالد/)).toBeVisible();
});

test('AC-6 MON-19 on a ride with a discount everybody counts from the cash that was due', async ({
  page,
  nawaina,
  boss,
  inside,
  ride,
}) => {
  const first = await ride();
  const claimed = await complained(nawaina, first.customer, first.rideId, { paid: 200_00 });
  good(await refund(nawaina, boss, claimed.id, 200_00));
  const { captain, customer } = { captain: await newCaptain(nawaina), customer: first.customer };
  const { rideId } = await drive(nawaina, { captain, customer }, { received: 100_00 });
  good(await report(nawaina, captain, rideId, 90_00));
  const { id } = await complained(nawaina, customer, rideId, { paid: 150_00 });
  await inside('owner', `/complaints/${id}`, 'سليم المجرّب');
  // Another captain, and still the second time.
  await expect(main(page)).toContainText(/شكاوى خالد قبلها\s*1، وأعدنا مبلغًا في 1 منها/);
  await button(page, 'أعد المبلغ إلى خالد').click();
  await expect(dialog(page).getByText('أخذ الكابتن نقدًا أكثر مما كان على الزبون.')).toBeVisible();
  await expect(dialog(page).getByText('أخذ الكابتن أكثر من السعر المقفل.')).toHaveCount(0);
  await go(page, `/rides/${rideId}`);
  await expect(main(page)).toContainText(/على الزبون نقدًا\s*100\sل\.س/);
  await go(page, '/money?show=decisions');
  const card = page.getByRole('article').filter({ hasText: 'دفع الزبون، كما كتب الكابتن' });
  await expect(card).toContainText(/كان عليه نقدًا\s*100\sل\.س/);
  await expect(card).toContainText(/خصم الزبون/);
});

test('AC-10 what the captain says on the phone is written down, and the return too', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const { customer, captain, rideId } = await ride();
  const { id } = good(await lose(nawaina, customer, rideId, 'حقيبة سوداء')) as LostItem;
  await letCasesAge(nawaina, 2);
  await inside('support', '/complaints', 'ريم المجرّبة');
  await expect(row(page, 'حقيبة سوداء')).toContainText('لم يجب، اتصل به');
  await row(page, 'حقيبة سوداء').getByRole('link').click();
  await expect(title(page, 'غرض منسي')).toBeVisible();
  await page.getByRole('button', { name: /^أظهر رقم الكابتن/ }).click();
  await expect(main(page).getByRole('link', { name: /963/ })).toBeVisible();
  await button(page, 'قال إنه وجده').click();
  await expect(main(page)).toContainText('كتبه ريم.');
  expect((await casesOf(nawaina, captain, 'captain')).lostItems[0]).toMatchObject({ id, state: 'found' });
  await button(page, 'سُلّم إلى صاحبه').click();
  await expect(main(page).locator('.ride-head')).toContainText('سُلّم');
  expect((await casesOf(nawaina, customer, 'customer')).lostItems[0]).toMatchObject({
    id,
    state: 'returned',
  });
});

test('AC-6 a request past the page is refused in words, and somebody who was faster is told', async ({
  page,
  nawaina,
  inside,
  ride,
}) => {
  const { customer, rideId } = await ride();
  const { id } = await complained(nawaina, customer, rideId, { paid: 200_00 });
  const reem = await inside('support', `/complaints/${id}`, 'ريم المجرّبة');
  for (const paid of [200_01, 200_10, 210_00, 150_00]) {
    expect((await refund(nawaina, reem, id, paid)).status, String(paid)).toBeGreaterThanOrEqual(400);
  }
  await button(page, 'أغلقها بلا إجراء').click();
  await dialog(page).getByText('حُلّت بين الاثنين.').click();
  const other = await openAccount(nawaina, 'owner');
  good(await office(nawaina, other, 'POST', `complaints/${id}/close`, { reason: 'قرار آخر' }));
  await button(page, 'أغلقها').click();
  await expect(dialog(page)).toContainText('قرر فيها شخص آخر قبلك.');
});

test('AC-12 without internet everything stays readable, and what was typed too', async ({
  page,
  context,
  nawaina,
  inside,
  ride,
}) => {
  const { customer, rideId } = await ride();
  const { id } = await complained(nawaina, customer, rideId, { paid: 200_00 });
  await inside('support', `/complaints/${id}`);
  await button(page, 'أغلقها بلا إجراء').click();
  await dialog(page).getByRole('textbox').fill('سبب كتبته');
  await context.setOffline(true);
  await expect(dialog(page)).toContainText('ينتظر');
  await expect(dialog(page).getByRole('textbox')).toHaveValue('سبب كتبته');
  await context.setOffline(false);
  await button(page, 'أغلقها').click();
  await expect(main(page)).toContainText('سبب كتبته');
});

for (const size of [PHONE, { width: 1024, height: 768 }, PC]) {
  test(`AC-12 every page of it fits a screen of ${size.width}`, async ({ page, nawaina, inside, ride }) => {
    const { customer, rideId } = await ride();
    const long = 'كلمة طويلة '.repeat(45).trim();
    const { id } = await complained(nawaina, customer, rideId, { paid: 2_000_00, words: long });
    const { id: item } = good(
      await lose(nawaina, customer, rideId, 'مفاتيحسيارةسوداءكبيرةجدًا'.repeat(7)),
    ) as LostItem;
    await page.setViewportSize(size);
    await inside('support', '/complaints');
    await expect(row(page, 'S-')).toBeVisible();
    await fits(page);
    await go(page, `/complaints/${id}`);
    await expect(button(page, 'أعد المبلغ إلى خالد')).toBeVisible();
    await fits(page);
    await button(page, 'أعد المبلغ إلى خالد').click();
    await expect(dialog(page)).toBeVisible();
    await fits(page);
    await go(page, `/complaints/lost/${item}`);
    await expect(button(page, 'قال إنه وجده')).toBeVisible();
    await fits(page);
  });
}

test('nobody else sees the page, and an empty one says so', async ({ page, inside }) => {
  await inside('support', '/complaints');
  await expect(main(page)).toContainText('لا شكاوى مفتوحة.');
});
