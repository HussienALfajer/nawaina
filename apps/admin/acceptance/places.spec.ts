// S-010, AC-2 to AC-4: the map of Azaz, and the page where the owner says which names are right.
import { importPlaces, type Place, placesOfAzaz } from '@nawaina/test-environment/city';
import type { Page } from '@playwright/test';
import { fits, map, mapIsReady, test } from './city.ts';
import { button, expect, PC, PHONE, title } from './panel.ts';

const place = (number: number, name: string, type = 'unknown'): Place => ({
  osmId: `node/${number}`,
  name,
  type,
  longitude: 37.04 + number / 1000,
  latitude: 36.585,
});
const LIST = [
  place(1, 'المشفى الأول', 'hospital'),
  place(2, 'سوق التجربة', 'market'),
  place(3, 'دوار التجربة'),
];
const row = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name });
const says = (page: Page, name: string, answer: string) =>
  row(page, name).getByRole('button', { name: answer, exact: true });

/** How much of a picture is of this colour, or very close to it. */
const shareOf = (page: Page, picture: Buffer, hex: string) =>
  page.evaluate(
    async ([data, colour]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      context.drawImage(bitmap, 0, 0);
      const { data: all } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      const wanted = [1, 3, 5].map((at) => Number.parseInt((colour as string).slice(at, at + 2), 16));
      let count = 0;
      for (let at = 0; at < all.length; at += 4) {
        if (wanted.every((value, part) => Math.abs(value - (all[at + part] as number)) < 6)) count += 1;
      }
      return count / (all.length / 4);
    },
    [picture.toString('base64'), hex],
  );

for (const scheme of ['light', 'dark'] as const) {
  test(`AC-2 ${scheme}: the map of Azaz is ours, names its source and asks nobody else`, async ({
    page,
    nawaina,
    inside,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize(PC);
    await importPlaces(nawaina, await placesOfAzaz(nawaina));
    const others: string[] = [];
    let ours = 0;
    page.on('request', (request) => {
      const { protocol, host } = new URL(request.url());
      if (!protocol.startsWith('http')) return;
      if (host !== new URL(nawaina.webUrl).host) others.push(request.url());
      else if (request.url().includes('/v1/map')) ours += 1;
    });
    await inside('owner', '/places');
    await mapIsReady(page);
    await expect(map(page).getByText('© OpenStreetMap')).toBeVisible();
    // By hand from the approved drawing: the ground and the streets, by day and by night.
    const [ground, street] = scheme === 'light' ? ['#E9ECEE', '#FFFFFF'] : ['#16151B', '#45444F'];
    const picture = await map(page).screenshot();
    expect(await shareOf(page, picture, ground as string)).toBeGreaterThan(0.2);
    expect(await shareOf(page, picture, street as string)).toBeGreaterThan(0.02);

    const box = await map(page).boundingBox();
    if (!box) throw new Error('no map');
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 120, y + 60, { steps: 5 });
    await page.mouse.up();
    await mapIsReady(page);
    await button(page, 'قرّب الخريطة').click();
    await button(page, 'قرّب الخريطة').click();
    await mapIsReady(page);
    expect((await map(page).screenshot()).equals(picture)).toBe(false);
    await button(page, 'بعّد الخريطة').click();
    await mapIsReady(page);
    expect(ours).toBeGreaterThan(0);
    expect(others).toEqual([]);
  });
}

test('AC-3 each answer is saved alone, and after closing in the middle the first unanswered one is next', async ({
  page,
  nawaina,
  inside,
}) => {
  await importPlaces(nawaina, LIST);
  const states = () => nawaina.query('select name, nicknames, state from landmarks order by osm_id');
  await inside('owner', '/places');
  await expect(page.getByText('راجعت 0 من 3.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('المشفى الأول');

  await says(page, 'المشفى الأول', 'صحيح').click();
  await expect(says(page, 'المشفى الأول', 'صحيح')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('راجعت 1 من 3.')).toBeVisible();
  expect((await states()).map(({ state }) => state)).toEqual(['shown', 'to_review', 'to_review']);

  await page.reload();
  await expect(page.getByText('راجعت 1 من 3.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('سوق التجربة');

  await says(page, 'سوق التجربة', 'اسم آخر').click();
  await page.getByLabel('الاسم الدارج', { exact: true }).fill('السوق الكبير');
  await page.getByLabel('أسماء أخرى يقولها الناس').fill('البازار، السوق');
  await button(page, 'احفظ الاسم').click();
  await expect(row(page, 'السوق الكبير')).toBeVisible();
  await says(page, 'دوار التجربة', 'احذف').click();
  await expect(page.getByText('راجعت 3 من 3.')).toBeVisible();
  expect(await states()).toEqual([
    { name: 'المشفى الأول', nicknames: [], state: 'shown' },
    { name: 'السوق الكبير', nicknames: ['البازار', 'السوق'], state: 'shown' },
    { name: 'دوار التجربة', nicknames: [], state: 'hidden' },
  ]);
  // Changing one's mind is another answer.
  await says(page, 'دوار التجربة', 'صحيح').click();
  await expect(says(page, 'دوار التجربة', 'صحيح')).toHaveAttribute('aria-pressed', 'true');
  expect((await states())[2]?.state).toBe('shown');
});

test('AC-3 an answer that did not arrive is not shown as saved, and what was typed stays', async ({
  page,
  nawaina,
  inside,
}) => {
  await importPlaces(nawaina, LIST);
  await inside('owner', '/places');
  await says(page, 'سوق التجربة', 'اسم آخر').click();
  await page.getByLabel('الاسم الدارج', { exact: true }).fill('السوق الكبير');
  await page.route('**/v1/admin/landmarks/**', (route) => route.abort());
  await button(page, 'احفظ الاسم').click();
  await expect(page.getByText(/تعذّر الوصول إلى نوينا/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel('الاسم الدارج', { exact: true })).toHaveValue('السوق الكبير');
  await expect(page.getByText('راجعت 0 من 3.')).toBeVisible();
  await page.unroute('**/v1/admin/landmarks/**');
  await button(page, 'احفظ الاسم').click();
  await expect(page.getByText('راجعت 1 من 3.')).toBeVisible();
});

for (const size of [PC, PHONE]) {
  test(`AC-4 at ${size.width}: a press on the map, a name and a type make a new place, and the log says so`, async ({
    page,
    nawaina,
    inside,
  }) => {
    await page.setViewportSize(size);
    await importPlaces(nawaina, LIST);
    await inside('owner', '/places');
    await mapIsReady(page);
    await map(page).scrollIntoViewIfNeeded();
    const box = await map(page).boundingBox();
    if (!box) throw new Error('no map');
    await page.mouse.click(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20);
    const name = page.getByLabel('اسم المكان الجديد', { exact: true });
    await expect(name).toBeVisible();
    // Without a name there is nothing to save.
    await expect(button(page, 'اكتب اسم المكان')).toHaveAttribute('aria-disabled', 'true');
    await name.fill('مدرسة التجربة');
    await button(page, 'مدرسة').click();
    await button(page, 'أضف المكان').click();
    await expect(row(page, 'مدرسة التجربة')).toBeVisible();
    const [added] = await nawaina.query(
      `select name, type, state, st_x(place::geometry) as x, st_y(place::geometry) as y
       from landmarks where name = 'مدرسة التجربة'`,
    );
    expect(added).toMatchObject({ type: 'school', state: 'shown' });
    // Somewhere in the town, not at a corner of the world.
    expect(Math.abs(added?.x - 37.045)).toBeLessThan(0.05);
    expect(Math.abs(added?.y - 36.585)).toBeLessThan(0.05);
    await fits(page);

    await page.goto(new URL('/log', page.url()).href);
    await button(page, 'الأسعار والمدينة').click();
    await expect(page.getByRole('table').locator('tbody tr').first()).toContainText('مدرسة التجربة');
  });
}

test('AC-9 «أين هو؟» shows the place on the map, and a list without places says what to do', async ({
  page,
  nawaina,
  inside,
}) => {
  await inside('owner', '/places');
  await expect(title(page, 'أسماء الأماكن')).toBeVisible();
  await expect(page.getByText('لا أماكن هنا بعد.')).toBeVisible();
  await expect(map(page)).toBeVisible();
  await importPlaces(nawaina, LIST);
  await page.reload();
  const where = row(page, 'دوار التجربة').getByRole('button', { name: 'أين هو؟', exact: true });
  await where.click();
  await expect(where).toHaveAttribute('aria-pressed', 'true');
  await fits(page);
});
