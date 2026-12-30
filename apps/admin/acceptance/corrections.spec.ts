// S-022: the team puts a mistake right in the panel: «تنتظر قرارك», the balance of a captain, an agent and a marked ride.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { good } from '@nawaina/test-environment/captains';
import { drive, priceIs, setTerms } from '@nawaina/test-environment/commission';
import {
  close,
  correct,
  corrected,
  decide,
  decisionsOf,
  listedRide,
  offerPayout,
  report,
  statementOf,
} from '@nawaina/test-environment/corrections';
import {
  homeOf,
  inLedger,
  letHandoverAge,
  moneyOf,
  say,
  settle,
  topUp,
} from '@nawaina/test-environment/money';
import { changeSetting } from '@nawaina/test-environment/phones';
import { type Captain, newCaptain, newCustomer, openCity } from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { test as base, chip, dialog, row } from './money.ts';
import { button, expect, PC, PHONE } from './panel.ts';

type Rides = (price: number, received?: number) => Promise<{ captain: Captain; rideId: string }>;
const test = base.extend<{ rides: Rides }, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await openCity(environment, await openAccount(environment, 'owner', 'مالك المدينة'));
      await setTerms(environment);
      await changeSetting(environment, 'agentLookupsPerDay', 1000);
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  /** One whole ride of somebody new. */
  rides: async ({ nawaina, boss }, use) =>
    use(async (price, received = price) => {
      const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
      await priceIs(nawaina, boss, price);
      const { rideId } = await drive(
        nawaina,
        { captain, customer: await newCustomer(nawaina) },
        { received },
      );
      return { captain, rideId };
    }),
});
/** Nothing of the tests before waits. */
test.beforeEach(async ({ page, nawaina }) => {
  await page.setViewportSize(PC);
  // Somebody who has asked for nothing, so that they may refuse all of it.
  const another = await openAccount(nawaina, 'owner', 'شخص آخر');
  const { corrections, reports } = await decisionsOf(nawaina, another);
  for (const { id } of corrections) good(await close(nawaina, another, id, 'refuse'));
  for (const { id } of reports) good(await decide(nawaina, another, id, 'اختبار سابق'));
});

const main = (page: Page) => page.getByRole('main');
const go = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);
const DECISIONS = '/money?show=decisions';
const NOBODY = 'لا تصحيح ينتظر';
const TOO_MUCH = 'فوق 200 ل.س، فيحتاج إلى موافقة شخص ثانٍ.';
const balanceOf = (id: string) => `/captains/${id}?show=balance`;
/** A card of «تنتظر قرارك». */
const card = (page: Page, text: string | RegExp) => main(page).getByRole('article').filter({ hasText: text });
const press = (page: Page, sheet: string | RegExp, name: string) =>
  dialog(page, sheet).getByRole('button', { name, exact: true }).click();
const plain = (text: string) => text.replace(/[\u200e\u200f\u2066-\u2069]/g, '');

test('AC-3 support adds 150, then asks for 320 more, and the owner approves it from the list', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'سامر النجار' });
  await inside('support', balanceOf(captain.id), 'ريم الأحمد');
  const sheet = dialog(page, 'تعديل رصيد سامر النجار');
  await button(page, 'أضف أو اخصم').click();
  await expect(sheet.getByRole('button', { name: 'سجّله', exact: true })).toHaveCount(0);
  await expect(sheet).toContainText('أكمل ما فوق أولًا');
  await sheet.getByLabel('المبلغ بالليرة').fill('150');
  await sheet.getByText('هدية من نوينا', { exact: true }).click();
  await expect(sheet).not.toContainText(TOO_MUCH);
  await press(page, 'تعديل رصيد سامر النجار', 'سجّله');
  await expect(page.getByText('سُجّل، ويراه الكابتن مع السبب.')).toBeVisible();
  await expect(main(page)).toContainText('أضفنا إلى رصيده');
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(150_00);

  // What this person may still move today is said before the button is pressed.
  await button(page, 'أضف أو اخصم').click();
  await sheet.getByLabel('المبلغ بالليرة').fill('60');
  await expect(sheet).toContainText('تجاوزت 200 ل.س لهذا الكابتن اليوم، فيحتاج إلى موافقة شخص ثانٍ.');
  await sheet.getByLabel('المبلغ بالليرة').fill('320');
  await expect(sheet).toContainText(TOO_MUCH);
  await sheet.getByLabel(/أو اكتب السبب/).fill('خُصمت رحلتان مرتين');
  await press(page, 'تعديل رصيد سامر النجار', 'اطلب الموافقة');
  await expect(page.getByText('فوق 200 ل.س. ينتظر موافقة شخص ثانٍ.')).toBeVisible();
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(150_00);

  await page.context().clearCookies();
  await inside('owner', '/money', 'سليم المجرّب');
  await expect(page.getByRole('button', { name: /المال.*1/ }).first()).toBeVisible();
  await chip(page, /تنتظر قرارك/).check();
  const waiting = card(page, 'سامر النجار');
  await expect(waiting).toContainText('بطلب من ريم الأحمد');
  await expect(waiting).toContainText('يُضاف إلى رصيده');
  await expect(waiting).toContainText('خُصمت رحلتان مرتين');
  await waiting.getByRole('button', { name: 'اعتمده', exact: true }).click();
  await expect(dialog(page, /تضيف 320\sل\.س إلى سامر النجار؟/)).toContainText(
    'يرى الكابتن السطر والسبب فورًا.',
  );
  await press(page, /تضيف 320/, 'اعتمده');
  await expect(page.getByText('سُجّل، ويراه الكابتن مع السبب.')).toBeVisible();
  await expect(main(page)).toContainText(NOBODY);
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(470_00);
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({ by: 'ريم', approvedBy: 'سليم' });
});

test('AC-3 AC-4 nobody approves what they asked for, and a colleague who was faster is told apart from a mistake', async ({
  page,
  nawaina,
  inside,
  boss,
}) => {
  const captain = await newCaptain(nawaina, { name: 'عمر قاسم' });
  const me = await inside('owner', '/money', 'مها');
  await corrected(nawaina, me, { captainId: captain.id, amount: -300_00 }, 'هدية كُتبت مرتين');
  await go(page, DECISIONS);
  const mine = card(page, 'عمر قاسم');
  await expect(mine).toContainText('طلبته أنت، فيعتمده شخص غيرك.');
  await expect(mine).toContainText('يُخصم من رصيده');
  await expect(mine.getByRole('button', { name: 'اعتمده' })).toHaveCount(0);
  await mine.getByRole('button', { name: 'اسحب الطلب' }).click();
  await expect(page.getByText('سحبت طلبك.')).toBeVisible();
  await expect(main(page)).toContainText(NOBODY);
  await expect(main(page)).toContainText('ما كان 200 ل.س أو أقل لا يحتاج إلى موافقة ثانية.');

  const { id } = await corrected(nawaina, boss, { captainId: captain.id, amount: 300_00 }, 'تعويض عن رحلة');
  await page.reload();
  await mine.getByRole('button', { name: 'اعتمده' }).click();
  await expect(dialog(page, /تضيف 300/)).toBeVisible();
  good(await close(nawaina, boss, id, 'withdraw'));
  await press(page, /تضيف 300/, 'اعتمده');
  await expect(dialog(page, /تضيف 300/)).toContainText('أنهاه شخص آخر قبلك.');
  await page.keyboard.press('Escape');
  await expect(main(page)).toContainText(NOBODY);
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(0);
});

test('AC-1 support asks the customer, gives the commission back, and answers another captain with words', async ({
  page,
  nawaina,
  inside,
  rides,
}) => {
  const one = await rides(150_00, 100_00);
  good(await report(nawaina, one.captain, one.rideId, 100_00));
  await inside('support', DECISIONS, 'ريم الأحمد');
  // Support has this one tab, without sums and agents.
  await expect(main(page).getByRole('group', { name: 'أرصدة الكباتن' })).toHaveCount(0);
  await expect(chip(page, 'الوكلاء')).toHaveCount(0);
  const waiting = card(page, 'أحمد الحلبي');
  await expect(waiting).toContainText('السعر المقفل');
  await expect(waiting).toContainText('اسأل خالد أولًا: كم دفع؟');
  // Only its end, until somebody asks for it, which the log keeps.
  await expect(waiting).not.toContainText(/\+963 \d/);
  await waiting.getByRole('button', { name: 'أظهر الرقم لتتصل', exact: true }).click();
  await expect(waiting).toContainText(/\+963 \d/);
  await waiting.getByRole('button', { name: 'الزبون لم يدفع كاملًا' }).click();
  await press(page, /نعيد 15\sل\.س إلى أحمد الحلبي؟/, 'أعد العمولة');
  await expect(page.getByText('عادت العمولة، ووصله الجواب.')).toBeVisible();
  await expect(main(page)).toContainText('لا بلاغ ينتظر');
  expect(await inLedger(nawaina, 'captain_balance', one.captain.id)).toBe(0);

  const two = await rides(150_00, 150_00);
  good(await report(nawaina, two.captain, two.rideId, 50_00));
  await page.reload();
  await waiting.getByRole('button', { name: 'قال إنه دفع' }).click();
  const no = dialog(page, 'تبقى العمولة؟');
  const words = no.getByRole('textbox');
  await expect(words).toHaveValue('قال الزبون إنه دفع السعر كاملًا. إن كان عندك دليل فاتصل بنا.');
  await words.fill('');
  await expect(no.getByRole('button', { name: 'أرسل الجواب', exact: true })).toHaveCount(0);
  await words.fill('أرانا الزبون صورة المبلغ.');
  await press(page, 'تبقى العمولة؟', 'أرسل الجواب');
  await expect(main(page)).toContainText('لا بلاغ ينتظر');
  expect((await listedRide(nawaina, two.captain, two.rideId)).report).toMatchObject({
    ...{ state: 'refused', words: 'أرانا الزبون صورة المبلغ.' },
  });
  expect(await inLedger(nawaina, 'captain_balance', two.captain.id)).toBe(-15_00);
});

test('AC-5 the accountant takes a wrong top-up back from the line, and the line stays', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'باسل درويش' });
  await topUp(nawaina, agent, captain, 100_00);
  await inside('accountant', balanceOf(captain.id), 'دعاء الشامي');
  const line = main(page).getByRole('button', { name: new RegExp(`^شحن من ${agent.shop}`) });
  await line.click();
  const sheet = dialog(page, `شحن من ${agent.shop}`);
  await expect(sheet).toContainText('كان المبلغ خطأ؟');
  await expect(sheet).toContainText('نلغي الشحن كله من رصيد الكابتن ومن حساب الوكيل.');
  await expect(sheet).not.toContainText(TOO_MUCH);
  await sheet.getByText('كتب الوكيل مبلغًا أكبر', { exact: true }).click();
  await sheet.getByRole('button', { name: 'ألغِ هذا الشحن', exact: true }).click();
  await expect(page.getByText('أُلغي الشحن، ويراه الكابتن والوكيل.')).toBeVisible();
  await expect(main(page)).toContainText(`ألغينا شحنًا من ${agent.shop}`);
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(0);
  expect(await homeOf(nawaina, agent)).toMatchObject({ owes: 0 });
  await line.click();
  await expect(sheet).toContainText('أُلغي هذا السطر بسطر جديد.');
  await expect(sheet).not.toContainText('كان المبلغ خطأ؟');

  // Above the limit the button says that somebody else decides.
  await page.keyboard.press('Escape');
  await topUp(nawaina, agent, captain, 500_00);
  await page.reload();
  await line.first().click();
  await expect(sheet).toContainText(TOO_MUCH);
  await sheet.getByText('شحن لكابتن آخر بالخطأ', { exact: true }).click();
  await sheet.getByRole('button', { name: 'اطلب الإلغاء', exact: true }).click();
  await expect(page.getByText('فوق 200 ل.س. ينتظر موافقة شخص ثانٍ.')).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await line.first().click();
  await expect(sheet).toContainText('ينتظر الإلغاء موافقة شخص ثانٍ.');
  await expect(sheet.getByRole('button', { name: 'اطلب الإلغاء' })).toHaveCount(0);
});

test('AC-5 a top-up of 200 waits because of the share, and the panel says so before the button', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'باسل درويش' });
  await topUp(nawaina, agent, captain, 200_00);
  await inside('accountant', balanceOf(captain.id), 'دعاء الشامي');
  await main(page)
    .getByRole('button', { name: new RegExp(`^شحن من ${agent.shop}`) })
    .click();
  const sheet = dialog(page, `شحن من ${agent.shop}`);
  // The captain's account alone would not show it.
  await expect(sheet).toContainText('مع حصة الوكيل يصير فوق 200 ل.س، فيحتاج إلى موافقة شخص ثانٍ.');
  await expect(sheet.getByRole('button', { name: 'ألغِ هذا الشحن', exact: true })).toHaveCount(0);
  await sheet.getByText('كتب الوكيل مبلغًا أكبر', { exact: true }).click();
  await sheet.getByRole('button', { name: 'اطلب الإلغاء', exact: true }).click();
  await expect(page.getByText('مع حصة الوكيل صار فوق 200 ل.س. ينتظر موافقة شخص ثانٍ.')).toBeVisible();
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(200_00);
  // The line says it too, so that no colleague asks again.
  await expect(main(page).getByRole('button', { name: /^شحن من .*ينتظر موافقة على إلغائه/ })).toBeVisible();
});

test('AC-5 a wrong settlement goes back to the agent, and the cash of today follows', async ({
  page,
  nawaina,
  inside,
  boss,
  shop,
}) => {
  const agent = await shop({ shop: 'مكتبة السلام' });
  await topUp(nawaina, agent, await newCaptain(nawaina), 200_00);
  await settle(nawaina, boss, agent, 150_00);
  await inside('accountant', '/money?show=agents', 'دعاء الشامي');
  const cash = main(page).getByRole('table').last().getByRole('row').filter({ hasText: 'مكتبة السلام' });
  await expect(cash).toContainText('150');
  const box = async () =>
    plain(
      await main(page)
        .getByText(/يجب أن يكون في الصندوق|خرج من الصندوق اليوم/)
        .innerText(),
    );
  const before = await box();
  await go(page, `/money/${agent.id}`);
  await main(page)
    .getByRole('button', { name: /^تسليم إلى نوينا/ })
    .click();
  const sheet = dialog(page, 'تسليم إلى نوينا');
  await expect(sheet).toContainText('يعود المبلغ على الوكيل كأنه لم يسلّمه.');
  await sheet.getByText('تسليم وكيل آخر', { exact: true }).click();
  await sheet.getByRole('button', { name: 'ألغِ هذا التسليم', exact: true }).click();
  await expect(page.getByText('أُلغي التسليم، ويراه الوكيل.')).toBeVisible();
  await expect(main(page).getByText(/^196/)).toBeVisible();
  await expect(main(page)).toContainText('أُلغي تسليم');
  // «وصل تأكيده» would now say the opposite.
  await expect(main(page)).not.toContainText('وصل تأكيد');
  await go(page, '/money?show=agents');
  await expect(cash).toContainText('أُلغي');
  expect(await box()).not.toBe(before);
});

test('AC-7 cash is given back: too much is said at once, and the balance falls when the captain confirms', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await topUp(nawaina, agent, captain, 100_00);
  const staff = await inside('accountant', balanceOf(captain.id), 'دعاء الشامي');
  good(await correct(nawaina, staff, { captainId: captain.id, amount: 50_00 }, 'هدية من نوينا'));
  await page.reload();
  await expect(main(page)).toContainText(/يمكن إعادة 100\sل\.س: دفعها هو ولم يستعملها\./);
  const write = async (amount: string) => {
    await button(page, 'أعد له مالًا').click();
    const sheet = dialog(page, 'كم تعيد إلى أحمد؟');
    await expect(sheet.getByLabel('المبلغ بالليرة')).toHaveValue('100');
    await sheet.getByLabel('المبلغ بالليرة').fill('110');
    await expect(sheet).toContainText('أكثر من الممكن');
    await expect(sheet.getByRole('button', { name: 'أرسل إلى الكابتن ليؤكد', exact: true })).toHaveCount(0);
    await sheet.getByLabel('المبلغ بالليرة').fill(amount);
    await sheet.getByRole('button', { name: 'أرسل إلى الكابتن ليؤكد', exact: true }).click();
    await expect(main(page)).toContainText(new RegExp(`ننتظر تأكيد أحمد: ${amount}`));
    await expect(main(page)).toContainText('لا يغادر الكابتن قبل أن يظهر تأكيده هنا.');
    return (await moneyOf(nawaina, captain)).handover?.id ?? '';
  };
  const no = await write('60');
  good(await say(nawaina, captain, no, 'decline'));
  await expect(main(page)).toContainText('أجاب الكابتن: ليس هذا المبلغ', { timeout: 10_000 });
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(150_00);
  const yes = await write('80');
  // The one before it too, so that the last one stays the last one.
  await letHandoverAge(nawaina, no, 60);
  good(await say(nawaina, captain, yes, 'confirm'));
  // Nobody presses anything here.
  await expect(main(page)).toContainText(/وصل تأكيد أحمد، 80/, { timeout: 10_000 });
  await expect(main(page)).toContainText('سجّلناه باسم دعاء الشامي، ودخل الدفتر.');
  await expect(main(page)).toContainText('أعدنا له من رصيده');
  await expect(main(page)).toContainText(/يمكن إعادة 20\sل\.س/);
  // It left the box.
  await go(page, '/money?show=agents');
  await expect(row(page, 'أحمد الحلبي').last()).toContainText('−80');
});

test('AC-7 the balance fell while the captain counted: the panel says what to do with the cash', async ({
  page,
  nawaina,
  inside,
  boss,
  shop,
}) => {
  const captain = await newCaptain(nawaina, { name: 'سامر النجار' });
  await topUp(nawaina, await shop(), captain, 100_00);
  const staff = await inside('accountant', balanceOf(captain.id), 'دعاء الشامي');
  const { id } = await offerPayout(nawaina, staff, captain, 80_00);
  await expect(main(page)).toContainText(/ننتظر تأكيد سامر: 80/, { timeout: 10_000 });
  good(await correct(nawaina, boss, { captainId: captain.id, amount: -50_00 }));
  expect((await say(nawaina, captain, id, 'confirm')).status).toBe(409);
  await expect(main(page)).toContainText('تغيّر الحساب أثناء الانتظار', { timeout: 10_000 });
  await expect(main(page)).toContainText('استرد المال، ثم اكتب المبلغ من جديد.');
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(50_00);
});

test('AC-6 the commission of a marked ride goes back from its page, and the line of the balance leads there', async ({
  page,
  nawaina,
  inside,
  rides,
}) => {
  const plainRide = await rides(150_00);
  await inside('support', `/rides/${plainRide.rideId}`, 'ريم الأحمد');
  await expect(main(page)).toContainText('عمولتنا');
  await expect(button(page, 'أعد العمولة')).toHaveCount(0);
  await nawaina.query(`begin; set local session_replication_role = replica;
    update rides set marks = array['reason_disputed'] where id = '${plainRide.rideId}'; commit;`);
  await go(page, balanceOf(plainRide.captain.id));
  await main(page)
    .getByRole('button', { name: /مستشفى|الجامع|^إلى|15/ })
    .first()
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'افتح الرحلة' }).click();
  await button(page, 'أعد العمولة').click();
  const sheet = dialog(page, 'تعيد عمولة هذه الرحلة؟');
  await expect(sheet).toContainText('يعود إلى الكابتن');
  await sheet.getByText('نزل الزبون قبل الوجهة', { exact: true }).click();
  await sheet.getByRole('button', { name: 'أعد العمولة', exact: true }).click();
  await expect(page.getByText('عادت العمولة، ويقرأ الكابتن السبب.')).toBeVisible();
  await expect(main(page)).toContainText('0، أعدناها');
  await expect(button(page, 'أعد العمولة')).toHaveCount(0);
  expect((await statementOf(nawaina, plainRide.captain)).lines[0]).toMatchObject({
    ...{ amount: 15_00, reason: 'نزل الزبون قبل الوجهة' },
  });
});

test('AC-3 an older line knows what the same person has corrected since it was read', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const [first, second, last] = [await shop(), await shop(), await shop()];
  const captain = await newCaptain(nawaina, { name: 'باسل درويش' });
  await topUp(nawaina, first, captain, 150_00);
  await topUp(nawaina, second, captain, 100_00);
  // One page holds 30 lines.
  for (let many = 0; many < 30; many++) await topUp(nawaina, last, captain, 10_00);
  await inside('accountant', balanceOf(captain.id), 'دعاء الشامي');
  await button(page, 'اعرض الأقدم').click();
  const open = async (from: string, pounds: number) => {
    await main(page)
      .getByRole('button', { name: new RegExp(`^شحن من ${from}.*\\+${pounds}$`) })
      .click();
    return dialog(page, `شحن من ${from}`);
  };
  const wrong = await open(first.shop, 150);
  await wrong.getByText('كتب الوكيل مبلغًا أكبر', { exact: true }).click();
  await wrong.getByRole('button', { name: 'ألغِ هذا الشحن', exact: true }).click();
  await expect(page.getByText('أُلغي الشحن، ويراه الكابتن والوكيل.')).toBeVisible();
  const another = await open(second.shop, 100);
  await expect(another).toContainText('تجاوزت 200 ل.س لهذا الكابتن اليوم، فيحتاج إلى موافقة شخص ثانٍ.');
  await another.getByText('كتب الوكيل مبلغًا أكبر', { exact: true }).click();
  await expect(another.getByRole('button', { name: 'اطلب الإلغاء', exact: true })).toBeVisible();
  await expect(another.getByRole('button', { name: 'ألغِ هذا الشحن', exact: true })).toHaveCount(0);
});

test('AC-8 support reads the balance and corrects it, returns no cash and takes no top-up back', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'فادي منصور' });
  await topUp(nawaina, agent, captain, 100_00);
  const asker = await openAccount(nawaina, 'accountant', 'دعاء الشامي');
  await corrected(nawaina, asker, { captainId: captain.id, amount: 300_00 }, 'تعويض');
  await inside('support', '/money', 'ريم الأحمد');
  await expect(card(page, 'فادي منصور')).toContainText('يعتمده المالك أو المحاسب.');
  await expect(card(page, 'فادي منصور').getByRole('button')).toHaveCount(0);
  await go(page, balanceOf(captain.id));
  await expect(button(page, 'أضف أو اخصم')).toBeVisible();
  await expect(button(page, 'أعد له مالًا')).toHaveCount(0);
  await main(page)
    .getByRole('button', { name: /^شحن من/ })
    .click();
  await expect(page.getByRole('dialog')).toContainText('رصيده بعدها');
  await expect(page.getByRole('dialog')).not.toContainText('كان المبلغ خطأ؟');
  await go(page, `/money/${agent.id}`);
  await expect(main(page)).not.toContainText(agent.shop);
});

test('AC-8 whoever may only change money sees that a report waits, and no button that is refused', async ({
  page,
  nawaina,
  inside,
  rides,
}) => {
  const { captain, rideId } = await rides(150_00, 100_00);
  good(await report(nawaina, captain, rideId, 100_00));
  const turn = (isOn: boolean) =>
    nawaina.query(
      `update role_permissions set is_on = ${isOn} where role = 'accountant' and permission = 'correctBalances'`,
    );
  await turn(false);
  try {
    await inside('accountant', DECISIONS, 'دعاء الشامي');
    const waiting = card(page, 'أحمد الحلبي');
    await expect(waiting).toContainText('يسأل الزبون ويقرر من يصحّح الأرصدة.');
    await expect(waiting.getByRole('button')).toHaveCount(0);
  } finally {
    await turn(true);
  }
});

test('AC-9 the log says who, whom and why', async ({ page, nawaina, inside, boss }) => {
  const captain = await newCaptain(nawaina, { name: 'زياد الخطيب' });
  const asker = await openAccount(nawaina, 'support', 'ريم الأحمد');
  const { id } = await corrected(nawaina, asker, { captainId: captain.id, amount: 300_00 }, 'تعويض عن رحلة');
  good(await close(nawaina, boss, id, 'approve'));
  await inside('owner', '/log?kind=money');
  await expect(main(page)).toContainText(/اعتمد تصحيحًا، إضافة إلى رصيد: زياد الخطيب/);
  await expect(main(page)).toContainText(/طلب تصحيحًا، إضافة إلى رصيد: زياد الخطيب/);
  await expect(main(page)).toContainText('تعويض عن رحلة');
});

test('AC-10 when the answer is lost, pressing again counts once, and what was typed stays', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'مروان شعبان' });
  await inside('support', balanceOf(captain.id), 'ريم الأحمد');
  await page.route('**/corrections', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await button(page, 'أضف أو اخصم').click();
  const sheet = dialog(page, 'تعديل رصيد مروان شعبان');
  await sheet.getByText('اخصم من رصيده', { exact: true }).click();
  await sheet.getByLabel('المبلغ بالليرة').fill('40');
  await sheet.getByLabel(/أو اكتب السبب/).fill('هدية كُتبت مرتين');
  await press(page, 'تعديل رصيد مروان شعبان', 'سجّله');
  await expect(sheet).toContainText('تعذّر الوصول إلى نوينا');
  await expect(sheet.getByLabel('المبلغ بالليرة')).toHaveValue('40');
  await page.unroute('**/corrections');
  await press(page, 'تعديل رصيد مروان شعبان', 'سجّله');
  await expect(page.getByText('سُجّل، ويراه الكابتن مع السبب.')).toBeVisible();
  expect(await inLedger(nawaina, 'captain_balance', captain.id)).toBe(-40_00);
});

test('AC-10 on a small phone nothing is cut off, by day and night, and without internet it says so', async ({
  page,
  nawaina,
  inside,
  rides,
  boss,
  shop,
}) => {
  const { captain, rideId } = await rides(150_00, 100_00);
  good(await report(nawaina, captain, rideId, 100_00));
  await corrected(nawaina, boss, { captainId: captain.id, amount: 300_00 }, 'خُصمت رحلات 26 و27 مرتين');
  const agent = await shop();
  await topUp(nawaina, agent, captain, 200_00);
  const marked = await rides(150_00);
  await nawaina.query(`begin; set local session_replication_role = replica;
    update rides set marks = array['reason_disputed'] where id = '${marked.rideId}'; commit;`);
  await page.setViewportSize(PHONE);
  await inside('accountant', DECISIONS, 'دعاء الشامي');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await go(page, DECISIONS);
    await expect(card(page, /بطلب من/)).toBeVisible();
    await fits(page);
    await go(page, balanceOf(captain.id));
    await expect(button(page, 'أضف أو اخصم')).toBeVisible();
    await fits(page);
    const wide = () =>
      page.evaluate(() => {
        const open = document.querySelector('dialog[open]');
        return open ? open.scrollWidth - open.clientWidth : undefined;
      });
    for (const name of ['أضف أو اخصم', 'أعد له مالًا', `شحن من ${agent.shop}`]) {
      await main(page)
        .getByRole('button', { name: new RegExp(`^${name}`) })
        .click();
      await expect.poll(wide, name).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
    await go(page, `/rides/${marked.rideId}`);
    await button(page, 'أعد العمولة').click();
    await expect.poll(wide).toBe(0);
    await fits(page);
  }
  await go(page, DECISIONS);
  await expect(card(page, /بطلب من/)).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByText(/بلا إنترنت/).first()).toBeVisible();
  await expect(card(page, /بطلب من/).getByRole('button', { name: 'اعتمده' })).toBeDisabled();
  await page.context().setOffline(false);
});
