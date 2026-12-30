// S-020: a panel for every worker, with an owner of the office, open top-ups and invented shops.
import { startTestEnvironment } from '@nawaina/test-environment';
import { type Agent, letHandoverAge, newAgent, setTopUps, topUp } from '@nawaina/test-environment/money';
import { withoutSharedLimits } from '@nawaina/test-environment/phones';
import { type Captain, newCaptain } from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import type { Page } from '@playwright/test';
import { test as base } from './panel.ts';

export const DAY = 24 * 60 * 60;

export const test = base.extend<
  {
    /** A shop, and what captains have paid there. */
    shop: (about?: Record<string, unknown>) => Promise<Agent>;
    paid: (agent: Agent, amount: number, daysAgo?: number) => Promise<Captain>;
  },
  { boss: Staff }
>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true, development: true });
      await withoutSharedLimits(environment);
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  /** Somebody of the office who is not the person at the screen. */
  boss: [
    async ({ environment }, use) => {
      const boss = await openAccount(environment, 'owner', 'سليم');
      await use(boss);
    },
    { scope: 'worker', timeout: 60_000 },
  ],
  shop: async ({ nawaina, boss }, use) => {
    await setTopUps(nawaina, boss, true);
    await use((about) => newAgent(nawaina, boss, about));
  },
  paid: async ({ nawaina }, use) =>
    use(async (agent, amount, daysAgo = 0) => {
      const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
      const { id } = await topUp(nawaina, agent, captain, amount);
      if (daysAgo) await letHandoverAge(nawaina, id, daysAgo * DAY);
      return captain;
    }),
});

export const row = (page: Page, text: string | RegExp) => page.getByRole('row').filter({ hasText: text });
export const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
/** A tab, a filter or a choice. */
export const chip = (page: Page, name: string | RegExp) => page.getByRole('radio', { name });
