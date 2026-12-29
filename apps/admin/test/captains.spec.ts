// Pictures as a real phone takes them. The acceptance tests send one of eight points, which hides everything
// that is about size.

import { startTestEnvironment } from '@nawaina/test-environment';
import {
  acceptPapers,
  activate,
  decide,
  fadi,
  good,
  type Kind,
  office,
  openApplication,
  paperOf,
  prepare,
  readApplication,
  reject,
  photograph as send,
  setWords,
} from '@nawaina/test-environment/captains';
import { codesFor, withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { expect, test as inPanel, PC, title } from '../acceptance/panel.ts';

const test = inPanel.extend({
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
});

/** 12 million points of many colours, which JPEG cannot make small. */
const photograph = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('no canvas');
    for (let count = 0; count < 60_000; count += 1) {
      pen.fillStyle = `hsl(${(count * 137) % 360} 80% ${20 + (count % 60)}%)`;
      pen.fillRect((count * 7919) % 4000, (count * 104_729) % 3000, 24, 18);
    }
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1] as string;
  });

const papers: [string, Kind, number][] = [
  ['صورته الشخصية', 'portrait', 200],
  ['التأمين', 'insurance', 600],
];
for (const [name, kind, most] of papers) {
  test(`a photograph of a phone becomes small enough before it is sent: ${kind}`, async ({
    page,
    nawaina,
    inside,
  }) => {
    const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
    const { id } = await openApplication(nawaina, jamal);
    await page.setViewportSize(PC);
    await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
    const card = page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
    await expect(card).toBeVisible();
    const buffer = Buffer.from(await photograph(page), 'base64');
    expect(buffer.length).toBeGreaterThan(1_500_000);
    const chooser = page.waitForEvent('filechooser');
    await card.getByRole('button').first().click();
    const sent = page.waitForRequest((request) => request.method() === 'POST');
    await (await chooser).setFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer });
    const { picture } = (await sent).postDataJSON() as { picture: string };
    expect(Buffer.from(picture, 'base64').length).toBeLessThanOrEqual(most * 1024);
    await expect(card).toContainText('تنتظر مراجعتك');
    const { papers: now } = (await office(nawaina, jamal, 'GET', `applications/${id}`)).body as {
      papers: { kind: string; state: string }[];
    };
    expect(now.find((one) => one.kind === kind)?.state).toBe('sent');
  });
}

test('a file that is no picture is refused in words, and nothing is sent', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, jamal);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  const card = page.getByRole('listitem').filter({ hasText: 'التأمين' });
  const chooser = page.waitForEvent('filechooser');
  await card.getByRole('button').first().click();
  await (await chooser).setFiles({
    name: 'p.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('no picture'),
  });
  await expect(page.getByText('لم نستطع فتح هذه الصورة.', { exact: false })).toBeVisible();
  await expect(card).toContainText('لم تصل');
});

// What the reviews of S-016 found, so that it stays repaired.
const sheet = (page: Page) => page.getByRole('dialog');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const face = (page: Page) => page.getByText('قابلته، ووجهه وجه الهوية');
const changed = 'تغيّر هذا الطلب قبل قليل. هذا حاله الآن.';

test('after a new appointment, and after a corrected plate, the ticks can be set again', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id, about } = await prepare(nawaina, jamal);
  await page.setViewportSize(PC);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await expect(page.getByRole('button', { name: 'فعّل الكابتن' })).toBeVisible();
  await press(page, 'حدّد موعدًا');
  await expect(sheet(page)).toContainText('علّم من جديد أنك قابلته');
  await sheet(page).getByRole('radiogroup').first().getByRole('radio').nth(1).check({ force: true });
  await press(page, 'أرسل الموعد');
  await expect(page.getByRole('button', { name: 'بقيت المقابلة' })).toBeVisible();
  await face(page).click();
  await expect(page.getByRole('button', { name: 'فعّل الكابتن' })).toBeVisible();

  const { firstName, lastName, car } = about;
  const { version } = await readApplication(nawaina, jamal, id);
  const body = { version, firstName, lastName, car: { ...car, plate: fadi().car.plate } };
  const corrected = good<typeof about & Awaited<ReturnType<typeof readApplication>>>(
    await office(nawaina, jamal, 'PUT', `applications/${id}`, body),
  );
  const missing = corrected.papers.filter(({ state }) => state === 'missing').map(({ kind }) => kind);
  await acceptPapers(nawaina, jamal, corrected, missing);
  await page.reload();
  await page.getByText('فحصت السيارة، وهي جيدة').click();
  await press(page, 'فعّل الكابتن');
  await press(page, 'فعّله');
  await expect(page.getByText('فادي سلوم كابتن الآن.')).toBeVisible();
});

test('AC-8 whoever loses against a decision reads that something changed', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const ready = await prepare(nawaina, jamal);
  await inside('captainReviewer', `/captains/application/${ready.id}`, 'جمال');
  await press(page, 'فعّل الكابتن');
  good(await reject(nawaina, jamal, ready));
  await press(page, 'فعّله');
  await expect(page.getByText('رفضت الطلب.', { exact: false })).toBeVisible();
  await expect(page.getByText(changed)).toBeVisible();
});

test('AC-16 whoever loses the permission loses the application and the papers on the screen', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const ready = await prepare(nawaina, jamal, { ...fadi(), firstName: 'أيمن' });
  good(await activate(nawaina, jamal, ready));
  const { captains } = good<{ captains: { id: string }[] }>(
    await office(nawaina, jamal, 'GET', `captains?search=${encodeURIComponent('أيمن')}`),
  );
  const { id } = await openApplication(nawaina, jamal, { ...fadi(), firstName: 'سنمار' });
  await page.setViewportSize(PC);
  const { id: reviewer } = await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  const become = (role: string) =>
    nawaina.query('update staff set role = $2 where id = $1', [reviewer, role]);
  await expect(page.getByText('سنمار').first()).toBeVisible();
  await become('support');
  await page.getByRole('button', { name: /^أظهر رقم المتقدم/ }).click();
  await expect(title(page, 'طلب انضمام')).toHaveCount(0);
  await expect(page.getByText('سنمار')).toHaveCount(0);

  await become('captainReviewer');
  await page.goto(`${nawaina.webUrl}/captains/${captains[0]?.id}`);
  await page.getByText('وثائقه', { exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'رخصة القيادة' })).toBeVisible();
  await become('support');
  await page.getByRole('row').filter({ hasText: 'رخصة القيادة' }).getByRole('button').click();
  await expect(page.getByRole('row').filter({ hasText: 'رخصة القيادة' })).toHaveCount(0);
});

test('the office form keeps what was typed when it is closed, and nothing once it is sent', async ({
  page,
  nawaina,
  inside,
}) => {
  const { number, car } = fadi();
  await inside('captainReviewer', '/captains', 'جمال');
  await press(page, 'طلب من المكتب');
  await sheet(page).getByLabel('رقم هاتفه').fill(number);
  await sheet(page).getByLabel('اسمه كما في الهوية').fill('فادي سلوم');
  await sheet(page).getByLabel('السيارة وسنة صنعها').fill(car.model);
  await sheet(page).getByLabel('اللوحة').fill(car.plate);
  await press(page, 'أرسل الرمز إلى هاتفه');
  await expect.poll(() => codesFor(nawaina, number).length).toBe(1);
  await sheet(page)
    .getByLabel('الرمز الذي وصل إلى هاتفه')
    .fill(codesFor(nawaina, number)[0] ?? '');
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await press(page, 'طلب من المكتب');
  await expect(sheet(page).getByLabel('اسمه كما في الهوية')).toHaveValue('فادي سلوم');
  await sheet(page).getByText('وافق أن نحفظ بياناته وصور أوراقه لنراجع طلبه').click();
  await press(page, 'افتح الطلب');
  await expect(title(page, 'طلب انضمام')).toBeVisible();
  expect(codesFor(nawaina, number)).toHaveLength(1);
  await page.goBack();
  await press(page, 'طلب من المكتب');
  await expect(sheet(page).getByLabel('اسمه كما في الهوية')).toHaveValue('');
});

test('no other press comes between two photographs of one paper', async ({ page, nawaina, inside }) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, jamal);
  await send(nawaina, jamal, id, 'ownerConsent');
  // The second picture is made smaller only when the test says so, as on a slow computer.
  await page.addInitScript(() => {
    const real = window.createImageBitmap.bind(window) as (file: Blob) => Promise<ImageBitmap>;
    let count = 0;
    Object.assign(window, {
      createImageBitmap: async (file: Blob) => {
        count += 1;
        if (count === 2) await new Promise((done) => Object.assign(window, { goOn: done }));
        return real(file);
      },
    });
  });
  // An answer that takes long: with it on its way, the next picture had no turn.
  await page.route('**/documents/*/accept', async (route) => {
    await new Promise((done) => setTimeout(done, 3_000));
    await route.continue();
  });
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  const buffer = Buffer.from(await photograph(page), 'base64');
  const card = page.getByRole('listitem').filter({ has: page.getByText('صور السيارة', { exact: true }) });
  const chooser = page.waitForEvent('filechooser');
  await card.getByRole('button').first().click();
  await (await chooser).setFiles(
    [1, 2, 3, 4].map((at) => ({ name: `${at}.jpg`, mimeType: 'image/jpeg', buffer })),
  );
  await page.waitForFunction(() => 'goOn' in window);
  await page
    .getByRole('listitem')
    .filter({ has: page.getByText('موافقة صاحب السيارة', { exact: true }) })
    .getByRole('button')
    .first()
    .click();
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  const accept = sheet(page).getByRole('button').filter({ hasText: 'اقبلها' });
  // Without the mouse, because the sheet may still be rising.
  await accept.dispatchEvent('click');
  await page.evaluate(() => (window as unknown as { goOn: () => void }).goOn());
  await page.keyboard.press('Escape');
  await expect(card).toContainText('تنتظر مراجعتك');
  expect(paperOf(await readApplication(nawaina, jamal, id), 'carPhotos').state).toBe('sent');
});

test('AC-13 a paper is never sent back in a version that nobody looked at', async ({
  page,
  context,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, jamal);
  const first = await send(nawaina, jamal, id, 'ownerConsent');
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await press(page, 'ابدأ المراجعة');
  await expect(sheet(page).getByRole('img').first()).toBeVisible();
  await press(page, 'اطلب غيرها');
  await sheet(page).getByText('الصورة غير واضحة', { exact: true }).click();
  await context.setOffline(true);
  await expect(sheet(page).getByRole('button', { name: /إنترنت/ })).toBeVisible();
  const back = { reason: 'الوثيقة منتهية' };
  good(await decide(nawaina, jamal, paperOf(first, 'ownerConsent'), back));
  await send(nawaina, jamal, id, 'ownerConsent');
  const read = page.waitForResponse((answer) => answer.url().endsWith(`/applications/${id}`) && answer.ok());
  await context.setOffline(false);
  await read;
  await press(page, 'اطلب غيرها');
  await expect(page.getByText(changed)).toBeVisible();
  expect(paperOf(await readApplication(nawaina, jamal, id), 'ownerConsent').state).toBe('sent');
});

test('after an erasure the list says that it is done', async ({ page, nawaina, inside }) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, jamal);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  await press(page, 'احذفه بطلب منه');
  await press(page, 'احذفه');
  await expect(page.getByText('حُذف الطلب وكل ما فيه.')).toBeVisible();
});

test('AC-14 and AC-23 every page says that it loads, and why it did not open', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id } = await openApplication(nawaina, jamal);
  good(await activate(nawaina, jamal, await prepare(nawaina, jamal, { ...fadi(), firstName: 'وائل' })));
  const { captains } = good<{ captains: { id: string }[] }>(
    await office(nawaina, jamal, 'GET', `captains?search=${encodeURIComponent('وائل')}`),
  );
  await inside('owner', '/captains', 'سليم');
  for (const [path, request] of [
    ['/captains?show=all', /\/v1\/admin\/captains(\?|$)/],
    [`/captains/${captains[0]?.id}`, `**/v1/admin/captains/${captains[0]?.id}`],
    [`/captains/application/${id}`, `**/v1/admin/applications/${id}`],
    ['/team', '**/v1/admin/staff'],
  ] as const) {
    let answer = () => {};
    const held = new Promise<void>((done) => {
      answer = done;
    });
    await page.route(request, async (route) => {
      await held;
      await route.fulfill({ status: 500, body: '' });
    });
    await page.goto(nawaina.webUrl + path);
    await expect(page.getByRole('status').filter({ hasText: 'جارٍ التحميل' }).first(), path).toBeAttached();
    answer();
    await expect(page.getByText('لم تفتح هذه الصفحة.'), path).toBeVisible();
    await page.unroute(request);
    await page.getByRole('button', { name: 'أعد المحاولة' }).click();
    await expect(page.getByText('لم تفتح هذه الصفحة.'), path).toHaveCount(0);
  }
});

test('the viewer says which name or car has to stand on a paper, and none on the card of the owner', async ({
  page,
  nawaina,
  inside,
}) => {
  const jamal = await openAccount(nawaina, 'captainReviewer', 'جمال');
  const { id, about } = await openApplication(nawaina, jamal);
  const papers: [Kind, string, string | undefined][] = [
    ['identityCard', 'الهوية', 'فادي سلوم'],
    ['insurance', 'التأمين', about.car.plate],
    ['ownerIdentityCard', 'هوية صاحب السيارة', undefined],
  ];
  for (const [kind] of papers) await send(nawaina, jamal, id, kind);
  await inside('captainReviewer', `/captains/application/${id}`, 'جمال');
  for (const [, name, words] of papers) {
    const card = page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
    await card.getByRole('button').first().click();
    await expect(sheet(page).getByRole('img').first()).toBeVisible();
    if (words) await expect(sheet(page)).toContainText(words);
    else await expect(sheet(page)).not.toContainText(/فادي|كيا/);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
  }
});
