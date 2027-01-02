// S-029: what the owner does for the road to Aleppo and for the right door: «أعزاز وحلب» of the prices, «حدود حلب»,
// the doors of a place, the three numbers of the settings, the lines of the log and the page of one ride.
// AC-3, AC-10, AC-11 and AC-12.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  addPlace,
  announced,
  chosen,
  drawAleppo,
  GARAGE,
  HOUSE_FURTHER,
  MIDDLE,
  openAleppo,
  priceOf,
  savedDoors,
  tablesAt,
  UNIVERSITY,
} from '@nawaina/test-environment/aleppo';
import { importPlaces, nextInSyria } from '@nawaina/test-environment/city';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  at,
  good,
  HERE,
  newCaptain,
  newCustomer,
  openCity,
  order,
  rideOf,
  ring,
  works,
} from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, test as inCity, map, mapIsReady } from './city.ts';
import { button, choiceNow, expect, PC, PHONE, title } from './panel.ts';

const test = inCity.extend<{ owner: Staff }, { environment: TestEnvironment }>({
  // A customer asks for a price here too, with a code that only a server in development shows.
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, city: true, development: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  owner: async ({ nawaina, empty: _ }, use) => {
    await nawaina.query(`set session_replication_role = replica;
      delete from setting_changes where effective_at <> '-infinity'`);
    const owner = await openAccount(nawaina, 'owner', 'مالك المدينة');
    await openCity(nawaina, owner);
    await use(owner);
  },
});

const PRICES = '/tariff?show=aleppo';
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const taxiTo = (page: Page, point: string) => field(page, `${point}، تكسي`);
const ownCarTo = (page: Page, point: string) => field(page, `${point}، خاصة`);
const FURTHER = 'كل كيلومتر أبعد من أقرب نقطة';
const PENALTY = 'تعويض الإلغاء أو الغياب في رحلة حلب';
const REVIEW = 'راجع ثم أعلن';
const ANNOUNCE = 'أعلن الأسعار';
const example = (page: Page) => page.getByRole('region', { name: 'مثال', exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'كل ما سيتغيّر' });
const before = (page: Page) => page.getByRole('list', { name: 'ما أُعلن من قبل', exact: true });
const tables = async (nawaina: TestEnvironment) =>
  (await nawaina.query<{ count: number }>('select count(*)::int as count from aleppo_tables'))[0]?.count;

test('AC-3 the first prices to Aleppo: points from its places, an example of the server, and the same number in the app', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  await drawAleppo(nawaina, owner);
  await addPlace(nawaina, owner, 'كراجات حلب', GARAGE, 'bus_station');
  await addPlace(nawaina, owner, 'جامعة حلب', UNIVERSITY, 'university');
  // A place of Azaz is no point of this table.
  await addPlace(nawaina, owner, 'سوق أعزاز', MIDDLE, 'market');
  await inside('owner', '/tariff', 'سليم المجرّب');
  await button(page, 'أعزاز وحلب').click();
  await expect(page.getByText('لا أسعار إلى حلب بعد.')).toBeVisible();

  await button(page, 'أضف نقطة').click();
  await expect(button(page, 'سوق أعزاز')).toHaveCount(0);
  await button(page, 'كراجات حلب').click();
  await taxiTo(page, 'كراجات حلب').fill('900');
  await expect(page.getByText('أكمل الأسعار أولًا')).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);
  await ownCarTo(page, 'كراجات حلب').fill('760');
  await field(page, FURTHER).fill('30');
  await field(page, PENALTY).fill('200');

  // The same numbers as for a customer: 900, and 3 km further 90 more.
  await taxiTo(page, 'كراجات حلب').fill('900');
  await button(page, 'بيت أبعد 3 كم').click();
  await expect(example(page)).toContainText('990 ل.س');
  await button(page, 'بيت أقرب 4 كم').click();
  await expect(example(page)).toContainText('لا ينقص');
  await expect(example(page)).not.toContainText('990');

  await button(page, REVIEW).click();
  await expect(sheet(page)).toContainText('كراجات حلب، تكسي');
  await expect(
    sheet(page).getByText('يراه الكباتن والزبائن اليوم. الطلبات المرسلة قبله تبقى بسعرها.'),
  ).toBeVisible();
  await choiceNow(page).click();
  await sheet(page).getByRole('button', { name: ANNOUNCE, exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText('لا أسعار إلى حلب بعد.')).toHaveCount(0);
  await expect(before(page).locator('> li')).toHaveCount(1);
  await expect(before(page)).toContainText('سليم المجرّب');
  const khaled = await newCustomer(nawaina);
  expect(await priceOf(nawaina, khaled, { to: HOUSE_FURTHER })).toMatchObject({ price: 990_00 });
  await fits(page);

  // The card below leads to the border of the same road.
  await page.getByRole('button', { name: /^حدود حلب/ }).click();
  await expect(title(page, 'حدود المدينة')).toBeVisible();
  await expect(button(page, 'حدود حلب')).toHaveAttribute('aria-pressed', 'true');
});

test('AC-3 a price that rises waits, a large change is asked about, «تراجع» changes nothing, and the log holds both', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  await openAleppo(nawaina, owner);
  await inside('owner', PRICES);
  await expect(taxiTo(page, 'كراجات حلب')).toHaveValue('900');
  await expect(page.getByText('44.8 كم')).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);

  await taxiTo(page, 'كراجات حلب').fill('905');
  await expect(page.getByText('اكتب سعرًا ينتهي بصفر.')).toBeVisible();
  await expect(button(page, REVIEW)).toHaveCount(0);
  await taxiTo(page, 'كراجات حلب').fill('1500');
  await button(page, REVIEW).click();
  await expect(sheet(page).getByText('كراجات حلب، تكسي: كان 900 وصار 1,500. هل هذا مقصود؟')).toBeVisible();
  await expect(choiceNow(page)).toBeDisabled();
  await page.keyboard.press('Escape');
  await button(page, 'تراجع').click();
  await expect(taxiTo(page, 'كراجات حلب')).toHaveValue('900');
  expect(await tables(nawaina)).toBe(1);

  // A point less may make a door dearer, so it waits too.
  await button(page, 'احذف مطار حلب').click();
  await taxiTo(page, 'جامعة حلب').fill('940');
  await button(page, REVIEW).click();
  await expect(sheet(page)).toContainText('مطار حلب');
  await expect(choiceNow(page)).toBeDisabled();
  await sheet(page).getByRole('button', { name: 'منتصف الليل', exact: true }).click();
  await sheet(page).getByRole('button', { name: ANNOUNCE, exact: true }).click();
  await expect(page.getByText(/أسعار جديدة تنتظر موعدها/)).toBeVisible();
  const { waiting, inForce } = await tablesAt(nawaina, owner);
  expect(waiting[0]?.startsAt).toBe(nextInSyria(0).toISOString());
  expect(inForce?.points).toHaveLength(3);
  expect(waiting[0]?.points).toHaveLength(2);

  await page.goto(new URL('/log', page.url()).href);
  const line = page.getByRole('table').locator('tbody tr').first();
  await expect(line).toContainText('أسعار حلب');
  await expect(line).toContainText('جامعة حلب، تكسي 940 بدل 950');
  await expect(line).toContainText('مطار حلب');
});

test('AC-3 what was typed stays when the answer is lost and without internet, and is announced once', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PHONE);
  await openAleppo(nawaina, owner);
  await inside('owner', PRICES);
  await field(page, FURTHER).fill('25');
  await page.context().setOffline(true);
  await expect(field(page, FURTHER)).toHaveValue('25');
  await expect(button(page, REVIEW)).toHaveCount(0);
  await expect(page.getByText('لا يوجد إنترنت. لم يُعلن شيء.')).toBeVisible();
  await page.context().setOffline(false);

  await button(page, REVIEW).click();
  await choiceNow(page).click();
  let lose = true;
  const keys: (string | undefined)[] = [];
  await page.route('**/v1/admin/prices/aleppo', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(route.request().headers()['idempotency-key']);
    if (!lose) return route.continue();
    lose = false;
    // The server has it, and the answer is lost on the way back.
    await route.fetch();
    await route.abort();
  });
  const go = sheet(page).getByRole('button', { name: ANNOUNCE, exact: true });
  await go.click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible();
  await go.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(field(page, FURTHER)).toHaveValue('25');
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  expect(await tables(nawaina)).toBe(2);
  await fits(page);
});

test('AC-3 whoever announces second hears that somebody else did it meanwhile', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  const { draft } = await openAleppo(nawaina, owner);
  const other = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  await inside('owner', PRICES);
  await field(page, FURTHER).fill('20');
  await announced(nawaina, other, { ...draft, furtherKm: 28_00 });
  await button(page, REVIEW).click();
  await choiceNow(page).click();
  await sheet(page).getByRole('button', { name: ANNOUNCE, exact: true }).click();
  await expect(page.getByText(/أعلن هدى المجرّبة أسعارًا أخرى أثناء عملك/)).toBeVisible();
  await expect(before(page).locator('> li')).toHaveCount(3);
});

const HOSPITAL = at(37.0505, 36.584);
const hospital = async (nawaina: TestEnvironment, owner: Staff, name = 'مستشفى الحكمة') => {
  const { id } = await addPlace(nawaina, owner, name, HOSPITAL, 'hospital');
  await savedDoors(nawaina, owner, id, {
    place: HOSPITAL,
    doors: [
      { name: 'المدخل الرئيسي', ...at(37.0503, 36.5836) },
      { name: 'باب الإسعاف', ...at(37.0512, 36.5843) },
    ],
  });
  return id;
};
/** The main entrance first. */
const doorIds = async (nawaina: TestEnvironment, id: string) =>
  (
    await nawaina.query<{ id: string }>(
      'select id from landmark_doors where landmark_id = $1 order by number',
      [id],
    )
  ).map((door) => door.id);
/** A press this far from the middle of the map, in pixels. */
const pressMap = async (page: Page, right: number, down: number) => {
  await map(page).scrollIntoViewIfNeeded();
  const box = await map(page).boundingBox();
  if (!box) throw new Error('no map');
  await page.mouse.click(box.x + box.width / 2 + right, box.y + box.height / 2 + down);
};
const doorsOf = (nawaina: TestEnvironment, id: string) =>
  nawaina.query<{ name: string; x: number; y: number; is_hidden: boolean }>(
    `select name, is_hidden, st_x(place::geometry) as x, st_y(place::geometry) as y
     from landmark_doors where landmark_id = $1 order by name`,
    [id],
  );

for (const size of [PC, PHONE]) {
  test(`AC-10 AC-11 at ${size.width}: a place is moved, a door is added, moved and hidden, all saved together and in the log`, async ({
    page,
    nawaina,
    inside,
    owner,
  }) => {
    await page.setViewportSize(size);
    // A name of its own, because the log keeps the lines of the test before.
    const its = `مستشفى الحكمة ${size.width}`;
    const id = await hospital(nawaina, owner, its);
    await inside('owner', '/places');
    await button(page, 'أبوابه').click();
    await expect(page).toHaveURL(new RegExp(`/places/${id}$`));
    await expect(title(page, its)).toBeVisible();
    await mapIsReady(page);

    // Without a name there is nothing to add.
    await button(page, 'أضفه ثم ضعه على الخريطة').click();
    await expect(page.getByText('اكتب اسم الباب أولًا.')).toBeVisible();
    await page.getByLabel('باب جديد', { exact: true }).fill('باب العيادات');
    await button(page, 'أضفه ثم ضعه على الخريطة').click();
    await expect(page.getByText('اضغط الخريطة لتنقل «باب العيادات».')).toBeVisible();
    // Nobody has shown where it is, and nothing is made up.
    await expect(page.getByText('لم تضعه على الخريطة بعد')).toBeVisible();
    await expect(button(page, 'احفظ')).toBeDisabled();
    await pressMap(page, 40, 30);
    await button(page, 'تم').click();
    await button(page, 'انقل المكان').click();
    await pressMap(page, -25, -20);
    await button(page, 'تم').click();
    await button(page, 'أخفِ باب الإسعاف').click();
    await expect(page.getByText('لا يراه الزبون')).toBeVisible();
    await expect(page.getByText('تغييرات لم تُحفظ')).toBeVisible();
    // Nothing of it is the server's yet.
    expect(await doorsOf(nawaina, id)).toHaveLength(2);

    await button(page, 'احفظ').click();
    await expect(page.getByText('حُفظت. تصل إلى هواتف الزبائن حين تتصل بالإنترنت.')).toBeVisible();
    await expect(page.getByText('تغييرات لم تُحفظ')).toHaveCount(0);
    const doors = await doorsOf(nawaina, id);
    expect(doors.map(({ name, is_hidden }) => [name, is_hidden])).toEqual([
      ['المدخل الرئيسي', false],
      ['باب الإسعاف', true],
      ['باب العيادات', false],
    ]);
    const added = doors.find(({ name }) => name === 'باب العيادات');
    expect(Math.abs((added?.x ?? 0) - HOSPITAL.longitude)).toBeLessThan(0.006);
    const [moved] = await nawaina.query<{ x: number }>(
      'select st_x(place::geometry) as x from landmarks where id = $1',
      [id],
    );
    expect(moved?.x).not.toBeCloseTo(HOSPITAL.longitude, 6);
    await fits(page);

    await page.goto(new URL('/log', page.url()).href);
    const lines = page.getByRole('table').locator('tbody tr');
    await expect(lines.filter({ hasText: `نُقل المكان: ${its}` })).toHaveCount(1);
    await expect(lines.filter({ hasText: `باب جديد: باب العيادات، ${its}` })).toHaveCount(1);
    await expect(lines.filter({ hasText: `أُخفي الباب: باب الإسعاف، ${its}` })).toHaveCount(1);
  });
}

test('AC-11 two people at one place: what the other one moved stays, and a door can be put with the keyboard', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  const id = await hospital(nawaina, owner);
  await inside('owner', `/places/${id}`);
  await mapIsReady(page);
  await page.getByLabel('باب جديد', { exact: true }).fill('باب العيادات');
  await button(page, 'أضفه ثم ضعه على الخريطة').click();
  await map(page).getByRole('button', { name: 'باب العيادات. حرّكه بالأسهم.' }).focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByText('لم تضعه على الخريطة بعد')).toHaveCount(0);

  const [main] = await doorIds(nawaina, id);
  const other = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  const moved = at(HOSPITAL.longitude, HOSPITAL.latitude + 0.0008);
  await savedDoors(nawaina, other, id, {
    place: moved,
    doors: [{ id: main as string, ...at(37.0508, 36.5838) }],
  });
  await button(page, 'احفظ').click();
  await expect(page.getByText('حُفظت. تصل إلى هواتف الزبائن حين تتصل بالإنترنت.')).toBeVisible();
  const [place] = await nawaina.query<{ y: number }>(
    'select st_y(place::geometry) as y from landmarks where id = $1',
    [id],
  );
  expect(place?.y).toBeCloseTo(moved.latitude, 6);
  const doors = await doorsOf(nawaina, id);
  expect(doors.find(({ name }) => name === 'المدخل الرئيسي')?.x).toBeCloseTo(37.0508, 6);
  const added = doors.find(({ name }) => name === 'باب العيادات');
  expect(added?.x).toBeLessThan(HOSPITAL.longitude);
  expect(added?.y).toBeGreaterThan(HOSPITAL.latitude);
});

test('AC-11 two people at one door: it is moved here and stays hidden as the other one left it, and what was taken back stays away', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  const id = await hospital(nawaina, owner);
  const [main, emergency] = (await doorIds(nawaina, id)) as [string, string];
  await inside('owner', `/places/${id}`);
  await mapIsReady(page);
  // Hidden and shown again: that is no change.
  await button(page, 'أخفِ المدخل الرئيسي').click();
  await button(page, 'أظهر المدخل الرئيسي').click();
  await expect(page.getByText('تغييرات لم تُحفظ')).toHaveCount(0);

  const other = await openAccount(nawaina, 'owner', 'هدى المجرّبة');
  await savedDoors(nawaina, other, id, {
    doors: [
      { id: main, ...at(37.0503, 36.5836), isHidden: true },
      { id: emergency, ...at(37.0512, 36.5843), isHidden: true },
    ],
  });
  await button(page, 'انقل باب الإسعاف').click();
  await pressMap(page, 40, 30);
  await button(page, 'احفظ').click();
  await expect(page.getByText('حُفظت. تصل إلى هواتف الزبائن حين تتصل بالإنترنت.')).toBeVisible();
  await expect(page.getByText('تغييرات لم تُحفظ')).toHaveCount(0);
  const doors = await doorsOf(nawaina, id);
  expect(doors.map(({ is_hidden }) => is_hidden)).toEqual([true, true]);
  expect(doors.find(({ name }) => name === 'باب الإسعاف')?.x).not.toBeCloseTo(37.0512, 6);

  // Two spaces in a name are one, and the door is saved with it.
  await page.getByLabel('باب جديد', { exact: true }).fill('باب  الصيدلية');
  await button(page, 'أضفه ثم ضعه على الخريطة').click();
  await pressMap(page, -30, 20);
  await button(page, 'احفظ').click();
  await expect(page.getByText('تغييرات لم تُحفظ')).toHaveCount(0);
  expect((await doorsOf(nawaina, id)).map(({ name }) => name)).toContain('باب الصيدلية');
});

test('AC-11 the answer to a new door is lost and the door is moved again: it is saved once, where it stands now', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  const id = await hospital(nawaina, owner);
  await inside('owner', `/places/${id}`);
  await mapIsReady(page);
  await page.getByLabel('باب جديد', { exact: true }).fill('باب العيادات');
  await button(page, 'أضفه ثم ضعه على الخريطة').click();
  await pressMap(page, 40, 30);
  await page.route(
    '**/v1/admin/places/*/doors',
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await button(page, 'احفظ').click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible();
  const first = (await doorsOf(nawaina, id)).find(({ name }) => name === 'باب العيادات');
  await pressMap(page, -60, 30);
  await button(page, 'احفظ').click();
  await expect(page.getByText('لهذا المكان باب بهذا الاسم.')).toBeVisible();
  // The list was read again, and the same door is one that moved.
  await expect(button(page, 'أخفِ باب العيادات')).toBeVisible();
  await button(page, 'احفظ').click();
  await expect(page.getByText('تغييرات لم تُحفظ')).toHaveCount(0);
  const doors = (await doorsOf(nawaina, id)).filter(({ name }) => name === 'باب العيادات');
  expect(doors).toHaveLength(1);
  expect(doors[0]?.x).toBeLessThan(first?.x ?? 0);
});

test('AC-3 a point that was moved on the map can be announced again, and a point that is gone is said in the sheet', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  const { garage, university } = await openAleppo(nawaina, owner);
  await savedDoors(nawaina, owner, garage.id, { place: HOUSE_FURTHER, doors: [] });
  await inside('owner', PRICES);
  await expect(button(page, REVIEW)).toBeVisible();
  // Nothing was typed, so there is nothing to take back. The bar stays while another example is worked out.
  await expect(button(page, 'تراجع')).toHaveCount(0);
  await page.route('**/v1/admin/prices/aleppo/preview', (route) => route.abort());
  await button(page, 'بيت أقرب 4 كم').click();
  await expect(button(page, REVIEW)).toBeVisible();
  await page.unroute('**/v1/admin/prices/aleppo/preview');
  await button(page, 'بيت أبعد 3 كم').click();
  await button(page, REVIEW).click();
  await expect(sheet(page)).toContainText('كراجات حلب');
  await expect(sheet(page)).toContainText('نُقل على الخريطة');
  await expect(sheet(page).getByText(/قد ترفع سعر بعض البيوت/)).toBeVisible();
  await expect(choiceNow(page)).toBeDisabled();
  await sheet(page).getByRole('button', { name: ANNOUNCE, exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(button(page, REVIEW)).toHaveCount(0);
  await expect(before(page)).toContainText('كراجات حلب: نُقل على الخريطة');

  await nawaina.query(`update landmarks set state = 'hidden' where id = $1`, [university.id]);
  await field(page, FURTHER).fill('25');
  await button(page, REVIEW).click();
  await expect(sheet(page).getByText(/نقطة في الجدول لم تعد من أماكن حلب/)).toBeVisible();
  await expect(sheet(page).getByText('نحسب ماذا يتغيّر…')).toHaveCount(0);
});

test('AC-11 a door too far away and a ninth one are refused with words, and what was done stays', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  const { id } = await addPlace(nawaina, owner, 'مستشفى الحكمة', HOSPITAL, 'hospital');
  const near = (number: number) => at(37.0495 + number / 5_000, 36.5835);
  await savedDoors(nawaina, owner, id, {
    place: HOSPITAL,
    doors: [1, 2, 3, 4, 5, 6, 7].map((number) => ({ name: `باب ${number}`, ...near(number) })),
  });
  await inside('owner', `/places/${id}`);
  await mapIsReady(page);
  const add = async (name: string) => {
    await page.getByLabel('باب جديد', { exact: true }).fill(name);
    await button(page, 'أضفه ثم ضعه على الخريطة').click();
  };
  await add('باب 1');
  await expect(page.getByText('لهذا المكان باب بهذا الاسم.')).toBeVisible();
  await add('باب بعيد');
  for (let step = 0; step < 4; step += 1) await button(page, 'بعّد الخريطة').click();
  await mapIsReady(page);
  await pressMap(page, 200, 0);
  await button(page, 'احفظ').click();
  await expect(
    page.getByText('باب على بعد أكثر من 500 متر من المكان. قرّبه إليه، أو انقل المكان.'),
  ).toBeVisible();
  await expect(page.getByText('تغييرات لم تُحفظ')).toBeVisible();
  expect(await doorsOf(nawaina, id)).toHaveLength(7);

  await add('باب تاسع');
  await expect(page.getByText('للمكان 8 أبواب على الأكثر. أخفِ بابًا أولًا.')).toBeVisible();
  await expect(page.getByLabel('باب جديد', { exact: true })).toHaveValue('باب تاسع');
  await button(page, 'تراجع').click();
  await expect(page.getByText('باب بعيد', { exact: true })).toHaveCount(0);
});

test('AC-11 the places of Aleppo have a list of their own', async ({ page, nawaina, inside, owner }) => {
  await drawAleppo(nawaina, owner);
  await importPlaces(nawaina, [
    { osmId: 'node/1', name: 'سوق التجربة', type: 'market', ...MIDDLE },
    { osmId: 'node/2', name: 'كراجات حلب', type: 'bus_station', ...GARAGE, city: 'aleppo' } as never,
  ]);
  await inside('owner', '/places');
  const row = (name: string) => page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await expect(row('سوق التجربة')).toBeVisible();
  await expect(row('كراجات حلب')).toHaveCount(0);
  await expect(page.getByText('راجعت 0 من 1.')).toBeVisible();
  await button(page, 'حلب').click();
  await expect(row('كراجات حلب')).toBeVisible();
  await expect(row('سوق التجربة')).toHaveCount(0);
});

test('AC-4 «حدود حلب» is drawn beside the other two lines, and may not touch the service area', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PC);
  await inside('owner', '/borders?show=aleppo');
  await mapIsReady(page);
  await expect(button(page, 'حدود حلب')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('هذا مربع مقترح ولم يُعتمد.')).toBeVisible();
  await button(page, 'راجع ثم اعتمد').click();
  await button(page, 'نعم، اعتمدها الآن').click();
  await expect(button(page, 'لم يتغيّر شيء')).toBeVisible();
  const [area] = await nawaina.query<{ covers: boolean }>(
    `select st_covers(area::geometry, st_setsrid(st_point($1, $2), 4326)) as covers
     from city_areas where kind = 'aleppo'`,
    [GARAGE.longitude, GARAGE.latitude],
  );
  expect(area?.covers).toBe(true);

  // One that reaches to Azaz is refused by the server with its place.
  await page.route('**/v1/admin/areas/preview', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({
      response: answer,
      json: { ...(await answer.json()), problem: { kind: 'touches', at: GARAGE } },
    });
  });
  await map(page)
    .getByRole('button', { name: /^النقطة 1 من/ })
    .focus();
  await page.keyboard.press('ArrowUp');
  await expect(
    page.getByText('حدود حلب تلامس منطقة الخدمة عند العلامة الحمراء. أبعد الخطين عن بعضهما.'),
  ).toBeVisible();
  await expect(button(page, 'راجع ثم اعتمد')).toHaveCount(0);
  expect((await drawAleppo(nawaina, owner)).status).toBe(201);
});

test('AC-6 the three numbers of an order to Aleppo are settings of their own', async ({
  page,
  nawaina,
  inside,
  owner: _,
}) => {
  await inside('owner', '/settings');
  const farthest = field(page, 'أبعد كابتن يصله طلب حلب');
  await expect(farthest).toHaveValue('6');
  await expect(field(page, 'وقت الرد على طلب حلب')).toHaveValue('30');
  await expect(field(page, 'ينتظر الزبون الجواب')).toHaveValue('180');
  await farthest.fill('7.5');
  await button(page, 'احفظ').click();
  await expect(page.getByText('حُفظت، وتسري على الطلبات الجديدة.')).toBeVisible();
  const [setting] = await nawaina.query<{ value: number }>(
    `select setting_at('aleppoPickupMaxMetres') as value`,
  );
  expect(setting?.value).toBe(7_500);
  await fits(page);
  await page.goto(new URL('/log', page.url()).href);
  await expect(page.getByRole('table').locator('tbody tr').first()).toContainText('أبعد كابتن يصله طلب حلب');
});

test('AC-7 the part of the rest is a setting: less begins at once, more at midnight, and it is read as a sentence', async ({
  page,
  nawaina,
  inside,
  owner: _,
}) => {
  await inside('owner', '/settings');
  const part = field(page, 'من باقي السعر عند النزول على طريق حلب');
  await expect(part).toHaveValue('50');
  await expect(
    page.getByText('داخل حلب يدفع السعر كاملًا، وعلى الطريق سعر الطريق المقطوع وهذا الجزء من سعر الباقي'),
  ).toBeVisible();
  const now = async () =>
    (await nawaina.query<{ value: number }>(`select setting_at('aleppoStopRestPercent') as value`))[0]?.value;
  await part.fill('40');
  await button(page, 'احفظ').click();
  await expect.poll(now).toBe(40);
  await part.fill('60');
  await button(page, 'احفظ').click();
  await expect(page.getByText(/منتصف الليل/).first()).toBeVisible();
  expect(await now()).toBe(40);
  await fits(page);
});

test('AC-7 the page of a ride says that nobody confirmed a stop, and that a new door kept the agreed price', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PHONE);
  const aleppo = await openAleppo(nawaina, owner);
  const [khaled, ahmad] = [await newCustomer(nawaina), await newCaptain(nawaina)];
  await works(nawaina, ahmad, HERE);
  const quote = await priceOf(nawaina, khaled, { to: chosen(aleppo.airport) });
  const { id } = good(await order(nawaina, khaled, quote.id)) as { id: string };
  const offer = await ring(nawaina, ahmad);
  good(await accept(nawaina, ahmad, offer.id));
  good(await act(nawaina, ahmad, id, 'arrive'));
  const other = good(
    await ask(nawaina, 'POST', `rides/${id}/destination`, { token: khaled.token, body: { to: GARAGE } }),
  );
  good(
    await answerOf(nawaina, khaled, id, { question: 'new_destination', answer: 'yes', quoteId: other.id }),
  );
  const { code } = good(await rideOf(nawaina, khaled, id));
  good(await act(nawaina, ahmad, id, 'start', { code }));
  const { price } = good(await act(nawaina, ahmad, id, 'stop', { reason: 'customer_wants_out' }));
  expect(price).toBe(200_00);
  good(await act(nawaina, ahmad, id, 'finish', { received: price }));
  await inside('owner', `/rides/${id}`);
  await expect(page.getByText('لم يؤكد الزبون أنه طلب النزول. اتصل به واسأله.')).toBeVisible();
  const how = page.getByRole('region', { name: 'السعر وكيف حُسب' });
  await expect(how).toContainText('السعر المتفق عليه لا ينقص بتغيير الوجهة');
  await expect(how).toContainText('+200');
  await expect(how).toContainText('نزل الزبون قبل الوجهة، والسعر بحسب قاعدة طريق حلب.');
  await fits(page);
  good(await answerOf(nawaina, khaled, id, { question: 'stop_reason', answer: 'yes' }));
  await page.reload();
  await expect(page.getByText('أكّد الزبون أنه طلب النزول')).toBeVisible();
  await expect(page.getByText('لم يؤكد الزبون أنه طلب النزول. اتصل به واسأله.')).toHaveCount(0);
});

test('AC-1 the page of a ride to Aleppo says what its price is made of', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await page.setViewportSize(PHONE);
  await openAleppo(nawaina, owner);
  const khaled = await newCustomer(nawaina);
  const quote = await priceOf(nawaina, khaled, { to: HOUSE_FURTHER });
  const { id } = good(await order(nawaina, khaled, quote.id));
  await inside('owner', `/rides/${id}`);
  const how = page.getByRole('region', { name: 'السعر وكيف حُسب' });
  await expect(how).toContainText('سعر أقرب نقطة، كراجات حلب');
  await expect(how).toContainText('900');
  await expect(how).toContainText('أبعد 3.1 كم، 30 للكيلومتر، مقرّبًا إلى أقرب 10');
  await expect(how).toContainText('+90');
  await expect(how).toContainText('990');
  await expect(how).toContainText('بأسعار حلب المُعلنة');
  await mapIsReady(page);
  await fits(page);
});
