// S-020: the shop hands the cash over to the office, and says so on its own phone.
import { good, office } from '@nawaina/test-environment/captains';
import { homeOf, letHandoverAge, offerSettlement, settle, topUp } from '@nawaina/test-environment/money';
import { newCaptain } from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { button, expect, test, words } from './world.ts';

/** Only the question itself: it lies over the page. */
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name });

test('AC-8 what the shop owes falls only when it confirms, and a part is possible', async ({
  page,
  atShop,
  nawaina,
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 1_000_00);
  await expect(words(page, '980')).toBeVisible();
  const accountant = await openAccount(nawaina, 'accountant', 'هدى');
  await offerSettlement(nawaina, accountant, agent, 500_00);
  const asked = sheet(page, 'هل سلّمت المبلغ؟');
  await expect(asked).toContainText('500');
  await expect(asked).toContainText('هدى');
  // What would be left, before the answer.
  await expect(asked).toContainText('480');
  expect((await homeOf(nawaina, agent)).owes).toBe(980_00);
  await button(page, 'نعم، سلّمت 500').click();
  const done = sheet(page, 'سُجّل التسليم');
  await expect(done).toContainText('بقي عليك');
  await expect(done).toContainText('480');
  await button(page, 'تمام').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await homeOf(nawaina, agent)).owes).toBe(480_00);
  await page.reload();
  await expect(page.getByRole('heading', { name: agent.shop })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('AC-6 when the answer to «نعم» is lost, pressing again counts the settlement once', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  await page.route('**/v1/agent/live', (route) => route.abort());
  await page.route('**/v1/agent/settlements/*/confirm', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await offerSettlement(nawaina, owner, agent, 200_00);
  await page.reload();
  const asked = sheet(page, 'هل سلّمت المبلغ؟');
  await expect(asked).toBeVisible();
  // From here on only the pressing speaks, not what the page asks by itself.
  await page.route('**/v1/agent/home', (route) => route.abort());
  await button(page, 'نعم، سلّمت 200').click();
  await expect(asked).toContainText('تعذّر الوصول إلى نوينا');
  await page.unroute('**/v1/agent/settlements/*/confirm');
  await button(page, 'نعم، سلّمت 200').click();
  await expect(sheet(page, 'سُجّل التسليم')).toContainText('290');
  expect((await homeOf(nawaina, agent)).owes).toBe(290_00);
});

test('AC-4 a refusal, a request that the office took back and 15 minutes each say what to do', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  const first = await offerSettlement(nawaina, owner, agent, 200_00);
  await button(page, 'لا، ليس هذا المبلغ').click();
  await expect(sheet(page, 'لم يتغير حسابك')).toContainText('اطلب من الموظف كتابة المبلغ الصحيح.');
  await button(page, 'تمام').click();

  const second = await offerSettlement(nawaina, owner, agent, 200_00);
  await expect(sheet(page, 'هل سلّمت المبلغ؟')).toBeVisible();
  good(await office(nawaina, owner, 'POST', `settlements/${second.id}/cancel`, {}));
  await expect(sheet(page, 'ألغى الموظف الطلب')).toContainText(/إن سلّمت 200\sل\.س، فلا تغادر/);
  await button(page, 'تمام').click();

  const third = await offerSettlement(nawaina, owner, agent, 200_00);
  await expect(sheet(page, 'هل سلّمت المبلغ؟')).toBeVisible();
  // All three, so that the last one stays the last one.
  for (const { id } of [first, second, third]) await letHandoverAge(nawaina, id, 16 * 60);
  await button(page, 'نعم، سلّمت 200').click();
  await expect(sheet(page, 'لم يتغير حسابك')).toContainText('مرّت 15 دقيقة بلا جواب');
  expect((await homeOf(nawaina, agent)).owes).toBe(490_00);
});

test('MON-18 a new question of the office never takes the place of the one under the finger', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  // Without its live line the page asks by itself, and this test decides when it hears.
  await page.route('**/v1/agent/live', (route) => route.abort());
  await page.reload();
  const first = await offerSettlement(nawaina, owner, agent, 400_00);
  await expect(button(page, 'نعم، سلّمت 400')).toBeVisible({ timeout: 20_000 });
  // What stood under the finger, frame by frame.
  await page.evaluate(() => {
    const stood: { text: string; from: number }[] = [];
    Object.assign(window, { stood });
    const look = () => {
      const buttons = [...document.querySelectorAll('dialog[open] button')];
      const text = buttons.map((one) => one.textContent ?? '').find((one) => one.startsWith('نعم')) ?? '';
      if (stood.at(-1)?.text !== text) stood.push({ text, from: performance.now() });
      requestAnimationFrame(look);
    };
    look();
  });
  // The page hears only of the second.
  let hears = () => {};
  const written = new Promise<void>((resolve) => {
    hears = resolve;
  });
  await page.route('**/v1/agent/home', async (route) => {
    await written;
    await route.continue();
  });
  good(await office(nawaina, owner, 'POST', `settlements/${first.id}/cancel`, {}));
  await offerSettlement(nawaina, owner, agent, 100_00);
  hears();
  await expect(button(page, 'نعم، سلّمت 100')).toBeVisible({ timeout: 20_000 });
  const stood = await page.evaluate(
    () => (window as unknown as { stood: { text: string; from: number }[] }).stood,
  );
  expect(stood.map(({ text }) => text)).toEqual(['نعم، سلّمت 400', '', 'نعم، سلّمت 100']);
  expect((stood[2]?.from ?? 0) - (stood[1]?.from ?? 0)).toBeGreaterThan(300);
  await button(page, 'نعم، سلّمت 100').click();
  await expect(sheet(page, 'سُجّل التسليم')).toContainText('390');
});

test('without internet the question waits, and says what it needs', async ({
  page,
  context,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  await offerSettlement(nawaina, owner, agent, 200_00);
  const asked = sheet(page, 'هل سلّمت المبلغ؟');
  await expect(asked).toBeVisible();
  await context.setOffline(true);
  await expect(asked).toContainText('نحتاج إلى الإنترنت لنسجل جوابك.');
  await expect(button(page, 'لا، ليس هذا المبلغ')).toHaveCount(0);
  await context.setOffline(false);
  await button(page, 'نعم، سلّمت 200').click();
  await expect(sheet(page, 'سُجّل التسليم')).toBeVisible();
});

test('AC-11 cash older than 7 days is said, and the statement shows every line with its day', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  const written = await topUp(nawaina, agent, captain, 1_000_00);
  await settle(nawaina, owner, agent, 300_00);
  await expect(words(page, 'تأخر التسليم.')).toHaveCount(0);
  await letHandoverAge(nawaina, written.id, 8 * 24 * 3600);
  await page.reload();
  await expect(words(page, 'تأخر التسليم.')).toBeVisible();
  await expect(words(page, 'سلّمه قبل')).toHaveCount(0);

  await expect(words(page, /أخذت 1,000، حصتك 20/)).toBeVisible();
  await button(page, /أحمد الحلبي/).click();
  const line = page.getByRole('dialog');
  await expect(line).toContainText('980');
  await expect(line).toContainText('1,000');
  await line.getByRole('button', { name: 'أغلق' }).click();

  await button(page, 'حسابي').click();
  const account = sheet(page, agent.shop);
  await expect(account).toContainText('قرب مدرسة مخترعة');
  await expect(account).toContainText('9:00 إلى 21:00');
  await expect(account).toContainText('2%');
});
