// S-028 in the panel: objections to a penalty, the file of a customer who did not pay, «ألغِ عن الزبون», the numbers of
// waiting and cancelling, and what the log says of all of it.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  acceptedFrom,
  answerPenalty,
  cancelledLate,
  costsAre,
  didNotCome,
  driven,
  letObjectionsAge,
  object,
  objectionsAt,
  owedBy,
  type Penalty,
  penaltiesAt,
  rideFor,
  startedAfter,
  type Two,
} from '@nawaina/test-environment/penalties';
import {
  clearStreets,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  openCity,
  order,
  quoteFor,
  sendPosition,
} from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { test as base, dialog as named, row } from './money.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const test = base.extend<{ two: Two }, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      const owner = await openAccount(environment, 'owner', 'مالك المدينة');
      await openCity(environment, owner);
      await costsAre(environment, owner, 160_00);
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  two: async ({ nawaina }, use) => {
    // An order that the test before left open would ring at this captain first.
    await clearStreets(nawaina);
    await use({
      captain: await newCaptain(nawaina, { name: 'أحمد العلي' }),
      customer: await newCustomer(nawaina, 'خالد'),
    });
  },
});
test.beforeEach(async ({ page }) => page.setViewportSize(PC));

const main = (page: Page) => page.getByRole('main');
const go = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);
const dialog = (page: Page) => named(page, /./);
const inDialog = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
/** Longer than the page needs to look again, on a slow computer. */
const BY_ITSELF = { timeout: 15_000 };
const MINUTE = 60;

async function objected(nawaina: TestEnvironment, two: Two, penalty: Penalty, words?: string) {
  good(await object(nawaina, two.customer, penalty.id, words));
  return penalty;
}
const numberOf = async (nawaina: TestEnvironment, staff: Parameters<typeof objectionsAt>[1], id: string) =>
  (await objectionsAt(nawaina, staff)).find((one) => one.id === id)?.number ?? 'no number';

test('AC-12 somebody who did not come objects: from the list to the decision that both read', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const words = 'كنت عند الباب الثاني ولم أره.';
  const { id } = await objected(nawaina, two, await didNotCome(nawaina, two), words);
  const support = await inside('support', '/complaints', 'ريم المجرّبة');
  const number = await numberOf(nawaina, support, id);
  await expect(row(page, number)).toContainText('اعتراض على تعويض 50 ل.س');
  await expect(row(page, number)).toContainText('خالد');
  await expect(row(page, number)).toContainText('بقي 48 ساعة');
  await row(page, number).getByRole('link').click();
  await expect(title(page, `اعتراض ${number}`)).toBeVisible();
  await expect(main(page)).toContainText('يقول الزبون إنه كان هناك');
  await expect(main(page)).toContainText(words);
  await expect(main(page)).toContainText(/السيارة على بعد \d+ م/);
  await expect(main(page)).toContainText(/انتظرت، والمطلوب 5:00\s*6:0\d/);
  await expect(main(page)).toContainText(/اتصل الكابتن بالزبون\s*لم يتصل من التطبيق/);
  await expect(main(page)).toContainText(/اعتراضات الزبون قبلها\s*لا شيء/);
  await expect(main(page)).toContainText('لا يُطلب من الزبون حتى تقرر.');

  await button(page, 'اسأل الكابتن عن رأيه').click();
  await expect(main(page)).toContainText('سألناه اليوم');
  await expect(main(page)).toContainText('تستطيع أن تقرر دون أن تنتظره.');
  good(await answerPenalty(nawaina, two.captain, id, 'وقفت عند باب الجامع'));
  await expect(main(page)).toContainText('وقفت عند باب الجامع', BY_ITSELF);

  const reason = 'كان المكان على الخريطة بعيدًا عن مكانه الصحيح.';
  await button(page, 'ألغِ التعويض').click();
  await expect(dialog(page)).toContainText('لا يدفع الزبون 50 ل.س، ولا تصل إلى الكابتن.');
  await expect(inDialog(page, 'ألغِ التعويض')).toHaveCount(0);
  await dialog(page).getByText(reason).click();
  await inDialog(page, 'ألغِ التعويض').dblclick();
  await expect(main(page)).toContainText('أُلغي، ووصل الجواب إلى الاثنين');
  await expect(main(page)).toContainText(reason);
  await expect(main(page)).toContainText('كتبه ريم المجرّبة.');
  await expect(button(page, 'أبقِ التعويض')).toHaveCount(0);
  for (const penalties of [
    (await owedBy(nawaina, two.customer)).penalties,
    await penaltiesAt(nawaina, two.captain),
  ]) {
    expect(penalties).toMatchObject([{ id, state: 'waived', reason }]);
  }
});

test('AC-12 a late cancellation stays owed, and the log says who read the chat and who decided', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const penalty = await objected(nawaina, two, await cancelledLate(nawaina, two));
  const owner = await inside('owner', `/complaints/objection/${penalty.id}`, 'سليم المجرّب');
  const number = await numberOf(nawaina, owner, penalty.id);
  await expect(main(page)).toContainText('يقول الزبون إن الإلغاء ليس ذنبه');
  await expect(main(page)).toContainText(/الإلغاء، وهو مجاني خلال دقيقتين\s*بعد 3:0\d دقيقة/);
  await expect(main(page)).toContainText('الموعد الذي رآه الزبون');
  await button(page, 'افتح المحادثة').click();
  await expect(main(page)).toContainText('لم يكتبا شيئًا.');

  await button(page, 'أبقِ التعويض').click();
  await expect(dialog(page)).toContainText('يدفع الزبون 50 ل.س مع رحلته القادمة');
  await dialog(page).getByRole('textbox').fill('كان الكابتن قريبًا منك.');
  await inDialog(page, 'أبقِ التعويض').click();
  await expect(main(page)).toContainText('بقي، ووصل الجواب إلى الاثنين');
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 50_00 });

  await go(page, '/log');
  await expect(main(page)).toContainText(
    `أبقى التعويض بعد الاعتراض ${number}، الرحلة ${penalty.ride.number}. السبب: كان الكابتن قريبًا منك.`,
  );
  await expect(main(page)).toContainText(`قرأ محادثة الرحلة ${penalty.ride.number} من الاعتراض ${number}`);
});

test('AC-12 after 48 hours an objection stands marked, above everything that is not late', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const late = await objected(nawaina, two, await cancelledLate(nawaina, two));
  await letObjectionsAge(nawaina, 50);
  const again = { ...two, captain: await newCaptain(nawaina) };
  const fresh = await objected(nawaina, again, await cancelledLate(nawaina, again));
  const owner = await inside('owner', '/complaints');
  const numbers = [await numberOf(nawaina, owner, late.id), await numberOf(nawaina, owner, fresh.id)];
  await expect(row(page, numbers[0] ?? '')).toContainText('تأخرنا: ساعتان');
  const texts = await page.getByRole('row').allTextContents();
  const places = numbers.map((number) => texts.findIndex((text) => text.includes(number)));
  expect(places[0]).toBeLessThan(places[1] ?? 0);
  await go(page, `/complaints/objection/${late.id}`);
  await expect(main(page)).toContainText('مرّ موعدنا مع خالد');
});

test('AC-13 AC-14 three unpaid: one ride is allowed and taken back, and one penalty is waived', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const penalties = [await cancelledLate(nawaina, two)];
  for (const _ of [2, 3]) {
    penalties.push(await cancelledLate(nawaina, { ...two, captain: await newCaptain(nawaina) }));
  }
  const orders = async () => {
    const quote = good(await quoteFor(nawaina, two.customer));
    return (await order(nawaina, two.customer, quote.id)).status;
  };
  expect(await orders()).toBe(409);
  await inside('support', `/customers/${two.customer.id}`, 'ريم المجرّبة');
  await expect(main(page)).toContainText('لا يستطيع الطلب');
  await expect(title(page, 'تعويضات لم تُدفع، 150 ل.س')).toBeVisible();
  await expect(main(page).getByText('إلغاء متأخر، 50 ل.س')).toHaveCount(3);

  await button(page, 'اسمح برحلة واحدة').click();
  await expect(dialog(page)).toContainText('يدفع في هذه الرحلة 150 ل.س مع السعر.');
  await dialog(page).getByText('وافق أن يدفع كل ما عليه').click();
  await inDialog(page, 'اسمح').click();
  await expect(main(page)).toContainText('مسموح برحلة واحدة');
  await expect(main(page)).toContainText('ريم المجرّبة');
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ mustTalk: false });
  await button(page, 'تراجع').click();
  await expect(button(page, 'اسمح برحلة واحدة')).toBeVisible();
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ mustTalk: true });

  await main(page)
    .getByRole('listitem')
    .filter({ hasText: penalties[0]?.ride.number ?? '' })
    .getByRole('button', { name: 'سامحه' })
    .click();
  await expect(dialog(page)).toContainText('لا يدفعها، ولا تصل إلى الكابتن.');
  await dialog(page).getByText('أول مرة، واعتذر').click();
  await inDialog(page, 'سامحه').click();
  await expect(title(page, 'تعويضات لم تُدفع، 100 ل.س')).toBeVisible();
  await expect(main(page)).toContainText('سامحناه');
  await expect(main(page)).not.toContainText('لا يستطيع الطلب');
  expect(await penaltiesAt(nawaina, two.captain)).toMatchObject([
    { state: 'waived', reason: 'أول مرة، واعتذر.' },
  ]);
  await expect.poll(orders).toBe(201);
});

test('AC-14 «ألغِ عن الزبون» costs what it cost when the call came, and says so first', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const id = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, id, 3 * MINUTE);
  await inside('support', `/rides/${id}`, 'ريم المجرّبة');
  await button(page, 'ألغِ عن الزبون').click();
  await expect(dialog(page)).toContainText('يدفع 50 ل.س');
  await dialog(page).getByLabel('متى اتصل؟').selectOption({ label: 'قبل دقيقتين' });
  await expect(dialog(page)).toContainText('لا يدفع شيئًا');
  await dialog(page).getByLabel('متى اتصل؟').selectOption({ label: 'الآن' });
  await expect(dialog(page)).toContainText('يدفع 50 ل.س');
  await dialog(page).getByText('لا يصل الإلغاء من هاتفه').click();
  await inDialog(page, 'ألغِ الرحلة').dblclick();
  await expect(main(page)).toContainText('ألغاها فريقنا عن الزبون');
  await expect(main(page)).toContainText(/تعويض للكابتن\s*50\sل\.س/);
  await expect(button(page, 'ألغِ عن الزبون')).toHaveCount(0);
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ state: 'cancelled', ending: { byTeam: true, penalty: { amount: 50_00 } } },
  });
  await button(page, 'افتح ملف الزبون').click();
  await expect(title(page, 'تعويضات لم تُدفع، 50 ل.س')).toBeVisible();
});

test('AC-14 whoever may not do it finds no button for it', async ({ page, nawaina, inside, two }) => {
  const penalty = await cancelledLate(nawaina, two);
  const id = await acceptedFrom(nawaina, two);
  await inside('captainReviewer', `/rides/${id}`);
  await expect(main(page)).toBeVisible();
  await expect(button(page, 'ألغِ عن الزبون')).toHaveCount(0);
  await go(page, `/customers/${two.customer.id}`);
  await expect(button(page, 'سامحه')).toHaveCount(0);
  await go(page, `/complaints/objection/${penalty.id}`);
  await expect(button(page, 'ألغِ التعويض')).toHaveCount(0);
});

test('AC-6 AC-8 the page of a ride adds the waiting and a collected penalty to the cash', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  await cancelledLate(nawaina, two);
  const other = { ...two, captain: await newCaptain(nawaina) };
  const { id } = await driven(nawaina, other, { minutes: 9 });
  await inside('owner', `/rides/${id}`);
  await expect(main(page)).toContainText(/السعر المقفل\s*160\sل\.س/);
  await expect(main(page)).toContainText(/ثمن الانتظار\s*\+20\sل\.س/);
  await expect(main(page)).toContainText(/تعويض لكابتن سابق\s*\+50\sل\.س/);
  await expect(main(page)).toContainText(/على الزبون نقدًا\s*230\sل\.س/);
  await expect(main(page)).not.toContainText('السعر قبل تغيير الوجهة');
});

test('AC-17 a number that makes a ride dearer starts at midnight, and the page says so', async ({
  page,
  nawaina,
  inside,
  two: _,
}) => {
  const now = async (name: string) =>
    (await nawaina.query<{ value: number }>('select setting_at($1) as value', [name]))[0]?.value;
  await inside('owner', '/settings');
  for (const [name, value] of [
    ['الإلغاء مجاني بعد القبول', '2'],
    ['مجاني أيضًا إن تأخر الكابتن عن موعده', '5'],
    ['عدد التعويضات التي توقف الطلب', '3'],
    ['ينتظر الكابتن الزبون مجانًا', '5'],
    ['سعر كل دقيقة بعدها', '5'],
    ['أكثر ما يُحسب من الدقائق', '15'],
  ] as const) {
    await expect(field(page, name)).toHaveValue(value);
  }
  await expect(main(page)).toContainText('الإلغاء مجاني خلال دقيقتين بعد القبول. بعدها تدفع تعويضًا للكابتن');
  await expect(main(page)).toContainText('10 ل.س كل دقيقتين. لا يزيد الانتظار عن 70 ل.س');
  await field(page, 'سعر كل دقيقة بعدها').fill('10');
  await expect(main(page)).toContainText('يبدأ عند منتصف الليل');
  await button(page, 'احفظ').click();
  await expect(main(page)).toContainText('الآن 5، ويبدأ 10 عند منتصف الليل');
  expect(await now('waitingMinutePrice')).toBe(5_00);
  // Before midnight it can be taken back.
  await field(page, 'سعر كل دقيقة بعدها').fill('5');
  await button(page, 'احفظ').click();
  await expect(main(page)).not.toContainText('عند منتصف الليل');
  await field(page, 'سعر كل دقيقة بعدها').fill('4');
  await button(page, 'احفظ').click();
  await expect.poll(() => now('waitingMinutePrice')).toBe(4_00);
  await field(page, 'سعر كل دقيقة بعدها').fill('5');
  await button(page, 'احفظ').click();
  await expect(main(page)).toContainText('الآن 4، ويبدأ 5 عند منتصف الليل');
  // Of this world, for the other tests.
  await nawaina.query(`set session_replication_role = replica;
    delete from setting_changes where effective_at <> '-infinity'`);
});

test('AC-18 on a small phone nothing is cut off, by day and by night', async ({
  page,
  nawaina,
  inside,
  two,
}) => {
  const penalty = await objected(nawaina, two, await didNotCome(nawaina, two));
  const second = { ...two, captain: await newCaptain(nawaina) };
  const id = await startedAfter(nawaina, second);
  await page.setViewportSize(PHONE);
  await inside('owner', '/complaints');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [path, words] of [
      ['/complaints', 'اعتراض على تعويض'],
      [`/complaints/objection/${penalty.id}`, 'لا يُطلب من الزبون حتى تقرر.'],
      [`/customers/${two.customer.id}`, 'اعترض عليه'],
      [`/rides/${id}`, 'السعر المقفل'],
      ['/settings', 'ماذا يقرأ الزبون؟'],
    ] as const) {
      await go(page, path);
      await expect(main(page)).toContainText(words);
      await fits(page);
    }
  }
});
