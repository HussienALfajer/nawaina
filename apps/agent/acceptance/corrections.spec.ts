// S-022, AC-5: what a shop reads when the office takes a wrong top-up or a wrong settlement back.
import { good } from '@nawaina/test-environment/captains';
import { close, correct, corrected } from '@nawaina/test-environment/corrections';
import { homeOf, offerSettlement, settle, topUp } from '@nawaina/test-environment/money';
import { newCaptain } from '@nawaina/test-environment/rides';
import { openAccount } from '@nawaina/test-environment/staff';
import { expect, fits, test, words } from './world.ts';

test('AC-5 a wrong top-up leaves the account with its share, and both lines stay', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina, { name: 'سامر النجار' }), 100_00);
  const wrong = await topUp(nawaina, agent, await newCaptain(nawaina, { name: 'أحمد الحلبي' }), 150_00);
  await expect(words(page, '245')).toBeVisible();
  good(await correct(nawaina, owner, { handoverId: wrong.id }, 'كتب الوكيل مبلغًا أكبر'));
  await page.reload();
  await expect(words(page, '98')).toBeVisible();
  await page.getByRole('button', { name: /أُلغي شحن أحمد/ }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('كان الشحن');
  await expect(sheet).toContainText('حصتك التي ذهبت معه');
  await expect(sheet).toContainText('كتب الوكيل مبلغًا أكبر');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^أحمد الحلبي/ }).click();
  await expect(sheet).toContainText('أُلغي هذا السطر بسطر جديد فوقه.');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page);
});

test('AC-5 a day whose only top-up is taken back while the page is open has no sum any more', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  const { id } = await topUp(nawaina, agent, await newCaptain(nawaina, { name: 'أحمد الحلبي' }), 100_00);
  const sum = page.getByText(/أخذت 100، حصتك 2/);
  await expect(sum).toBeVisible({ timeout: 10_000 });
  good(await correct(nawaina, owner, { handoverId: id }));
  await expect(page.getByRole('button', { name: /أُلغي شحن أحمد/ })).toBeVisible({ timeout: 10_000 });
  await expect(sum).toHaveCount(0);
});

test('AC-5 a wrong settlement comes back onto the account', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  const { id } = await settle(nawaina, owner, agent, 400_00);
  const asked = await corrected(nawaina, owner, { handoverId: id }, 'تسليم وكيل آخر');
  expect(asked.state).toBe('waiting');
  expect((await homeOf(nawaina, agent)).owes).toBe(90_00);
  good(await close(nawaina, await openAccount(nawaina, 'accountant', 'هدى'), asked.id, 'approve'));
  await page.reload();
  await expect(words(page, '490')).toBeVisible();
  await page.getByRole('button', { name: /أُلغي تسليم/ }).click();
  await expect(page.getByRole('dialog')).toContainText('تسليم وكيل آخر');
});

test('AC-5 below zero the page says that it is theirs, and frightens nobody', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  const { id } = await topUp(nawaina, agent, await newCaptain(nawaina), 100_00);
  await settle(nawaina, owner, agent, 90_00);
  good(await correct(nawaina, owner, { handoverId: id }));
  await page.reload();
  await expect(words(page, 'لك عند نوينا')).toBeVisible();
  await expect(words(page, '90')).toBeVisible();
  await expect(words(page, 'نحسبه من الشحن القادم.')).toBeVisible();
});

test('AC-5 what they owe became less while a settlement waited: they read why nothing was written', async ({
  page,
  atShop,
  world: { nawaina, owner },
}) => {
  const agent = await atShop();
  const { id } = await topUp(nawaina, agent, await newCaptain(nawaina), 100_00);
  await offerSettlement(nawaina, owner, agent, 90_00);
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('90', { timeout: 10_000 });
  good(await correct(nawaina, owner, { handoverId: id }));
  await sheet.getByRole('button', { name: /^نعم/ }).click();
  await expect(sheet).toContainText('صار ما عليك أقل من هذا المبلغ أثناء الانتظار، فلم نسجل التسليم.');
  expect((await homeOf(nawaina, agent)).owes).toBe(0);
});
