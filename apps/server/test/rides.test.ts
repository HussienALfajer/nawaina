// What the acceptance tests of S-012 do not name: the page «الرحلات» asks by itself, what its periods hold,
// a number that is asked for twice, and the invented people of `pnpm play`.

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import {
  type Customer,
  cancel,
  good,
  type Json,
  letTimePass,
  newCustomer,
  orderNow,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Rides, startRides } from '../acceptance/rides/world.ts';

let world: Rides;
let customer: Customer;
beforeAll(async () => {
  world = await startRides();
  customer = await newCustomer(world.nawaina);
});
afterAll(() => world?.close());

async function asOwner(
  path: string,
  { method = 'GET', body, key = randomUUID() }: Json & { key?: string } = {},
) {
  const answer = await fetch(`${world.nawaina.apiUrl}/v1/admin/${path}`, {
    method: String(method),
    headers: {
      Cookie: world.owner.cookie,
      Origin: world.nawaina.webUrl,
      ...(method !== 'GET' && { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
    },
    ...(method !== 'GET' && { body: JSON.stringify(body) }),
  });
  return { status: answer.status, body: (await answer.json()) as Json };
}
const cancelledRide = async () => {
  const { id } = await orderNow(world.nawaina, customer);
  good(await cancel(world.nawaina, customer, id));
  return id;
};

test('a page that asks by itself does not keep somebody signed in who has gone away', async () => {
  const lastUse = async () => {
    const [row] = await world.nawaina.query<{ at: Date }>(
      'select max(last_used_at) as at from staff_sessions where staff_id = $1',
      [world.owner.id],
    );
    return row?.at.getTime() ?? 0;
  };
  await world.nawaina.query(
    "update staff_sessions set last_used_at = last_used_at - interval '1 hour' where staff_id = $1",
    [world.owner.id],
  );
  const before = await lastUse();
  expect((await asOwner('rides?byItself=true')).status).toBe(200);
  expect(await lastUse()).toBe(before);
  expect((await asOwner('rides')).status).toBe(200);
  expect(await lastUse()).toBeGreaterThan(before);
});

test('every period holds the rides of its days in Syria, and the week begins on Sunday', async () => {
  const DAY = 24 * 60 * 60;
  const ids: string[] = [];
  for (let day = 0; day < 9; day += 1) {
    const id = await cancelledRide();
    await letTimePass(world.nawaina, id, day * DAY);
    ids.push(id);
  }
  const [today] = await world.nawaina.query<{ weekday: number; monthday: number }>(
    `select extract(dow from now() at time zone 'Asia/Damascus')::int as weekday,
       extract(day from now() at time zone 'Asia/Damascus')::int as monthday`,
  );
  if (!today) throw new Error('no day');
  const isIn = {
    today: (day: number) => day === 0,
    yesterday: (day: number) => day === 1,
    week: (day: number) => day <= today.weekday,
    month: (day: number) => day < today.monthday,
  };
  for (const [period, holds] of Object.entries(isIn)) {
    const { body } = await asOwner(`rides?period=${period}`);
    const shown = (body.rides as { id: string }[]).map(({ id }) => id).filter((id) => ids.includes(id));
    // Newest first is by number, which rises with every order.
    expect(shown, period).toEqual(ids.filter((_, day) => holds(day)).reverse());
  }
});

test('a number that is asked for twice with the same key is one line in the log and is not kept in the answer', async () => {
  const id = await cancelledRide();
  const key = randomUUID();
  const ask = { method: 'POST', key, body: { whose: 'customer' } };
  const [first, again] = [
    await asOwner(`rides/${id}/numbers`, ask),
    await asOwner(`rides/${id}/numbers`, ask),
  ];
  expect(first).toEqual({ status: first.status, body: { number: customer.number } });
  expect(first.status).toBeLessThan(300);
  expect(again).toEqual(first);
  const lines = await world.nawaina.query(
    "select id from audit_log where action = 'number_shown' and subject = $1",
    [id],
  );
  expect(lines).toHaveLength(1);
  const [kept] = await world.nawaina.query<{ kept: boolean }>(
    `select exists (select from admin_requests r where r::text like '%' || $1 || '%') as kept`,
    [customer.number],
  );
  expect(kept?.kept).toBe(false);
  // Nobody took this ride, so there is no captain whose number could be shown.
  expect(
    (await asOwner(`rides/${id}/numbers`, { ...ask, key: randomUUID(), body: { whose: 'captain' } })).status,
  ).toBe(404);
});

test('`pnpm play` finds its people again, changes no prices that are there, and exists only in development', async () => {
  const cwd = resolve(import.meta.dirname, '..');
  const prepare = (more: Record<string, string>) =>
    spawnSync(
      process.execPath,
      [`${process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist'}/play-prepare.js`],
      {
        cwd,
        env: { ...process.env, ...world.nawaina.commandEnvironment, ...more },
        encoding: 'utf8',
      },
    );
  await world.nawaina.query('update staff set invented = true where id = $1', [world.owner.id]);
  const count = async () =>
    (
      await world.nawaina.query(`select (select count(*)::int from captains) as captains,
        (select count(*)::int from customers) as customers, (select count(*)::int from tariffs) as tariffs,
        (select count(*)::int from city_areas) as areas`)
    )[0] as Record<string, number>;
  const before = await count();
  expect(prepare({}).status).toBe(0);
  const people = JSON.parse(prepare({}).stdout.trim().split('\n').at(-1) ?? '');
  expect(await count()).toEqual({
    ...before,
    captains: (before.captains ?? 0) + people.captains.length,
    customers: (before.customers ?? 0) + people.customers.length,
  });
  const refused = prepare({ NAWAINA_DEVELOPMENT: '' });
  expect(refused.status).toBe(1);
  expect(refused.stderr).toContain('Only a server in development');
});
