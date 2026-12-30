// S-020: «المال» in the panel: who tops up for captains, what they owe, and what arrives in the office.
import { randomUUID } from 'node:crypto';
import { good, office } from '@nawaina/test-environment/captains';
import { setTerms } from '@nawaina/test-environment/commission';
import {
  type Agent,
  addAgent,
  answerSettlement,
  homeOf,
  inLedger,
  letHandoverAge,
  moneyOf,
  offerSettlement,
  offerTopUp,
  type PanelAgent,
  setTopUps,
  settle,
  signInAtShop,
  topUp,
} from '@nawaina/test-environment/money';
import { inventedNumber } from '@nawaina/test-environment/phones';
import { newCaptain } from '@nawaina/test-environment/rides';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { chip, dialog, row, test } from './money.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const agentIn = async (
  nawaina: Parameters<typeof office>[0],
  staff: Parameters<typeof office>[1],
  { id }: { id: string },
) => good<{ agent: PanelAgent }>(await office(nawaina, staff, 'GET', `agents/${id}`)).agent;
const main = (page: Page) => page.getByRole('main');
const go = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);
const CASH = 'المبلغ بالليرة';
const SEND = 'أرسل إلى الوكيل ليؤكد';
const openShop = (page: Page, agent: Pick<Agent, 'id'>) => go(page, `/money/${agent.id}`);
/** Nothing of the open question lies beside it, where nobody sees it. */
const whole = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const open = document.querySelector('dialog[open]');
        return open ? open.scrollWidth - open.clientWidth : undefined;
      }),
    )
    .toBe(0);
/** Writes how much arrived, as the person at the counter does. */
async function write(page: Page, amount: string) {
  await button(page, 'سجّل تسليمًا').click();
  await whole(page);
  await page.getByLabel(CASH).fill(amount);
  await button(page, SEND).click();
}

test.beforeEach(({ page }) => page.setViewportSize(PC));

test('AC-1 a shop is added with its phone and hours, can sign in at once, and is changed later', async ({
  page,
  nawaina,
  inside,
  boss,
}) => {
  await setTopUps(nawaina, boss, true);
  await inside('owner', '/money?show=agents');
  await expect(title(page, 'المال')).toBeVisible();
  await button(page, 'أضف وكيلًا').click();
  const form = dialog(page, 'وكيل جديد');
  await whole(page);
  const number = inventedNumber();
  await expect(form.getByRole('button', { name: 'أضفه', exact: true })).toHaveCount(0);
  await form.getByLabel('اسم المحل').fill('مكتبة الياسمين');
  await form.getByLabel('هاتف الوكيل، يدخل به').fill(number.replace('+963', '0'));
  await form.getByLabel('العنوان كما يقرؤه الكابتن').fill('قرب مدرسة مخترعة');
  await form.getByLabel('يفتح').selectOption('8');
  await form.getByLabel('يغلق').selectOption('22');
  await form.getByText('الثلاثاء', { exact: true }).click();
  await form.getByRole('button', { name: 'أضفه', exact: true }).click();
  await expect(page.getByText('أُضيف. أرسل إليه رابط صفحة الوكلاء ليدخل برقمه.')).toBeVisible();
  const added = row(page, 'مكتبة الياسمين');
  await expect(added).toContainText('2%');
  await expect(added).toContainText('يعمل');
  expect(await signInAtShop(nawaina, number)).toContain('=');

  await added.getByRole('link').click();
  await expect(title(page, 'مكتبة الياسمين')).toBeVisible();
  await expect(main(page)).toContainText('8:00 إلى 22:00، الثلاثاء مغلق');
  await expect(main(page)).toContainText('لا شحن بعد');
  await button(page, 'عدّل').click();
  const change = dialog(page, 'تعديل مكتبة الياسمين');
  await expect(change.getByLabel('هاتف الوكيل، يدخل به')).toHaveValue(/9/);
  await change.getByText('نسبة خاصة به', { exact: true }).click();
  await whole(page);
  await change.getByLabel('النسبة').fill('2.5');
  await change.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(page.getByText('حُفظ.')).toBeVisible();
  await expect(main(page)).toContainText('2.5%، خاصة به');
});

test('MON-18 the accountant changes address and hours, and only the owner the number, the share and who takes cash', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop({ shop: 'مكتبة الريحان' });
  await inside('accountant', '/money?show=agents');
  await expect(row(page, 'مكتبة الريحان').first()).toBeVisible();
  await expect(button(page, 'أضف وكيلًا')).toHaveCount(0);
  await openShop(page, agent);
  await button(page, 'عدّل').click();
  const change = dialog(page, 'تعديل مكتبة الريحان');
  await expect(change).toContainText('الرقم والحصة ومن يستلم المال يغيّرها المالك وحده.');
  for (const name of ['هاتف الوكيل، يدخل به', 'النسبة']) await expect(change.getByLabel(name)).toHaveCount(0);
  for (const name of ['نسبة خاصة به', 'مكتب لنا']) {
    await expect(change.getByText(name, { exact: true })).toHaveCount(0);
  }
  await change.getByLabel('العنوان كما يقرؤه الكابتن').fill('\u200fمقابل حديقة مخترعة\u200e');
  await change.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(page.getByText('حُفظ.')).toBeVisible();
  await expect(main(page)).toContainText('مقابل حديقة مخترعة');

  await page.context().clearCookies();
  const owner = await inside('owner', '/log?kind=money');
  await expect(main(page)).toContainText(/عدّل وكيلًا: مكتبة الريحان، A-\d+\. تغيّر العنوان\./);
  const now = await agentIn(nawaina, owner, agent);
  const { phone, address, opensAt, closesAt, closedDay, version } = now;
  const body = { shop: now.shop, phone, address, opensAt, closesAt, closedDay, staffId: null, version };
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}`, { ...body, ownShare: 100 }));
  await page.reload();
  await expect(main(page)).toContainText('كانت الحصة مثل الجميع، وصارت 10%.');
});

test('AC-1 a number that another shop has is said in the form, and nothing typed is lost', async ({
  page,
  nawaina,
  inside,
  boss,
}) => {
  const { phone } = await addAgent(nawaina, boss, { shop: 'مكتبة أولى' });
  await inside('owner', '/money?show=agents');
  await button(page, 'أضف وكيلًا').click();
  const form = dialog(page, 'وكيل جديد');
  await form.getByLabel('اسم المحل').fill('مكتبة ثانية');
  await form.getByLabel('هاتف الوكيل، يدخل به').fill(String(phone));
  await form.getByLabel('العنوان كما يقرؤه الكابتن').fill('قرب مدرسة مخترعة');
  await form.getByRole('button', { name: 'أضفه', exact: true }).click();
  await expect(form).toContainText('هذا الرقم عند وكيل آخر.');
  await expect(form.getByLabel('اسم المحل')).toHaveValue('مكتبة ثانية');
  await expect(row(page, 'مكتبة ثانية')).toHaveCount(0);
});

test('AC-8 what a shop owes falls only when it confirms the cash on its phone', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop();
  await paid(agent, 1_000_00);
  await inside('accountant', `/money/${agent.id}`, 'دعاء');
  const owed = main(page).getByText(/^980/);
  await expect(owed).toBeVisible();
  await button(page, 'سجّل تسليمًا').click();
  const sheet = dialog(page, `كم استلمت من ${agent.shop}؟`);
  await expect(sheet.getByLabel(CASH)).toHaveValue('980');
  await expect(sheet).toContainText('عليه 980 ل.س');
  await sheet.getByLabel(CASH).fill('400');
  await sheet.getByRole('button', { name: SEND }).click();
  await expect(main(page)).toContainText(/ننتظر تأكيد مكتبة الأمل: 400/);
  await expect(owed).toBeVisible();
  await expect(button(page, 'سجّل تسليمًا')).toHaveCount(0);
  expect(await inLedger(nawaina, 'top_up_agent', agent.id)).toBe(980_00);

  const { settlement } = await homeOf(nawaina, agent);
  good(await answerSettlement(nawaina, agent, settlement?.id ?? '', 'confirm'));
  // Nobody presses anything here.
  await expect(main(page)).toContainText(/وصل تأكيد مكتبة الأمل، 400/, { timeout: 10_000 });
  await expect(main(page)).toContainText('سجّلناه باسم دعاء، ودخل الدفتر.');
  await expect(main(page).getByText(/^580/)).toBeVisible();
  await expect(main(page)).toContainText('أخذ 1,000، حصته 20');

  await go(page, '/money?show=agents');
  await expect(row(page, agent.shop).first()).toBeVisible();
  const cash = main(page).getByRole('table').last().getByRole('row').filter({ hasText: 'دعاء' });
  await expect(cash).toContainText('400');
  const [{ sum } = { sum: '' }] = await nawaina.query<{ sum: string }>(
    "select sum(amount)::text as sum from cash_handovers where kind = 'settlement' and state = 'confirmed'",
  );
  const inBox = new Intl.NumberFormat('en').format(Number(sum) / 100);
  await expect(main(page)).toContainText(new RegExp(`يجب أن يكون في الصندوق ${inBox}\\s`));
});

test('AC-4 AC-8 a refusal, 15 minutes and a request taken back leave the account as it was', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop();
  await paid(agent, 1_000_00);
  await inside('owner', `/money/${agent.id}`);
  const answer = async () => (await homeOf(nawaina, agent)).settlement?.id ?? '';
  await write(page, '200');
  await expect(main(page)).toContainText(/ننتظر تأكيد/);
  const declined = await answer();
  good(await answerSettlement(nawaina, agent, declined, 'decline'));
  await expect(main(page)).toContainText('أجاب الوكيل: ليس هذا المبلغ', { timeout: 10_000 });
  await expect(main(page)).toContainText('لم يتغير الحساب. عدّا المال معًا، ثم اكتب المبلغ من جديد.');

  await write(page, '300');
  await expect(main(page)).toContainText(/ننتظر تأكيد مكتبة الأمل: 300/);
  // The one before it too, so that the last one stays the last one.
  for (const id of [declined, await answer()]) await letHandoverAge(nawaina, id, 16 * 60);
  await expect(main(page)).toContainText('انتهى الوقت بلا جواب', { timeout: 10_000 });

  await write(page, '100');
  await expect(main(page)).toContainText(/ننتظر تأكيد مكتبة الأمل: 100/);
  await button(page, 'ألغِ الطلب').click();
  await expect(main(page)).not.toContainText('ننتظر تأكيد');
  await expect(button(page, 'سجّل تسليمًا')).toBeVisible();
  expect((await homeOf(nawaina, agent)).settlement?.state).toBe('cancelled');
  expect(await inLedger(nawaina, 'top_up_agent', agent.id)).toBe(980_00);
});

test('AC-8 more than is owed and an amount without a note for it are said before anything is sent', async ({
  page,
  nawaina,
  inside,
  boss,
  shop,
  paid,
}) => {
  const agent = await shop();
  await paid(agent, 1_000_00);
  await inside('owner', `/money/${agent.id}`);
  await button(page, 'سجّل تسليمًا').click();
  await page.getByLabel(CASH).fill('990');
  await expect(page.getByText(/أكثر من الممكن/)).toBeVisible();
  await expect(button(page, SEND)).toHaveCount(0);
  await page.getByLabel(CASH).fill('405');
  await expect(page.getByText('أصغر ورقة 10 ل.س. اكتب مبلغًا ينتهي بصفر.')).toBeVisible();
  await expect(button(page, SEND)).toHaveCount(0);
  // The debt fell while the sheet was open.
  await page.getByLabel(CASH).fill('900');
  await expect(button(page, SEND)).toBeVisible();
  await settle(nawaina, boss, agent, 500_00);
  await expect(page.getByText(/أكثر من الممكن/)).toBeVisible({ timeout: 10_000 });
  await expect(button(page, SEND)).toHaveCount(0);
});

test('AC-5 whoever takes the cash in an office of ours does not write its settlement', async ({
  page,
  inside,
  shop,
  paid,
}) => {
  const clerk = await inside('accountant', '/money?show=agents', 'دعاء المجرّبة');
  const agent = await shop({ shop: 'مكتب نوينا', staffId: clerk.id, ownShare: 0 });
  await paid(agent, 500_00);
  await openShop(page, agent);
  await expect(main(page)).toContainText('بلا حصة');
  await expect(main(page)).toContainText('مكتب لنا، يشحن فيه');
  await expect(main(page)).toContainText('دعاء المجرّبة');
  await expect(button(page, 'يسجّله شخص غيرك')).toBeVisible();
  await expect(button(page, 'سجّل تسليمًا')).toHaveCount(0);
});

test('AC-6 when the answer is lost, sending again writes no second settlement; a slow one is sent once', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop();
  await paid(agent, 1_000_00);
  await inside('owner', `/money/${agent.id}`);
  let sent = 0;
  await page.route('**/settlements', async (route) => {
    sent += 1;
    await route.fetch();
    await route.abort();
  });
  await write(page, '400');
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible();
  await page.unroute('**/settlements');
  await page.route('**/settlements', async (route) => {
    sent += 1;
    await new Promise((done) => setTimeout(done, 5_000));
    await route.continue();
  });
  await button(page, SEND).click();
  await button(page, SEND).click({ force: true });
  await expect(main(page)).toContainText(/ننتظر تأكيد مكتبة الأمل: 400/, { timeout: 15_000 });
  expect(sent).toBe(2);
  const written = await nawaina.query('select id from cash_handovers where agent_id = $1 and kind = $2', [
    agent.id,
    'settlement',
  ]);
  expect(written).toHaveLength(1);
});

test('AC-9 the owner changes the share for everybody after reading what changes, and what waits keeps its own', async ({
  page,
  nawaina,
  inside,
  boss,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'سامر النجار' });
  const waiting = await offerTopUp(nawaina, agent, captain, 1_000_00);
  await inside('owner', '/money?show=settings');
  await expect(main(page).getByLabel(/حصة الوكيل من كل شحن/)).toHaveValue('2');
  await expect(main(page)).toContainText(/شحن 1,000\sل\.س، يسلّمنا الوكيل/);
  await expect(button(page, 'راجع ثم اعتمد')).toHaveCount(0);
  await main(page)
    .getByLabel(/حصة الوكيل من كل شحن/)
    .fill('3.5');
  await expect(main(page)).toContainText('965');
  await button(page, 'راجع ثم اعتمد').click();
  const review = dialog(page, 'تعتمد هذا التغيير؟');
  await expect(review).toContainText('3.5% بدل 2%');
  await expect(review).toContainText('ما يخص الوكلاء يبدأ من الشحن التالي. كل شحن سابق يبقى على حصته.');
  await review.getByRole('button', { name: 'اعتمده', exact: true }).click();
  await expect(page.getByText('بدأ الآن.')).toBeVisible();
  const home = await homeOf(nawaina, agent);
  expect(home.agent.share).toBe(35);
  expect(home.topUps.find(({ id }) => id === waiting.id)?.shareRate).toBe(20);

  await main(page)
    .getByLabel(/أعلى شحن في المرة الواحدة/)
    .fill('0');
  await button(page, 'راجع ثم اعتمد').click();
  await expect(main(page)).toContainText(/من \d[\d,]* إلى \d[\d,]*/);
  await expect(dialog(page, 'تعتمد هذا التغيير؟')).toHaveCount(0);
  good(await office(nawaina, boss, 'POST', 'agent-settings', { share: 20 }));
});

test('AC-10 the accountant has no settings, support has only the decisions, and the owner switches both', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop();
  const captain = await paid(agent, 100_00);
  await inside('accountant', '/money');
  await expect(chip(page, 'الوكلاء')).toBeAttached();
  await expect(chip(page, 'العمولة والحدود')).toHaveCount(0);
  await go(page, '/money?show=settings');
  await expect(main(page)).toContainText('أرصدة الكباتن');
  await expect(main(page).getByLabel(/حصة الوكيل/)).toHaveCount(0);

  await page.context().clearCookies();
  await inside('support', '/money');
  // Since S-022 support corrects (MON-15): what waits for a decision, and the balance of one captain.
  await expect(title(page, 'المال')).toBeVisible();
  await expect(main(page)).toContainText('تصحيحات تنتظر موافقة ثانية');
  for (const sums of [
    'أرصدة الكباتن',
    'عند الوكلاء',
    'الوكلاء',
    'العمولة والحدود',
    'النقد في المكتب اليوم',
  ]) {
    await expect(main(page).getByText(sums, { exact: true })).toHaveCount(0);
  }
  await go(page, `/captains/${captain.id}`);
  await expect(main(page)).toContainText('أحمد الحلبي');
  await expect(chip(page, 'رصيده')).toBeVisible();

  await page.context().clearCookies();
  await inside('owner', '/team');
  const sees = page.getByRole('checkbox', { name: 'يرى الأرصدة وحسابات الوكلاء: المحاسب' });
  const changes = page.getByRole('checkbox', { name: 'يسجّل التسليم ويوقف الوكلاء: المحاسب' });
  await expect(sees).toBeChecked();
  await expect(changes).toBeChecked();
  await sees.click();
  await expect(page.getByText(/أوقف تسجيل التسليم أولًا/)).toBeVisible();
  await expect(sees).toBeChecked();
  await changes.click();
  await expect(changes).not.toBeChecked();
  await changes.click();
  await expect(changes).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'يسجّل التسليم ويوقف الوكلاء: الدعم' })).toHaveCount(0);
  expect(await nawaina.query("select 1 from staff where role = 'accountant'")).not.toHaveLength(0);
});

test('AC-10 whoever sees the money but may not change it has no buttons for it', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop();
  await paid(agent, 100_00);
  const owner = await inside('owner', '/money');
  const turn = async (isOn: boolean) => {
    const { switches } = good<{ switches: { role: string; permission: string; version: number }[] }>(
      await office(nawaina, owner, 'GET', 'permissions'),
    );
    const one = switches.find(
      ({ role, permission }) => role === 'accountant' && permission === 'changeMoney',
    );
    good(await office(nawaina, owner, 'PUT', 'permissions', { ...one, isOn }));
  };
  await turn(false);
  try {
    await page.context().clearCookies();
    await inside('accountant', '/money?show=agents');
    await expect(row(page, agent.shop).first()).toBeVisible();
    await expect(button(page, 'أضف وكيلًا')).toHaveCount(0);
    await openShop(page, agent);
    await expect(main(page)).toContainText('أخذ 100، حصته 2');
    for (const name of ['سجّل تسليمًا', 'عدّل', 'أوقفه']) await expect(button(page, name)).toHaveCount(0);
  } finally {
    await turn(true);
  }
});

test('AC-11 cash that is older than 7 days is marked, and the sums above equal the ledger', async ({
  page,
  nawaina,
  inside,
  boss,
  shop,
  paid,
}) => {
  const late = await shop({ shop: 'مكتبة متأخرة' });
  await paid(late, 500_00, 8);
  const good_ = await shop({ shop: 'مكتبة ملتزمة' });
  await paid(good_, 300_00);
  await inside('accountant', '/money');
  const sum = async (kind: string) => {
    const [found] = await nawaina.query<{ sum: string }>(
      `select sum(l.amount)::text as sum from ledger_lines l join ledger_accounts a on a.id = l.account_id
        where a.kind = $1`,
      [kind],
    );
    return new Intl.NumberFormat('en').format(Math.abs(Number(found?.sum)) / 100);
  };
  const stat = (name: string) => main(page).getByRole('group', { name });
  await expect(stat('أرصدة الكباتن')).toContainText(await sum('captain_balance'));
  await expect(stat('أرصدة الكباتن')).toContainText('مال الكباتن، وليس ربحًا');
  await expect(stat('عند الوكلاء')).toContainText(await sum('top_up_agent'));
  await expect(stat('عند الوكلاء')).toContainText(/تأخر/);
  await expect(stat('عمولة اليوم')).toContainText('0');
  // A test before this one may have run the check of the night or not.
  await expect(stat('الدفتر').getByText(/^(مطابق|لم يُفحص بعد)$/)).toBeVisible();
  await expect(main(page)).not.toContainText('غير مطابق');

  await chip(page, 'الوكلاء').check();
  const shops = main(page).getByRole('table').first().getByRole('row');
  await expect(shops.nth(1)).toContainText('تأخر');
  await expect(row(page, 'مكتبة ملتزمة')).not.toContainText('تأخر');
  // A part of it does not take the mark away.
  await settle(nawaina, boss, late, 100_00);
  await openShop(page, late);
  await expect(main(page)).toContainText('تأخر');
  await expect(main(page)).toContainText('كان عليه أن يسلّم قبل');
  await settle(nawaina, boss, late, 390_00);
  await page.reload();
  await expect(main(page)).toContainText('يعمل');
  await expect(main(page)).not.toContainText('كان عليه أن يسلّم قبل');
});

test('AC-11 when the check of the night found a difference, the page says it before everything else', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('accountant', '/money');
  const check = (differences: string) =>
    nawaina.query(
      `insert into ledger_checks (started_at, ended_at, accounts, entries, differences)
       values (clock_timestamp(), clock_timestamp(), 1, 1, $1)`,
      [differences],
    );
  const books = main(page).getByRole('group', { name: 'الدفتر' });
  await check('[{"what":"balance"}]');
  await page.reload();
  await expect(books.getByText('غير مطابق', { exact: true })).toBeVisible();
  await expect(main(page)).toContainText('رصيد في الدفتر لا يساوي مجموع سطوره.');
  await check('[]');
  await page.reload();
  await expect(books.getByText('مطابق', { exact: true })).toBeVisible();
});

test('AC-12 only here top-ups are opened and closed, and closing takes back what waits', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop();
  const captain = await newCaptain(nawaina, { name: 'باسل درويش' });
  const { id } = await offerTopUp(nawaina, agent, captain, 200_00);
  await inside('owner', '/money?show=settings');
  await expect(main(page)).toContainText('مفتوح');
  await button(page, 'أغلق الشحن').click();
  const closing = dialog(page, 'تغلق الشحن عند كل الوكلاء؟');
  await expect(closing).toContainText('الأرصدة والتسليم لا يتغيران.');
  await closing.getByRole('button', { name: 'أغلق الشحن', exact: true }).click();
  await expect(page.getByText('أُغلق الشحن.')).toBeVisible();
  await expect(main(page)).toContainText('متوقف');
  await expect(main(page)).toContainText('لا تفتحه للناس قبل جواب المحامي.');
  const home = await homeOf(nawaina, agent);
  expect(home.topUpsOpen).toBe(false);
  expect(home.topUps.find((one) => one.id === id)?.state).toBe('cancelled');
  expect((await moneyOf(nawaina, captain)).topUpsOpen).toBe(false);

  await button(page, 'افتح الشحن').click();
  await dialog(page, 'تفتح الشحن للناس؟').getByRole('button', { name: 'افتح الشحن', exact: true }).click();
  await expect(page.getByText('فُتح الشحن.')).toBeVisible();
  expect((await homeOf(nawaina, agent)).topUpsOpen).toBe(true);
});

test('AC-12 a stopped shop loses what waits, still owes, and works again after its return', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop({ shop: 'مكتبة موقوفة' });
  await paid(agent, 500_00);
  const { id } = await offerTopUp(nawaina, agent, await newCaptain(nawaina), 200_00);
  await inside('owner', `/money/${agent.id}`);
  await button(page, 'أوقفه').click();
  const stopping = dialog(page, 'توقف مكتبة موقوفة؟');
  await expect(stopping).toContainText(/يبقى عليه 490/);
  await stopping.getByRole('button', { name: 'أوقفه', exact: true }).click();
  await expect(main(page)).toContainText('متوقف');
  const home = await homeOf(nawaina, agent);
  expect(home.agent.isActive).toBe(false);
  expect(home.topUps.find((one) => one.id === id)?.state).toBe('cancelled');
  await expect(button(page, 'سجّل تسليمًا')).toBeVisible();
  await button(page, 'أعده إلى العمل').click();
  await dialog(page, 'تعيد مكتبة موقوفة إلى العمل؟')
    .getByRole('button', { name: 'أعده', exact: true })
    .click();
  await expect(main(page)).toContainText('يعمل');
  expect((await homeOf(nawaina, agent)).agent.isActive).toBe(true);
});

test('AC-11 captains are found by name or plate, and each line of a balance is on the page of its captain', async ({
  page,
  nawaina,
  inside,
  shop,
}) => {
  const agent = await shop({ shop: 'مكتبة الشهباء' });
  // What a balance is enough for is said only while something is taken from it.
  await setTerms(nawaina);
  const captain = await newCaptain(nawaina, { name: 'مروان شعبان' });
  await topUp(nawaina, agent, captain, 640_00);
  await inside('accountant', '/money');
  await page.getByLabel(/اسم الكابتن أو لوحته/).fill(captain.plate);
  const found = row(page, 'مروان شعبان');
  await expect(found).toHaveCount(1);
  await expect(found).toContainText('640');
  await expect(found).toContainText('يكفي');
  await page.getByLabel(/اسم الكابتن أو لوحته/).fill('لا أحد بهذا الاسم');
  await expect(main(page)).toContainText('لا كابتن هنا');
  await expect(main(page)).toContainText('جرّب جزءًا من الاسم أو رقم اللوحة.');
  await page.getByLabel(/اسم الكابتن أو لوحته/).fill('مروان');
  await found.getByRole('link').click();

  await expect(main(page)).toContainText('مروان شعبان');
  await expect(chip(page, 'رصيده')).toBeChecked();
  await expect(main(page)).toContainText('رصيده الآن');
  await expect(main(page)).toContainText('شحن من مكتبة الشهباء');
  await expect(main(page)).toContainText(/\+640/);
  await expect(main(page)).toContainText('لا يُمحى سطر. الخطأ يُصحح بسطر جديد يراه الكابتن.');
});

test('AC-11 a captain below zero stands first and has a filter of their own', async ({
  page,
  nawaina,
  inside,
}) => {
  const captain = await newCaptain(nawaina, { name: 'زياد الخطيب' });
  // A commission as the server of S-021 will write it.
  await nawaina.query('select post_ledger_entry($1::jsonb)', [
    JSON.stringify({
      ...{ idempotency_key: randomUUID(), position: 1, kind: 'commission' },
      ...{
        source_type: 'ride',
        source_id: randomUUID(),
        maker_type: 'system',
        used_values: { price: 150_00, rate: 80 },
      },
      occurred_at: new Date().toISOString(),
      lines: [
        { kind: 'captain_balance', owner_id: captain.id, amount: 12_00, currency: 'SYP' },
        { kind: 'commission_earned', owner_id: null, amount: -12_00, currency: 'SYP' },
      ],
    }),
  ]);
  await inside('accountant', '/money');
  const below = chip(page, /^تحت الصفر 1$/);
  await below.check();
  const only = row(page, 'زياد الخطيب');
  await expect(only).toContainText(/−12/);
  await expect(only).toContainText('تحت الصفر');
  await expect(main(page).getByRole('row')).toHaveCount(2);
});

test('AC-14 every page of the money by day and night, wide and narrow, loading, with an error and offline', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  test.slow();
  const agent = await shop({ shop: 'مكتبة الأمل الكبيرة للقرطاسية والهدايا' });
  const captain = await paid(agent, 4_990_00);
  await offerSettlement(nawaina, await inside('owner', '/money'), agent, 90_00);
  for (const { path, request, shows } of [
    { path: '/money', request: '**/v1/admin/money*', shows: 'أحمد الحلبي' },
    { path: '/money?show=agents', request: '**/v1/admin/agents', shows: agent.shop },
    { path: '/money?show=settings', request: '**/v1/admin/agent-settings', shows: 'الشحن عند الوكلاء' },
    { path: `/money/${agent.id}`, request: `**/v1/admin/agents/${agent.id}*`, shows: 'يسلّمه لنا' },
    {
      path: `/captains/${captain.id}?show=balance`,
      request: `**/captains/${captain.id}/balance*`,
      shows: 'رصيده الآن',
    },
  ]) {
    let answer = () => {};
    const answered = new Promise<void>((done) => {
      answer = done;
    });
    await page.route(request, async (route) => {
      await answered;
      await route.fulfill({ status: 500, body: '' });
    });
    await go(page, path);
    await expect(page.getByText('جارٍ التحميل…').first()).toBeAttached();
    await fits(page);
    answer();
    await expect(button(page, 'أعد المحاولة').first()).toBeVisible();
    await fits(page);
    await page.unroute(request);
    await button(page, 'أعد المحاولة').first().click();
    const content = main(page).getByText(shows).first();
    for (const size of [PC, PHONE]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme });
        await expect(content).toBeVisible();
        await fits(page);
      }
    }
    await page.context().setOffline(true);
    await expect(page.getByText(/بلا إنترنت\. ترى آخر ما وصل/)).toBeVisible();
    await expect(content).toBeVisible();
    await fits(page);
    await page.context().setOffline(false);
    await expect(page.getByText(/بلا إنترنت/)).toHaveCount(0);
  }
});

test('the log says who added a shop, wrote a settlement and closed the top-ups', async ({
  page,
  nawaina,
  inside,
  shop,
  paid,
}) => {
  const agent = await shop({ shop: 'مكتبة السجل' });
  await paid(agent, 500_00);
  const owner = await inside('owner', '/log', 'سليم المجرّب');
  await offerSettlement(nawaina, owner, agent, 300_00);
  await setTopUps(nawaina, owner, false);
  await setTopUps(nawaina, owner, true);
  await page.reload();
  await button(page, 'المال').last().click();
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.nth(0)).toContainText('فتح الشحن عند الوكلاء');
  await expect(rows.nth(1)).toContainText('أغلق الشحن عند الوكلاء');
  await expect(rows.nth(2)).toContainText(/سجّل تسليمًا من مكتبة السجل، A-\d+: 300/);
  await expect(rows.nth(3)).toContainText('أضاف وكيلًا: مكتبة السجل');
});
