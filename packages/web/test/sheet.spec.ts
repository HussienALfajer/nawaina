// AC-17 for a sheet with choice cards, which no page has yet. The browser reaches a group of radio buttons
// with one Tab, so the sheet has to know where that group begins and ends.
import { expect } from '@playwright/test';
import { test } from '../acceptance/environment.ts';

for (const chosen of [undefined, 0, 1])
  test(`Tab stays in a sheet that ends with choice cards, chosen: ${chosen}`, async ({ page, pieces }) => {
    await pieces();
    await page.getByRole('button', { name: 'افتح الورقة' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('.sheet-paper').evaluate((paper, at) => {
      for (const button of paper.querySelectorAll('.button')) button.remove();
      for (const index of [0, 1]) {
        const radio = Object.assign(document.createElement('input'), {
          type: 'radio',
          name: 'how',
          id: `r${index}`,
        });
        radio.checked = index === at;
        paper.append(radio);
      }
    }, chosen);
    const close = sheet.getByRole('button', { name: 'أغلق' });
    for (const key of ['Tab', 'Shift+Tab']) {
      await close.focus();
      await page.keyboard.press(key);
      await expect(sheet.locator('input:focus'), key).toHaveCount(1);
      await page.keyboard.press(key);
      await expect(close, key).toBeFocused();
    }
  });
