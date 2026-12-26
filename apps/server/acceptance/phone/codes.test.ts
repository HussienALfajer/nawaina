// S-009, AC-3 and AC-4: what a code is worth.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  ask,
  CONSENT,
  codeFor,
  enter,
  inventedNumber,
  KHALED,
  newCaptain,
  newCustomer,
  withoutSharedLimits,
  wrong,
} from '@nawaina/test-environment/phones';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ development: true });
  await withoutSharedLimits(nawaina);
});
afterAll(() => nawaina?.close());

const customers = (number: string) => nawaina.query('select from customers where number = $1', [number]);

test('AC-3 a new customer has no account before the consent, and with it version and moment are kept', async () => {
  const number = inventedNumber();
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  expect(entered).toMatchObject({ status: 201, body: { person: null } });
  const token = String(entered.body.token);
  expect(await customers(number)).toEqual([]);

  const { consentVersion: _, ...withoutConsent } = KHALED;
  for (const body of [
    withoutConsent,
    { ...KHALED, consentVersion: '' },
    { ...KHALED, consentVersion: 'none' },
  ]) {
    expect(await ask(nawaina, 'POST', 'me', { body, token })).toMatchObject({
      status: 400,
      body: { code: 'validation_failed' },
    });
  }
  expect(await customers(number)).toEqual([]);

  const before = Date.now();
  const made = await ask(nawaina, 'POST', 'me', { body: { ...KHALED, birthDate: '1995-03-15' }, token });
  expect(made).toMatchObject({
    status: 201,
    body: { person: { firstName: 'خالد', lastName: 'الحسن', number } },
  });
  const [consent] = await nawaina.query<{ version: string; at: Date }>(
    'select version, given_at as at from consents c join customers p on p.id = c.customer_id where p.number = $1',
    [number],
  );
  expect(consent?.version).toBe(CONSENT);
  expect(Math.abs((consent?.at.getTime() ?? 0) - before)).toBeLessThan(10_000);
});

test('AC-3 INV-12 the server cannot change or delete a consent', async () => {
  const may = (right: string) =>
    right === 'DELETE' || right === 'TRUNCATE'
      ? `has_table_privilege('nawaina_server', 'consents', '${right}')`
      : `has_any_column_privilege('nawaina_server', 'consents', '${right}')`;
  const rights = ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'];
  const [row] = await nawaina.query(`select ${rights.map((right) => `${may(right)} as "${right}"`).join()}`);
  expect(row).toEqual({ INSERT: true, UPDATE: false, DELETE: false, TRUNCATE: false });
});

test('AC-3 the date of birth may be left out, the other fields may not', async () => {
  const number = inventedNumber();
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  const token = String(entered.body.token);
  for (const change of [
    { firstName: ' ' },
    { lastName: '' },
    { gender: 'other' },
    { birthDate: '2999-01-01' },
    { birthDate: '1995-02-30' },
  ]) {
    expect((await ask(nawaina, 'POST', 'me', { body: { ...KHALED, ...change }, token })).status).toBe(400);
  }
  expect((await ask(nawaina, 'POST', 'me', { body: KHALED, token })).status).toBe(201);
});

test('AC-3 a customer with an account comes in with the code alone', async () => {
  const { number } = await newCustomer(nawaina);
  const entered = await enter(nawaina, number, await codeFor(nawaina, number));
  expect(entered).toMatchObject({ status: 201, body: { person: { number, firstName: 'خالد' } } });
  expect(await ask(nawaina, 'GET', 'me', { token: String(entered.body.token) })).toMatchObject({
    status: 200,
    body: { number },
  });
});

test('AC-3 the token of somebody without an account opens nothing but the form', async () => {
  const number = inventedNumber();
  const { body } = await enter(nawaina, number, await codeFor(nawaina, number));
  expect(await ask(nawaina, 'GET', 'me', { token: String(body.token) })).toMatchObject({
    status: 401,
    body: { code: 'signed_out' },
  });
});

test('AC-3 a code is not taken after 5 minutes', async () => {
  const number = inventedNumber();
  const code = await codeFor(nawaina, number);
  await nawaina.query(
    `update sign_in_codes set expires_at = expires_at - interval '4 minutes 50 seconds' where number = $1`,
    [number],
  );
  expect((await enter(nawaina, number, wrong(code))).body).toMatchObject({ code: 'code_wrong' });
  await nawaina.query(
    `update sign_in_codes set expires_at = expires_at - interval '10 seconds' where number = $1`,
    [number],
  );
  expect((await enter(nawaina, number, code)).body).toMatchObject({ code: 'code_expired' });
});

test('AC-4 each wrong try says how many are left, and after 5 the right code is dead too', async () => {
  const number = inventedNumber();
  const code = await codeFor(nawaina, number);
  for (const triesLeft of [4, 3, 2, 1]) {
    expect(await enter(nawaina, number, wrong(code, triesLeft))).toMatchObject({
      status: 401,
      body: { code: 'code_wrong', triesLeft },
    });
  }
  expect((await enter(nawaina, number, wrong(code, 9))).body).toMatchObject({ code: 'too_many_tries' });
  const dead = await enter(nawaina, number, code);
  expect(dead.status).toBeGreaterThanOrEqual(400);
  // A new one works.
  expect((await enter(nawaina, number, await codeFor(nawaina, number))).status).toBe(201);
});

test('AC-4 of 50 wrong tries at the same moment 5 are looked at', async () => {
  const number = inventedNumber();
  const code = await codeFor(nawaina, number);
  const answers = await Promise.all(
    Array.from({ length: 50 }, (_, i) => enter(nawaina, number, wrong(code, i + 1))),
  );
  expect(answers.filter(({ body }) => body.code === 'code_wrong')).toHaveLength(4);
  expect(answers.every(({ status }) => status >= 400)).toBe(true);
  expect((await enter(nawaina, number, code)).status).toBeGreaterThanOrEqual(400);
});

test('AC-4 the right code opens one session, also with 20 uses at the same moment', async () => {
  const { number } = await newCustomer(nawaina);
  const code = await codeFor(nawaina, number);
  const answers = await Promise.all(Array.from({ length: 20 }, () => enter(nawaina, number, code)));
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  expect((await enter(nawaina, number, code)).status).toBeGreaterThanOrEqual(400);
});

test('AC-4 a code never works for the other app', async () => {
  const { number } = await newCustomer(nawaina);
  await newCaptain(nawaina, number);
  const forCustomer = await codeFor(nawaina, number, 'customer');
  expect((await enter(nawaina, number, forCustomer, 'captain')).status).toBeGreaterThanOrEqual(400);
  const forCaptain = await codeFor(nawaina, number, 'captain');
  if (forCaptain !== forCustomer) {
    expect((await enter(nawaina, number, forCaptain, 'customer')).body).toMatchObject({ code: 'code_wrong' });
  }
  expect((await enter(nawaina, number, forCaptain, 'captain')).status).toBe(201);
  expect((await enter(nawaina, number, forCustomer, 'customer')).status).toBe(201);
});

test('AC-4 a new code ends the old one', async () => {
  const number = inventedNumber();
  const first = await codeFor(nawaina, number);
  const second = await codeFor(nawaina, number);
  if (first !== second)
    expect((await enter(nawaina, number, first)).body).toMatchObject({ code: 'code_wrong' });
  expect((await enter(nawaina, number, second)).status).toBe(201);
});

test('AC-4 INV-11 the same request again gets the same answer and uses nothing up', async () => {
  const { number } = await newCustomer(nawaina);
  const code = await codeFor(nawaina, number);
  const mistake = randomUUID();
  const refused = await enter(nawaina, number, wrong(code), 'customer', mistake);
  expect((await enter(nawaina, number, wrong(code), 'customer', mistake)).body).toMatchObject({
    triesLeft: 4,
  });
  expect(refused.body).toMatchObject({ triesLeft: 4 });

  const key = randomUUID();
  const first = await enter(nawaina, number, code, 'customer', key);
  const again = await enter(nawaina, number, code, 'customer', key);
  expect(again.body).toEqual(first.body);
  expect((await ask(nawaina, 'GET', 'me', { token: String(first.body.token) })).status).toBe(200);
});

test('AC-3 INV-11 a form sent again makes one account and gives the same answer', async () => {
  const number = inventedNumber();
  const { body } = await enter(nawaina, number, await codeFor(nawaina, number));
  const token = String(body.token);
  const key = randomUUID();
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => ask(nawaina, 'POST', 'me', { body: KHALED, token, key })),
  );
  expect(new Set(answers.map((answer) => JSON.stringify(answer.body))).size).toBe(1);
  expect(await customers(number)).toHaveLength(1);
});
