// S-008, AC-5, AC-6 and AC-9: what stands inside the panel, and how it looks beside the drawing.
import { atTheStartOfACode, changingCode, openAccount, signIn } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { button, code, email, expect, fillIn, PC, PHONE, password, test, title } from './panel.ts';

const SIGN_IN = 'ادخل إلى حسابك';
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
// By hand from the approved drawing (D-054) and the approved colours (M0.3).
const [BLACK, YELLOW] = ['#1A1920', '#FFCF19'];
const GROUND = { light: '#F2F4F5', dark: '#16151B' };
const fits = async (page: Page) => {
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(content).toBeLessThanOrEqual(screen as number);
};
const menu = (page: Page) => page.getByRole('navigation', { name: 'الصفحات' });

for (const { role, pages, sees } of [
  // Since S-012 both see the rides, since S-016 also the captains, and the reviewer sees only these (M1.2).
  // Since S-020 the accountant also sees the money (D-073), and since S-022 support what waits for a decision there.
  // Since S-026 support answers the complaints, beside the conversations.
  // Since S-023 the alarms and the live map stand first, and the accountant has no alarms (SAFE-2).
  // Nobody has ordered a ride or applied here.
  {
    role: 'support',
    // Since S-027 also the signals, and the customers between the rides and the captains.
    pages: ['الطوارئ', 'المحادثات', 'الشكاوى', 'الإشارات', 'الآن', 'الرحلات', 'الزبائن', 'الكباتن', 'المال'],
    sees: 'لا رحلات بهذا الاختيار.',
  },
  { role: 'accountant', pages: ['الآن', 'الرحلات', 'الكباتن', 'المال'], sees: 'لا رحلات بهذا الاختيار.' },
  { role: 'captainReviewer', pages: ['الإشارات', 'الكباتن'], sees: 'لا طلبات تنتظر.' },
] as const) {
  test(`AC-5 ${role}: the menu does not show the log, and its address shows nothing`, async ({
    page,
    inside,
  }) => {
    await page.setViewportSize(PC);
    await inside(role);
    for (const path of ['/', '/log']) {
      await page.goto(new URL(path, page.url()).href);
      await expect(page.getByText(sees)).toBeVisible();
      await expect(menu(page).getByRole('button')).toHaveText(pages);
      await expect(page.getByText('السجل', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('table')).toHaveCount(0);
    }
  });
}

test('AC-6 the owner reads the log newest first, and filters it by person and by kind', async ({
  page,
  nawaina,
  inside,
}) => {
  await atTheStartOfACode(20_000);
  const support = await openAccount(nawaina, 'support', 'ريم المجرّبة');
  await signIn(nawaina, { ...support, code: changingCode(support.secret) });
  await page.setViewportSize(PC);
  await inside('owner', '/log', 'سليم المجرّب');
  await expect(page.getByText('يُكتب كل فعل باسم صاحبه، ولا يستطيع أحد أن يمحوه، ولا المالك.')).toBeVisible();
  await expect(page.getByRole('columnheader')).toHaveText(['الوقت', 'من', 'ماذا فعل']);
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.first()).toContainText('سليم المجرّب');
  await expect(rows.first()).toContainText(/\d\d:\d\d/);

  await page.getByRole('combobox', { name: 'من', exact: true }).selectOption({ label: 'ريم المجرّبة' });
  await expect(rows.first()).toContainText('ريم المجرّبة');
  for (const row of await rows.all()) await expect(row).toContainText('ريم المجرّبة');
  await page.getByRole('main').getByRole('button', { name: 'الإعدادات', exact: true }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('لا شيء هنا الآن.')).toBeVisible();
  await button(page, 'الكل').click();
  await expect(rows.first()).toContainText('ريم المجرّبة');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`AC-9 ${scheme}: sign-in and frame are the drawing at 1366 and on a phone of 360`, async ({
    page,
    nawaina,
    inside,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(nawaina.webUrl);
    const aside = page.getByRole('complementary');
    for (const size of [PC, PHONE]) {
      await page.setViewportSize(size);
      await expect(title(page, SIGN_IN)).toBeVisible();
      await expect(aside).toHaveCSS('background-color', rgb(BLACK));
      await expect(aside).toContainText('أسعارك وحدود مدينتك وأسماء أماكنها، في مكان واحد.');
      await expect(aside).toContainText('© OpenStreetMap');
      await expect(page.locator('body')).toHaveCSS('background-color', rgb(GROUND[scheme]));
      const [picture, form] = [await aside.boundingBox(), await page.locator('form').boundingBox()];
      if (!picture || !form) throw new Error('nothing to measure');
      // Beside the form on a computer, right first; above it on a phone.
      if (size === PC) expect(picture.x).toBeGreaterThanOrEqual(form.x + form.width);
      else expect(form.y).toBeGreaterThanOrEqual(picture.y + picture.height - 1);
      await fits(page);
    }

    await inside('owner', '/log', 'سليم');
    await expect(page.getByRole('table')).toBeVisible();
    // A phone: the bar at the bottom, and every page in its sheet.
    const bar = menu(page);
    await expect(bar).toHaveCSS('background-color', rgb(BLACK));
    const box = await bar.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(PHONE.height, 0);
    await expect(bar.getByRole('button', { name: 'السجل' })).toHaveCSS('color', rgb(YELLOW));
    await fits(page);

    await page.setViewportSize(PC);
    await expect(menu(page)).toHaveCount(1);
    const current = menu(page).getByRole('button', { name: 'السجل' });
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(current).toHaveCSS('background-color', rgb(YELLOW));
    await expect(current).toHaveCSS('color', rgb(BLACK));
    const rail = await page.getByRole('complementary').boundingBox();
    expect(rail?.width).toBeCloseTo(224, 0);
    expect((rail?.x ?? 0) + (rail?.width ?? 0)).toBeCloseTo(PC.width, 0);
    await expect(page.getByRole('banner')).toContainText('سليم');
    await expect(page.getByRole('banner')).toContainText('المالك');
    await fits(page);
  });
}

test('AC-9 the button of the mode turns the panel dark and back, and the choice stays', async ({
  page,
  inside,
}) => {
  await page.setViewportSize(PC);
  await inside();
  const body = page.locator('body');
  await button(page, 'الوضع الليلي').click();
  await expect(body).toHaveCSS('background-color', rgb(GROUND.dark));
  await page.reload();
  await expect(body).toHaveCSS('background-color', rgb(GROUND.dark));
  await button(page, 'الوضع النهاري').click();
  await expect(body).toHaveCSS('background-color', rgb(GROUND.light));
});

test('AC-9 loading shows where the lines will be, and an error of ours says so and opens on a retry', async ({
  page,
  inside,
}) => {
  await inside('owner', '/log');
  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route('**/v1/admin/log**', async (route) => {
    await answered;
    const problem = {
      type: 'about:blank',
      title: 'Unexpected error',
      status: 500,
      code: 'unexpected_error',
      requestId: '01981111-2222-7333-8444-555555555555',
    };
    await route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify(problem),
    });
  });
  await page.reload();
  await expect(title(page, 'السجل')).toBeVisible();
  await expect(page.getByText('جارٍ التحميل…')).toBeAttached();
  await fits(page);
  answer();
  await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
  await expect(page.getByText('الخطأ عندنا وليس منك، ولم يضع شيء. وصل الخبر إلى المطوّر.')).toBeVisible();
  await expect(page.getByText('جارٍ التحميل…')).toHaveCount(0);
  await page.unroute('**/v1/admin/log**');
  await button(page, 'أعد المحاولة').click();
  await expect(page.getByRole('table')).toBeVisible();
});

test('AC-9 a server that cannot be reached is not called an error of ours', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('owner', '/log');
  await expect(page.getByRole('table')).toBeVisible();
  await nawaina.stopServer();
  try {
    await button(page, 'الدخول').click();
    await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('وصل الخبر إلى المطوّر.')).toHaveCount(0);
  } finally {
    await nawaina.startServer();
  }
  await button(page, 'أعد المحاولة').click();
  await expect(page.getByRole('table')).toBeVisible();
});

test('AC-9 without internet the last lines stay, with their hour, and the panel goes on by itself', async ({
  page,
  inside,
}) => {
  await inside('owner', '/log');
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows.first()).toBeVisible();
  const before = await rows.count();
  await page.context().setOffline(true);
  await expect(
    page.getByText(/بلا إنترنت\. ترى آخر ما وصل، \d\d:\d\d\. لا يُحفظ أي تغيير حتى يعود\./),
  ).toBeVisible();
  await expect(rows).toHaveCount(before);
  await fits(page);
  await page.context().setOffline(false);
  await expect(page.getByText(/بلا إنترنت/)).toHaveCount(0);
});

test('AC-9 the keyboard alone enters, filters, opens every page on a phone and leaves', async ({
  page,
  nawaina,
}) => {
  await atTheStartOfACode(20_000);
  const owner = await openAccount(nawaina);
  await page.goto(nawaina.webUrl);
  /** Tab until this has the focus, as a person would. */
  const reach = async (name: string) => {
    for (let step = 0; step < 25; step += 1) {
      const focused = page.locator(':focus');
      if ((await focused.count()) && (await focused.evaluate((element) => element.textContent)) === name)
        return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab never reaches ${name}`);
  };
  for (
    let step = 0;
    step < 5 && !(await email(page).evaluate((it) => it === document.activeElement));
    step += 1
  ) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.type(owner.email);
  await page.keyboard.press('Tab');
  await expect(password(page)).toBeFocused();
  await page.keyboard.insertText(owner.password);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(code(page)).toBeFocused();
  await page.keyboard.type(changingCode(owner.secret));
  await page.keyboard.press('Enter');
  await expect(title(page, 'الرحلات')).toBeVisible();

  await reach('المزيد');
  await page.keyboard.press('Enter');
  await reach('السجل');
  await page.keyboard.press('Enter');
  await expect(title(page, 'السجل')).toBeVisible();
  await reach('الدخول');
  await page.keyboard.press('Enter');
  await expect(button(page, 'الدخول')).toHaveAttribute('aria-pressed', 'true');
  await reach('المزيد');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'كل الصفحات' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(button(page, 'المزيد')).toBeFocused();
  await page.keyboard.press('Enter');
  await reach('تسجيل الخروج');
  await page.keyboard.press('Enter');
  await expect(title(page, SIGN_IN)).toBeVisible();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`AC-9 entering with "${reducedMotion}": the black area ${reducedMotion === 'reduce' ? 'does not move' : 'grows across the form'}`, async ({
    page,
    nawaina,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize(PC);
    await atTheStartOfACode();
    const owner = await openAccount(nawaina);
    await page.goto(nawaina.webUrl);
    await fillIn(page, owner, changingCode(owner.secret));
    await page.evaluate(() => {
      const widths = new Set<number>();
      const look = () => {
        // Only the one of the sign-in, which stands beside a form.
        const area = document.querySelector('form') && document.querySelector('aside');
        if (area) widths.add(Math.round(area.getBoundingClientRect().width));
        requestAnimationFrame(look);
      };
      look();
      Object.assign(window, { widths });
    });
    await button(page, 'ادخل').click();
    await expect(title(page, 'الرحلات')).toBeVisible();
    const widths = await page.evaluate(() => [...(window as unknown as { widths: Set<number> }).widths]);
    if (reducedMotion === 'reduce') expect(widths).toHaveLength(1);
    else expect(Math.max(...widths)).toBeGreaterThan(PC.width * 0.8);
  });
}
