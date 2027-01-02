// What the acceptance criteria do not name: more rides than one page holds while new ones arrive, and a
// ride with everything that can be wrong with it. The answers are invented here.
import type { AdminRide, AdminRideRow } from '@nawaina/api-client';
import { button, expect, PC, PHONE, test, title } from '../acceptance/panel.ts';

const HERE = { longitude: 37.045, latitude: 36.586, name: 'مشفى أعزاز الوطني' };
const THERE = { longitude: 37.052, latitude: 36.592, name: null };
/** The panel believes only answers with this. */
const headers = { 'X-Request-Id': 'invented' };
const idOf = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const rideNumbered = (number: number): AdminRideRow => ({
  ...{ id: idOf(number), number: `N-${number}`, order: String(number), createdAt: new Date().toISOString() },
  ...{ customer: 'هدى المجرّبة', captain: null, from: HERE, to: THERE, price: 100_00 },
  ...{ state: 'cancelled', stopReason: null, isMarked: false },
});
const from = (newest: number, count: number) =>
  Array.from({ length: count }, (_, at) => rideNumbered(newest - at));

test('older rides stay below the newest while new ones arrive, each of them once', async ({
  page,
  inside,
}) => {
  await page.setViewportSize(PC);
  let newest = 1_300;
  await page.route('**/v1/admin/rides?*', (route) => {
    const before = new URL(route.request().url()).searchParams.get('before');
    const first = before ? Number(before) - 1 : newest;
    const last = first - 99;
    return route.fulfill({
      headers,
      json: { rides: from(first, 100), next: last > 1_101 ? String(last) : null, running: 0 },
    });
  });
  await inside('owner', '/rides');
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(100);
  await button(page, 'اعرض الأقدم').click();
  await expect(rows).toHaveCount(200);
  await expect(button(page, 'اعرض الأقدم')).toHaveCount(0);

  newest += 3;
  await expect(rows).toHaveCount(203);
  const numbers = await rows.locator('small[dir="ltr"]').allTextContents();
  expect(numbers).toEqual(from(newest, 203).map(({ number }) => number));

  // More than a page came at once: between the two parts something would be missing.
  newest += 500;
  await expect(rows).toHaveCount(100);
  await expect(button(page, 'اعرض الأقدم')).toBeVisible();
});

test('another choice on a slow connection: what it does not hold is never mixed with it', async ({
  page,
  inside,
}) => {
  await page.setViewportSize(PC);
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route('**/v1/admin/rides?*', async (route) => {
    const isCompleted = new URL(route.request().url()).searchParams.get('state') === 'completed';
    if (isCompleted) await answered;
    const rides = isCompleted
      ? from(1_200, 1).map((ride): AdminRideRow => ({ ...ride, state: 'completed' }))
      : from(1_300, 100);
    await route.fulfill({ headers, json: { rides, next: isCompleted ? null : '1201', running: 0 } });
  });
  await inside('owner', '/rides');
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(100);
  // Nobody pays for a ride that never began.
  await expect(rows.first()).toContainText('بلا أجرة');
  await expect(rows.first()).not.toContainText('ل.س');
  await page.getByRole('radio', { name: 'اكتملت' }).click();
  await expect(button(page, 'اعرض الأقدم')).toBeDisabled();
  answer();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('100 ل.س');
});

test('an address without a ride or with a wrong one leaves nobody in front of an empty page', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('owner', '/rides/');
  await expect(title(page, 'الرحلات')).toBeVisible();
  await expect(page).toHaveURL(/\/rides$/);
  await page.goto(`${nawaina.webUrl}/rides/N-1041`);
  await expect(page.getByText('لا توجد رحلة بهذا العنوان.')).toBeVisible();
});

const at = (minute: number) => `2026-12-27T08:${String(minute).padStart(2, '0')}:00.000Z`;
const event = (id: number, kind: string, minute: number, more = {}): AdminRide['events'][number] => ({
  ...{ id: String(id), kind, by: 'captain', at: at(minute), receivedAt: at(minute), captain: 'أحمد المجرّب' },
  ...{ metresAway: null, reason: null, amount: null, ...more },
});
const STOPPED: AdminRide = {
  ...{ id: idOf(1), number: 'N-1041', version: 9, state: 'completed', createdAt: at(0), vehicleType: 'taxi' },
  ...{ from: HERE, to: THERE, note: 'عند الباب الخلفي', price: 120_00, received: 120_00, endedBy: 'captain' },
  discount: 0,
  ...{ cash: { price: 120_00, waiting: 0, discount: 0, penalties: 0, due: 120_00 }, penalty: null },
  ...{ commission: { amount: 12_00, state: 'taken', needsSecond: false }, report: null },
  ...{ stopReason: 'customer_wants_out', isStopDisputed: true },
  marks: ['code_wrong_offline', 'place_unsure', 'reason_disputed', 'a_later_one'],
  customer: { name: 'هدى المجرّبة', hiddenNumber: '+963 ••• ••• 123' },
  captain: {
    ...{
      id: idOf(2),
      name: 'أحمد المجرّب',
      hiddenNumber: '+963 ••• ••• 456',
      vehicleType: 'taxi',
      model: 'كيا ريو',
    },
    ...{ colour: 'أصفر', plate: 'حلب 123456', position: null, positionAt: null },
  },
  ...{ lastCall: null, passedOn: [] },
  line: [HERE, THERE],
  track: [HERE],
  aleppo: null,
  tariff: {
    ...{ opening: 50_00, inside: { metres: 2_800, amount: 84_00 }, outside: { metres: 0, amount: 0 } },
    ...{ minutes: 6, minutesAmount: 18_00, minimum: 100_00, price: 150_00, startsAt: at(0), period: 'نهار' },
  },
  prices: [
    { why: 'order', price: 150_00, at: at(0) },
    { why: 'stopped', price: 120_00, at: at(20) },
  ],
  events: [
    event(1, 'ordered', 0, { by: 'customer' }),
    event(2, 'accepted', 1),
    event(3, 'arrived', 5, { metresAway: 40 }),
    event(4, 'code_wrong_offline', 7, { receivedAt: at(15) }),
    event(5, 'started', 7, { receivedAt: at(15) }),
    event(6, 'in_his_car', 16, { by: 'customer' }),
    event(7, 'stopped', 20, { amount: 120_00, reason: 'customer_wants_out' }),
    event(8, 'reason_disputed', 21, { by: 'customer' }),
    event(9, 'finished', 22, { amount: 120_00 }),
    event(10, 'a_later_kind', 23),
  ],
  rounds: [{ at: at(0), captains: 11, acceptedAfter: 12 }],
};

for (const screen of [PC, PHONE]) {
  test(`a ride that went wrong says what should be looked at, and its parts add up, at ${screen.width}`, async ({
    page,
    inside,
  }) => {
    await page.setViewportSize(screen);
    await page.route(`**/v1/admin/rides/${STOPPED.id}*`, (route) =>
      route.fulfill({ headers, json: STOPPED }),
    );
    await inside('owner', `/rides/${STOPPED.id}`);
    await expect(page.getByText('توقفت قبل الوجهة', { exact: true }).first()).toBeVisible();
    for (const text of [
      'بدأت الرحلة برمز خاطئ، وهاتف الكابتن بلا إنترنت.',
      // Nothing that a later server marks is swallowed.
      'a_later_one',
      'عند الباب الخلفي',
    ])
      await expect(page.getByText(text).first()).toBeVisible();

    const price = page.getByRole('region', { name: 'السعر وكيف حُسب' });
    // 50 + 84 + 18 = 152, and the price was 150.
    await expect(price).toContainText('−2');
    await expect(price.locator('.pair').filter({ hasText: 'السعر بعد التوقف' })).toContainText('120');

    const steps = page.getByRole('region', { name: 'ماذا حدث' }).getByRole('listitem');
    await expect(steps).toHaveCount(11);
    await expect(steps.nth(1)).toContainText('عُرضت على 11 كابتنًا');
    await expect(steps.nth(5)).toContainText('بدأت والرمز خاطئ');
    // The news of the wrong code and of the start came together, and is told once.
    await expect(steps.nth(4)).toContainText('وصلنا الخبر');
    await expect(steps.nth(5)).not.toContainText('وصلنا الخبر');
    await expect(steps.nth(10)).toContainText('a_later_kind');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(screen.width);
    if (process.env.PICTURES) {
      await page.setViewportSize({ ...screen, height: 2_300 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${process.env.PICTURES}/stopped-${screen.width}.png` });
    }
  });
}
