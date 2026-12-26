// S-010: what the acceptance criteria do not name. The map that does not arrive, work that is
// interrupted, very large letters, and periods that must leave no hour without a price.
import {
  approveArea,
  approveTariff,
  BORDER,
  importPlaces,
  placesOfAzaz,
  SERVICE_AREA,
} from '@nawaina/test-environment/city';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { fits, map, mapIsReady, test } from '../acceptance/city.ts';
import { button, expect, PC, PHONE, title } from '../acceptance/panel.ts';
import {
  amountOnly,
  type DraftPeriod,
  firstDraft,
  minorOf,
  overlapsOnItsDate,
  typedOf,
  withoutPeriod,
  withPeriod,
} from '../src/prices-draft.ts';

const minute = (page: Page) => page.getByRole('textbox', { name: 'الدقيقة' });

/** How many periods of every day are valid at each half hour. */
const covered = (draft: DraftPeriod[]) =>
  Array.from({ length: 48 }, (_, half) => {
    const now = half * 30;
    return draft.filter(({ date, fromMinute: from, toMinute: to }) =>
      date !== null ? false : from < to ? from <= now && now < to : now >= from || now < to,
    ).length;
  });

test('INV-8 whatever periods are added and removed, every minute of a day has exactly one price', () => {
  const [day] = firstDraft('نهار', 'ليل') as [DraftPeriod];
  const once = Array(48).fill(1);
  let checked = 0;
  for (let from = 0; from < 1440; from += 120) {
    for (let to = 120; to <= 1440; to += 120) {
      if (from === to % 1440) continue;
      const peak = { ...day, name: 'ذروة', fromMinute: from, toMinute: to };
      const one = withPeriod(firstDraft('نهار', 'ليل'), peak);
      expect(covered(one), `${from} to ${to}`).toEqual(once);
      for (const start of [0, 300, 900, 1380]) {
        const more = { ...day, name: 'أخرى', fromMinute: start, toMinute: (start + 240) % 1440 };
        const two = withPeriod(one, more);
        expect(covered(two), `${from} to ${to}, then ${start}`).toEqual(once);
        for (const gone of two) {
          if (two.length > 1) expect(covered(withoutPeriod(two, gone)), 'without one').toEqual(once);
          checked += 1;
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(1000);
  // Of one evening the hours of the other days stay as they are.
  const feast = { ...day, name: 'العيد', date: '2027-03-20', fromMinute: 960, toMinute: 1440 };
  const draft = withPeriod(firstDraft('نهار', 'ليل'), feast);
  expect(covered(draft)).toEqual(once);
  expect(overlapsOnItsDate(draft, { ...feast, fromMinute: 1380 })).toBe(true);
  expect(overlapsOnItsDate(draft, { ...feast, fromMinute: 600, toMinute: 960 })).toBe(false);
});

test('MON-1 a typed amount is exact to the last minor unit, and what is no amount stays out', () => {
  for (const minor of [0, 1, 5, 10, 99, 100, 450, 1005, 12_345, 99_999_999]) {
    expect(minorOf(typedOf(minor))).toBe(minor);
  }
  expect([minorOf('4.5'), minorOf('0.07'), minorOf('4.'), minorOf(''), minorOf('.5')]).toEqual([
    450,
    7,
    400,
    undefined,
    undefined,
  ]);
  expect([amountOnly('1,850'), amountOnly('٤٥٫5'), amountOnly('-30 ل.س'), amountOnly('1.234')]).toEqual([
    '1850',
    '45.5',
    '30.',
    '1.23',
  ]);
});

test('a map that does not arrive says so, the page still works, and the map comes when asked again', async ({
  page,
  nawaina,
  inside,
}) => {
  await importPlaces(nawaina, await placesOfAzaz(nawaina));
  await page.route('**/v1/map.pmtiles', (route) => route.abort());
  await inside('owner', '/places');
  await expect(page.getByText('لم تظهر الخريطة.')).toBeVisible();
  const row = page.getByRole('main').getByRole('listitem').first();
  await row.getByRole('button', { name: 'صحيح', exact: true }).click();
  await expect(page.getByText('راجعت 1 من 92.')).toBeVisible();
  await page.unroute('**/v1/map.pmtiles');
  await map(page).getByRole('button', { name: 'أعد المحاولة', exact: true }).click();
  await mapIsReady(page);
  await expect(page.getByText('لم تظهر الخريطة.')).toHaveCount(0);
});

test('typed prices are still there after another page, and not for the next person', async ({
  page,
  nawaina,
  inside,
}) => {
  await page.setViewportSize(PC);
  await approveTariff(nawaina, await openAccount(nawaina));
  await inside('owner', '/tariff');
  await minute(page).fill('2.5');
  await button(page, 'السجل').click();
  await expect(title(page, 'السجل')).toBeVisible();
  await button(page, 'الأسعار').click();
  await expect(minute(page)).toHaveValue('2.5');
  await button(page, 'تسجيل الخروج').click();
  await expect(title(page, 'ادخل إلى حسابك')).toBeVisible();
  await inside('owner', '/tariff');
  await expect(minute(page)).toHaveValue('3');
});

test('a name that is being typed survives a lost connection', async ({ page, nawaina, inside }) => {
  await importPlaces(nawaina, await placesOfAzaz(nawaina));
  await inside('owner', '/places');
  await page
    .getByRole('main')
    .getByRole('listitem')
    .first()
    .getByRole('button', { name: 'اسم آخر', exact: true })
    .click();
  await page.getByLabel('الاسم الدارج', { exact: true }).fill('القلعة');
  await page.context().setOffline(true);
  await expect(page.getByText(/بلا إنترنت\. ترى آخر ما وصل/)).toBeVisible();
  const answered = page.waitForResponse('**/v1/admin/landmarks');
  await page.context().setOffline(false);
  await answered;
  await expect(page.getByLabel('الاسم الدارج', { exact: true })).toHaveValue('القلعة');
  await button(page, 'احفظ الاسم').click();
  await expect(page.getByText('راجعت 1 من 92.')).toBeVisible();
});

for (const path of ['/tariff', '/borders', '/places', '/settings']) {
  test(`${path} on a small phone with text twice as large: nothing is cut off`, async ({
    page,
    nawaina,
    inside,
  }) => {
    const owner = await openAccount(nawaina);
    await approveArea(nawaina, owner, 'serviceArea', SERVICE_AREA);
    await approveArea(nawaina, owner, 'cityBorder', BORDER);
    await approveTariff(nawaina, owner);
    await importPlaces(nawaina, await placesOfAzaz(nawaina));
    await page.setViewportSize(PHONE);
    await inside('owner', path);
    await page.addStyleTag({ content: ':root { font-size: 200% }' });
    await expect(page.locator('main .card').first()).toBeVisible();
    await fits(page);
    const outside = await page.locator('main :is(p, b, h2, input, label, button)').evaluateAll((all) =>
      all
        // The map and a row of chips move by themselves.
        .filter((element) => !element.closest('.chips, .city-map-overlay, .toast-place'))
        .map((element) => ({ text: element.textContent, box: element.getBoundingClientRect() }))
        .filter(({ box: { left, right, width } }) => width > 1 && (left < 0 || right > innerWidth + 1))
        .map(({ text, box }) => `${text} ${box.left}–${box.right}`),
    );
    expect(outside).toEqual([]);
  });
}
