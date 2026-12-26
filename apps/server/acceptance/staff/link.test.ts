// S-008, AC-1: the link that opens an account.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  addStaff,
  atTheStartOfACode,
  changingCode,
  command,
  cookieOf,
  openAccount,
  PASSWORD,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
});
afterAll(() => nawaina?.close());

const open = (token: string) => send(nawaina, 'POST', 'staff/links/open', { body: { token } });
const secretOf = async (token: string) => ((await (await open(token)).json()) as { secret: string }).secret;
const use = (token: string, password: string, code: string, key?: string) =>
  send(nawaina, 'POST', 'staff/links/use', { body: { token, password, code }, key });

test('AC-1 staff:add prints one link; behind it come password, phone and ten paper codes, and the account works', async () => {
  const { email, token } = await addStaff(nawaina, 'owner', 'سليم');
  const opened = await open(token);
  expect(opened.status).toBe(200);
  const { secret, ...person } = (await opened.json()) as Record<string, string>;
  expect(person).toMatchObject({ email, name: 'سليم', role: 'owner' });

  await atTheStartOfACode();
  const used = await use(token, PASSWORD, changingCode(secret as string));
  expect(used.status).toBe(201);
  const { paperCodes } = (await used.json()) as { paperCodes: string[] };
  expect(new Set(paperCodes).size).toBe(10);

  const entered = await signIn(nawaina, {
    email,
    password: PASSWORD,
    code: changingCode(secret as string, 1),
  });
  expect(entered.status).toBe(201);
});

test('AC-1 the link works once, also when twenty people use it at the same moment', async () => {
  const { token } = await addStaff(nawaina);
  const secret = await secretOf(token);
  await atTheStartOfACode();
  const code = changingCode(secret);
  const answers = await Promise.all(Array.from({ length: 20 }, () => use(token, PASSWORD, code)));
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  for (const answer of [await use(token, PASSWORD, changingCode(secret, 1)), await open(token)]) {
    expect(answer.status).toBe(410);
    expect(await answer.json()).toMatchObject({ code: 'link_gone' });
  }
});

test('AC-1 the link lives for 24 hours', async () => {
  const { email, token } = await addStaff(nawaina);
  const age = (interval: string) =>
    nawaina.query(
      `update staff_links set expires_at = now() + interval '24 hours' - interval '${interval}'
       where staff_id = (select id from staff where email = $1)`,
      [email],
    );
  const [{ hours } = { hours: 0 }] = await nawaina.query<{ hours: number }>(
    `select extract(epoch from expires_at - now())::float / 3600 as hours from staff_links
     where staff_id = (select id from staff where email = $1)`,
    [email],
  );
  expect(hours).toBeGreaterThan(23.9);
  expect(hours).toBeLessThanOrEqual(24);

  await age('23 hours 59 minutes');
  const secret = await secretOf(token);
  expect(secret).toBeTruthy();
  await age('24 hours');
  expect((await open(token)).status).toBe(410);
  expect((await use(token, PASSWORD, changingCode(secret))).status).toBe(410);
});

test('AC-1 11 characters are too short, a wrong code proves nothing, and the link still works after both', async () => {
  const { token } = await addStaff(nawaina);
  const secret = await secretOf(token);
  await atTheStartOfACode();
  const code = changingCode(secret);
  const short = await use(token, 'أحد عشر حر1', code);
  expect(short.status).toBe(400);
  expect(await short.json()).toMatchObject({ code: 'validation_failed' });

  const wrong = await use(token, PASSWORD, changingCode(secret, 100));
  expect(await wrong.json()).toMatchObject({ code: 'code_wrong' });
  expect((await use(token, 'اثنا عشر حر2', code)).status).toBe(201);
});

test('INV-11 when the answer is lost, the same request shows the same paper codes and opens nothing twice', async () => {
  const { token } = await addStaff(nawaina);
  const secret = await secretOf(token);
  await atTheStartOfACode();
  const [key, code] = [randomUUID(), changingCode(secret)];
  const [first, second] = [await use(token, PASSWORD, code, key), await use(token, PASSWORD, code, key)];
  expect([first.status, second.status]).toEqual([201, 201]);
  expect(await second.json()).toEqual(await first.json());
  expect(cookieOf(second)).toBe(cookieOf(first));
});

test('AC-1 staff who are not the owner get no paper codes', async () => {
  expect((await openAccount(nawaina, 'support')).paperCodes).toEqual([]);
});

test('AC-1 an e-mail gets one account, in capitals too, and a role that does not exist is refused', async () => {
  const { email } = await addStaff(nawaina);
  const again = await command(nawaina, 'staff:add', [
    email.toUpperCase(),
    '--name',
    'ريم',
    '--role',
    'support',
  ]);
  expect(again.code).toBe(1);
  expect(again.output).not.toMatch(/^\s+at /m);
  const role = await command(nawaina, 'staff:add', ['x@example.com', '--name', 'ريم', '--role', 'king']);
  expect(role.code).toBe(1);
  expect(await nawaina.query(`select from staff where email = 'x@example.com'`)).toEqual([]);
});
