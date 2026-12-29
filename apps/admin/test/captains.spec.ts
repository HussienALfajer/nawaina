// Pictures as a real phone takes them. The acceptance tests send one of eight points, which hides everything
// that is about size.

import { startTestEnvironment } from '@nawaina/test-environment';
import { type Kind, office, openApplication, setWords } from '@nawaina/test-environment/captains';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { expect, test as inPanel, PC } from '../acceptance/panel.ts';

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
