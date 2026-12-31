// S-009: what the acceptance tests of customers and captains share: invented numbers, and requests as
// a phone sends them.
import { randomInt, randomUUID } from 'node:crypto';
import type { TestEnvironment } from '../src/index.ts';
import { command } from './staff.ts';

export type App = 'customer' | 'captain';
export type Answer<Body = Record<string, unknown>> = { status: number; body: Body };

/** Nobody has it, and no other test uses it. */
export const inventedNumber = () => `+96394${String(randomInt(10_000_000)).padStart(7, '0')}`;

export async function ask(
  nawaina: TestEnvironment,
  method: string,
  path: string,
  { body, key = randomUUID(), token }: { body?: unknown; key?: string; token?: string } = {},
): Promise<Answer> {
  const answer = await fetch(`${nawaina.apiUrl}/v1/${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(method !== 'GET' && { 'Idempotency-Key': key }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await answer.text();
  return { status: answer.status, body: text ? JSON.parse(text) : {} };
}

export const askForCode = (nawaina: TestEnvironment, number: string, app: App = 'customer', key?: string) =>
  ask(nawaina, 'POST', 'sign-in/codes', { body: { number, app }, ...(key && { key }) });

/** Every code that the terminal showed for this number, the oldest first. */
export const codesFor = (nawaina: TestEnvironment, number: string): string[] =>
  nawaina
    .serverOutput()
    .split('\n')
    .filter((line) => line.includes(number))
    .flatMap((line) => line.replace(number, '').match(/\b\d{6}\b/) ?? []);

/** Asks for a code and reads it where a developer does. */
export async function codeFor(nawaina: TestEnvironment, number: string, app: App = 'customer') {
  const before = codesFor(nawaina, number).length;
  const answer = await askForCode(nawaina, number, app);
  if (answer.status >= 300) throw new Error(`${answer.status} ${JSON.stringify(answer.body)}`);
  for (const deadline = Date.now() + 5_000; Date.now() < deadline; ) {
    const code = codesFor(nawaina, number)[before];
    if (code) return code;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error('The terminal showed no code');
}

export const enter = (
  nawaina: TestEnvironment,
  number: string,
  code: string,
  app: App = 'customer',
  key?: string,
) => ask(nawaina, 'POST', 'sign-in/sessions', { body: { number, app, code }, ...(key && { key }) });

/** Another code than this one. */
export const wrong = (code: string, by = 1) => String((Number(code) + by) % 1_000_000).padStart(6, '0');

export const CONSENT = '2026-12-26';
export const KHALED = { firstName: 'خالد', lastName: 'الحسن', gender: 'man', consentVersion: CONSENT };

/** A customer with an account, signed in on one phone. */
export async function newCustomer(nawaina: TestEnvironment, number = inventedNumber()) {
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  const made = await ask(nawaina, 'POST', 'me', { body: KHALED, token: String(entered.body.token) });
  if (made.status !== 201) throw new Error(`${made.status} ${JSON.stringify(made.body)}`);
  return { number, token: String(made.body.token) };
}

/** Without a plate the car gets one at random. */
export async function newCaptain(
  nawaina: TestEnvironment,
  number = inventedNumber(),
  name = 'أحمد العلي',
  plate?: string,
) {
  const { code, output } = await command(nawaina, 'captain:add', [
    ...[number, '--name', name],
    ...(plate ? ['--plate', plate] : []),
  ]);
  if (code !== 0) throw new Error(output);
  return { number };
}

/** All tests come from one address. This keeps them out of the shared limits, unless one is about them. */
export async function changeSetting(
  nawaina: TestEnvironment,
  name: string,
  value: number | boolean,
): Promise<void> {
  await nawaina.query(
    `insert into setting_changes (name, value, made_by, reason) values ($1, $2::jsonb, $3, 'a test')`,
    [name, String(value), randomUUID()],
  );
}
export const withoutSharedLimits = (nawaina: TestEnvironment) =>
  Promise.all(
    ['codesPerAddressPerHour', 'messagesPerCountryPerDay', 'messagesToSyriaPerDay'].map((name) =>
      changeSetting(nawaina, name, 1_000),
    ),
  );
