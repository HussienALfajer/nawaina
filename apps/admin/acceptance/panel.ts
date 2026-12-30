// S-008: a Nawaina for every worker, and staff who are already inside the panel.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  atTheStartOfACode,
  changingCode,
  openAccount,
  type Role,
  type Staff,
} from '@nawaina/test-environment/staff';
import { test as base, expect, type Page } from '@playwright/test';

export const test = base.extend<
  { nawaina: TestEnvironment; inside: (role?: Role, path?: string, name?: string) => Promise<Staff> },
  { environment: TestEnvironment }
>({
  environment: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const environment = await startTestEnvironment({ admin: true });
      await use(environment);
      await environment.close();
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  nawaina: async ({ environment }, use) => use(environment),
  // Past the form, for the tests that are not about it, and by the browser, so that the cookie is real.
  inside: async ({ nawaina, page }, use) =>
    use(async (role = 'owner', path = '/', name) => {
      await atTheStartOfACode();
      const person = await openAccount(nawaina, role, name);
      await page.goto(nawaina.webUrl);
      const body = { email: person.email, password: person.password, code: changingCode(person.secret) };
      const status = await page.evaluate(async (data) => {
        const headers = { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() };
        return (await fetch('/v1/staff/sessions', { method: 'POST', headers, body: JSON.stringify(data) }))
          .status;
      }, body);
      expect(status).toBe(201);
      await page.goto(nawaina.webUrl + path);
      return person;
    }),
});

export const PC = { width: 1366, height: 768 };
export const PHONE = { width: 360, height: 640 };

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The choice on a page. The menu has a page of the same name. */
export const choiceNow = (page: Page) =>
  page.getByRole('main').getByRole('button', { name: 'الآن', exact: true });
export const email = (page: Page) => page.getByLabel('البريد', { exact: true });
export const password = (page: Page) => page.getByLabel('كلمة السر', { exact: true });
export const code = (page: Page) => page.getByLabel('الرمز من تطبيق هاتفك', { exact: true });
export const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

export async function fillIn(page: Page, person: { email: string; password: string }, digits: string) {
  await email(page).fill(person.email);
  await password(page).fill(person.password);
  await code(page).fill(digits);
}

export { expect } from '@playwright/test';
