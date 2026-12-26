// S-008, AC-2 and AC-3: who gets in, and what somebody who guesses learns.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  addStaff,
  atTheStartOfACode,
  changingCode,
  cookieOf,
  openAccount,
  type Staff,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';

let nawaina: TestEnvironment;
let owner: Staff;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
});
beforeEach(async () => {
  await atTheStartOfACode();
  owner = await openAccount(nawaina);
});
afterAll(() => nawaina?.close());

const right = () => ({ email: owner.email, password: owner.password, code: changingCode(owner.secret) });
const stranger = () => ({
  email: `${randomUUID()}@example.com`,
  password: 'wrong wrong wrong',
  code: '123456',
});
const wrongCode = () => changingCode(owner.secret, 100);
/** What a person who guesses can see: everything except the number of the request. */
const seen = async (answer: Response) => {
  const { requestId: _, ...body } = (await answer.json()) as Record<string, unknown>;
  return { status: answer.status, body };
};
/** The wait of 15 minutes, over at once. */
const afterMinutes = (minutes: number) =>
  nawaina.query(`update staff_tries set last_at = last_at - make_interval(mins => $1)`, [minutes]);

test('AC-2 e-mail, password and code together open a session that scripts and other sites cannot use', async () => {
  const answer = await signIn(nawaina, right());
  expect(answer.status).toBe(201);
  expect(await answer.json()).toMatchObject({ name: owner.name, role: 'owner' });
  const [cookie = ''] = answer.headers.getSetCookie();
  for (const flag of [/;\s*HttpOnly/i, /;\s*Secure/i, /;\s*SameSite=Strict/i, /;\s*Path=\/(;|$)/i]) {
    expect(cookie).toMatch(flag);
  }
  const me = await send(nawaina, 'GET', 'staff/sessions/current', { cookie: cookieOf(answer) });
  expect(await me.json()).toMatchObject({ name: owner.name, role: 'owner' });
});

test('AC-2 capitals and spaces around the e-mail do not matter', async () => {
  const typed = `  ${owner.email.toUpperCase()} `;
  expect((await signIn(nawaina, { ...right(), email: typed })).status).toBe(201);
});

test('AC-2 a wrong e-mail, a wrong password and a wrong code look the same, and count down alike', async () => {
  const other = await openAccount(nawaina);
  const unknown = stranger();
  const countdown = async (data: () => { email: string; password: string; code: string }) => {
    const answers = [];
    for (let at = 0; at < 6; at += 1) answers.push(await seen(await signIn(nawaina, data())));
    // Only the moment differs, until which each of them waits.
    return answers.map(({ status, body: { waitsUntil, ...body } }) => ({
      status,
      body,
      waits: Boolean(waitsUntil),
    }));
  };
  const nobody = await countdown(() => unknown);
  expect(nobody.map(({ body }) => body.code)).toEqual([
    ...Array(4).fill('code_wrong'),
    ...Array(2).fill('too_many_tries'),
  ]);
  expect(nobody.slice(0, 4).map(({ body }) => body.triesLeft)).toEqual([4, 3, 2, 1]);
  expect(await countdown(() => ({ ...right(), password: 'wrong wrong wrong' }))).toEqual(nobody);
  expect(
    await countdown(() => ({
      email: other.email,
      password: other.password,
      code: changingCode(other.secret, 100),
    })),
  ).toEqual(nobody);
});

test('AC-2 an account whose link was never used looks like no account', async () => {
  const { email } = await addStaff(nawaina);
  expect(await seen(await signIn(nawaina, { ...stranger(), email }))).toEqual(
    await seen(await signIn(nawaina, stranger())),
  );
});

test('AC-2 the time of an answer does not tell whether the e-mail exists', async () => {
  const people = await Promise.all(Array.from({ length: 5 }, () => openAccount(nawaina)));
  const time = async (email: string) => {
    const started = performance.now();
    await signIn(nawaina, { ...stranger(), email });
    return performance.now() - started;
  };
  const [known, unknown]: [number[], number[]] = [[], []];
  // In turns, so that a busy moment of the computer hits both.
  for (let round = 0; round < 4; round += 1) {
    for (const { email } of people) {
      known.push(await time(email));
      unknown.push(await time(`${email}.nobody`));
    }
  }
  const median = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)] as number;
  const ratio = median(known) / median(unknown);
  // Without the same work for both, the known one takes ten times as long.
  expect(ratio).toBeGreaterThan(0.5);
  expect(ratio).toBeLessThan(2);
});

describe('AC-3', () => {
  test('5 wrong tries: the right data waits 15 minutes too, and works afterwards', async () => {
    for (let at = 0; at < 5; at += 1) await signIn(nawaina, { ...right(), code: wrongCode() });
    const refused = await signIn(nawaina, right());
    const { code, waitsUntil } = (await refused.json()) as { code: string; waitsUntil: string };
    expect(code).toBe('too_many_tries');
    const minutes = (Date.parse(waitsUntil) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14.5);
    expect(minutes).toBeLessThanOrEqual(15);

    await afterMinutes(14);
    expect((await signIn(nawaina, right())).status).not.toBe(201);
    await afterMinutes(1);
    expect((await signIn(nawaina, right())).status).toBe(201);
  });

  test.each([
    ['an account', () => ({ ...right(), code: wrongCode() })],
    ['nobody', stranger],
  ])('50 at the same moment for %s: not one more than 5 is looked at', async (_, data) => {
    const wrong = data();
    const answers = await Promise.all(Array.from({ length: 50 }, () => signIn(nawaina, wrong)));
    const codes = await Promise.all(
      answers.map(async (one) => ((await one.json()) as { code: string }).code),
    );
    expect(codes.filter((code) => code === 'code_wrong')).toHaveLength(4);
    expect(codes.filter((code) => code === 'too_many_tries')).toHaveLength(46);
    if (wrong.email === owner.email) expect((await signIn(nawaina, right())).status).not.toBe(201);
  });

  test('waiting does not grow while somebody goes on trying, and a success forgets the wrong tries', async () => {
    for (let at = 0; at < 4; at += 1) await signIn(nawaina, { ...right(), code: wrongCode() });
    expect((await signIn(nawaina, right())).status).toBe(201);
    const after = await signIn(nawaina, { ...right(), code: wrongCode() });
    expect(await after.json()).toMatchObject({ code: 'code_wrong', triesLeft: 4 });

    for (let at = 0; at < 4; at += 1) await signIn(nawaina, { ...right(), code: wrongCode() });
    await afterMinutes(10);
    await signIn(nawaina, right());
    await afterMinutes(5);
    expect((await signIn(nawaina, { ...right(), code: changingCode(owner.secret, 1) })).status).toBe(201);
  });

  test('a code works once, also when twenty requests bring it at the same moment', async () => {
    const data = right();
    expect((await signIn(nawaina, data)).status).toBe(201);
    expect(await (await signIn(nawaina, data)).json()).toMatchObject({ code: 'code_wrong' });

    const other = await openAccount(nawaina);
    const same = { email: other.email, password: other.password, code: changingCode(other.secret) };
    const answers = await Promise.all(Array.from({ length: 20 }, () => signIn(nawaina, same)));
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  });

  test('a code from before the last one used, and one that is minutes old, are refused', async () => {
    expect((await signIn(nawaina, right())).status).toBe(201);
    for (const late of [-1, -4, 4]) {
      const answer = await signIn(nawaina, { ...right(), code: changingCode(owner.secret, late) });
      expect(answer.status, `${late} steps`).not.toBe(201);
    }
  });

  test('a paper code replaces the changing code once, and the password is still needed', async () => {
    const [paper = '', another = ''] = owner.paperCodes;
    expect(
      (await signIn(nawaina, { ...right(), password: 'wrong wrong wrong', code: paper })).status,
    ).not.toBe(201);
    expect((await signIn(nawaina, { ...right(), code: paper })).status).toBe(201);
    expect(await (await signIn(nawaina, { ...right(), code: paper })).json()).toMatchObject({
      code: 'code_wrong',
    });

    const answers = await Promise.all(
      Array.from({ length: 5 }, () => signIn(nawaina, { ...right(), code: another })),
    );
    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
  });

  test("somebody else's paper code opens nothing", async () => {
    const other = await openAccount(nawaina);
    expect((await signIn(nawaina, { ...right(), code: other.paperCodes[0] as string })).status).not.toBe(201);
  });
});

describe('INV-11 a request that is sent again because its answer was lost', () => {
  const entries = () =>
    nawaina.query('select from audit_log where staff_id = $1 and action = $2', [owner.id, 'signed_in']);

  test('is the same sign-in, not a second use of the code', async () => {
    const [key, data] = [randomUUID(), right()];
    const before = (await entries()).length;
    const [first, second] = [await signIn(nawaina, data, key), await signIn(nawaina, data, key)];
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(cookieOf(second)).toBe(cookieOf(first));
    expect((await entries()).length).toBe(before + 1);
  });

  test('is one wrong try and not two, and helps nobody to guess for free', async () => {
    const [key, data] = [randomUUID(), { ...right(), code: wrongCode() }];
    const [first, second] = [await signIn(nawaina, data, key), await signIn(nawaina, data, key)];
    expect(await seen(second)).toEqual(await seen(first));
    // With a key that was refused, not even the right data is looked at.
    expect((await signIn(nawaina, right(), key)).status).not.toBe(201);
    expect(await (await signIn(nawaina, { ...right(), code: wrongCode() })).json()).toMatchObject({
      triesLeft: 3,
    });
  });
});
