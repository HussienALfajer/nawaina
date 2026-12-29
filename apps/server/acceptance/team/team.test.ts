// S-016, AC-15 to AC-22: the owner invites, changes and stops people, and decides who may do what.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { good, linesOf, office } from '@nawaina/test-environment/captains';
import {
  atTheStartOfACode,
  changingCode,
  linkIn,
  openAccount,
  PASSWORD,
  type Staff,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
let owner: Staff;
let support: Staff;
let reviewer: Staff;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
  owner = await openAccount(nawaina, 'owner', 'سليم');
  support = await openAccount(nawaina, 'support', 'ريم');
  reviewer = await openAccount(nawaina, 'captainReviewer', 'جمال');
});
afterAll(() => nawaina?.close());

type Switch = { role: string; permission: string; isOn: boolean; version: number };
type Member = { id: string; name: string; role: string; state: string };
const newEmail = () => `invited-${randomUUID().slice(0, 8)}@example.com`;
const asOwner = (method: string, path: string, body?: unknown, key?: string) =>
  office(nawaina, owner, method, path, body, key);
const switches = async () => good<{ switches: Switch[] }>(await asOwner('GET', 'permissions')).switches;
const cell = async (role: string, permission: string) =>
  (await switches()).find((one) => one.role === role && one.permission === permission) as Switch;
const turn = async (role: string, permission: string, isOn: boolean) => {
  const { version } = await cell(role, permission);
  return asOwner('PUT', 'permissions', { role, permission, isOn, version });
};
const team = async () => good<{ people: Member[] }>(await asOwner('GET', 'staff')).people;
const current = async ({ cookie }: { cookie: string }) => {
  const answer = await send(nawaina, 'GET', 'staff/sessions/current', { cookie });
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
};
const tokenOf = (body: unknown) => linkIn((body as { link: string }).link).token;
const invite = async (name = 'هبة', role = 'support') => {
  const email = newEmail();
  const { id, link } = good<{ id: string; link: string }>(
    await asOwner('POST', 'staff', { name, email, role }),
  );
  return { id, email, token: tokenOf({ link }) };
};
const openLink = (token: string) => send(nawaina, 'POST', 'staff/links/open', { body: { token } });
async function useLink(token: string) {
  const { secret } = (await (await openLink(token)).json()) as { secret: string };
  await atTheStartOfACode(3_000);
  const used = await send(nawaina, 'POST', 'staff/links/use', {
    body: { token, password: PASSWORD, code: changingCode(secret, -1) },
  });
  return { status: used.status, secret };
}

test('AC-15 a link is shown once, works once and for 24 hours, and lets the person in', async () => {
  const { id, email, token } = await invite();
  expect((await team()).find((one) => one.id === id)).toMatchObject({ name: 'هبة', state: 'invited' });
  expect(JSON.stringify(await team())).not.toContain(token);
  const { status, secret } = await useLink(token);
  expect(status).toBe(201);
  expect((await openLink(token)).status).toBe(410);
  await atTheStartOfACode();
  expect((await signIn(nawaina, { email, password: PASSWORD, code: changingCode(secret) })).status).toBe(201);
  expect((await team()).find((one) => one.id === id)).toMatchObject({ role: 'support', state: 'active' });

  const late = await invite();
  await nawaina.query(`update staff_links set expires_at = now() - interval '1 second' where staff_id = $1`, [
    late.id,
  ]);
  expect((await openLink(late.token)).status).toBe(410);
});

test('AC-15 an e-mail that exists is refused, and the same request twice makes one person and one link', async () => {
  const taken = { name: 'أخرى', email: support.email.toUpperCase(), role: 'accountant' };
  expect(await asOwner('POST', 'staff', taken)).toMatchObject({ status: 409, body: { code: 'email_taken' } });
  const body = { name: 'دعاء', email: newEmail(), role: 'accountant' };
  const key = randomUUID();
  const [first, second] = [
    await asOwner('POST', 'staff', body, key),
    await asOwner('POST', 'staff', body, key),
  ];
  expect(first.status).toBe(201);
  expect(second.body).toEqual(first.body);
  expect((await team()).filter(({ name }) => name === 'دعاء')).toHaveLength(1);
});

test('AC-16 a new role and a switched permission count from the next request, in the same session', async () => {
  const adel = await openAccount(nawaina, 'phoneAgent', 'عادل');
  const captains = () => office(nawaina, adel, 'GET', 'captains');
  expect((await captains()).status).toBe(403);
  good(await turn('phoneAgent', 'readCaptains', true));
  expect((await captains()).status).toBe(200);
  expect((await current(adel)).body.permissions).toContain('readCaptains');
  good(await turn('phoneAgent', 'readCaptains', false));
  expect((await captains()).status).toBe(403);
  expect((await current(adel)).body.permissions).not.toContain('readCaptains');

  good(await asOwner('POST', `staff/${adel.id}/role`, { role: 'accountant' }));
  expect((await captains()).status).toBe(200);
  expect((await current(adel)).body).toMatchObject({ role: 'accountant' });
});

test('AC-16 nobody reviews captains without seeing them, whichever is switched first', async () => {
  expect((await turn('phoneAgent', 'reviewCaptains', true)).status).toBe(409);
  expect((await turn('captainReviewer', 'readCaptains', false)).status).toBe(409);
  expect(await cell('phoneAgent', 'reviewCaptains')).toMatchObject({ isOn: false });
  expect(await cell('captainReviewer', 'readCaptains')).toMatchObject({ isOn: true });
  // Also at the same moment, from two sides.
  good(await turn('accountant', 'reviewCaptains', true));
  good(await turn('accountant', 'reviewCaptains', false));
  await Promise.all([turn('accountant', 'reviewCaptains', true), turn('accountant', 'readCaptains', false)]);
  const [sees, reviews] = [
    await cell('accountant', 'readCaptains'),
    await cell('accountant', 'reviewCaptains'),
  ];
  expect(reviews.isOn && !sees.isOn).toBe(false);
  if (reviews.isOn) good(await turn('accountant', 'reviewCaptains', false));
  if (!sees.isOn) good(await turn('accountant', 'readCaptains', true));
});

test('AC-17 «أوقفه» ends sessions and links, the right password reads like a wrong one, «أعده» lets in', async () => {
  const person = await openAccount(nawaina, 'support', 'نور');
  const invited = await invite('ليان');
  good(await asOwner('POST', `staff/${person.id}/stop`));
  good(await asOwner('POST', `staff/${invited.id}/stop`));
  expect((await current(person)).status).toBe(401);
  expect((await openLink(invited.token)).status).toBe(410);
  expect((await team()).find(({ id }) => id === person.id)).toMatchObject({ state: 'stopped' });

  await atTheStartOfACode();
  const right = { email: person.email, password: PASSWORD, code: changingCode(person.secret) };
  const refused = await signIn(nawaina, right);
  const wrong = await signIn(nawaina, { ...right, email: newEmail(), password: 'كلمة سر أخرى تمامًا' });
  const without = async (answer: Response) => {
    const { requestId: _, ...rest } = (await answer.json()) as Record<string, unknown>;
    return { status: answer.status, ...rest };
  };
  expect(await without(refused)).toEqual(await without(wrong));

  good(await asOwner('POST', `staff/${person.id}/return`));
  await atTheStartOfACode();
  expect((await signIn(nawaina, { ...right, code: changingCode(person.secret) })).status).toBe(201);
});

test('AC-17 the database opens no session for a stopped person', async () => {
  const person = await openAccount(nawaina, 'support', 'وسيم');
  good(await asOwner('POST', `staff/${person.id}/stop`));
  await expect(
    nawaina.query(
      `insert into staff_sessions (staff_id, token_hash, idempotency_key, step) values ($1, '\\x01', $2, 1)`,
      [person.id, randomUUID()],
    ),
  ).rejects.toThrow('transition_refused');
});

test('AC-18 «غيّر هاتفه» ends the sessions, and only the new link opens the account', async () => {
  const person = await openAccount(nawaina, 'support', 'مازن');
  const token = tokenOf(good(await asOwner('POST', `staff/${person.id}/new-phone`)));
  expect((await current(person)).status).toBe(401);
  await atTheStartOfACode();
  const old = { email: person.email, password: PASSWORD, code: changingCode(person.secret) };
  expect((await signIn(nawaina, old)).status).toBe(401);
  // A second one ends the first.
  const newest = tokenOf(good(await asOwner('POST', `staff/${person.id}/new-phone`)));
  expect((await openLink(token)).status).toBe(410);
  expect((await useLink(newest)).status).toBe(201);
});

test('AC-19 everybody but the owner is refused, also for their own account, and it is written down', async () => {
  const { version } = await cell('support', 'readRides');
  const change = { role: 'support', permission: 'readRides', isOn: false, version };
  const requests: [string, string, unknown?][] = [
    ['GET', 'staff'],
    ['POST', 'staff', { name: 'صديق', email: newEmail(), role: 'support' }],
    ['GET', 'permissions'],
    ['PUT', 'permissions', change],
    ...['role', 'new-phone', 'stop', 'return'].map((what): [string, string, unknown] => [
      'POST',
      `staff/${support.id}/${what}`,
      { role: 'captainReviewer' },
    ]),
  ];
  for (const who of [support, reviewer]) {
    const before = (await linesOf(nawaina, 'access')).length;
    for (const [method, path, body] of requests) {
      const answer = await office(nawaina, who, method, path, body);
      expect(answer, `${method} ${path}`).toMatchObject({ status: 403, body: { code: 'not_allowed' } });
    }
    const lines = await linesOf(nawaina, 'access');
    const fresh = lines.slice(0, lines.length - before);
    expect(fresh.filter((line) => line.action === 'refused' && line.staff_id === who.id)).toHaveLength(
      requests.length,
    );
  }
  expect(await cell('support', 'readRides')).toMatchObject({ isOn: true });
});

test('AC-20 what belongs to the owner stays with the owner, for the server and for the database', async () => {
  const fixed = ['readLog', 'changeSettings', 'changePrices', 'changeAreas', 'changeTeam'];
  for (const permission of fixed) {
    const change = { role: 'support', permission, isOn: true, version: 1 };
    expect((await asOwner('PUT', 'permissions', change)).status, permission).toBe(400);
    await expect(
      nawaina.query('insert into role_permissions (role, permission, is_on) values ($1, $2, true)', [
        'support',
        permission,
      ]),
      permission,
    ).rejects.toThrow();
  }
  const fromOwner = { role: 'owner', permission: 'readRides', isOn: false, version: 1 };
  expect((await asOwner('PUT', 'permissions', fromOwner)).status).toBe(400);
  await expect(
    nawaina.query(
      `insert into role_permissions (role, permission, is_on) values ('owner', 'readRides', false)`,
    ),
  ).rejects.toThrow();

  for (const what of ['stop', 'new-phone', 'return']) {
    expect((await asOwner('POST', `staff/${owner.id}/${what}`)).status, what).toBe(409);
  }
  expect((await asOwner('POST', `staff/${owner.id}/role`, { role: 'support' })).status).toBe(409);
  expect((await asOwner('POST', `staff/${support.id}/role`, { role: 'owner' })).status).toBe(400);
  const second = { name: 'مالك', email: newEmail(), role: 'owner' };
  expect((await asOwner('POST', 'staff', second)).status).toBe(400);
  expect((await current(owner)).body.permissions).toEqual(
    expect.arrayContaining([...fixed, 'readRides', 'readCaptains', 'reviewCaptains', 'changePlaces']),
  );

  // Also past the server, with its rights and with those of the owner of the tables.
  const client = new pg.Client({ connectionString: nawaina.serverDatabaseUrl });
  await client.connect();
  try {
    for (const attempt of [
      `update staff set role = 'support' where id = '${owner.id}'`,
      `update staff set role = 'owner' where id = '${support.id}'`,
      `update staff set stopped_at = now() where id = '${owner.id}'`,
      'delete from role_permissions',
    ]) {
      await expect(client.query(attempt), attempt).rejects.toThrow();
    }
  } finally {
    await client.end();
  }
});

test('AC-21 the log says who, whom, what before and what after, and holds no e-mail', async () => {
  const newest = Number((await linesOf(nawaina, 'team'))[0]?.id ?? 0);
  const { id, email } = await invite('سوسن');
  good(await asOwner('POST', `staff/${id}/role`, { role: 'accountant' }));
  good(await asOwner('POST', `staff/${id}/new-phone`));
  good(await asOwner('POST', `staff/${id}/stop`));
  good(await asOwner('POST', `staff/${id}/return`));
  good(await turn('support', 'changePlaces', true));
  good(await turn('support', 'changePlaces', false));

  const fresh = (await linesOf(nawaina, 'team')).filter((line) => Number(line.id) > newest).reverse();
  expect(fresh.map(({ action }) => action)).toEqual([
    ...['staff_invited', 'staff_role_changed', 'staff_new_phone', 'staff_stopped', 'staff_returned'],
    ...['permission_changed', 'permission_changed'],
  ]);
  expect(fresh.every((line) => line.staff_id === owner.id)).toBe(true);
  expect(fresh.slice(0, 5).every(({ subject }) => subject === id)).toBe(true);
  expect(fresh[1]).toMatchObject({ old: { role: 'support' }, new: { role: 'accountant' } });
  expect(fresh[5]).toMatchObject({
    ...{
      subject: 'changePlaces',
      old: { role: 'support', isOn: false },
      new: { role: 'support', isOn: true },
    },
  });
  expect(JSON.stringify(fresh)).not.toContain(email);

  const page = good<{ lines: Record<string, unknown>[] }>(await asOwner('GET', 'log?kind=team'));
  expect(page.lines.find(({ action }) => action === 'staff_role_changed')).toMatchObject({
    ...{ who: { name: 'سليم' }, subject: { name: 'سوسن' }, oldText: 'support', newText: 'accountant' },
  });
});

test('AC-22 of two changes of one permission at the same moment one counts', async () => {
  for (let round = 0; round < 10; round += 1) {
    const { version, isOn } = await cell('support', 'changePlaces');
    const change = { role: 'support', permission: 'changePlaces', version };
    const answers = await Promise.all([
      asOwner('PUT', 'permissions', { ...change, isOn: !isOn }),
      asOwner('PUT', 'permissions', { ...change, isOn: !isOn }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(answers.find(({ status }) => status === 409)?.body.code).toBe('permission_changed');
    expect(await cell('support', 'changePlaces')).toMatchObject({ isOn: !isOn, version: version + 1 });
  }
});
