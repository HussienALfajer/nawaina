// S-016, AC-15 to AC-18, AC-22 and AC-23: the page «الفريق».
import { office } from '@nawaina/test-environment/captains';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { button, expect, PC, PHONE, test, title } from './panel.ts';

const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const sheet = (page: Page) => page.getByRole('dialog');
const newEmail = () => `invited-${crypto.randomUUID().slice(0, 8)}@example.com`;

test('AC-15 the owner invites somebody and copies a link that is shown once', async ({
  page,
  context,
  inside,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize(PC);
  const owner = await inside('owner', '/team', 'سليم');
  await expect(title(page, 'الفريق')).toBeVisible();
  // Other tests of this worker made owners of the same name.
  await expect(row(page, 'أنت')).toContainText('سليم');

  await button(page, 'أضف شخصًا').click();
  await sheet(page).getByLabel('اسمه').fill('هبة');
  await sheet(page).getByLabel('بريده').fill(owner.email);
  await sheet(page).getByText('الدعم', { exact: true }).click();
  await sheet(page).getByRole('button', { name: 'اصنع الرابط' }).click();
  await expect(sheet(page).getByText('هذا البريد لشخص في الفريق')).toBeVisible();
  await sheet(page).getByLabel('بريده').fill(newEmail());
  await sheet(page).getByRole('button', { name: 'اصنع الرابط' }).click();
  await expect(sheet(page)).toContainText('الرابط جاهز');
  await sheet(page).getByRole('button', { name: 'انسخ الرابط' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/open#\S+$/);
  await page.keyboard.press('Escape');
  await expect(row(page, 'هبة')).toContainText('الدعم');
  await page.reload();
  await expect(row(page, 'هبة')).toBeVisible();
  expect(await page.content()).not.toContain(link.split('#')[1]);

  const other = await context.browser()?.newContext();
  if (!other) throw new Error('This browser opens no second window');
  const opened = await other.newPage();
  await opened.goto(link);
  await expect(opened.getByText('هبة').first()).toBeVisible();
  await other.close();
});

test('AC-16 a page that somebody lost disappears without a new sign-in', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await inside('support', '/captains', 'ريم');
  await expect(title(page, 'الكباتن')).toBeVisible();
  const owner = await openAccount(nawaina, 'owner', 'سليم');
  const change = { role: 'support', permission: 'readCaptains' };
  const { body } = await office(nawaina, owner, 'GET', 'permissions');
  const { version } = (body.switches as { role: string; permission: string; version: number }[]).find(
    (one) => one.role === 'support' && one.permission === 'readCaptains',
  ) as { version: number };
  expect(
    (await office(nawaina, owner, 'PUT', 'permissions', { ...change, isOn: false, version })).status,
  ).toBe(200);
  try {
    // Whatever they press next: the server refuses, and the page leaves the menu.
    await page.getByLabel('ابحث عن كابتن').fill('أحمد');
    await expect(title(page, 'الرحلات')).toBeVisible();
    await expect(page.getByRole('button', { name: 'الكباتن' })).toHaveCount(0);
  } finally {
    await office(nawaina, owner, 'PUT', 'permissions', { ...change, isOn: true, version: version + 1 });
  }
});

test('AC-17 and AC-18 stop, return and a new phone', async ({ page, nawaina, inside }) => {
  await page.setViewportSize(PC);
  const nour = await openAccount(nawaina, 'support', 'نور');
  await inside('owner', '/team', 'سليم');
  const nours = row(page, 'نور');
  await nours.getByRole('button', { name: 'أوقفه' }).click();
  await expect(nours).toContainText('موقوف');
  expect((await office(nawaina, nour, 'GET', 'captains')).status).toBe(401);
  await nours.getByRole('button', { name: 'أعده' }).click();
  await expect(nours).toContainText('يعمل');
  await nours.getByRole('button', { name: 'غيّر هاتفه' }).click();
  await sheet(page).getByRole('button', { name: 'اصنع الرابط' }).click();
  await expect(sheet(page)).toContainText('الرابط جاهز');
  await page.keyboard.press('Escape');
  await nours.getByRole('button', { name: 'غيّر عمله' }).click();
  await sheet(page).getByText('المحاسب', { exact: true }).click();
  await sheet(page).getByRole('button', { name: 'غيّر عمله' }).click();
  await expect(nours).toContainText('المحاسب');
});

test('AC-22 whoever is late with a permission reads it, and sees the new table', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  const owner = await inside('owner', '/team', 'سليم');
  const box = page.getByRole('checkbox', { name: 'يصحّح أسماء الأماكن: الدعم' });
  await expect(box).not.toBeChecked();
  const change = { role: 'support', permission: 'changePlaces' };
  const now = async (who: Staff) =>
    ((await office(nawaina, who, 'GET', 'permissions')).body.switches as Record<string, unknown>[]).find(
      (one) => one.role === 'support' && one.permission === 'changePlaces',
    ) as { version: number };
  const { version } = await now(owner);
  await office(nawaina, owner, 'PUT', 'permissions', { ...change, isOn: true, version });
  await page.getByText('يصحّح أسماء الأماكن', { exact: true }).waitFor();
  await box.click();
  await expect(page.getByText('تغيّرت هذه الصلاحية قبل قليل. هذا حالها الآن.')).toBeVisible();
  await expect(box).toBeChecked();
  await office(nawaina, owner, 'PUT', 'permissions', { ...change, isOn: false, version: version + 1 });
  // The owner cannot lose anything, and what is only the owner's has no box.
  await expect(page.getByRole('checkbox', { name: /المالك/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /الأسعار|السجل/ })).toHaveCount(0);
});

test('AC-23 by day and night, wide and narrow, with a long name, loading, with an error and offline', async ({
  page,
  context,
  nawaina,
  inside,
}) => {
  await openAccount(nawaina, 'accountant', 'عبد الرحمن محيي الدين الشيخ إبراهيم');
  await inside('owner', '/team', 'سليم');
  for (const size of [PC, { width: 390, height: 844 }, PHONE]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme });
      await expect(row(page, 'عبد الرحمن')).toBeVisible();
      await expect(title(page, 'من يستطيع ماذا؟')).toBeVisible();
      await fits(page);
    }
  }
  await page.route('**/v1/admin/staff', (route) => route.fulfill({ status: 500, body: '' }));
  await page.reload();
  await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
  await page.unroute('**/v1/admin/staff');
  await button(page, 'أعد المحاولة').click();
  await expect(row(page, 'عبد الرحمن')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText('بلا إنترنت', { exact: false }).first()).toBeVisible();
  await expect(row(page, 'عبد الرحمن')).toBeVisible();
  await button(page, 'أضف شخصًا').click();
  await sheet(page).getByLabel('اسمه').fill('هبة');
  await sheet(page).getByLabel('بريده').fill(newEmail());
  await expect(sheet(page).getByRole('button', { name: 'اصنع الرابط' })).toHaveCount(0);
  await expect(sheet(page).getByRole('button', { name: /إنترنت/ })).toHaveAttribute('aria-disabled', 'true');
  await context.setOffline(false);
});
