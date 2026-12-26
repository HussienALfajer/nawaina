// S-008, AC-4 and AC-5: when a session ends, and what a role may ask for.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  atTheStartOfACode,
  changingCode,
  command,
  cookieOf,
  linkIn,
  openAccount,
  type Role,
  type Staff,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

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

const ask = async (cookie?: string, path = 'staff/sessions/current') => {
  const answer = await send(nawaina, 'GET', path, { cookie });
  return { status: answer.status, ...((await answer.json()) as { code?: string; reason?: string }) };
};
const unused = (interval: string, { id } = owner) =>
  nawaina.query(`update staff_sessions set last_used_at = now() - $2::interval where staff_id = $1`, [
    id,
    interval,
  ]);

test('AC-4 12 hours without use end a session, and every use starts them again', async () => {
  await unused('11 hours 59 minutes');
  expect((await ask(owner.cookie)).status).toBe(200);
  // Without the use above, these would make 23 hours.
  const [{ minutes } = { minutes: 99 }] = await nawaina.query<{ minutes: number }>(
    `select extract(epoch from now() - max(last_used_at))::float / 60 as minutes from staff_sessions where staff_id = $1`,
    [owner.id],
  );
  expect(minutes).toBeLessThan(2);

  await unused('12 hours 1 second');
  expect(await ask(owner.cookie)).toMatchObject({ status: 401, code: 'signed_out', reason: 'idle' });
});

test('AC-4 «تسجيل الخروج» ends this session and no other, and a second press is no error', async () => {
  const other = await signIn(nawaina, { ...owner, code: changingCode(owner.secret) });
  for (let press = 0; press < 2; press += 1) {
    const left = await send(nawaina, 'DELETE', 'staff/sessions/current', { cookie: owner.cookie });
    expect(left.status).toBe(204);
    expect(left.headers.getSetCookie()[0]).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
  }
  expect(await ask(owner.cookie)).toMatchObject({ status: 401, code: 'signed_out', reason: 'ended' });
  expect((await ask(cookieOf(other))).status).toBe(200);
  expect(
    await nawaina.query(`select from audit_log where staff_id = $1 and action = 'signed_out'`, [owner.id]),
  ).toHaveLength(1);
});

test('AC-4 pnpm staff:reset ends every session, the old password and codes, and prints a new link', async () => {
  const { code, output } = await command(nawaina, 'staff:reset', [owner.email]);
  expect(code, output).toBe(0);
  expect(await ask(owner.cookie)).toMatchObject({ status: 401, code: 'signed_out', reason: 'ended' });
  for (const old of [changingCode(owner.secret), owner.paperCodes[0] as string]) {
    expect((await signIn(nawaina, { ...owner, code: old })).status).not.toBe(201);
  }
  const { token } = linkIn(output);
  const again = await command(nawaina, 'staff:reset', [owner.email]);
  // Of two links only the newest one works.
  expect((await send(nawaina, 'POST', 'staff/links/open', { body: { token } })).status).toBe(410);
  const newest = linkIn(again.output).token;
  expect((await send(nawaina, 'POST', 'staff/links/open', { body: { token: newest } })).status).toBe(200);
});

test('AC-4 staff:reset for an e-mail without an account says so', async () => {
  const { code, output } = await command(nawaina, 'staff:reset', ['nobody@example.com']);
  expect(code).toBe(1);
  expect(output).toContain('nobody@example.com');
});

test('AC-5 without a session, or with one that somebody made up, nobody gets anything', async () => {
  const name = owner.cookie.split('=')[0];
  for (const cookie of [undefined, `${name}=`, `${name}=${'A'.repeat(43)}`, `${name}=${owner.id}`]) {
    for (const path of ['staff/sessions/current', 'admin/log']) {
      expect(await ask(cookie, path), `${cookie} ${path}`).toMatchObject({ status: 401, code: 'signed_out' });
    }
  }
});

test.each<Role>(['support', 'phoneAgent', 'captainReviewer', 'accountant'])(
  'AC-5 %s asks for the log directly: refused with not_allowed, written down, and nothing else changes',
  async (role) => {
    const person = await openAccount(nawaina, role);
    const everything = () =>
      nawaina.query(`select
        (select jsonb_agg(s order by id) from staff s) as staff,
        (select jsonb_agg(c order by number) from setting_changes c) as settings,
        (select count(*)::int from audit_log) as lines`);
    const [before] = await everything();
    for (const claim of ['', '?role=owner']) {
      const answer = await ask(person.cookie, `admin/log${claim}`);
      expect(answer).toMatchObject({ status: 403, code: 'not_allowed' });
      expect(answer).not.toHaveProperty('lines');
    }
    const [after] = await everything();
    expect(after).toEqual({ ...before, lines: (before?.lines as number) + 2 });
    const [line] = await nawaina.query(
      'select staff_id, action, subject from audit_log order by id desc limit 1',
    );
    expect(line).toMatchObject({ staff_id: person.id, action: 'refused', subject: 'readLog' });
  },
);
