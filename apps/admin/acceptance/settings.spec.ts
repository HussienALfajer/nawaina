// S-010, AC-19: the page «الإعدادات».
import type { Page } from '@playwright/test';
import { fits, test } from './city.ts';
import { button, expect, PC, title } from './panel.ts';

const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const now = async (nawaina: { query: (sql: string, values: unknown[]) => Promise<object[]> }, name: string) =>
  ((await nawaina.query('select setting_at($1) as value', [name]))[0] as { value: unknown }).value;
const REPLY = 'وقت الرد قبل توسيع البحث';

test.beforeEach(async ({ nawaina }) => {
  // Each worker has one database, and here every test begins with the values of the spec.
  await nawaina.query(`set session_replication_role = replica;
    delete from setting_changes where effective_at <> '-infinity'`);
});

test('AC-19 the values of the spec, one bar for all changes, and «احفظ» saves them together', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await inside('owner', '/settings');
  await expect(title(page, 'الإعدادات')).toBeVisible();
  for (const [name, value] of [
    ['كم كابتنًا يصله الطلب معًا؟', '3'],
    [REPLY, '15'],
    ['نتوقف عن البحث بعد', '90'],
    ['أبعد مسافة بين الكابتن والزبون', '3'],
    ['ينتظر الكابتن الزبون', '5'],
    ['محاولات رمز البداية', '5'],
    ['يعمل الرمز', '5'],
    ['محاولات قبل رمز جديد', '5'],
    ['رسائل للرقم الواحد في اليوم', '5'],
  ] as const) {
    await expect(field(page, name)).toHaveValue(value);
  }
  await field(page, REPLY).fill('20');
  await expect(page.getByText('تغيير واحد لم يُحفظ')).toBeVisible();
  await field(page, 'أبعد مسافة بين الكابتن والزبون').fill('4');
  await expect(page.getByText('تغييران لم يُحفظا')).toBeVisible();
  await field(page, 'ينتظر الكابتن الزبون').fill('6');
  await expect(page.getByText('3 تغييرات لم تُحفظ')).toBeVisible();
  expect(await now(nawaina, 'offerSeconds')).toBe(15);
  await button(page, 'احفظ').click();
  await expect(page.getByText('حُفظت، وتسري على الطلبات الجديدة.')).toBeVisible();
  await expect(page.getByText('3 تغييرات لم تُحفظ')).toHaveCount(0);
  expect(await now(nawaina, 'offerSeconds')).toBe(20);
  expect(await now(nawaina, 'pickupMaxMetres')).toBe(4000);
  await page.reload();
  await expect(field(page, REPLY)).toHaveValue('20');

  await field(page, REPLY).fill('30');
  await button(page, 'تراجع').click();
  await expect(field(page, REPLY)).toHaveValue('20');
  await fits(page);
});

test('AC-19 a value outside its range is refused with a sentence, and nothing is saved', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('owner', '/settings');
  await field(page, REPLY).fill('99');
  await expect(page.getByText('من 5 إلى 60.')).toBeVisible();
  await button(page, 'احفظ').click();
  await expect(field(page, REPLY)).toHaveValue('99');
  await expect(field(page, REPLY)).toHaveAttribute('aria-invalid', 'true');
  expect(await now(nawaina, 'offerSeconds')).toBe(15);
  await field(page, REPLY).fill('');
  await expect(page.getByText('من 5 إلى 60.')).toBeVisible();
  await fits(page);
});

test('AC-19 a message until midnight, and all new orders stopped with a reason and allowed again', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('owner', '/settings');
  await page.getByLabel('تظهر في أعلى الشاشة الرئيسية').fill('طريق السوق مغلق اليوم حتى 17:00');
  await expect(page.getByText('59 حرفًا باقيًا')).toBeVisible();
  await button(page, 'أظهرها حتى منتصف الليل').click();
  await expect(page.getByText('تظهر الآن حتى منتصف الليل.')).toBeVisible();
  expect(await now(nawaina, 'announcement')).toMatchObject({ text: 'طريق السوق مغلق اليوم حتى 17:00' });

  await button(page, 'أوقف الطلبات').click();
  const sheet = page.getByRole('dialog', { name: 'توقف الطلبات في كل المدينة؟' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'أوقفها الآن', exact: true })).toHaveCount(0);
  await sheet.getByText('الطرق غير آمنة').click();
  await sheet.getByRole('button', { name: 'أوقفها الآن', exact: true }).click();
  await expect(page.getByText('الطلبات متوقفة الآن، ويرى الزبائن السبب.')).toBeVisible();
  expect(await now(nawaina, 'ordersPaused')).toEqual({ reason: 'roads_unsafe' });
  await button(page, 'أعد الطلبات').click();
  await expect(button(page, 'أوقف الطلبات')).toBeVisible();
  expect(await now(nawaina, 'ordersPaused')).toBeNull();
});
