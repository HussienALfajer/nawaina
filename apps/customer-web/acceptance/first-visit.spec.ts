// AC-4: mobile data is slow and expensive here (F019, ADR-0001). Raise the limit only on purpose,
// in a pull request that says why.
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { testOf } from '@nawaina/test-environment/web-application';
import { expect, type Page } from '@playwright/test';

const LIMIT = 150_000;
const test = testOf('customer-web');

/** Everything a browser with an empty cache loads for the first screen, compressed as a server would. */
async function firstVisit(page: Page, url: string): Promise<{ total: number; files: string[] }> {
  const responses: Promise<{ path: string; bytes: number }>[] = [];
  page.on('response', (response) => {
    responses.push(
      response.body().then((body) => ({
        path: new URL(response.url()).pathname,
        bytes: gzipSync(body).length,
      })),
    );
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await expect(page.getByText('قريبًا', { exact: true })).toBeVisible();
  const files = await Promise.all(responses);
  return {
    total: files.reduce((sum, { bytes }) => sum + bytes, 0),
    files: files.map(({ path, bytes }) => `${path}: ${bytes}`),
  };
}

test('AC-4 the first visit loads at most 150 KB of compressed files', async ({ page, nawaina }) => {
  const { total, files } = await firstVisit(page, nawaina.webUrl);
  expect(files.some((file) => file.includes('.js'))).toBe(true);
  expect(total, `${total} bytes:\n${files.join('\n')}`).toBeLessThanOrEqual(LIMIT);
});

test('AC-4 a page that became heavier is noticed', async ({ page, nawaina }) => {
  // Random, because anything else would disappear in the compression.
  const extra = randomBytes(LIMIT).toString('hex');
  await page.route('**/*.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\n//${extra}` });
  });
  expect((await firstVisit(page, nawaina.webUrl)).total).toBeGreaterThan(LIMIT);
});
