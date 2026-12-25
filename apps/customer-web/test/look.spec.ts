// What the notice of all three web applications does with its text. The rest of the look: acceptance/.
import { testOf } from '@nawaina/test-environment/web-application';
import { expect } from '@playwright/test';

const test = testOf('customer-web');

test('of two sentences the first is bold, and one alone is not', async ({ page, nawaina }) => {
  await page.goto(nawaina.webUrl);
  const bold = page.getByRole('status').locator('strong');
  await expect(page.getByRole('status')).toHaveText('لم تجرّب الاتصال بعد.');
  await expect(bold).toHaveCount(0);
  await page.route('**/v1/connection-checks', (route) => route.abort());
  await page.getByRole('button').click();
  await expect(bold).toHaveText('تعذّر الوصول إلى نوينا.');
});
