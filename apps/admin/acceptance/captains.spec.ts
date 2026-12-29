// S-016, AC-1, AC-5, AC-7, AC-12 and AC-14: the pages «الكباتن», «طلب انضمام» and «ملف كابتن».
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  acceptPapers,
  activate,
  codeOf,
  dayFromNow,
  fadi,
  good,
  office,
  openApplication,
  paperOf,
  photograph,
  prepare,
  RED,
  setWords,
  step,
} from '@nawaina/test-environment/captains';
import { codesFor, withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits } from './city.ts';
import { expect, test as inPanel, PC, PHONE, title } from './panel.ts';

const test = inPanel.extend<{ jamal: Staff }, { environment: TestEnvironment }>({
  // Codes of applicants are shown only by a server in development.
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
  // The reviewer whose requests prepare what a test begins with.
  jamal: async ({ nawaina }, use) => use(await openAccount(nawaina, 'captainReviewer', 'جمال')),
});

const TALL_PHONE = { width: 390, height: 844 };
const sheet = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) }).click();
const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const paper = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const picture = { name: 'paper.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(RED, 'base64') };
/** The camera or the files of the device, as the browser offers them. */
async function choose(page: Page, open: () => Promise<void>, count = 1) {
  const chooser = page.waitForEvent('filechooser');
  await open();
  await (await chooser).setFiles(Array.from({ length: count }, () => picture));
}
async function typeDate(page: Page, date: string) {
  const [year = '', month = '', day = ''] = date.split('-');
  await sheet(page).getByLabel('اليوم', { exact: true }).fill(day);
  await sheet(page).getByLabel('الشهر', { exact: true }).fill(month);
  await sheet(page).getByLabel('السنة', { exact: true }).fill(year);
}

test('from the first word to a captain, the whole way in the panel', async ({ page, nawaina, inside }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(PC);
  await inside('captainReviewer', '/captains', 'جمال');
  const about = fadi();
  await press(page, 'طلب من المكتب');
  await sheet(page).getByLabel('رقم هاتفه').fill(about.number);
  await sheet(page).getByLabel('اسمه كما في الهوية').fill('فادي سلوم');
  await sheet(page).getByLabel('السيارة وسنة صنعها').fill(about.car.model);
  await sheet(page).getByLabel('اللوحة').fill(about.car.plate);
  await sheet(page).getByText('تكسي', { exact: true }).click();
  await sheet(page).getByText('لغيره', { exact: true }).click();
  await sheet(page).getByRole('button', { name: 'أرسل الرمز إلى هاتفه' }).click();
  await expect.poll(() => codesFor(nawaina, about.number).length).toBe(1);
  await sheet(page)
    .getByLabel('الرمز الذي وصل إلى هاتفه')
    .fill(codesFor(nawaina, about.number)[0] ?? '');
  // Without the consent it does not open.
  await expect(sheet(page).getByRole('button', { name: 'افتح الطلب' })).toHaveCount(0);
  await sheet(page).getByText('وافق أن نحفظ بياناته وصور أوراقه لنراجع طلبه').click();
  await sheet(page).getByRole('button', { name: 'افتح الطلب' }).click();

  await expect(title(page, 'طلب انضمام')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الوثائق، قُبلت 0 من 9' })).toBeVisible();
  const nextYear = await dayFromNow(nawaina, 365);
  const papers: [string, number, boolean][] = [
    ['صورته الشخصية', 1, false],
    ['الهوية', 2, true],
    ['رخصة القيادة', 2, true],
    ['أوراق السيارة', 2, false],
    ['التأمين', 1, true],
    ['صور السيارة', 4, false],
    ['موافقة صاحب السيارة', 1, false],
    ['هوية صاحب السيارة', 2, false],
  ];
  for (const [name, count, hasDate] of papers) {
    const card = page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
    await choose(page, () => card.getByRole('button', { name: /صوّرها عنه/ }).click(), count);
    await card.getByRole('button', { name: /افتحها/ }).click();
    await expect(sheet(page).getByRole('img').first()).toBeVisible();
    await expect(sheet(page)).toContainText('كُتب في السجل أنك فتحتها');
    if (hasDate) await typeDate(page, nextYear);
    await sheet(page).getByRole('button', { name: 'اقبلها', exact: true }).click();
    await expect(card).toContainText('مقبولة');
  }
  await expect(page.getByRole('heading', { name: 'الوثائق، قُبلت 8 من 9' })).toBeVisible();
  await expect(paper(page, 'سجل عدلي')).toContainText('يحضرها إلى المقابلة');
  await expect(page.getByRole('button', { name: 'بقيت المقابلة' })).toBeVisible();

  await press(page, 'حدّد موعدًا');
  await sheet(page).getByRole('radiogroup').first().getByRole('radio').nth(1).check({ force: true });
  await sheet(page).getByRole('button', { name: 'أرسل الموعد' }).click();
  await page.getByText('قابلته، ووجهه وجه الهوية').click();
  await expect(page.getByRole('button', { name: 'بقي فحص السيارة' })).toBeVisible();
  await page.getByText('فحصت السيارة، وهي جيدة').click();
  await expect(page.getByRole('button', { name: 'بقي الاتفاق الموقّع' })).toBeVisible();
  await choose(page, () => press(page, 'صوّر الاتفاق الموقّع'));
  await expect(page.getByRole('button', { name: 'بقي السجل العدلي' })).toBeVisible();

  // The person refuses that a picture is kept: it is read and given back.
  await paper(page, 'سجل عدلي').getByRole('button').first().click();
  await sheet(page).getByRole('button', { name: 'قرأتها وأعدتها إليه' }).click();
  await typeDate(page, await dayFromNow(nawaina, -10));
  await sheet(page).getByRole('button', { name: 'احفظ التاريخ' }).click();
  await press(page, 'فعّل الكابتن');
  await sheet(page).getByRole('button', { name: 'فعّله' }).click();
  await expect(page.getByText('فادي سلوم كابتن الآن.')).toBeVisible();
  await press(page, 'كل الكباتن');
  await expect(row(page, 'فادي سلوم')).toContainText('خارج العمل');
});

test('AC-1 a private car of one’s own asks for 8 papers, the permit among them', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const own = fadi({ type: 'private', colour: 'فضي', isOwn: true });
  const { id } = await openApplication(nawaina, jamal, own);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await expect(page.getByRole('heading', { name: 'الوثائق، قُبلت 0 من 8' })).toBeVisible();
  await expect(paper(page, 'تصريح النقل بالتطبيق')).toContainText('لم تصل');
});

test('a paper with a wrong date is not accepted, and one is sent back with a reason', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const { id } = await openApplication(nawaina, jamal);
  await photograph(nawaina, jamal, id, 'drivingLicence');
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await press(page, 'ابدأ المراجعة');
  await typeDate(page, await dayFromNow(nawaina, -1));
  await expect(sheet(page)).toContainText('هذه الوثيقة منتهية.');
  await expect(sheet(page).getByRole('button', { name: 'لا تُقبل بهذا التاريخ' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'اطلب غيرها' }).click();
  await sheet(page).getByText('الوثيقة منتهية', { exact: true }).click();
  await sheet(page).getByRole('button', { name: 'اطلب غيرها' }).click();
  await expect(paper(page, 'رخصة القيادة')).toContainText('طلبنا غيرها');
  await expect(paper(page, 'رخصة القيادة')).toContainText('الوثيقة منتهية');
});

test('AC-13 and AC-8 whoever is late reads that something changed, and sees it', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const { id } = await openApplication(nawaina, jamal);
  const now = await photograph(nawaina, jamal, id, 'ownerConsent');
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await press(page, 'ابدأ المراجعة');
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  const { id: seen, version } = paperOf(now, 'ownerConsent');
  good(
    await office(nawaina, jamal, 'POST', `documents/${seen}/send-back`, {
      version,
      reason: 'الصورة غير واضحة',
    }),
  );
  await sheet(page).getByRole('button', { name: 'اقبلها', exact: true }).click();
  await expect(page.getByText('تغيّر هذا الطلب قبل قليل. هذا حاله الآن.')).toBeVisible();
  await expect(paper(page, 'موافقة صاحب السيارة')).toContainText('طلبنا غيرها');
});

test('AC-12 «احذفه بطلب منه» says what it does, and the application is gone', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const about = { ...fadi(), firstName: 'سنمار', lastName: 'العجيب' };
  const { id } = await openApplication(nawaina, jamal, about);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await press(page, 'احذفه بطلب منه');
  await expect(sheet(page)).toContainText('نحذف كل أوراقه وبياناته الآن، ولا نستطيع إرجاعها.');
  await sheet(page).getByRole('button', { name: 'احذفه' }).click();
  await expect(title(page, 'الكباتن')).toBeVisible();
  await expect(row(page, 'سنمار')).toHaveCount(0);
});

test('AC-14 without internet no paper opens and nothing is sent or waits', async ({
  page,
  context,
  nawaina,
  inside,
  jamal,
}) => {
  const { id } = await openApplication(nawaina, jamal);
  await photograph(nawaina, jamal, id, 'ownerConsent');
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await expect(paper(page, 'موافقة صاحب السيارة')).toContainText('تنتظر مراجعتك');
  await context.setOffline(true);
  await expect(page.getByText('لا يُحفظ أي تغيير حتى يعود', { exact: false })).toBeVisible();
  const sent: string[] = [];
  page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()));
  await paper(page, 'موافقة صاحب السيارة').getByRole('button').first().click();
  await expect(page.getByText('لا تُفتح الوثائق بلا إنترنت.')).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await press(page, 'ارفض الطلب');
  await sheet(page).getByLabel('أو اكتب بكلماتك').fill('الوثائق غير صحيحة');
  await expect(sheet(page).getByRole('button', { name: /إنترنت/ })).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await context.setOffline(false);
  await expect(page.getByText('لا يُحفظ أي تغيير حتى يعود', { exact: false })).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('AC-14 every page by day and night, wide and narrow', async ({ page, nawaina, inside, jamal }) => {
  test.setTimeout(120_000);
  const long = { firstName: 'عبد الرحمن', lastName: 'محيي الدين الشيخ إبراهيم' };
  const application = await openApplication(nawaina, jamal, { ...fadi(), ...long });
  await acceptPapers(nawaina, jamal, application, ['portrait', 'insurance']);
  const ready = await prepare(nawaina, jamal, { ...fadi(), firstName: 'أيمن' });
  good(await activate(nawaina, jamal, ready));
  const { captains } = good<{ captains: { id: string }[] }>(
    await office(nawaina, jamal, 'GET', `captains?search=${encodeURIComponent('أيمن')}`),
  );
  await inside('captainReviewer', '/captains', 'جمال');
  const pages: [string, string][] = [
    ['/captains', long.lastName],
    ['/captains?show=all', 'أيمن سلوم'],
    [`/captains/application/${application.id}`, 'الوثائق، قُبلت 2 من 9'],
    [`/captains/${captains[0]?.id}`, 'أيمن سلوم'],
  ];
  for (const [path, words] of pages) {
    await page.goto(nawaina.webUrl + path);
    for (const size of [PC, TALL_PHONE, PHONE]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme });
        await expect(page.getByText(words).first()).toBeVisible();
        await fits(page);
      }
    }
  }
  await page.setViewportSize(PC);
  await page.getByText('وثائقه', { exact: true }).click();
  await expect(row(page, 'رخصة القيادة')).toContainText('سارية');
  await page.getByText('ما حدث معه', { exact: true }).click();
  await expect(row(page, 'فعّل حسابه')).toContainText('جمال');
});

test('AC-14 empty, nothing found, loading and with an error', async ({ page, nawaina, inside }) => {
  // Other tests of this worker may have left some.
  await inside('captainReviewer', '/captains', 'جمال');
  const applications = '**/v1/admin/applications*';
  await page.route(applications, (route) =>
    route.fulfill({
      ...{ status: 200, headers: { 'X-Request-Id': 'a-test' }, contentType: 'application/json' },
      body: JSON.stringify({ applications: [], waiting: 0 }),
    }),
  );
  await page.reload();
  await expect(page.getByText('لا طلبات تنتظر.')).toBeVisible();
  await page.unroute(applications);
  await page.route(applications, (route) => route.fulfill({ status: 500, body: '' }));
  await page.reload();
  await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
  await page.unroute(applications);
  let answer = () => {};
  const held = new Promise<void>((done) => {
    answer = done;
  });
  await page.route(applications, async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'جارٍ التحميل' }).first()).toBeAttached();
  const arrived = page.waitForResponse(applications);
  answer();
  await arrived;
  await page.unroute(applications);
  await page.goto(`${nawaina.webUrl}/captains?show=all`);
  await page.getByLabel('ابحث عن كابتن').fill('لا أحد بهذا الاسم');
  await expect(page.getByText('لا كابتن بهذا الاسم أو الرقم.')).toBeVisible();
});

test('AC-11 the page warns about the other captain of the same car', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const about = { ...fadi(), firstName: 'باسل' };
  good(await activate(nawaina, jamal, await prepare(nawaina, jamal, about)));
  const { id } = await openApplication(nawaina, jamal, fadi({ plate: about.car.plate }));
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await expect(page.getByText('هذه اللوحة عند كابتن آخر أيضًا: باسل سلوم', { exact: false })).toBeVisible();
});

test('without an address of the office no appointment is made, and the page says why', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const application = await openApplication(nawaina, jamal);
  await acceptPapers(nawaina, jamal, application);
  await nawaina.query(
    `insert into setting_changes (name, value, made_by, reason) values ('officeAddress', 'null', $1, 'a test')`,
    [jamal.id],
  );
  try {
    const at = new Date(Date.now() + 86_400_000).toISOString();
    expect((await step(nawaina, jamal, application.id, 'interview', { at, note: null })).status).toBe(409);
    await inside('captainReviewer', `/captains/application/${application.id}`, 'جمال');
    await expect(page.getByText('لا عنوان للمكتب بعد', { exact: false })).toBeVisible();
  } finally {
    await setWords(nawaina, 'officeAddress', 'شارع مخترع 1');
  }
});

test('a wrong code opens nothing, and the page says how to go on', async ({
  page,
  nawaina,
  inside,
  jamal,
}) => {
  const about = fadi();
  const right = await codeOf(nawaina, jamal, about.number);
  await inside('captainReviewer', '/captains', 'جمال');
  await press(page, 'طلب من المكتب');
  await sheet(page).getByLabel('رقم هاتفه').fill(about.number);
  await sheet(page).getByLabel('اسمه كما في الهوية').fill('فادي سلوم');
  await sheet(page).getByLabel('السيارة وسنة صنعها').fill(about.car.model);
  await sheet(page).getByLabel('اللوحة').fill(about.car.plate);
  await sheet(page).getByRole('button', { name: 'أرسل الرمز إلى هاتفه' }).click();
  const wrong = right === '000000' ? '000001' : '000000';
  await sheet(page).getByLabel('الرمز الذي وصل إلى هاتفه').fill(wrong);
  await sheet(page).getByText('وافق أن نحفظ بياناته وصور أوراقه لنراجع طلبه').click();
  await sheet(page).getByRole('button', { name: 'افتح الطلب' }).click();
  await expect(sheet(page).getByText('الرمز غير صحيح', { exact: false })).toBeVisible();
});
