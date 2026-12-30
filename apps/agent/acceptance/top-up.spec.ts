// S-020: a shop takes cash from a captain, on the page that opens in the browser of its own phone.
import { good, office } from '@nawaina/test-environment/captains';
import {
  addAgent,
  entriesOf,
  homeOf,
  letHandoverAge,
  say,
  setTopUps,
  topUp,
} from '@nawaina/test-environment/money';
import { codesFor, inventedNumber } from '@nawaina/test-environment/phones';
import { newCaptain } from '@nawaina/test-environment/rides';
import { button, expect, lookUp, send, test, words } from './world.ts';

test('AC-1 an agent signs in with number and code, and stays inside after opening the page again', async ({
  page,
  world: { nawaina, owner },
}) => {
  const phone = inventedNumber();
  await addAgent(nawaina, owner, { shop: 'مكتبة الأمل', phone });
  await page.goto(nawaina.webUrl);
  const number = page.getByLabel('رقم الهاتف', { exact: true });
  await number.fill(inventedNumber());
  await button(page, 'أرسل الرمز').click();
  await expect(words(page, /هذا الرقم ليس لوكيل/)).toBeVisible();

  // As people write it here.
  await number.fill(phone.replace('+963', '0'));
  await button(page, 'أرسل الرمز').click();
  await expect(page.getByRole('heading', { name: 'اكتب الرمز' })).toBeVisible();
  await expect.poll(() => codesFor(nawaina, phone).length).toBe(1);
  const right = codesFor(nawaina, phone)[0] ?? '';
  const field = page.getByLabel('الرمز', { exact: true });
  await field.fill(right === '123456' ? '654321' : '123456');
  await expect(words(page, /الرمز غير صحيح/)).toBeVisible();
  await field.fill(right);
  await expect(page.getByRole('heading', { name: 'مكتبة الأمل' })).toBeVisible();
  await expect(words(page, 'كيف تشحن لكابتن؟')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'مكتبة الأمل' })).toBeVisible();

  await button(page, 'حسابي').click();
  await button(page, 'اخرج من هذا الهاتف').click();
  await expect(page.getByLabel('رقم الهاتف', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('رقم الهاتف', { exact: true })).toBeVisible();
});

test('AC-1 a stopped agent gets in, reads why, and has no button to top up', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await expect(button(page, 'اشحن لكابتن')).toBeVisible();
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}/stop`, { version: agent.version }));
  await expect(words(page, 'حسابك متوقف، فلا تستطيع الشحن.')).toBeVisible();
  await expect(button(page, /^اشحن لكابتن/)).toHaveCount(0);
});

test('AC-2 the agent sees whose number it is, or that nobody has it, and hears when the looks are used up', async ({
  page,
  atShop,
  nawaina,
}) => {
  const agent = await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, inventedNumber());
  await expect(words(page, /لا يوجد كابتن بهذا الرقم/)).toBeVisible();
  await page.getByLabel('رقم هاتف الكابتن').fill(captain.number.replace('+963', '0'));
  await button(page, 'التالي').click();
  await expect(words(page, 'أحمد الحلبي')).toBeVisible();
  await expect(words(page, captain.plate)).toBeVisible();

  await nawaina.query('insert into agent_lookups (agent_id) select $1::uuid from generate_series(1, 58)', [
    agent.id,
  ]);
  await button(page, 'رجوع').click();
  await button(page, 'التالي').click();
  await expect(words(page, 'بحثت كثيرًا اليوم. اتصل بنا.')).toBeVisible();
});

test('AC-3 a top-up of 1,000 waits for the captain, and then the shop owes 980', async ({
  page,
  atShop,
  nawaina,
}) => {
  const agent = await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await expect(button(page, 'اكتب المبلغ أولًا')).toBeVisible();
  const amount = page.getByLabel('المبلغ', { exact: true });
  await amount.fill('6000');
  await expect(words(page, /أعلى مبلغ في المرة الواحدة 5,000/)).toBeVisible();
  await amount.fill('105');
  await expect(button(page, 'اكتب مبلغًا ينتهي بصفر')).toBeVisible();
  await button(page, '1,000').click();
  await expect(words(page, /حصتك منها/)).toContainText('20 ل.س');
  await button(page, 'أرسل إلى أحمد ليؤكد').click();
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await expect(words(page, 'ينتهي الطلب بعد')).toBeVisible();

  const [waiting] = (await homeOf(nawaina, agent)).topUps;
  expect(waiting).toMatchObject({ amount: 1_000_00, state: 'waiting' });
  expect(await entriesOf(nawaina, waiting?.id ?? '')).toEqual([]);
  good(await say(nawaina, captain, waiting?.id ?? '', 'confirm'));
  await expect(page.getByRole('heading', { name: 'أكّد أحمد' })).toBeVisible();
  await expect(words(page, /دخلت .* في رصيده/)).toContainText('1,000');
  await expect(page.getByText('980', { exact: false }).first()).toBeVisible();
  await button(page, 'تمام').click();
  await expect(words(page, 'تسلّمه لنوينا')).toBeVisible();
  await expect(words(page, /أخذت .*وحصتك منها/)).toContainText('20');
  await expect(words(page, 'سلّمه قبل')).toBeVisible();
});

test('AC-4 a refusal, a cancellation and 15 minutes each say what to do with the cash', async ({
  page,
  atShop,
  nawaina,
}) => {
  const agent = await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  const waiting = async () => (await homeOf(nawaina, agent)).topUps[0]?.id ?? '';
  await lookUp(page, captain.number);
  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  good(await say(nawaina, captain, await waiting(), 'decline'));
  await expect(page.getByRole('heading', { name: 'قال أحمد: ليس هذا المبلغ' })).toBeVisible();
  await expect(words(page, /لم يدخل شيء في رصيده\. عدّ المال معه/)).toBeVisible();
  await button(page, 'اكتب المبلغ من جديد').click();
  await expect(page.getByLabel('المبلغ', { exact: true })).toHaveValue('');

  await send(page, 300, 'أحمد');
  await button(page, 'ألغِ الطلب').click();
  await expect(page.getByRole('heading', { name: 'ألغيت الطلب' })).toBeVisible();
  await expect(words(page, /إن أخذت منه 300\sل\.س، فأعدها إليه/)).toBeVisible();
  await button(page, 'اكتب المبلغ من جديد').click();

  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await letHandoverAge(nawaina, await waiting(), 16 * 60);
  // Nobody tells the page about time that passed, so it asks by itself.
  await page.reload();
  await expect(page.getByRole('heading', { name: agent.shop })).toBeVisible();
  await expect(words(page, 'ننتظر تأكيد')).toHaveCount(0);
  await expect(words(page, 'لا شيء عليك الآن.').or(words(page, 'هنا ترى ما عليك بعد كل شحن.'))).toBeVisible();
});

test('AC-4 an agent who went back to the home page reads there that it was refused, until it is read', async ({
  page,
  atShop,
  nawaina,
}) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await button(page, 'رجوع').click();
  await expect(button(page, /ننتظر تأكيد أحمد/)).toBeVisible();
  const [row] = await nawaina.query<{ id: string }>(
    `select id from cash_handovers where captain_id = $1 and state = 'waiting'`,
    [captain.id],
  );
  good(await say(nawaina, captain, row?.id ?? '', 'decline'));
  const ended = button(page, /قال أحمد: ليس هذا المبلغ/);
  await expect(ended).toContainText(/300\sل\.س، لم يدخل شيء في رصيده/);
  await page.reload();
  await ended.click();
  await expect(words(page, /عدّ المال معه/)).toBeVisible();
  await button(page, 'أعدت له المال').click();
  await expect(words(page, 'تسلّمه لنوينا')).toBeVisible();
  await expect(ended).toHaveCount(0);
  await page.reload();
  await expect(words(page, 'تسلّمه لنوينا')).toBeVisible();
  await expect(ended).toHaveCount(0);
});

test('AC-4 the page itself says when the time is over, and sends the same amount again', async ({
  page,
  atShop,
  nawaina,
}) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await page.clock.install();
  await lookUp(page, captain.number);
  await send(page, 250, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  const [row] = await nawaina.query<{ id: string }>(
    `select id from cash_handovers where captain_id = $1 and state = 'waiting'`,
    [captain.id],
  );
  await letHandoverAge(nawaina, row?.id ?? '', 16 * 60);
  await page.clock.runFor(16 * 60_000);
  await expect(page.getByRole('heading', { name: 'انتهى الوقت' })).toBeVisible();
  await button(page, 'أرسله من جديد').click();
  await expect(page.getByLabel('المبلغ', { exact: true })).toHaveValue('250');
});

test('a captain who has another amount to confirm is said, and the home page leads back to one that waits', async ({
  page,
  atShop,
  nawaina,
}) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await page.goBack();
  await button(page, /ننتظر تأكيد أحمد/).click();
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await button(page, 'رجوع').click();
  await button(page, 'اشحن لكابتن آخر').click();
  await page.getByLabel('رقم هاتف الكابتن').fill(captain.number);
  await button(page, 'التالي').click();
  await expect(button(page, 'ينتظر أحمد تأكيد مبلغ آخر')).toBeVisible();
});

test('AC-6 when the answer is lost, sending again shows the same top-up and writes no second one', async ({
  page,
  atShop,
  nawaina,
}) => {
  // Only what is sent here brings an answer.
  await page.route('**/v1/agent/live', (route) => route.abort());
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  let sent = 0;
  await page.route('**/v1/agent/home', (route) => route.abort());
  await page.route('**/v1/agent/top-ups', async (route) => {
    sent += 1;
    if (sent > 1) return route.continue();
    await route.fetch();
    return route.abort();
  });
  await send(page, 300, 'أحمد');
  await expect(words(page, /تعذّر الوصول إلى نوينا/)).toBeVisible();
  await button(page, 'أرسل إلى أحمد ليؤكد').click();
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  expect(sent).toBe(2);
  const rows = await nawaina.query('select id from cash_handovers where captain_id = $1', [captain.id]);
  expect(rows).toHaveLength(1);
});

test('AC-6 when only the answer is lost, the live line shows the top-up that was written', async ({
  page,
  atShop,
  nawaina,
}) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await page.route('**/v1/agent/top-ups', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
});

test('AC-6 while an answer takes 5 seconds the amount is sent once', async ({ page, atShop, nawaina }) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  let sent = 0;
  await page.route('**/v1/agent/top-ups', async (route) => {
    sent += 1;
    await new Promise((done) => setTimeout(done, 5_000));
    await route.continue();
  });
  await send(page, 300, 'أحمد');
  const press = button(page, 'أرسل إلى أحمد ليؤكد');
  await expect(press).toHaveAttribute('data-busy', 'true');
  await press.click({ force: true });
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible({ timeout: 15_000 });
  expect(sent).toBe(1);
});

test('without any answer the page says so after its time limit, and the amount is still there', async ({
  page,
  atShop,
  nawaina,
}) => {
  await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await page.route('**/v1/agent/top-ups', () => {});
  await send(page, 300, 'أحمد');
  await expect(words(page, /تعذّر الوصول إلى نوينا/)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByLabel('المبلغ', { exact: true })).toHaveValue('300');
});

test('without internet the page says that nobody knows the answer yet, and shows it when the line is back', async ({
  page,
  context,
  atShop,
  nawaina,
}) => {
  const agent = await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  await lookUp(page, captain.number);
  await send(page, 300, 'أحمد');
  await expect(words(page, 'ننتظر أن يؤكد على هاتفه')).toBeVisible();
  await context.setOffline(true);
  await expect(words(page, /لا نعرف إن أكّد\. لا ترسل المبلغ مرة ثانية/)).toBeVisible();
  await expect(words(page, 'لا تأخذ مالًا من كابتن آخر حتى يعود الإنترنت.')).toBeVisible();
  good(await say(nawaina, captain, (await homeOf(nawaina, agent)).topUps[0]?.id ?? '', 'confirm'));
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'أكّد أحمد' })).toBeVisible({ timeout: 15_000 });

  await button(page, 'تمام').click();
  await context.setOffline(true);
  await expect(words(page, /بلا إنترنت\. هذا آخر ما وصل إلى هاتفك، \d\d:\d\d\./)).toBeVisible();
  await expect(page.getByText('294', { exact: false }).first()).toBeVisible();
  await context.setOffline(false);
});

test('AC-12 while top-ups are closed the page says so, before the first one with other words', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 100_00);
  await setTopUps(nawaina, owner, false);
  try {
    await page.reload();
    await expect(words(page, 'الشحن متوقف الآن.')).toBeVisible();
    await expect(words(page, 'لا تأخذ مالًا من أحد.')).toBeVisible();
    await expect(button(page, /^اشحن لكابتن/)).toHaveCount(0);
    await page.route('**/v1/agent/live', (route) => route.abort());
    await page.route('**/v1/agent/home', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), hasBegun: false } });
    });
    await page.reload();
    await expect(words(page, 'لم يبدأ الشحن بعد.')).toBeVisible();
  } finally {
    await setTopUps(nawaina, owner, true);
  }
});
