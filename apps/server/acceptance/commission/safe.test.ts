// S-021, AC-3: the end of a ride, its cash and its commission are saved together, once, or not at all. Sentence 12 of
// what the owner approved.
import { randomUUID } from 'node:crypto';
import { drive, offered, takeAndStart, takenFor } from '@nawaina/test-environment/commission';
import { act, good, letTimePass, setAtWork, THERE } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { codeOf } from '../money/world.ts';
import { type CommissionWorld, startCommission } from './world.ts';

let world: CommissionWorld;
beforeAll(async () => {
  world = await startCommission();
  await world.price(150_00);
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => world.terms());

/** A ride that is under way, with its captain. */
async function underWay() {
  const both = await world.both();
  const found = await offered(world.nawaina, both);
  await takeAndStart(world.nawaina, both, found);
  return { ...both, id: found.rideId };
}
const rowOf = async (id: string) => {
  const [row] = await world.nawaina.query<{ state: string; received: string | null }>(
    'select state, received from rides where id = $1',
    [id],
  );
  return row;
};
const finish = { place: THERE, received: 150_00 };

test('AC-3 when the commission cannot be saved, neither is the end of the ride nor its cash', async () => {
  const { nawaina } = world;
  const { captain, id } = await underWay();
  // The hand of somebody who pulls the plug between the ride and its commission.
  await nawaina.query(`
    create function break_it() returns trigger language plpgsql as $$ begin raise 'broken by a test'; end $$;
    create trigger break_it before insert on ledger_lines for each row execute function break_it()`);
  const key = randomUUID();
  try {
    expect((await act(nawaina, captain, id, 'finish', { ...finish, key })).status).toBeGreaterThanOrEqual(
      500,
    );
    expect(await rowOf(id)).toEqual({ state: 'in_progress', received: null });
    expect(await takenFor(nawaina, id)).toEqual({ entries: 0, amount: 0 });
  } finally {
    await nawaina.query('drop trigger break_it on ledger_lines; drop function break_it()');
  }
  // The phone sends the same again, and now all of it is there.
  good(await act(nawaina, captain, id, 'finish', { ...finish, key }));
  expect(await rowOf(id)).toEqual({ state: 'completed', received: '15000' });
  expect(await takenFor(nawaina, id)).toEqual({ entries: 1, amount: 15_00 });
  await setAtWork(nawaina, captain, false);
});

test('AC-3 the database refuses a completed ride without its commission', async () => {
  const { nawaina } = world;
  const { captain, id } = await underWay();
  const complete = `update rides set state = 'completed', received = 15000, ended_by = 'captain', state_since = now()
    where id = '${id}'`;
  expect(await codeOf(nawaina.query(complete))).toMatch(/^23/);
  expect(await rowOf(id)).toEqual({ state: 'in_progress', received: null });
  good(await act(nawaina, captain, id, 'finish', finish));
  await setAtWork(nawaina, captain, false);
});

test('AC-3 the database refuses a second commission for a ride, and one of another amount', async () => {
  const { nawaina } = world;
  const both = await world.both();
  const { rideId } = await drive(nawaina, both);
  const post = (amount: number, ride: string) =>
    nawaina.query('select post_ledger_entry($1::jsonb)', [
      JSON.stringify({
        ...{ idempotency_key: randomUUID(), position: 1, kind: 'commission', source_type: 'ride' },
        ...{ source_id: ride, maker_type: 'system', used_values: {} },
        lines: [
          { kind: 'captain_balance', owner_id: both.captain.id, amount, currency: 'SYP' },
          { kind: 'commission_earned', owner_id: null, amount: -amount, currency: 'SYP' },
        ],
      }),
    ]);
  expect(await codeOf(post(15_00, rideId))).toMatch(/^23/);
  const { captain, id } = await underWay();
  // Before its end a ride has none.
  expect(await codeOf(post(15_00, id))).toMatch(/^23/);
  expect(await world.balanceOf(both.captain)).toBe(-15_00);
  good(await act(nawaina, captain, id, 'finish', finish));
  await setAtWork(nawaina, captain, false);
});

test('AC-3 what the offer promised, and what a ride has cost, is never changed', async () => {
  const { nawaina } = world;
  const { rideId } = await drive(nawaina, await world.both());
  for (const table of ['ride_commissions', 'ride_offers']) {
    const columns = await nawaina.query<{ name: string }>(
      `select column_name as name from information_schema.columns
       where table_name = $1 and data_type in ('bigint', 'date')`,
      [table],
    );
    expect(columns.length).toBeGreaterThan(0);
    for (const { name } of columns) {
      const change = `update ${table} set ${name} = ${name} + 1 where ride_id = '${rideId}'`;
      expect(await codeOf(nawaina.query(change)), `${table}.${name}`).not.toBe('nothing refused it');
    }
  }
  expect(await codeOf(nawaina.query(`delete from ride_commissions where ride_id = '${rideId}'`))).not.toBe(
    'nothing refused it',
  );
});

test('AC-3 a ride that ended without internet and is sent five times costs one commission', async () => {
  const { nawaina } = world;
  const { captain, id } = await underWay();
  await letTimePass(nawaina, id, 1_800);
  const key = randomUUID();
  const moment = { happenedAt: new Date(Date.now() - 600_000).toISOString() };
  const send = () => act(nawaina, captain, id, 'finish', { ...finish, ...moment, key });
  const answers = [await send(), ...(await Promise.all([send(), send(), send()])), await send()];
  expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
  expect(await takenFor(nawaina, id)).toEqual({ entries: 1, amount: 15_00 });
  expect(await world.balanceOf(captain)).toBe(-15_00);
  await setAtWork(nawaina, captain, false);
});

test('AC-3 five at the same moment, each a request of its own, cost one commission', async () => {
  const { nawaina } = world;
  const { captain, id } = await underWay();
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => act(nawaina, captain, id, 'finish', finish)));
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
  expect(await takenFor(nawaina, id)).toEqual({ entries: 1, amount: 15_00 });
  await setAtWork(nawaina, captain, false);
  await world.expectSound();
});
