// S-018: suspensions and appeals, papers that end, and changes, as whoever reviews captains sees them.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { BLUE, dayFromNow, fadi, good, RED, setWords } from '@nawaina/test-environment/captains';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import {
  anotherCar,
  appeal,
  endsIn,
  keepSuspended,
  letAppealWait,
  newWorking,
  nowOf,
  sendNewer,
  showedReminder,
  suspend,
  suspensionOf,
  type Working,
} from '@nawaina/test-environment/working';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { expect, test as inPanel, PC, PHONE } from './panel.ts';

const test = inPanel.extend<{ jamal: Staff }, { environment: TestEnvironment }>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, development: true });
      await withoutSharedLimits(environment);
      await setWords(environment, 'officeAddress', 'شارع مخترع 1');
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  jamal: async ({ nawaina }, use) => use(await openAccount(nawaina, 'captainReviewer', 'جمال')),
});

const WHY = 'طلب مبلغًا فوق السعر في رحلتين.';
const SAID = 'الزبون أضاف محطة في الطريق.';
const LATE = 48 * 60 + 5;
const TALL_PHONE = { width: 390, height: 844 };

const sheet = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const answer = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true }).click();
const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
/** The card of one person, where cards stand below each other. */
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const words = (page: Page) => sheet(page).getByLabel('أو اكتب بكلماتك');
async function typeDate(page: Page, date: string) {
  const [year = '', month = '', day = ''] = date.split('-');
  await sheet(page).getByLabel('اليوم', { exact: true }).fill(day);
  await sheet(page).getByLabel('الشهر', { exact: true }).fill(month);
  await sheet(page).getByLabel('السنة', { exact: true }).fill(year);
}

let count = 0;
/** A captain whose name no other test uses. */
const working = (nawaina: TestEnvironment, jamal: Staff, car = {}): Promise<Working> => {
  count += 1;
  const lastName = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن'][count % 8];
  return newWorking(nawaina, jamal, {
    ...fadi(car),
    firstName: `سنمار${'ابتثجح'[Math.floor(count / 8)]}`,
    lastName: String(lastName),
  });
};

test('AC-6 suspended with a reason, in the words that the captain reads', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  await inside('captainReviewer', `/captains/${captain.id}`, 'جمال');
  await press(page, 'أوقفه');
  await expect(sheet(page)).toContainText(`توقف ${captain.name}؟`);
  await expect(sheet(page)).toContainText('إن كان في رحلة، يكملها ثم يقرأ الخبر.');
  await expect(sheet(page).getByRole('button', { name: 'اختر السبب أو اكتبه' })).toBeVisible();
  await words(page).fill(WHY);
  await answer(page, 'أوقفه');
  await expect(page.getByText('أُوقف، ووصله السبب وزر الاعتراض.')).toBeVisible();
  await expect(page.getByText(`سبب الإيقاف كما يقرؤه: ${WHY}`)).toBeVisible();
  await expect(page.getByText('موقوف', { exact: true })).toBeVisible();
  expect((await nowOf(nawaina, captain)).suspension?.reason).toBe(WHY);
  await page.getByText('ما حدث معه', { exact: true }).click();
  await expect(row(page, `أوقفه: ${WHY}`)).toContainText('جمال');

  await page.goto(`${nawaina.webUrl}/captains?show=all`);
  await expect(row(page, captain.name)).toContainText('موقوف');
  await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
  await press(page, 'أعده إلى العمل');
  await expect(sheet(page)).toContainText(`تعيد ${captain.name} إلى العمل؟`);
  await answer(page, 'أعده إلى العمل');
  await expect(page.getByText('عاد إلى العمل، ووصله الخبر.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أوقفه', exact: true })).toBeVisible();
  expect(await nowOf(nawaina, captain)).toMatchObject({ suspension: null, news: 'back', atWork: false });
});

test('AC-7 AC-8 an appeal is read, with its picture, and answered', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  good(await suspend(nawaina, jamal, captain, WHY));
  good(await appeal(nawaina, captain, SAID, { picture: RED }));
  await inside('captainReviewer', '/captains', 'جمال');
  await page.getByText('موقوفون واعتراضات').click();
  const his = card(page, captain.name);
  await expect(his).toContainText(WHY);
  await expect(his).toContainText('اعترض، بقي');
  await expect(his).toContainText(SAID);
  await his.getByRole('button', { name: 'افتح الصورة' }).click();
  await expect(sheet(page).getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await his.getByRole('button', { name: 'أجب وأبقِ الإيقاف' }).click();
  await expect(sheet(page)).toContainText(
    'يقرأ جوابك كما تكتبه، ويستطيع أن يعترض مرة أخرى إن كان عنده جديد.',
  );
  await words(page).fill('لم يكن في الرحلتين محطة.');
  await answer(page, 'أرسل الجواب');
  await expect(page.getByText('وصله جوابك.')).toBeVisible();
  await expect(his).toContainText('أجبناه');
  await expect(his).toContainText('لم يكن في الرحلتين محطة.');
  expect((await nowOf(nawaina, captain)).suspension?.appeal?.answer).toBe('لم يكن في الرحلتين محطة.');

  good(await appeal(nawaina, captain, 'عندي شاهد على الاتفاق'));
  await page.reload();
  await expect(his).toContainText('عندي شاهد على الاتفاق');
  await his.getByRole('button', { name: 'أعده إلى العمل' }).click();
  await answer(page, 'أعده إلى العمل');
  await expect(page.getByText('عاد إلى العمل، ووصله الخبر.')).toBeVisible();
  await expect(his).toHaveCount(0);
});

test('AC-7 after 48 hours only the owner finds the buttons, and is told on the page of captains', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  good(await suspend(nawaina, jamal, captain, WHY));
  good(await appeal(nawaina, captain, SAID));
  await letAppealWait(nawaina, captain, LATE);
  await inside('captainReviewer', '/captains?show=suspended', 'جمال');
  const his = card(page, captain.name);
  await expect(his).toContainText('عند المالك');
  await expect(his).toContainText('مرت 48 ساعة، فانتقل الجواب إلى المالك.');
  await expect(his.getByRole('button', { name: 'أعده إلى العمل' })).toHaveCount(0);
  await expect(his.getByRole('button', { name: 'أجب وأبقِ الإيقاف' })).toHaveCount(0);
  await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
  await expect(page.getByText('موقوف', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أعده إلى العمل' })).toHaveCount(0);

  await inside('owner', '/captains', 'سليم');
  await expect(page.getByText(`اعتراض ${captain.name} وصل إليك: مرت 48 ساعة بلا جواب.`)).toBeVisible();
  await press(page, 'افتحه');
  await his.getByRole('button', { name: 'أعده إلى العمل' }).click();
  await answer(page, 'أعده إلى العمل');
  await expect(page.getByText('عاد إلى العمل، ووصله الخبر.')).toBeVisible();
  expect((await nowOf(nawaina, captain)).suspension).toBeNull();
});

test('AC-8 whoever is late reads that something changed, and sees it', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  good(await suspend(nawaina, jamal, captain, WHY));
  good(await appeal(nawaina, captain, SAID));
  await inside('captainReviewer', '/captains?show=suspended', 'جمال');
  const his = card(page, captain.name);
  await his.getByRole('button', { name: 'أجب وأبقِ الإيقاف' }).click();
  await words(page).fill('هذا الجواب متأخر');
  good(await keepSuspended(nawaina, jamal, await suspensionOf(nawaina, jamal, captain), 'وصل هذا أولًا'));
  await answer(page, 'أرسل الجواب');
  await expect(page.getByText('هذا حاله الآن.', { exact: false })).toBeVisible();
  await expect(his).toContainText('وصل هذا أولًا');
  expect((await nowOf(nawaina, captain)).suspension?.appeal?.answer).toBe('وصل هذا أولًا');
});

test('AC-1 AC-2 what ends is listed with how often the app said it, and can lead to a suspension', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const soon = await working(nawaina, jamal);
  const over = await working(nawaina, jamal);
  await endsIn(nawaina, soon, 'drivingLicence', 7);
  await endsIn(nawaina, over, 'insurance', -1);
  good(await showedReminder(nawaina, soon, 'drivingLicence'));
  await inside('captainReviewer', '/captains', 'جمال');
  await page.getByText('وثائق تنتهي').click();
  await expect(page.getByText('بعد الانتهاء يبقى يعمل حتى تقرر أنت.', { exact: false })).toBeVisible();
  await expect(row(page, soon.name)).toContainText('بعد 7 أيام');
  await expect(row(page, soon.name)).toContainText('مرة');
  await expect(row(page, soon.name).getByRole('button', { name: 'أوقفه' })).toHaveCount(0);
  await expect(row(page, over.name)).toContainText('انتهت أمس، وما زال يعمل');
  await row(page, over.name).getByRole('button', { name: 'أوقفه' }).click();
  await sheet(page).getByText('وثيقة منتهية', { exact: true }).click();
  await answer(page, 'أوقفه');
  await expect(row(page, over.name)).toContainText('انتهت أمس، وهو موقوف');
  // The phone is told which paper brings him back.
  expect((await nowOf(nawaina, over)).suspension?.paper).toBe('insurance');
});

test('AC-3 AC-9 the newer paper is accepted, and then the panel asks whether he comes back', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  await endsIn(nawaina, captain, 'insurance', -1);
  good(await suspend(nawaina, jamal, captain, 'انتهى تأمين سيارتك.', 'insurance'));
  await sendNewer(nawaina, captain, 'insurance');
  await inside('captainReviewer', '/captains?show=ending', 'جمال');
  await expect(row(page, captain.name)).toContainText('أرسل الجديدة');
  await row(page, captain.name).getByRole('button', { name: 'راجعها' }).click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await expect(sheet(page)).toContainText('كُتب في السجل أنك فتحتها');
  await typeDate(page, await dayFromNow(nawaina, 300));
  await answer(page, 'اقبلها');
  await expect(sheet(page)).toContainText(`تعيد ${captain.name} إلى العمل؟`);
  // Closed without an answer he stays suspended.
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  expect((await nowOf(nawaina, captain)).suspension?.reason).toBe('انتهى تأمين سيارتك.');
  await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
  await press(page, 'أعده إلى العمل');
  await answer(page, 'أعده إلى العمل');
  await expect(page.getByText('عاد إلى العمل، ووصله الخبر.')).toBeVisible();
});

test('AC-3 a newer paper is sent back from the file, and the old one stays', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  await endsIn(nawaina, captain, 'drivingLicence', 7);
  await sendNewer(nawaina, captain, 'drivingLicence');
  await inside('captainReviewer', `/captains/${captain.id}`, 'جمال');
  await page.getByText('وثائقه', { exact: true }).click();
  await expect(row(page, 'رخصة القيادة')).toContainText('وصلت جديدة');
  await row(page, 'رخصة القيادة').getByRole('button', { name: 'راجع الجديدة' }).click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await answer(page, 'اطلب غيرها');
  await sheet(page).getByText('الصورة غير واضحة', { exact: true }).click();
  await answer(page, 'اطلب غيرها');
  await expect(row(page, 'رخصة القيادة')).toContainText('طلبنا غيرها');
  const [warning] = (await nowOf(nawaina, captain)).warnings;
  expect(warning).toMatchObject({ newer: 'sentBack', reason: 'الصورة غير واضحة', daysLeft: 7 });
});

test('AC-10 another car: every paper, then the car itself, then customers see it', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  const car = { ...fadi().car, model: 'كيا سيراتو 2016', isOwn: true };
  await anotherCar(nawaina, jamal, captain, car, { accepts: false });
  await inside('captainReviewer', '/captains', 'جمال');
  await page.getByText('طلبات تغيير').click();
  const his = card(page, captain.name);
  await expect(his.first()).toContainText('كيا سيراتو 2016');
  await expect(his.first()).toContainText('حتى توافق يعمل بالقديمة ويراها الزبون.');
  await his
    .first()
    .getByRole('button', { name: /أوراق السيارة/ })
    .click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await answer(page, 'اقبلها وافتح التالية');
  await expect(sheet(page)).toContainText('متى تنتهي؟');
  await typeDate(page, await dayFromNow(nawaina, 300));
  await answer(page, 'اقبلها وافتح التالية');
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await answer(page, 'اقبلها');
  await expect(sheet(page)).toHaveCount(0);
  await his.first().getByRole('button', { name: 'فحصتها، وافق' }).click();
  await expect(sheet(page)).toContainText('فحصت السيارة الجديدة في المكتب؟');
  await answer(page, 'نعم، بدّلها');
  await expect(page.getByText('تغيّرت، ووصله الخبر.')).toBeVisible();
  await expect(his).toHaveCount(0);
  await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
  await expect(page.getByText(car.plate)).toBeVisible();
});

test('AC-10 a car is refused with a reason, and he goes on with the old one', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  const car = { ...fadi().car, isOwn: true };
  await anotherCar(nawaina, jamal, captain, car, { accepts: false });
  await inside('captainReviewer', '/captains?show=changes', 'جمال');
  const his = card(page, captain.name);
  // Not before its papers are accepted.
  await his.first().getByRole('button', { name: 'فحصتها، وافق' }).click();
  await expect(page.getByText('اقبل أوراقها أولًا.')).toBeVisible();
  await his.first().getByRole('button', { name: 'ارفض' }).click();
  await expect(sheet(page)).toContainText('لماذا لا؟');
  await sheet(page).getByText('السيارة لا تطابق الشروط', { exact: true }).click();
  await answer(page, 'أرسل');
  await expect(page.getByText('وصله السبب.')).toBeVisible();
  await expect(his).toHaveCount(0);
  await page.goto(`${nawaina.webUrl}/captains/${captain.id}`);
  await expect(page.getByText(captain.plate)).toBeVisible();
});

test('AC-11 both portraits stand side by side, and customers see the present one until then', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  await sendNewer(nawaina, captain, 'portrait', { picture: BLUE });
  await inside('captainReviewer', '/captains?show=changes', 'جمال');
  const his = card(page, captain.name);
  await expect(his).toContainText('صورة شخصية جديدة');
  await expect(his).toContainText('حتى توافق يرى الزبون الحالية.');
  // Opening a personal picture is written in the log, so somebody has to ask for it (INV-10).
  await expect(his.getByRole('img')).toHaveCount(0);
  await his.getByRole('button', { name: 'افتح الصورتين' }).click();
  await expect(sheet(page).getByRole('img')).toHaveCount(2);
  await expect(sheet(page)).toContainText('الحالية');
  await expect(sheet(page)).toContainText('الجديدة');
  await answer(page, 'وافق');
  await expect(page.getByText('تغيّرت، ووصله الخبر.')).toBeVisible();
  await expect(his).toHaveCount(0);
});

test('without internet nothing is decided', async ({ page, context, nawaina, inside, jamal }) => {
  const captain = await working(nawaina, jamal);
  good(await suspend(nawaina, jamal, captain, WHY));
  await inside('captainReviewer', '/captains?show=suspended', 'جمال');
  await card(page, captain.name).getByRole('button', { name: 'أعده إلى العمل' }).click();
  await context.setOffline(true);
  await expect(sheet(page).getByRole('button', { name: /إنترنت/ })).toHaveAttribute('aria-disabled', 'true');
  await context.setOffline(false);
  await expect(sheet(page).getByRole('button', { name: 'أعده إلى العمل', exact: true })).toBeVisible();
});

test('whoever only sees captains reads that one is suspended, and nothing of why', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const captain = await working(nawaina, jamal);
  good(await suspend(nawaina, jamal, captain, WHY));
  good(await appeal(nawaina, captain, SAID));
  await inside('support', `/captains/${captain.id}`, 'ريم');
  await expect(page.getByText('موقوف', { exact: true })).toBeVisible();
  await expect(page.getByText(WHY, { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /أوقفه|أعده إلى العمل/ })).toHaveCount(0);
  await page.goto(`${nawaina.webUrl}/captains?show=suspended`);
  await expect(row(page, captain.name)).toContainText('موقوف');
  await expect(page.getByText('موقوفون واعتراضات')).toHaveCount(0);
});

test('AC-13 every page by day and night, wide and narrow', async ({ page, nawaina, inside, jamal }) => {
  test.setTimeout(150_000);
  const long = await newWorking(nawaina, jamal, {
    ...fadi(),
    firstName: 'عبد الرحمن',
    lastName: 'محيي الدين الشيخ إبراهيم',
  });
  await endsIn(nawaina, long, 'drivingLicence', 7);
  await endsIn(nawaina, long, 'insurance', -1);
  await sendNewer(nawaina, long, 'insurance');
  await sendNewer(nawaina, long, 'portrait');
  await anotherCar(nawaina, jamal, long, { ...fadi().car, isOwn: false }, { accepts: false });
  good(
    await suspend(
      nawaina,
      jamal,
      long,
      'سبب طويل يشرح ما حدث في الرحلتين بالتفصيل حتى يفهمه من يقرؤه. '.repeat(4),
    ),
  );
  good(await appeal(nawaina, long, 'كلام طويل يكتبه الكابتن من هاتفه ليشرح ما حدث معه. '.repeat(8)));
  await letAppealWait(nawaina, long, LATE);
  await inside('owner', '/captains', 'سليم');
  for (const path of [
    ...['/captains', '/captains?show=suspended', '/captains?show=ending', '/captains?show=changes'],
    `/captains/${long.id}`,
  ]) {
    await page.goto(nawaina.webUrl + path);
    for (const size of [PC, TALL_PHONE, PHONE]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme });
        await expect(page.getByText(/محيي الدين/).first()).toBeVisible();
        await fits(page);
      }
    }
  }
});

test('AC-13 empty, loading and with an error', async ({ page, inside }) => {
  await inside('captainReviewer', '/captains', 'جمال');
  const lists: [string, string, object, string][] = [
    ['suspended', 'suspensions', { now: new Date().toISOString(), suspensions: [] }, 'لا أحد موقوف.'],
    ['ending', 'expiring', { papers: [], today: '2026-12-29' }, 'لا وثيقة تنتهي قريبًا.'],
    ['changes', 'changes', { cars: [], portraits: [], today: '2026-12-29' }, 'لا طلبات تغيير.'],
  ];
  for (const [show, request, empty, nothing] of lists) {
    const all = `**/v1/admin/${request}`;
    let go = () => {};
    const held = new Promise<void>((done) => {
      go = done;
    });
    await page.route(all, async (route) => {
      await held;
      await route.fulfill({
        ...{ status: 200, headers: { 'X-Request-Id': 'a-test' }, contentType: 'application/json' },
        body: JSON.stringify(empty),
      });
    });
    await page.goto(`${new URL(page.url()).origin}/captains?show=${show}`);
    await expect(page.getByRole('status').filter({ hasText: 'جارٍ التحميل' }).first()).toBeAttached();
    go();
    await expect(page.getByText(nothing)).toBeVisible();
    await page.unroute(all);
    await page.route(all, (route) => route.fulfill({ status: 500, body: '' }));
    await page.reload();
    await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
    await page.unroute(all);
  }
});
