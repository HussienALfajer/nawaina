// S-010, AC-9 and AC-19: every new page while it loads, when it fails, without internet and without
// the permission.
import {
  approveArea,
  approveTariff,
  BORDER,
  importPlaces,
  placesOfAzaz,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { openAccount } from '@nawaina/test-environment/staff';
import { fits, test } from './city.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const PAGES = [
  { path: '/tariff', name: 'الأسعار', request: '**/v1/admin/tariffs', shows: 'ماذا يدفع الزبون؟' },
  { path: '/borders', name: 'حدود المدينة', request: '**/v1/admin/areas', shows: 'أضف نقطة' },
  { path: '/places', name: 'أسماء الأماكن', request: '**/v1/admin/landmarks', shows: 'البلدية' },
  { path: '/settings', name: 'الإعدادات', request: '**/v1/admin/settings', shows: 'توزيع الطلبات' },
];

for (const { path, name, request, shows } of PAGES) {
  test(`AC-9 AC-19 ${path}: loading, failed, full and offline`, async ({ page, nawaina, inside }) => {
    const owner = await openAccount(nawaina);
    await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
    await approveArea(nawaina, owner, 'cityBorder', BORDER);
    await approveTariff(nawaina, owner);
    await importPlaces(nawaina, await placesOfAzaz(nawaina));
    await inside('owner', '/log');
    let answer = () => {};
    const answered = new Promise<void>((done) => {
      answer = done;
    });
    await page.route(request, async (route) => {
      await answered;
      const problem = {
        type: 'about:blank',
        title: 'Unexpected error',
        status: 500,
        code: 'internal_error',
        requestId: '01981111-2222-7333-8444-555555555555',
      };
      await route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify(problem),
      });
    });
    await page.goto(new URL(path, page.url()).href);
    await expect(title(page, name)).toBeVisible();
    await expect(page.getByText('جارٍ التحميل…').first()).toBeAttached();
    await fits(page);
    answer();
    await expect(page.getByText('لم تفتح هذه الصفحة.')).toBeVisible();
    await expect(page.getByText('جارٍ التحميل…')).toHaveCount(0);
    await fits(page);

    await page.unroute(request);
    await button(page, 'أعد المحاولة').click();
    const content = page.getByRole('main').getByText(shows, { exact: true }).first();
    for (const size of [PHONE, PC]) {
      await page.setViewportSize(size);
      await expect(content).toBeVisible();
      await fits(page);
    }

    await page.context().setOffline(true);
    await expect(page.getByText(/بلا إنترنت\. ترى آخر ما وصل، \d\d:\d\d/)).toBeVisible();
    await expect(content).toBeVisible();
    await page.context().setOffline(false);
    await expect(page.getByText(/بلا إنترنت/)).toHaveCount(0);
  });
}

test('AC-9 AC-19 without the permission no page is in the menu, and no address shows one', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await importPlaces(nawaina, await placesOfAzaz(nawaina));
  // A role that has none of these pages: every address of them leads to its own one (M1.2).
  await inside('captainReviewer');
  for (const { path, name } of PAGES) {
    await page.goto(new URL(path, page.url()).href);
    await expect(title(page, 'الكباتن')).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  }
  await expect(page.getByText('البلدية')).toHaveCount(0);
});
