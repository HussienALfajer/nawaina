// S-023, AC-5 to AC-8, AC-10 to AC-13 and AC-16: «الطوارئ», the duty of the week and «الآن» in the panel.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { ask } from '@nawaina/test-environment/phones';
import {
  around,
  type Captain,
  type Customer,
  clearStreets,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  openCity,
  rideIn,
  sendPosition,
  works,
} from '@nawaina/test-environment/rides';
import {
  alarmOf,
  letAlarmAge,
  openPanel,
  POLICE,
  panel,
  press,
  putOnDuty,
  quiet,
  sayFine,
  setPolicePhone,
} from '@nawaina/test-environment/safety';
import { atTheStartOfACode, changingCode, openAccount, type Staff } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, test as inCity, mapIsReady } from './city.ts';
import { button, email, expect, fillIn, PC, PHONE, title } from './panel.ts';

const test = inCity.extend<
  { owner: Staff; khaled: Customer; ahmad: Captain },
  { environment: TestEnvironment }
>({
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
    await clearStreets(nawaina);
    await quiet(nawaina);
    const owner = await openAccount(nawaina, 'owner', 'مالك المدينة');
    await openCity(nawaina, owner);
    await setPolicePhone(nawaina, owner);
    await use(owner);
  },
  khaled: async ({ nawaina, owner: _ }, use) => use(await newCustomer(nawaina, 'خالد')),
  ahmad: async ({ nawaina, owner: _ }, use) => use(await newCaptain(nawaina, { name: 'أحمد العلي' })),
});
test.use({ viewport: PC });

const SOON = { timeout: 15_000 };
const bar = (page: Page, words: string | RegExp) => page.locator('.alarm-bar').filter({ hasText: words });
/**
 * Counts what the loudspeaker is given, because a test hears nothing. And lets the sound wait for somebody who presses:
 * for the browser every look of Playwright at the page is a press, and one that comes early would allow the sound.
 */
const hear = (page: Page) =>
  page.addInitScript(() => {
    const { AudioContext } = window;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        void this.suspend();
      }
    };
    const heard = { now: 0, ever: 0 };
    Object.assign(window, { heard });
    const { start, stop } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...when: number[]) {
      // The bell that somebody tries ends by itself. Of an alarm it repeats.
      if (this.loop) heard.now += 1;
      heard.ever += 1;
      return start.apply(this, when as []);
    };
    AudioBufferSourceNode.prototype.stop = function (...when: number[]) {
      heard.now -= 1;
      return stop.apply(this, when as []);
    };
  });
const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { heard: { now: number; ever: number } }).heard);

test('AC-5 to AC-8 an alarm shows on every page, is followed, called about and closed with a reason', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  await hear(page);
  await inside('support', '/rides', 'ريم');
  await expect(title(page, 'الرحلات')).toBeVisible();
  await button(page, 'اضغط هنا ليعمل صوت الطوارئ شغّل الصوت').click();
  await expect(page.getByText('يعمل الصوت الآن. هكذا يرن النداء.')).toBeVisible();
  await expect(bar(page, 'صوت الطوارئ')).toHaveCount(0);
  await expect.poll(async () => (await heard(page)).now, SOON).toBe(0);

  const ride = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  good(await sendPosition(nawaina, ahmad, around(0)));
  good(await press(nawaina, khaled, { rideId: ride.id }));
  await expect(bar(page, /نداء استغاثة من خالد، رحلة N-\d+/)).toBeVisible({ timeout: 5_000 });
  await expect.poll(async () => (await heard(page)).now, SOON).toBe(1);

  await bar(page, 'نداء استغاثة').click();
  await expect(page.getByText('خالد يطلب المساعدة')).toBeVisible();
  await expect(page.getByText(ahmad.plate)).toBeVisible();
  await expect(page.getByText(/لا يعرف الطرف الآخر أن الزر ضُغط/)).toBeVisible();
  await expect(button(page, 'تابعها أولًا')).toBeDisabled();
  await mapIsReady(page);

  await button(page, 'أنا أتابعها').click();
  await expect(page.getByText('أنت تتابعها الآن. توقف الرنين عند الباقين.')).toBeVisible();
  await expect.poll(async () => (await heard(page)).now, SOON).toBe(0);
  expect((await alarmOf(nawaina, khaled))?.follower).toBe('ريم');

  await page.getByRole('button', { name: /^أظهر رقم الزبون/ }).click();
  await expect(page.getByText('أظهرنا الرقم، وكتبنا ذلك في السجل.')).toBeVisible();

  good(await sayFine(nawaina, khaled, (await alarmOf(nawaina, khaled))?.id));
  await expect(page.getByText(/كتب خالد أنه بخير/)).toBeVisible(SOON);

  await button(page, 'انتهت، أغلقها').click();
  const sheet = page.getByRole('dialog', { name: 'كيف انتهت؟' });
  await expect(sheet.getByRole('button', { name: 'أغلقها' })).toHaveCount(0);
  await sheet.getByText('خلاف وانتهى').click();
  await sheet.getByRole('button', { name: 'أغلقها' }).click();
  await expect(page.getByText('أُغلقت، وحُفظ كل ما حدث.')).toBeVisible();
  await expect(bar(page, 'نداء استغاثة')).toHaveCount(0);
  await page.goto(`${nawaina.webUrl}/alarms`);
  await expect(page.getByRole('row').filter({ hasText: 'خلاف وانتهى' })).toContainText('خالد');
});

test('AC-5 an alarm that nobody answers says so and shows everybody with what their panel does', async ({
  page,
  nawaina,
  inside,
  owner,
  khaled,
}) => {
  const huda = await openAccount(nawaina, 'support', 'هدى');
  await putOnDuty(nawaina, owner, huda);
  const hers = openPanel(nawaina, huda);
  await hers.ready;
  await inside('support', '/rides', 'ريم');
  await expect(title(page, 'الرحلات')).toBeVisible();
  const { id } = good(await press(nawaina, khaled));
  await page.goto(`${nawaina.webUrl}/alarms/${id}`);
  await expect(page.getByText(/خارج أي رحلة/).first()).toBeVisible();
  await letAlarmAge(nawaina, id, 61);
  await expect(page.getByText('لم يجب أحد خلال دقيقة. يرن الآن عند الجميع.')).toBeVisible(SOON);
  await expect(page.locator('.alarm-people').getByText('هدى')).toBeVisible();
  await hers.close();
});

test('AC-5 a colleague who signs in on the same page has an open panel of their own', async ({
  page,
  nawaina,
  inside,
  owner: _,
}) => {
  const asked: string[] = [];
  page.on('request', (request) =>
    asked.push(new URL(request.url()).pathname + new URL(request.url()).search),
  );
  await inside('support', '/alarms', 'ريم');
  const huda = await openAccount(nawaina, 'support', 'هدى');
  await button(page, 'تسجيل الخروج').click();
  await expect(email(page)).toBeVisible();
  await atTheStartOfACode();
  await fillIn(page, huda, changingCode(huda.secret));
  await button(page, 'ادخل').click();
  await expect(page.getByText('هدى').first()).toBeVisible(SOON);
  const isOpen = async () =>
    (await nawaina.query('select is_panel_open($1, false) as is_open', [huda.id]))[0]?.is_open;
  await expect.poll(isOpen, SOON).toBe(true);
  await expect(bar(page, /لا يصلك نداء طوارئ/)).toHaveCount(0);
  // An open page on an empty desk must not keep somebody inside.
  const lines = asked.filter((path) => path.startsWith('/v1/admin/alarms/live'));
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.filter((path) => !path.includes('byItself=true'))).toEqual([]);
});

test('AC-6 the button to follow stays under the finger when a look at the page fails', async ({
  page,
  nawaina,
  inside,
  owner: _,
  khaled,
}) => {
  const { id } = good(await press(nawaina, khaled));
  await inside('support', `/alarms/${id}`);
  const follow = button(page, 'أنا أتابعها');
  await expect(follow).toBeVisible();
  await mapIsReady(page);
  const before = await follow.boundingBox();
  await page.route(`**/v1/admin/alarms/${id}?byItself=true`, (route) => route.abort());
  await expect(page.getByRole('main').getByRole('button', { name: /مرة أخرى|أعد المحاولة/ })).toBeVisible(
    SOON,
  );
  expect((await follow.boundingBox())?.y).toBe(before?.y);
});

test('AC-6 whoever comes second reads who follows it', async ({ page, nawaina, inside, owner, khaled }) => {
  const other = openPanel(nawaina, owner);
  await other.ready;
  const { id } = good(await press(nawaina, khaled));
  await inside('support', `/alarms/${id}`, 'ريم');
  await expect(button(page, 'أنا أتابعها')).toBeVisible();
  // The owner is faster by one breath: this page does not know it yet.
  await page.route('**/v1/admin/alarms/**', async (route) => {
    if (route.request().method() === 'POST') return route.continue();
    await route.abort();
  });
  await panel(nawaina, owner, 'POST', `alarms/${id}/follow`, {});
  await button(page, 'أنا أتابعها').click();
  await page.unroute('**/v1/admin/alarms/**');
  await expect(page.getByText('المتابعة عند مالك المدينة')).toBeVisible(SOON);
  await expect(page.getByText('سبقك زميل إلى هذا النداء.')).toBeVisible();
  await expect(button(page, 'يغلقها من يتابعها')).toBeDisabled();
  await other.close();
});

test('AC-9 without a place the page says why, and shows no map', async ({
  page,
  nawaina,
  inside,
  khaled,
}) => {
  const { id } = good(await press(nawaina, khaled, { place: null, noPlace: 'refused' }));
  await inside('support', `/alarms/${id}`);
  await expect(page.getByText(/لم يسمح هاتفه بالمكان، فلا نعرف أين هو/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'خريطة أعزاز' })).toHaveCount(0);
});

test('AC-10 the page of a ride says why the captain left', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  const { id } = await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad });
  const why = { token: ahmad.token, body: { reason: 'unsafe_area' } };
  good(await ask(nawaina, 'POST', `captain/rides/${id}/withdraw`, why));
  await inside('support', `/rides/${id}`);
  await expect(page.getByText(/ترك الكابتن أحمد.* الرحلة \d\d:\d\d، والسبب: «المنطقة خطرة»/)).toBeVisible();
  await expect(page.getByText(/لا يؤثر هذا عليه/)).toBeVisible();
});

test('AC-11 the owner writes the duty of the week, and the hours without anybody are counted', async ({
  page,
  nawaina,
  inside,
  owner: _,
}) => {
  await openAccount(nawaina, 'support', 'ريم');
  await inside('owner', '/alarms');
  await expect(page.getByText('168 ساعة هذا الأسبوع بلا مناوب.', { exact: false })).toBeVisible();
  await button(page, 'أضف مناوبة').click();
  const sheet = page.getByRole('dialog', { name: 'مناوبة جديدة' });
  await sheet.getByText('ريم', { exact: true }).first().click();
  await sheet.getByLabel('اليوم').selectOption({ label: 'الأحد' });
  await sheet.getByLabel('من', { exact: true }).selectOption({ label: '22:00' });
  await sheet.getByLabel('إلى', { exact: true }).selectOption({ label: '06:00' });
  await expect(sheet.getByText(/تنتهي صباح (يوم )?الاثنين، الساعة 06:00/)).toBeVisible();
  await sheet.getByRole('button', { name: 'احفظ' }).click();
  await expect(page.getByText('تغيّر الجدول.')).toBeVisible();
  await expect(page.getByText('160 ساعة هذا الأسبوع بلا مناوب.', { exact: false })).toBeVisible();
  // It lies on two days.
  await expect(page.getByRole('button', { name: /ريم/ })).toHaveCount(2);
  await page.getByRole('button', { name: /ريم/ }).first().click();
  await button(page, 'احذف المناوبة').click();
  await expect(page.getByText('حُذفت المناوبة.')).toBeVisible();
  await expect(page.getByRole('button', { name: /ريم/ })).toHaveCount(0);
});

test('AC-11 support sees the duty and cannot change it', async ({ page, inside, owner: _ }) => {
  await inside('support', '/alarms');
  await expect(page.getByText('يغيّره المالك')).toBeVisible();
  await expect(button(page, 'أضف مناوبة')).toHaveCount(0);
});

test('AC-12 without a police number the page says that nobody has the button, and the owner writes it there', async ({
  page,
  nawaina,
  inside,
  owner,
}) => {
  await setPolicePhone(nawaina, owner, null);
  await inside('owner', '/alarms');
  await expect(page.getByText(/زر الطوارئ مخفي عن الجميع/)).toBeVisible();
  await button(page, 'اكتب الرقم').click();
  const sheet = page.getByRole('dialog', { name: 'رقم الشرطة' });
  await sheet.getByLabel('الرقم').fill(POLICE);
  await sheet.getByRole('button', { name: 'احفظ' }).click();
  await expect(page.getByText('ظهر زر الطوارئ في كل الهواتف.')).toBeVisible();
  await expect(page.getByText(/زر الطوارئ مخفي عن الجميع/)).toHaveCount(0);
});

test('AC-12 «الآن» shows rides, free captains and alarms, and nobody who is off work', async ({
  page,
  nawaina,
  inside,
  khaled,
  ahmad,
}) => {
  const { id } = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  good(await sendPosition(nawaina, ahmad, around(0)));
  const free = await newCaptain(nawaina, { name: 'سامر النجار' });
  await works(nawaina, free, HERE);
  await newCaptain(nawaina, { name: 'نائم البيت' });
  good(await press(nawaina, khaled, { rideId: id }));
  await inside('support', '/now');
  await mapIsReady(page);
  await expect(page.getByRole('button', { name: /أحمد العلي/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /سامر النجار/ }).first()).toBeVisible();
  await expect(page.getByText('نائم البيت')).toHaveCount(0);
  await expect(page.locator('.map-mark[data-kind="alarm"]')).toBeVisible();
  await page.getByRole('radio', { name: /متاح/ }).check();
  await expect(page.getByRole('button', { name: /أحمد العلي/ })).toHaveCount(0);
  await page.getByRole('radio', { name: /الكل/ }).check();
  await page
    .getByRole('button', { name: /أحمد العلي/ })
    .first()
    .click();
  await expect(page.getByRole('link', { name: 'افتح رحلته' })).toBeVisible();
  await letTimePass(nawaina, id, 120);
  await expect(page.locator('.map-mark[data-stale="true"]')).toHaveCount(1, SOON);
});

test('AC-16 every page of the emergency fits a phone, and without a line the panel says that nothing arrives', async ({
  page,
  nawaina,
  inside,
  context,
  owner,
  khaled,
  ahmad,
}) => {
  await page.setViewportSize(PHONE);
  const reem = await inside('support', '/alarms', 'ريم');
  await putOnDuty(nawaina, owner, reem);
  await expect(title(page, 'الطوارئ')).toBeVisible();
  await fits(page);
  const ride = await rideIn(nawaina, 'in_progress', { customer: khaled, captain: ahmad });
  const { id } = good(await press(nawaina, khaled, { rideId: ride.id }));
  for (const path of [`/alarms/${id}`, '/now']) {
    await page.goto(nawaina.webUrl + path);
    await mapIsReady(page);
    await fits(page);
  }
  await context.setOffline(true);
  await expect(bar(page, /لا يصلك نداء طوارئ حتى يعود/)).toBeVisible();
  await context.setOffline(false);
  await expect(bar(page, /لا يصلك نداء طوارئ حتى يعود/)).toHaveCount(0, SOON);
});
