// S-010, AC-13 to AC-16 and AC-19: the owner enters the tariff, sees what it means, and approves it.
import { approveTariff, nextInSyria, type Period, periods, RATES } from '@nawaina/test-environment/city';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, test } from './city.ts';
import { button, expect, PC, PHONE } from './panel.ts';

const FIELDS = {
  opening: 'الفتح',
  kmInside: 'الكيلومتر داخل المدينة',
  kmOutside: 'الكيلومتر خارج المدينة',
  minute: 'الدقيقة',
  minimum: 'أقل أجرة',
} as const;
const field = (page: Page, name: keyof typeof FIELDS) => page.getByRole('textbox', { name: FIELDS[name] });
const ride = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name });
const IN_TOWN = 'مشوار 3 كم داخل أعزاز';
const FAR = 'قرية على 12 كم';
const SHORT = 'مشوار قصير 1 كم';
const REVIEW = 'راجع ثم اعتمد';

test('AC-15 AC-19 the first tariff: nothing is invented, every price is typed, and it may start now', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await inside('owner', '/tariff', 'سليم المجرّب');
  await expect(page.getByText('لا أسعار بعد.')).toBeVisible();
  for (const name of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) {
    await expect(field(page, name)).toHaveValue('');
  }
  await expect(button(page, 'اكتب كل الأسعار')).toHaveAttribute('aria-disabled', 'true');
  for (const [name, value] of Object.entries(RATES)) {
    await field(page, name as keyof typeof FIELDS).fill(String(value / 100));
  }
  // The night and the private car have none yet.
  await expect(button(page, 'اكتب كل الأسعار')).toBeVisible();
  await button(page, 'استعملها حيث لا سعر بعد').click();
  await button(page, 'سيارة خاصة').click();
  await expect(field(page, 'opening')).toHaveValue('50');
  await expect(ride(page, IN_TOWN)).toContainText('160 ل.س');
  await expect(ride(page, FAR)).toContainText('600 ل.س');
  await expect(ride(page, SHORT)).toContainText('100 ل.س');

  await button(page, REVIEW).click();
  await expect(page.getByText('تسري على الطلبات الجديدة فقط. الرحلات الجارية تبقى بسعرها.')).toBeVisible();
  await button(page, 'اعتمدها الآن').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  await expect(page.getByText('لا أسعار بعد.')).toHaveCount(0);
  const history = page.getByRole('list', { name: 'سجل التغييرات', exact: true });
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history).toContainText('سليم المجرّب');
  expect(await nawaina.query('select count(*)::int as count from tariff_rates')).toEqual([{ count: 4 }]);
  await fits(page);
});

test('AC-14 AC-15 old and new price, both warnings, «تراجع» changes nothing, and a rise waits for midnight', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await expect(field(page, 'kmInside')).toHaveValue('30');
  await field(page, 'kmInside').fill('45');
  // 50 + 3×45 + 8×3 = 209
  await expect(ride(page, IN_TOWN)).toContainText('210 ل.س');
  await expect(ride(page, IN_TOWN).locator('s')).toHaveText('160');
  await expect(
    page.getByText('تغيير كبير في: الكيلومتر داخل المدينة. كان 30 وصار 45. هل هذا مقصود؟'),
  ).toBeVisible();
  const cheaper = page.getByText('سعر الكيلومتر خارج المدينة أقل من داخلها. اتفقنا أن يكون أعلى.');
  await expect(cheaper).toHaveCount(0);
  await field(page, 'kmOutside').fill('44');
  await expect(cheaper).toBeVisible();

  await button(page, REVIEW).click();
  await button(page, 'تراجع').click();
  await expect(field(page, 'kmInside')).toHaveValue('30');
  await expect(field(page, 'kmOutside')).toHaveValue('45');
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  expect(await nawaina.query('select count(*)::int as count from tariffs')).toEqual([{ count: 1 }]);

  await field(page, 'kmInside').fill('31');
  await button(page, REVIEW).click();
  await expect(button(page, 'الآن')).toBeDisabled();
  await expect(page.getByText('السعر الذي يرتفع لا يبدأ الآن. نعلنه للزبائن قبل موعده.')).toBeVisible();
  await button(page, 'منتصف الليل').click();
  await button(page, 'اعتمدها لموعدها').click();
  await expect(page.getByText('تعرفة جديدة تنتظر موعدها')).toBeVisible();
  const [row] = await nawaina.query<{ starts_at: Date }>(
    'select starts_at from tariffs order by number desc',
  );
  expect(row?.starts_at.toISOString()).toBe(nextInSyria(0).toISOString());
});

test('AC-14 a price that only falls may start now', async ({ page, nawaina, inside }) => {
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await field(page, 'minute').fill('2');
  await button(page, REVIEW).click();
  await expect(button(page, 'الآن')).toBeEnabled();
  await button(page, 'الآن').click();
  await button(page, 'اعتمدها الآن').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  await expect(field(page, 'minute')).toHaveValue('2');
  const [row] = await nawaina.query<{ now: boolean }>(
    'select starts_at <= now() as now from tariffs order by number desc limit 1',
  );
  expect(row?.now).toBe(true);
  await fits(page);
});

test('AC-13 a minimum that no banknote pays, and two prices for one hour, cannot be approved', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await field(page, 'minimum').fill('95');
  await expect(page.getByText('أقل أجرة من مضاعفات 10 ل.س، لأنها أصغر ورقة نقدية.')).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);
  await field(page, 'minimum').fill('100');

  const add = async (name: string, from: string, to: string) => {
    await button(page, '+ فترة جديدة').click();
    await page.getByLabel('اسمها', { exact: true }).fill(name);
    await button(page, 'يوم واحد').click();
    await page.getByLabel('اليوم', { exact: true }).fill('2027-03-20');
    await page.getByLabel('من الساعة', { exact: true }).selectOption(from);
    await page.getByLabel('إلى الساعة', { exact: true }).selectOption(to);
    await button(page, 'أضف الفترة').click();
  };
  await add('ليلة العيد', '16:00', '24:00');
  await expect(page.getByRole('button', { name: /ليلة العيد/ })).toBeVisible();
  await add('سهرة', '23:00', '24:00');
  await expect(page.getByText('في هذا اليوم فترة أخرى في الساعات نفسها.')).toBeVisible();
  // What was typed stays for the correction.
  await expect(page.getByLabel('اسمها', { exact: true })).toHaveValue('سهرة');
  expect(await nawaina.query('select count(*)::int as count from tariffs')).toEqual([{ count: 1 }]);
});

test('AC-13 a new period of every day takes its hours from the others, so that no hour is left', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await button(page, '+ فترة جديدة').click();
  await page.getByLabel('اسمها', { exact: true }).fill('ذروة');
  await button(page, 'كل يوم').click();
  await page.getByLabel('من الساعة', { exact: true }).selectOption('16:00');
  await page.getByLabel('إلى الساعة', { exact: true }).selectOption('18:00');
  await button(page, 'أضف الفترة').click();
  await field(page, 'opening').fill('60');
  await button(page, REVIEW).click();
  await button(page, 'منتصف الليل').click();
  await button(page, 'اعتمدها لموعدها').click();
  await expect(page.getByText('تعرفة جديدة تنتظر موعدها')).toBeVisible();
  const all = await nawaina.query(
    `select p.name, p.from_minute, p.to_minute, r.opening::int from tariff_periods p
     join tariff_rates r on r.period_id = p.id and r.vehicle_type = 'taxi'
     where p.tariff_id = (select id from tariffs order by number desc limit 1) order by p.from_minute`,
  );
  expect(all).toEqual([
    { name: 'نهار', from_minute: 360, to_minute: 960, opening: 50_00 },
    { name: 'ذروة', from_minute: 960, to_minute: 1080, opening: 60_00 },
    { name: 'نهار', from_minute: 1080, to_minute: 1320, opening: 50_00 },
    { name: 'ليل', from_minute: 1320, to_minute: 360, opening: 50_00 },
  ]);
});

test('AC-16 whoever approves second hears that somebody else approved meanwhile', async ({
  page,
  nawaina,
  inside,
}) => {
  const other = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  const first = (await (await approveTariff(nawaina, other)).json()) as { tariff: { id: string } };
  await inside('owner', '/tariff');
  await field(page, 'minute').fill('2');
  await button(page, REVIEW).click();
  const theirs: Period[] = periods({ ...RATES, opening: 45_00 });
  expect((await approveTariff(nawaina, other, theirs, 'now', first.tariff.id)).status).toBe(201);
  // Their opening amount fell, so ours of before would rise at once.
  await button(page, 'منتصف الليل').click();
  await button(page, 'اعتمدها لموعدها').click();
  await expect(page.getByText(/اعتمد هدى المجرّبة تعرفة أخرى أثناء عملك/)).toBeVisible();
  const history = page.getByRole('list', { name: 'سجل التغييرات', exact: true });
  await expect(history.getByRole('listitem')).toHaveCount(3);
});

test('AC-19 what was typed stays when saving fails, and is sent once', async ({ page, nawaina, inside }) => {
  await page.setViewportSize(PHONE);
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await field(page, 'minute').fill('2');
  await button(page, REVIEW).click();
  await button(page, 'الآن').click();
  let lose = true;
  const keys: (string | undefined)[] = [];
  await page.route('**/v1/admin/tariffs', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(route.request().headers()['idempotency-key']);
    if (!lose) return route.continue();
    lose = false;
    // The server has it, and the answer is lost on the way back.
    await route.fetch();
    await route.abort();
  });
  await button(page, 'اعتمدها الآن').click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible();
  await expect(field(page, 'minute')).toHaveValue('2');
  await button(page, 'اعتمدها الآن').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  expect(await nawaina.query('select count(*)::int as count from tariffs')).toEqual([{ count: 2 }]);
});
