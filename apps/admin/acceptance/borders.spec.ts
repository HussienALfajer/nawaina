// S-010, AC-15, AC-17 and AC-19: the owner draws the border of the city and the service area.
import {
  approveArea,
  approveTariff,
  BORDER,
  periods,
  RATES,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, map, mapIsReady, test } from './city.ts';
import { button, choiceNow, expect, PC } from './panel.ts';

const REVIEW = 'راجع ثم اعتمد';
const point = (page: Page, number: number) =>
  map(page).getByRole('button', { name: new RegExp(`^النقطة ${number} من`) });
const middle = async (page: Page, number: number) => {
  const box = await point(page, number).boundingBox();
  if (!box) throw new Error(`no point ${number}`);
  return [box.x + box.width / 2, box.y + box.height / 2] as [number, number];
};
const drag = async (page: Page, number: number, to: [number, number]) => {
  await page.mouse.move(...(await middle(page, number)));
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
  await page.mouse.up();
};
type Nawaina = Parameters<typeof openAccount>[0];
const count = async (nawaina: Nawaina) =>
  (await nawaina.query<{ count: number }>('select count(*)::int as count from city_areas'))[0]?.count;
const drawn = async (nawaina: Nawaina) => {
  const owner = await openAccount(nawaina);
  expect((await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA)).status).toBe(201);
  expect((await approveArea(nawaina, owner, 'cityBorder', BORDER)).status).toBe(201);
  return owner;
};

test('AC-19 the first borders: the service area, then the city inside it', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await inside('owner', '/borders');
  await mapIsReady(page);
  await expect(page.getByText('ابدأ بمنطقة الخدمة، ثم ارسم حدود المدينة داخلها.')).toBeVisible();
  await expect(button(page, 'منطقة الخدمة')).toHaveAttribute('aria-pressed', 'true');
  await button(page, REVIEW).click();
  await expect(page.getByText('الطلبات خارج الخط الجديد لن تُقبل.')).toBeVisible();
  await button(page, 'نعم، اعتمدها الآن').click();
  await expect(page.getByText('ابدأ بمنطقة الخدمة، ثم ارسم حدود المدينة داخلها.')).toHaveCount(0);
  expect(await count(nawaina)).toBe(1);

  // The menu has a button of the same name, for the page itself.
  await page.getByRole('main').getByRole('button', { name: 'حدود المدينة', exact: true }).click();
  await expect(page.getByText('داخل الخط سعر المدينة، وخارجه السعر الأعلى.')).toBeVisible();
  await mapIsReady(page);
  await button(page, REVIEW).click();
  await button(page, 'نعم، اعتمدها الآن').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  expect(await count(nawaina)).toBe(2);
  await fits(page);
});

test('AC-17 a line that crosses itself, or leaves the service area, shows where and cannot be approved', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await drawn(nawaina);
  await inside('owner', '/borders');
  await mapIsReady(page);
  await expect(button(page, 'لم يتغيّر شيء')).toHaveAttribute('aria-disabled', 'true');
  // The corner in the south west goes over the eastern side.
  const [southEast, northEast] = [await middle(page, 2), await middle(page, 3)];
  await drag(page, 1, [southEast[0] + 70, (southEast[1] + northEast[1]) / 2]);
  await expect(page.getByText('الخط يقطع نفسه عند العلامة الحمراء. أبعد النقاط عن بعضها.')).toBeVisible();
  await expect(map(page).getByRole('img', { name: 'هنا الخطأ', exact: true })).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);

  await button(page, 'تراجع').click();
  await expect(map(page).getByRole('img', { name: 'هنا الخطأ', exact: true })).toHaveCount(0);
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  // One corner goes far to the north, over the service area.
  for (let step = 0; step < 2; step += 1) await button(page, 'بعّد الخريطة').click();
  await mapIsReady(page);
  const [x, y] = await middle(page, 3);
  const top = (await map(page).boundingBox())?.y ?? 0;
  expect(y - top).toBeGreaterThan(60);
  await drag(page, 3, [x, top + 12]);
  await expect(
    page.getByText(
      'حدود المدينة تخرج من منطقة الخدمة عند العلامة الحمراء. أدخلها، أو وسّع منطقة الخدمة أولًا.',
    ),
  ).toBeVisible();
  await expect(map(page).getByRole('img', { name: 'هنا الخطأ', exact: true })).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);
  expect(await count(nawaina)).toBe(2);
});

test('AC-15 a known ride with old and new price before approving, by the keyboard alone', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  const owner = await drawn(nawaina);
  await approveTariff(nawaina, owner, periods({ ...RATES, kmOutside: 90_00 }));
  await inside('owner', '/borders');
  await mapIsReady(page);
  // Both eastern corners move to the west with the arrows, until the hospital lies outside: 7 long steps of 32 pixels
  // and 4 of 4. Every press draws the whole map, which is slow without a graphics card beside other tests.
  for (const number of [2, 3]) {
    await point(page, number).focus();
    for (let step = 0; step < 7; step += 1) await page.keyboard.press('Shift+ArrowLeft');
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('ArrowLeft');
  }
  await button(page, REVIEW).click();
  await expect(page.getByText('مثال: مسجد قباء إلى مستشفى الحكمة')).toBeVisible();
  await expect(page.getByText(/كان \d+، يصير \d+ ل\.س/)).toBeVisible();
  await expect(page.getByText('يسري على الطلبات الجديدة فقط.')).toBeVisible();
  // INV-8: this makes a price rise, so it is announced first.
  await expect(choiceNow(page)).toBeDisabled();
  await button(page, 'تراجع').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  expect(await count(nawaina)).toBe(2);
});

test('AC-19 a point is added in the longest side and taken away again, never below three', async ({
  page,
  nawaina,
  inside,
}) => {
  await drawn(nawaina);
  await inside('owner', '/borders');
  await mapIsReady(page);
  const points = map(page).getByRole('button', { name: /^النقطة/ });
  await expect(points).toHaveCount(4);
  await button(page, 'أضف نقطة').click();
  await expect(points).toHaveCount(5);
  await button(page, 'احذف نقطة').click();
  await button(page, 'احذف نقطة').click();
  await expect(points).toHaveCount(3);
  await expect(button(page, 'احذف نقطة')).toBeDisabled();
  await fits(page);
});
