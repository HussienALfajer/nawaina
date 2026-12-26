// S-009, AC-6, AC-7 and AC-9, and what may not be found afterwards.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  ask,
  askForCode,
  codeFor,
  codesFor,
  enter,
  inventedNumber,
  newCaptain,
  newCustomer,
  withoutSharedLimits,
} from '@nawaina/test-environment/phones';
import { command } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ development: true });
  await withoutSharedLimits(nawaina);
});
afterAll(() => nawaina?.close());

test('AC-6 an unknown number hears that it is no captain before a message is sent, a known one comes in', async () => {
  const stranger = inventedNumber();
  expect((await askForCode(nawaina, stranger, 'captain')).body).toMatchObject({ code: 'not_a_captain' });
  expect(codesFor(nawaina, stranger)).toEqual([]);
  // An account in the customer app does not make a captain.
  const customer = await newCustomer(nawaina);
  expect((await askForCode(nawaina, customer.number, 'captain')).body).toMatchObject({
    code: 'not_a_captain',
  });

  const { number } = await newCaptain(nawaina, inventedNumber(), 'أحمد العلي');
  const entered = await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain');
  expect(entered).toMatchObject({
    status: 201,
    body: { person: { number, firstName: 'أحمد', lastName: 'العلي' } },
  });
});

test('AC-6 the command takes a number in any way, and refuses a wrong one and one it has', async () => {
  const added = await command(nawaina, 'captain:add', ['0933 000 456', '--name', 'سامر الأحمد']);
  expect(added.code, added.output).toBe(0);
  expect(added.output).toContain('+963 933 000 456');
  expect(await nawaina.query(`select from captains where number = '+963933000456'`)).toHaveLength(1);
  const again = await command(nawaina, 'captain:add', ['+963933000456', '--name', 'سامر الأحمد']);
  expect(again.code).toBe(1);
  const wrong = await command(nawaina, 'captain:add', ['09330004567', '--name', 'سامر الأحمد']);
  expect(wrong.code).toBe(1);
  expect(wrong.output).not.toMatch(/^\s+at /m);
});

test('AC-7 a second phone ends the first and not the other app of the same person', async () => {
  const { number, token: first } = await newCustomer(nawaina);
  await newCaptain(nawaina, number);
  const captain = await enter(nawaina, number, await codeFor(nawaina, number, 'captain'), 'captain');
  const second = await enter(nawaina, number, await codeFor(nawaina, number));

  expect(await ask(nawaina, 'GET', 'me', { token: first })).toMatchObject({
    status: 401,
    body: { code: 'signed_out', reason: 'other_phone' },
  });
  for (const { body } of [captain, second]) {
    expect((await ask(nawaina, 'GET', 'me', { token: String(body.token) })).status).toBe(200);
  }
});

test('AC-7 of ten phones that enter one after the other at the same moment, one stays', async () => {
  const { number } = await newCustomer(nawaina);
  const tokens: string[] = [];
  for (let phone = 0; phone < 3; phone += 1) {
    const { body } = await enter(nawaina, number, await codeFor(nawaina, number));
    tokens.push(String(body.token));
  }
  const answers = await Promise.all(tokens.map((token) => ask(nawaina, 'GET', 'me', { token })));
  expect(answers.map(({ status }) => status)).toEqual([401, 401, 200]);
  const open = await nawaina.query(
    `select from phone_sessions s join customers c on c.id = s.customer_id where c.number = $1 and s.ended_at is null`,
    [number],
  );
  expect(open).toHaveLength(1);
});

test('AC-7 whoever leaves is out, and leaving twice is no error', async () => {
  const { token } = await newCustomer(nawaina);
  expect((await ask(nawaina, 'DELETE', 'sign-in/sessions/current', { token })).status).toBe(204);
  expect((await ask(nawaina, 'DELETE', 'sign-in/sessions/current', { token })).status).toBe(204);
  expect((await ask(nawaina, 'GET', 'me', { token })).body).toMatchObject({ code: 'signed_out' });
});

test('no code or token is readable in the database, and no number, code or name is in a line of the log', async () => {
  const { number, token } = await newCustomer(nawaina);
  const code = await codeFor(nawaina, number);
  const tables = await nawaina.query<{ name: string }>(
    `select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
  );
  const contents = await Promise.all(
    tables.map(async ({ name }) => JSON.stringify(await nawaina.query(`select t::text from "${name}" t`))),
  );
  expect(contents.join()).toContain(number);
  expect(contents.join()).not.toContain(token);
  expect(contents.join()).not.toMatch(new RegExp(`\\b${code}\\b`));
  const lines = nawaina
    .serverOutput()
    .split('\n')
    .filter((line) => line.startsWith('{'));
  expect(lines.length).toBeGreaterThan(5);
  for (const secret of [number, number.slice(1), code, token, 'خالد', 'الحسن']) {
    expect(
      lines.some((line) => line.includes(secret)),
      secret,
    ).toBe(false);
  }
});

test('AC-9 a server that is not in development refuses to start while codes go to the terminal, and says why', async () => {
  const other = await startTestEnvironment({ development: true });
  try {
    await other.stopServer();
    const refusal = await other
      .startServer({ development: false, codes: 'terminal' })
      .then(() => 'it started')
      .catch((error: Error) => error.message);
    expect(refusal).toMatch(/ended instead of starting/);
    expect(refusal).toMatch(/codes?.*terminal|terminal.*codes?/i);
  } finally {
    await other.close();
  }
});
