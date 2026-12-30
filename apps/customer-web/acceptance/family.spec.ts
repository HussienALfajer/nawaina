// S-023, AC-1 to AC-3, AC-15 and AC-16: what the family sees when they open the link, in a browser without the app.
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  letTimePass,
  newCaptain,
  newCustomer,
  openCity,
  rideIn,
  ring,
  sendPosition,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import { share, stopSharing } from '@nawaina/test-environment/safety';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { testOf } from '@nawaina/test-environment/web-application';
import { expect, type Page } from '@playwright/test';

type World = { customer: Customer; captain: Captain; owner: Staff };
const test = testOf('customer-web', { development: true, city: true }).extend<
  { link: (rideId: string) => Promise<string> },
  { world: World }
>({
  world: [
    async ({ environment }, use) => {
      const owner = await openAccount(environment, 'owner', 'مالك مجرّب');
      await openCity(environment, owner);
      const [customer, captain] = await Promise.all([
        newCustomer(environment, 'خالد'),
        newCaptain(environment, { name: 'أحمد العلي' }),
      ]);
      await environment.query(
        `insert into setting_changes (name, value, made_by, reason)
         values ('supportPhone', '"+963000000100"', uuidv7(), 'a test')`,
      );
      await use({ owner, customer, captain });
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  link: async ({ nawaina, world }, use) => {
    await clearStreets(nawaina);
    await use(async (rideId) => String(good(await share(nawaina, world.customer, rideId)).url));
  },
});
test.use({ viewport: { width: 360, height: 640 } });

const says = (page: Page, text: string | RegExp) =>
  expect(page.getByText(text)).toBeVisible({ timeout: 12_000 });
/** The first words of the page, as a heading or as the title of a page with nothing on it. */
const title = (page: Page, text: string | RegExp) =>
  expect(page.locator('h1, strong').filter({ hasText: text })).toBeVisible({ timeout: 12_000 });

test('AC-1 opens without an account and shows who, which car, where to and the map', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  good(await sendPosition(nawaina, captain, around(0)));
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.goto(await link(id));
  await says(page, 'خالد يشاركك رحلته');
  await title(page, 'خالد في الطريق');
  await says(page, 'أحمد');
  await says(page, captain.plate);
  await expect(page.getByRole('img', { name: 'السيارة هنا' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'اتصل بفريق نوينا' })).toBeVisible();
  // Nobody else hears that this address was opened.
  expect(asked.filter((url) => !url.startsWith(nawaina.webUrl) && /^https?:/.test(url))).toEqual([]);
  expect(await page.locator('meta[name=robots]').getAttribute('content')).toContain('noindex');
  // Nothing is wider than the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('AC-2 after the arrival the car goes from the page by itself, and a stopped link says that it is over', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await page.goto(await link(id));
  await title(page, 'خالد في الطريق');
  good(await sendPosition(nawaina, captain, THERE));
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  await title(page, /وصل خالد الساعة \d\d:\d\d/);
  await says(page, /ينتهي هذا الرابط الساعة/);
  await expect(page.getByText(captain.plate)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'خريطة أعزاز' })).toHaveCount(0);
  await letTimePass(nawaina, id, 2 * 3_600);
  await page.reload();
  await title(page, 'انتهى هذا الرابط');
});

test('AC-2 a link that was stopped and a guessed one look the same', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await link(id);
  await page.goto(url);
  await title(page, 'خالد ينتظر الكابتن');
  good(await stopSharing(nawaina, customer, id));
  await title(page, 'انتهى هذا الرابط');
  await expect(page.getByText('خالد')).toHaveCount(0);
  const stopped = await page.locator('#root').innerText();
  await page.goto(url.replace(/[^/]+$/, 'AAAAAAAAAAAAAAAAAAAAAA'));
  await title(page, 'انتهى هذا الرابط');
  expect(await page.locator('#root').innerText()).toBe(stopped);
});

test('AC-3 a ride that ended on the way never says that somebody arrived', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await page.goto(await link(id));
  await title(page, 'خالد في الطريق');
  good(await sendPosition(nawaina, captain, around(0)));
  good(await act(nawaina, captain, id, 'stop', { place: around(0), reason: 'car_broken' }));
  await act(nawaina, captain, id, 'finish', { place: around(0), received: price });
  await title(page, 'انتهت رحلة خالد في الطريق');
  await says(page, /توقفت الساعة \d\d:\d\d، قبل أن يصل إلى وجهته/);
  await expect(page.getByText(/وصل خالد/)).toHaveCount(0);
});

test('AC-3 the captain withdraws, and the page finds the next car by itself', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const second = await newCaptain(nawaina, { name: 'سامر النجار' });
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  await page.goto(await link(id));
  await title(page, 'خالد ينتظر الكابتن');
  good(await act(nawaina, captain, id, 'withdraw'));
  await says(page, 'نبحث لخالد عن سيارة أخرى');
  await expect(page.getByText(captain.plate)).toHaveCount(0);
  await works(nawaina, second, around(0));
  good(await accept(nawaina, second, (await ring(nawaina, second)).id));
  await says(page, second.plate);
  good(await cancel(nawaina, customer, id));
  await title(page, 'لم تتم هذه الرحلة');
});

test('AC-15 a car that was not heard of for 60 seconds is grey and says since when', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await letTimePass(nawaina, id, 120);
  await page.goto(await link(id));
  await says(page, /لم يصلنا مكان السيارة منذ/);
  const car = page.getByRole('img', { name: 'آخر مكان عرفناه للسيارة' });
  await expect(car).toHaveAttribute('data-stale', 'true', { timeout: 20_000 });
  good(await sendPosition(nawaina, captain, around(0)));
  await says(page, /آخر تحديث قبل/);
});

test('AC-16 without a line it says so, and goes on by itself', async ({
  page,
  nawaina,
  world: { customer, captain },
  link,
}) => {
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await link(id);
  await page.route('**/v1/shared-rides/**', (route) => route.abort());
  await page.goto(url);
  await title(page, 'لم تفتح الصفحة');
  await page.unroute('**/v1/shared-rides/**');
  await page.getByRole('button', { name: 'أعد المحاولة' }).click();
  await title(page, 'خالد ينتظر الكابتن');
  await page.route('**/v1/shared-rides/**', (route) => route.abort());
  await says(page, /هذا آخر ما وصل إلى هاتفك قبل/);
  await page.unroute('**/v1/shared-rides/**');
  await says(page, /آخر تحديث قبل/);
});

test('the front page of the website stays as light as it was', async ({ page, nawaina }) => {
  const files: string[] = [];
  page.on('request', (request) => files.push(request.url()));
  await page.goto(nawaina.webUrl, { waitUntil: 'networkidle' });
  await says(page, 'قريبًا');
  expect(files.filter((file) => /map|family/i.test(file))).toEqual([]);
  expect((await ask(nawaina, 'GET', 'home')).status).toBe(200);
});
