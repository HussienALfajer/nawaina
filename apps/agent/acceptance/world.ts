// S-020: a Nawaina for every worker, with an owner, open top-ups and shops whose page is open in the browser.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { type Agent, newAgent, setTopUps } from '@nawaina/test-environment/money';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { test as base, expect, type Page } from '@playwright/test';

type World = { nawaina: TestEnvironment; owner: Staff };
export const test = base.extend<
  {
    world: World;
    nawaina: TestEnvironment;
    atShop: (about?: Parameters<typeof newAgent>[2]) => Promise<Agent>;
  },
  { open: World }
>({
  open: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const nawaina = await startTestEnvironment({ web: 'agent', development: true });
      const owner = await openAccount(nawaina, 'owner', 'سليم');
      await withoutSharedLimits(nawaina);
      await setTopUps(nawaina, owner, true);
      await use({ nawaina, owner });
      await nawaina.close();
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  world: async ({ open }, use) => use(open),
  nawaina: async ({ open }, use) => use(open.nawaina),
  /** Past the sign-in, for the tests that are not about it. */
  atShop: async ({ open: { nawaina, owner }, page, context }, use) =>
    use(async (about) => {
      const agent = await newAgent(nawaina, owner, about);
      const [name = '', value = ''] = agent.cookie.split('=');
      const { hostname: domain } = new URL(nawaina.webUrl);
      const flags = { path: '/', httpOnly: true, secure: true, sameSite: 'Strict' as const };
      await context.addCookies([{ name, value, domain, ...flags }]);
      await page.goto(nawaina.webUrl);
      await expect(page.getByRole('heading', { name: agent.shop })).toBeVisible();
      return agent;
    }),
});

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
export const words = (page: Page, text: string | RegExp) => page.getByText(text).first();
/** From the home page to the amount for this captain. */
export async function lookUp(page: Page, number: string) {
  await button(page, /^اشحن لكابتن/).click();
  await page.getByLabel('رقم هاتف الكابتن').fill(number);
  await button(page, 'التالي').click();
}
export async function send(page: Page, amount: number, firstName: string) {
  await page.getByLabel('المبلغ', { exact: true }).fill(String(amount));
  await button(page, `أرسل إلى ${firstName} ليؤكد`).click();
}
/** What is wider than the phone would be cut off. */
export const fits = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    )
    .toBeLessThanOrEqual(0);

export { expect } from '@playwright/test';
