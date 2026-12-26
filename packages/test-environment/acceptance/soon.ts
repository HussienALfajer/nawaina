// S-009, AC-11: the page of a web application that has nothing to do yet. The office system and the
// customer web version each call `soonIn` from their own acceptance folder. Colours by hand, from the spec.
import { expect } from '@playwright/test';
import type { WebApplication } from '../src/index.ts';
import { testOf } from './web-application.ts';

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
const SPEC = {
  light: { ground: '#F2F4F5', ink: '#1A1920' },
  dark: { ground: '#16151B', ink: '#F4F4F6' },
};

export function soonIn(web: WebApplication, arabicName: string): void {
  const test = testOf(web);

  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`on a device set to ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test('AC-11 the logo and «قريبًا», and nothing of the connection check', async ({ page, nawaina }) => {
        await page.goto(nawaina.webUrl);
        await expect(page).toHaveTitle(new RegExp(arabicName));
        const logo = page.getByRole('img', { name: 'نوينا', exact: true });
        await expect(logo).toBeVisible();
        const soon = page.getByText('قريبًا', { exact: true });
        await expect(soon).toBeVisible();
        await expect(page.locator('body')).toHaveCSS('background-color', rgb(SPEC[scheme].ground));
        await expect(soon).toHaveCSS('color', rgb(SPEC[scheme].ink));
        // Seen, not only there: in the colour of the ink.
        await expect(logo.locator('path').first()).toHaveCSS('fill', rgb(SPEC[scheme].ink));
        await expect(page.getByRole('button')).toHaveCount(0);
        await expect(page.getByText('الاتصال')).toHaveCount(0);

        const typeface = await soon.evaluate(async (element) => {
          await document.fonts.ready;
          return [
            getComputedStyle(element).fontFamily.split(',')[0]?.replaceAll('"', ''),
            ...[...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family),
          ].map((name) => name?.replaceAll('"', ''));
        });
        expect(new Set(typeface)).toEqual(new Set(['Alexandria']));
      });
    });
  }

  test('AC-11 on a small phone with text twice as large nothing is cut off, right to left', async ({
    page,
    nawaina,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(nawaina.webUrl);
    await page.addStyleTag({ content: ':root { font-size: 200% }' });
    await expect(page.getByText('قريبًا', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('img', { name: 'نوينا' })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('html')).toHaveCSS('direction', 'rtl');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test('nothing comes from another address, and the text can be read before the font arrives', async ({
    page,
    nawaina,
  }) => {
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(nawaina.webUrl) && !request.url().startsWith('data:'))
        elsewhere.push(request.url());
    });
    await page.route('**/*.woff2', () => {});
    await page.goto(nawaina.webUrl, { waitUntil: 'commit' });
    await expect(page.getByText('قريبًا', { exact: true })).toBeVisible();
    const drawn = () =>
      page.evaluate(() => [...document.fonts].map(({ display, status }) => ({ display, status })));
    await expect.poll(drawn).toEqual([{ display: 'swap', status: 'loading' }]);
    expect(elsewhere).toEqual([]);
  });

  test('the licence of the font and the credit of the icons have an address', async ({ page, nawaina }) => {
    const response = await page.goto(`${nawaina.webUrl}/licences.html`);
    expect(response?.status()).toBe(200);
    const text = page.locator('body');
    await expect(text).toContainText('SIL OPEN FONT LICENSE Version 1.1');
    await expect(text).toContainText('Copyright 2022 The Alexandria Project Authors');
    await expect(text).toContainText('أيقونات Solar من تصميم 480 Design، برخصة CC BY 4.0');
    await expect(text).toContainText('creativecommons.org/licenses/by/4.0');
    await expect(text).toContainText('غيّرنا ألوانها');
  });

  test('a page whose script does not arrive says so', async ({ page, nawaina }) => {
    await page.route('**/*.js', (route) => route.abort());
    await page.goto(nawaina.webUrl);
    await expect(page.getByText('إن بقيت هكذا فأعد تحميلها')).toBeVisible();
  });
}
