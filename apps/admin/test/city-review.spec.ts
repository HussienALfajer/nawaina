// S-010: what its reviews found on a slow or lost connection and in work that overlaps.
import {
  approveArea,
  approveTariff,
  BORDER,
  importPlaces,
  type Point,
  placesOfAzaz,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { map, mapIsReady, test } from '../acceptance/city.ts';
import { button, choiceNow, expect, PC, PHONE } from '../acceptance/panel.ts';

const REVIEW = 'راجع ثم اعتمد';
const minute = (page: Page) => page.getByRole('textbox', { name: 'الدقيقة' });
/** Something that the test itself ends. */
const held = () => {
  let release = () => {};
  const until = new Promise<void>((done) => {
    release = done;
  });
  return { until, release };
};

test('a preview that did not arrive can be asked for again, and then approved', async ({
  page,
  nawaina,
  inside,
}) => {
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await page.route('**/v1/admin/tariffs/preview', (route) => route.abort());
  await minute(page).fill('2');
  await button(page, REVIEW).click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible();
  await page.unroute('**/v1/admin/tariffs/preview');
  await button(page, 'أعد المحاولة').click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toHaveCount(0);
  await button(page, 'اعتمدها الآن').click();
  await expect(page.getByText('اعتُمدت، وتسري من الآن.')).toBeVisible();
});

test('INV-11 until the page has been read again nothing is approved twice, and a lost page is no lost approval', async ({
  page,
  nawaina,
  inside,
}) => {
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await minute(page).fill('2');
  await button(page, REVIEW).click();
  await expect(button(page, 'اعتمدها الآن')).toBeVisible();
  const { until, release } = held();
  let sent = 0;
  await page.route('**/v1/admin/tariffs', async (route) => {
    if (route.request().method() === 'POST') {
      sent += 1;
      return route.continue();
    }
    await until;
    return route.abort();
  });
  const approve = page.locator('main .button', { hasText: 'اعتمدها الآن' });
  await approve.click();
  await expect(page.getByText('اعتُمدت، وتسري من الآن.')).toBeVisible();
  await page.locator('main .button[data-busy="true"]').click({ force: true });
  await minute(page).fill('1.5');
  release();
  await expect(page.getByText('لم يصل آخر تحديث لهذه الصفحة')).toBeVisible();
  await expect(page.getByText('لم تفتح هذه الصفحة.')).toHaveCount(0);
  // What was typed meanwhile is still there, as the next change.
  await expect(minute(page)).toHaveValue('1.5');
  expect(sent).toBe(1);
  await page.unroute('**/v1/admin/tariffs');
  await button(page, 'أعد المحاولة').click();
  await expect(page.getByText('لم يصل آخر تحديث لهذه الصفحة')).toHaveCount(0);
  await expect(minute(page)).toHaveValue('1.5');
});

test('INV-8 a border that waits is replaced by its correction, and the page says which one counts', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  const owner = await openAccount(nawaina);
  await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
  await approveArea(nawaina, owner, 'cityBorder', BORDER);
  await approveTariff(nawaina, owner);
  // Too small by mistake, and it waits for midnight.
  const small = BORDER.map(({ longitude, latitude }) => ({
    longitude: Math.min(longitude, 37.05),
    latitude,
  }));
  await approveArea(nawaina, owner, 'cityBorder', small, 'midnight');
  await inside('owner', '/borders');
  await mapIsReady(page);
  for (const number of [2, 3]) {
    await map(page)
      .getByRole('button', { name: new RegExp(`^النقطة ${number} من`) })
      .focus();
    for (let step = 0; step < 8; step += 1) await page.keyboard.press('Shift+ArrowRight');
  }
  await button(page, REVIEW).click();
  await expect(choiceNow(page)).toBeEnabled();
  await expect(page.getByText(/ينتظر موعده، وسيحل محلها في .+ 00:00/)).toBeVisible();
  await button(page, 'منتصف الليل').click();
  await expect(page.getByText('تحل محل ما كان ينتظر هذا الموعد.')).toBeVisible();
  await button(page, 'اعتمدها لموعدها').click();
  await expect(page.getByText('اعتُمدت، وتبدأ في موعدها.')).toBeVisible();
  const waiting = await nawaina.query(
    `select st_xmax(area::geometry) > 37.05 as corrected from city_areas
     where id = area_at('azaz', 'cityBorder', now() + interval '2 days')`,
  );
  expect(waiting).toEqual([{ corrected: true }]);
});

test('INV-8 a border that rises because of a colleague offers a later start', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  const owner = await openAccount(nawaina);
  await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
  await approveArea(nawaina, owner, 'cityBorder', BORDER);
  await approveTariff(nawaina, owner);
  await inside('owner', '/borders');
  await mapIsReady(page);
  await map(page)
    .getByRole('button', { name: /^النقطة 3 من/ })
    .focus();
  await page.keyboard.press('Shift+ArrowRight');
  await button(page, REVIEW).click();
  await expect(button(page, 'نعم، اعتمدها الآن')).toBeVisible();
  await expect(button(page, 'منتصف الليل')).toHaveCount(0);
  // The price of the known ride stays, and is still told.
  await expect(page.locator('.pair').filter({ hasText: 'مثال: ' }).locator('b')).toHaveText(/^\d+ ل\.س$/);
  const wider = BORDER.map(({ longitude, latitude }) => ({
    longitude: longitude > 37.05 ? 37.12 : longitude,
    latitude,
  }));
  await approveArea(nawaina, owner, 'cityBorder', wider);
  await button(page, 'نعم، اعتمدها الآن').click();
  await button(page, 'منتصف الليل').click();
  await button(page, 'اعتمدها لموعدها').click();
  await expect(page.getByText('اعتُمدت، وتبدأ في موعدها.')).toBeVisible();
});

test('a corner outside the enlarged map comes into view and moves by one step', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  const owner = await openAccount(nawaina);
  await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
  await approveArea(nawaina, owner, 'cityBorder', BORDER);
  await inside('owner', '/borders');
  await mapIsReady(page);
  for (let press = 0; press < 3; press += 1) {
    await button(page, 'قرّب الخريطة').click();
    await mapIsReady(page);
  }
  const asked = page.waitForRequest('**/v1/admin/areas/preview');
  await map(page)
    .getByRole('button', { name: /^النقطة 3 من/ })
    .focus();
  await page.keyboard.press('ArrowLeft');
  const { points } = (await asked).postDataJSON() as { points: Point[] };
  const [now, before] = [points[2] as Point, BORDER[2] as Point];
  expect(now.longitude).toBeLessThan(before.longitude);
  expect(before.longitude - now.longitude).toBeLessThan(0.001);
  expect(Math.abs(now.latitude - before.latitude)).toBeLessThan(0.0001);
});

test('what is typed while the settings are saved stays', async ({ page, nawaina, inside }) => {
  // Each worker has one database, and another test may have saved the same number before.
  await nawaina.query(`set session_replication_role = replica;
    delete from setting_changes where effective_at <> '-infinity'`);
  await inside('owner', '/settings');
  const { until, release } = held();
  await page.route('**/v1/admin/settings', async (route) => {
    if (route.request().method() === 'POST') await until;
    await route.continue();
  });
  await page.getByLabel(/^وقت الرد قبل توسيع البحث/).fill('20');
  await button(page, 'احفظ').click();
  await page.getByLabel(/^رقم «اتصل بنا»/).fill('0999000111');
  release();
  await expect(page.getByText('حُفظت، وتسري على الطلبات الجديدة.')).toBeVisible();
  await expect(page.getByLabel(/^رقم «اتصل بنا»/)).toHaveValue('0999000111');
  await expect(page.getByText('تغيير واحد لم يُحفظ')).toBeVisible();
});

test('a new place beside a chosen one: the map stays, and answers given meanwhile stay too', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await importPlaces(nawaina, await placesOfAzaz(nawaina));
  await inside('owner', '/places');
  await mapIsReady(page);
  const rows = page.getByRole('main').getByRole('listitem');
  await rows.nth(1).getByRole('button', { name: 'أين هو؟' }).click();
  const pin = page.locator('.at-point:has(.map-pin)');
  await expect(pin).toBeAttached();
  await mapIsReady(page);
  const box = await map(page).boundingBox();
  if (!box) throw new Error('no map');
  await page.mouse.click(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40);
  const name = page.getByLabel('اسم المكان الجديد', { exact: true });
  await name.fill('عيادة المجرّب');
  await mapIsReady(page);
  const stands = await pin.evaluate((element) => element.getBoundingClientRect());
  expect(Math.abs(stands.x - (box.x + box.width / 2 + 60))).toBeLessThan(2);

  const { until, release } = held();
  await page.route('**/v1/admin/landmarks', async (route) => {
    if (route.request().method() === 'POST') await until;
    await route.continue();
  });
  await button(page, 'أضف المكان').click();
  await rows.first().getByRole('button', { name: 'صحيح', exact: true }).click();
  await expect(page.getByText('راجعت 1 من 92.')).toBeVisible();
  release();
  await expect(page.getByText('راجعت 2 من 93.')).toBeVisible();
});

test('on a small phone no corner of the border begins below the buttons of the map', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PHONE);
  const owner = await openAccount(nawaina);
  await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
  await approveArea(nawaina, owner, 'cityBorder', BORDER);
  await inside('owner', '/borders');
  await mapIsReady(page);
  const boxOf = async (name: string | RegExp) => {
    const box = await map(page).getByRole('button', { name }).boundingBox();
    if (!box) throw new Error(`no ${name}`);
    return box;
  };
  const buttons = await boxOf('بعّد الخريطة');
  for (const number of [1, 2, 3, 4]) {
    const corner = await boxOf(new RegExp(`^النقطة ${number} من`));
    // The place to press is wider than what is drawn, so its middle and the drawn half count.
    expect(corner.x + corner.width / 2 - 12).toBeGreaterThanOrEqual(buttons.x + buttons.width);
  }
});
