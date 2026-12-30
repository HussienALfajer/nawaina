// S-021, AC-8 and AC-9: when the balance runs out. Sentence 16 of what the owner approved.

import { randomUUID } from 'node:crypto';
import {
  drive,
  letItBeAnotherDay,
  offered,
  type Standing,
  standingOf,
  takeAndStart,
  takenFor,
} from '@nawaina/test-environment/commission';
import { topUp } from '@nawaina/test-environment/money';
import {
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  offerOf,
  orderNow,
  ring,
  setAtWork,
  sleep,
  THERE,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

let world: CommissionWorld;
beforeAll(async () => {
  world = await startCommission();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => world.terms());
// An order that nobody took would ring for the captain of the next test.
afterEach(() => clearStreets(world.nawaina));

type Both = { captain: Captain; customer: Customer };
/** Drives until the ledger says exactly this, with caps that do not stand in the way. */
async function owes(both: Both, amount: number) {
  await world.terms({ capRide: 100_000_00, capDay: 100_000_00, capMonth: 100_000_00, margin: 100_000_00 });
  for (let left = amount; left > 0; ) {
    const step = Math.min(left, 100_000_00);
    // 10% of a price in whole tens of pounds is a whole number of pounds.
    await world.price(step * 10);
    await drive(world.nawaina, both);
    left -= step;
  }
  await world.terms();
  expect(await world.balanceOf(both.captain)).toBe(-amount);
}
/** An order lies there, and this captain stands beside it. */
async function orderBeside({ captain, customer }: Both) {
  await works(world.nawaina, captain, HERE);
  return orderNow(world.nawaina, customer);
}
/** Several looks of the search go by, each a quarter of a second after the other. */
const seconds = (count: number) => sleep(count * 1_000);

test('AC-8 at −199 offers come, at −200 none, and after a top-up of 10 they come at once', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await owes(both, 199_00);
  await world.price(150_00);
  const order = await orderBeside(both);
  const { id } = await ring(nawaina, both.captain);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ state: 'belowZero', margin: 200_00 });
  expect(id).toBeTruthy();
  good(await setAtWork(nawaina, both.captain, false));
  // Or it would ring for the next one.
  good(await cancel(nawaina, both.customer, order.id));

  const other = await world.both();
  await owes(other, 200_00);
  await world.price(150_00);
  await orderBeside(other);
  await seconds(3);
  expect(await offerOf(nawaina, other.captain)).toBeNull();
  const work = good(await workOf(nawaina, other.captain));
  expect(work).toMatchObject({ atWork: true, money: { balance: -200_00, standing: { state: 'paused' } } });

  await topUp(nawaina, world.agent, other.captain, 10_00);
  const began = Date.now();
  await ring(nawaina, other.captain);
  expect(Date.now() - began).toBeLessThan(5_000);
  expect(await standingOf(nawaina, other.captain)).toMatchObject({ state: 'belowZero' });
  await setAtWork(nawaina, other.captain, false);
});

test('AC-8 any top-up brings them back, also far below the margin, and the next deduction pauses again', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await owes(both, 350_00);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ state: 'paused' });
  await topUp(nawaina, world.agent, both.captain, 10_00);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ state: 'belowZero' });
  // Today is far beyond its cap, and a ride that costs nothing pauses nobody.
  await letItBeAnotherDay(nawaina, both.captain);
  await world.price(150_00);
  await drive(nawaina, both);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ state: 'paused' });
});

test('AC-8 an open offer and a running ride are never stopped', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await owes(both, 190_00);
  await letItBeAnotherDay(nawaina, both.captain);
  await world.price(150_00);
  const found = await offered(nawaina, both);
  // Somebody takes 50 by hand while it rings. Then nothing new would come, and this one stays.
  const [staff] = await nawaina.query<{ id: string }>('select id from staff limit 1');
  await nawaina.query('select post_ledger_entry($1::jsonb)', [
    JSON.stringify({
      ...{
        idempotency_key: randomUUID(),
        position: 1,
        kind: 'manual_adjustment',
        source_type: 'support_case',
      },
      ...{ source_id: found.rideId, maker_type: 'support', maker_id: staff?.id, reason: 'a test' },
      used_values: {},
      lines: [
        { kind: 'captain_balance', owner_id: both.captain.id, amount: 50_00, currency: 'SYP' },
        { kind: 'support_cost', owner_id: null, amount: -50_00, currency: 'SYP' },
      ],
    }),
  ]);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ state: 'paused' });
  expect((await offerOf(nawaina, both.captain))?.id).toBe(found.offer.id);
  await takeAndStart(nawaina, both, found);
  good(await act(nawaina, both.captain, found.rideId, 'finish', { place: THERE, received: 150_00 }));
  expect(await takenFor(nawaina, found.rideId)).toEqual({ entries: 1, amount: 15_00 });
  expect(await world.balanceOf(both.captain)).toBe(-255_00);
  await orderBeside(both);
  await seconds(3);
  expect(await offerOf(nawaina, both.captain)).toBeNull();
  await setAtWork(nawaina, both.captain, false);
});

test('AC-8 whoever is paused is passed over, and the next captain is asked', async () => {
  const { nawaina } = world;
  const paused = await world.both();
  const other = await world.both();
  await owes(paused, 200_00);
  await world.price(150_00);
  await works(nawaina, paused.captain, HERE);
  await works(nawaina, other.captain, HERE);
  await orderNow(nawaina, paused.customer);
  const offer = await ring(nawaina, other.captain);
  expect(await offerOf(nawaina, paused.captain)).toBeNull();
  good(await accept(nawaina, other.captain, offer.id));
  await setAtWork(nawaina, paused.captain, false);
});

test('AC-9 the balance says how many rides it covers, and each warning is a state of its own', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.price(150_00);
  const states: Standing[] = [];
  const look = async () => {
    const standing = await standingOf(nawaina, both.captain);
    states.push(standing);
    return standing;
  };
  // Before the first commission: the one of the minimum fare, which is 10 SYP in the prices of this test. 1 SYP a ride.
  expect(await look()).toMatchObject({ state: 'low', covers: 0 });
  await topUp(nawaina, world.agent, both.captain, 60_00);
  expect(await look()).toMatchObject({ state: 'enough', covers: 60 });
  // From now on 15 a ride.
  await drive(nawaina, both);
  expect(await look()).toMatchObject({ state: 'enough', covers: 3 });
  await drive(nawaina, both);
  expect(await look()).toMatchObject({ state: 'low', covers: 2 });
  await drive(nawaina, both);
  expect(await look()).toMatchObject({ state: 'low', covers: 1 });
  await drive(nawaina, both);
  expect(await look()).toMatchObject({ state: 'low', covers: 0 });
  await drive(nawaina, both);
  expect(await look()).toMatchObject({ state: 'belowZero', covers: 0 });
}, 120_000);

test('AC-9 the average is that of the last 20 commissions', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.terms({ capRide: 100_000_00, capDay: 100_000_00, capMonth: 100_000_00, margin: 100_000_00 });
  // One of 1,000 that 20 others of 10 have pushed out.
  await world.price(10_000_00);
  await drive(nawaina, both);
  await world.price(100_00);
  for (let ride = 0; ride < 20; ride += 1) await drive(nawaina, both);
  await topUp(nawaina, world.agent, both.captain, 1_300_00);
  expect(await standingOf(nawaina, both.captain)).toMatchObject({ covers: 10, state: 'enough' });
}, 120_000);
