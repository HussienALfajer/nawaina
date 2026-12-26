// S-008, AC-6: the log that nobody can change.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  atTheStartOfACode,
  changingCode,
  command,
  openAccount,
  type Staff,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
let owner: Staff;
let support: Staff;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
  await atTheStartOfACode(20_000);
  owner = await openAccount(nawaina, 'owner', 'سليم');
  support = await openAccount(nawaina, 'support', 'ريم');
});
afterAll(() => nawaina?.close());

type Line = {
  id: string;
  at: string;
  who: { id: string; name: string } | null;
  channel: string;
  kind: string;
  action: string;
};
const log = async (query = '') => {
  const answer = await send(nawaina, 'GET', `admin/log${query}`, { cookie: owner.cookie });
  expect(answer.status).toBe(200);
  return (await answer.json()) as {
    lines: Line[];
    next: string | null;
    people: { id: string; name: string }[];
  };
};

test('AC-6 a sign-in, an exit, a new link and a refusal each leave one line with who and when', async () => {
  const newest = (await log()).lines[0]?.id;
  const began = Date.now();
  await signIn(nawaina, { ...support, code: changingCode(support.secret) });
  await send(nawaina, 'GET', 'admin/log', { cookie: support.cookie });
  await send(nawaina, 'DELETE', 'staff/sessions/current', { cookie: support.cookie });
  await command(nawaina, 'staff:reset', [support.email]);

  const { lines } = await log();
  const fresh = lines.slice(
    0,
    lines.findIndex(({ id }) => id === newest),
  );
  const ofSupport = { who: { id: support.id, name: 'ريم' }, channel: 'panel' };
  expect(fresh).toMatchObject([
    // Whoever works on the server itself has no account there.
    {
      action: 'link_made',
      kind: 'access',
      who: null,
      channel: 'command',
      subject: { id: support.id, name: 'ريم' },
    },
    { action: 'signed_out', kind: 'access', ...ofSupport },
    { action: 'refused', kind: 'access', ...ofSupport },
    { action: 'signed_in', kind: 'access', ...ofSupport },
  ]);
  for (const { at } of fresh) {
    expect(Date.parse(at)).toBeGreaterThan(began - 2_000);
    expect(Date.parse(at)).toBeLessThan(Date.now() + 2_000);
  }
});

test('AC-6 the role of the server may add a line and nothing else', async () => {
  const client = new pg.Client({ connectionString: nawaina.serverDatabaseUrl });
  await client.connect();
  try {
    const before = await nawaina.query('select * from audit_log order by id');
    expect(before.length).toBeGreaterThan(0);
    for (const attempt of [
      `update audit_log set action = 'signed_in'`,
      'delete from audit_log',
      'truncate audit_log',
      'drop table audit_log',
      `alter table audit_log add column x text`,
      `insert into audit_log (kind, action, channel, happened_at) values ('access', 'signed_in', 'panel', now() - interval '1 day')`,
    ]) {
      await expect(client.query(attempt), attempt).rejects.toMatchObject({ code: '42501' });
    }
    expect(await nawaina.query('select * from audit_log order by id')).toEqual(before);
  } finally {
    await client.end();
  }
});

test('AC-6 newest first, by person and by kind, and page by page without a gap', async () => {
  // More than one page, by the hand of the test.
  await nawaina.query(
    `insert into audit_log (staff_id, channel, kind, action, subject)
     select $1, 'panel', 'access', 'refused', 'readLog' from generate_series(1, 120)`,
    [support.id],
  );
  const ids = [];
  let page = await log();
  for (;;) {
    ids.push(...page.lines.map(({ id }) => Number(id)));
    if (!page.next) break;
    page = await log(`?before=${page.next}`);
  }
  expect(ids).toEqual([...new Set(ids)].sort((a, b) => b - a));
  const [{ count } = { count: 0 }] = await nawaina.query<{ count: number }>(
    'select count(*)::int from audit_log',
  );
  expect(ids).toHaveLength(count);

  const ofOwner = await log(`?who=${owner.id}`);
  expect(ofOwner.lines.length).toBeGreaterThan(0);
  expect(ofOwner.lines.every(({ who }) => who?.id === owner.id)).toBe(true);
  expect(ofOwner.people.map(({ name }) => name).sort()).toEqual(['ريم', 'سليم']);
  expect((await log('?kind=settings')).lines).toEqual([]);
  expect((await log(`?kind=access&who=${support.id}`)).lines.length).toBeGreaterThan(0);
});
