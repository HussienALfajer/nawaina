// S-021, AC-4: what holds after any sequence of rides, withdrawals, midnights and changes of terms. Sentence 13 of what
// the owner approved. Eighteen captains drive beside each other, each at a place and with a kind of car of their own.
import { randomUUID } from 'node:crypto';
import {
  type Commission,
  letMidnightPass,
  type Offered,
  ratesAre,
  setTerms,
  takenFor,
} from '@nawaina/test-environment/commission';
import {
  AROUND,
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  changeSetting,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  orderNow,
  type Point,
  rideOf,
  ring,
  sendPosition,
  THERE,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

const SEQUENCES = 360;

type Lane = { captain: Captain; customer: Customer; place: Point };
let world: CommissionWorld;
let lanes: Lane[];
beforeAll(async () => {
  world = await startCommission();
  const { nawaina } = world;
  await nawaina.startSecondServer();
  // So that nobody hears of an order at another place, and a position holds between two requests.
  await changeSetting(nawaina, 'pickupMaxMetres', 500);
  await changeSetting(nawaina, 'positionFreshSeconds', 300);
  lanes = await Promise.all(
    [HERE, ...AROUND].flatMap((place) =>
      (['taxi', 'private'] as const).map(async (vehicleType) => ({
        ...{ place, customer: await newCustomer(nawaina) },
        captain: await newCaptain(nawaina, { vehicleType }),
      })),
    ),
  );
  for (const { captain, place } of lanes) await works(nawaina, captain, place);
}, 180_000);
afterAll(() => world?.close());

const money = (least: number, most: number) =>
  fc.integer({ min: least, max: most }).map((tens) => tens * 10_00);
const step = fc.oneof(
  {
    weight: 20,
    arbitrary: fc.record({
      do: fc.constant('ride' as const),
      ends: fc.constantFrom(
        ...(['finish', 'finish', 'finish', 'finish', 'late', 'stop'] as const),
        ...(['withdraw', 'cancel', 'broken'] as const),
      ),
      again: fc.boolean(),
      received: fc.constantFrom(0, 0.5, 1, 1, 1.2),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({ do: fc.constant('midnight' as const), days: fc.constantFrom(1, 1, 3) }),
  },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('topUp' as const), amount: money(1, 100) }) },
  {
    weight: 1,
    arbitrary: fc.record({ do: fc.constant('price' as const), opening: money(1, 200), km: money(0, 30) }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('terms' as const),
      rate: fc.integer({ min: 0, max: 3_000 }),
      capRide: fc.integer({ min: 0, max: 150_00 }),
      capDay: fc.integer({ min: 0, max: 400_00 }),
      capMonth: fc.integer({ min: 0, max: 1_500_00 }),
      isFree: fc.constantFrom(false, false, false, true),
    }),
  },
);
type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;

let prices = Promise.resolve();
const seen = { completed: 0, receipts: 0, none: 0, free: 0, limits: new Set<string | null>() };

async function perform(lane: Lane, what: Step): Promise<void> {
  const { nawaina, owner } = world;
  const { captain } = lane;
  switch (what.do) {
    case 'midnight':
      return letMidnightPass(nawaina, captain, what.days);
    case 'terms': {
      // A margin that nobody reaches: here it is about caps, and whoever is paused drives nowhere.
      return setTerms(nawaina, { ...what, margin: 100_000_00 });
    }
    case 'price': {
      const { opening, km } = what;
      const rates = { opening, kmInside: km, kmOutside: km, minute: 0, minimum: 10_00 };
      // One after the other, because each is based on the one before.
      prices = prices.then(() => ratesAre(nawaina, owner, rates));
      return prices;
    }
    case 'topUp':
      await nawaina.query('select post_ledger_entry($1::jsonb)', [
        JSON.stringify({
          ...{ idempotency_key: randomUUID(), position: 1, kind: 'top_up', source_type: 'top_up' },
          ...{ source_id: randomUUID(), maker_type: 'top_up_agent', maker_id: world.agent.id },
          used_values: {},
          lines: [
            { kind: 'top_up_agent', owner_id: world.agent.id, amount: what.amount, currency: 'SYP' },
            { kind: 'captain_balance', owner_id: captain.id, amount: -what.amount, currency: 'SYP' },
          ],
        }),
      ]);
      return;
    case 'ride':
      return ride(lane, what);
  }
}

async function ride(lane: Lane, { ends, again, received }: Extract<Step, { do: 'ride' }>): Promise<void> {
  const { nawaina } = world;
  const { captain, customer, place } = lane;
  good(await sendPosition(nawaina, captain, place));
  const { id } = await orderNow(nawaina, customer, { from: place, vehicleType: captain.vehicleType });
  const offer = (await ring(nawaina, captain, 60_000)) as unknown as Offered;
  good(await accept(nawaina, captain, offer.id));
  if (ends === 'withdraw' || ends === 'cancel') {
    if (ends === 'withdraw') good(await act(nawaina, captain, id, 'withdraw'));
    await cancel(nawaina, customer, id);
    return expect(await takenFor(nawaina, id)).toEqual({ entries: 0, amount: 0 });
  }
  good(await act(nawaina, captain, id, 'arrive', { place }));
  const { code } = good(await rideOf(nawaina, customer, id));
  good(await act(nawaina, captain, id, 'start', { place, code }));
  if (ends === 'broken') {
    good(await act(nawaina, captain, id, 'stop', { place, reason: 'car_broken' }));
    return expect(await takenFor(nawaina, id)).toEqual({ entries: 0, amount: 0 });
  }
  if (ends === 'stop') good(await act(nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out' }));
  if (ends === 'late') await letTimePass(nawaina, id, 1_800);
  const shown = good(await rideOf(nawaina, customer, id));
  const how = {
    ...{ place: ends === 'stop' ? place : THERE, key: randomUUID() },
    ...{ received: Math.floor((Number(shown.price) * received) / 10_00) * 10_00 },
    ...{ happenedAt: new Date(Date.now() - (ends === 'late' ? 900_000 : 0)).toISOString() },
  };
  const send = () => act(nawaina, captain, id, 'finish', how);
  const answers = again ? await Promise.all([send(), send(), send()]) : [await send()];
  for (const answer of answers) good(answer);
  await check(lane, id, offer);
}

/** On the phone. A ride whose moments were put back is older there than the one before it, and is not shown. */
async function receiptOf(captain: Captain, rideId: string): Promise<Commission | undefined> {
  const ride = good(await workOf(world.nawaina, captain)).ride as {
    id: string;
    commission: Commission;
  } | null;
  return ride?.id === rideId ? ride.commission : undefined;
}

/** Worked out once more from the rows of the captain, by other means than those of the server. */
async function check({ captain }: Lane, rideId: string, offer: Offered): Promise<void> {
  const { nawaina } = world;
  const rides = await nawaina.query<{
    id: string;
    day: string;
    price: string;
    taken: string;
    would: string;
    free: boolean;
    rate: number;
    ride_cap: string;
    day_cap: string;
    month_cap: string;
  }>(
    `select r.id, o.day::text as day, t.is_waived as free, t.rate, t.cap_ride::text as ride_cap, t.cap_day::text as day_cap,
       t.cap_month::text as month_cap, c.amount::text as would,
       (select p.price::text from ride_prices p where p.ride_id = r.id order by p.id desc limit 1) as price,
       (select coalesce(sum(l.amount), 0)::text from ledger_entries e join ledger_lines l on l.entry_id = e.id
          join ledger_accounts a on a.id = l.account_id
        where e.source_id = r.id and a.kind = 'captain_balance') as taken
     from rides r join ride_offers o on o.ride_id = r.id and o.captain_id = r.captain_id and o.answer = 'accepted'
       and not o.withdrew
     join ride_quotes q on q.id = r.quote_id join commission_terms t on t.id = q.terms_id
     join ride_commissions c on c.ride_id = r.id
     where r.captain_id = $1 and r.state = 'completed'`,
    [captain.id],
  );
  const mine = rides.find(({ id }) => id === rideId);
  if (!mine) throw new Error('The ride is not among those of its captain');
  const costs = (one: typeof mine) => Number(mine.free ? one.would : one.taken);
  const others = rides.filter((one) => one !== mine && one.free === mine.free);
  const sum = (some: typeof rides) => some.reduce((all, one) => all + costs(one), 0);
  const room = (cap: string, some: typeof rides) => Math.max(0, Number(cap) - sum(some));
  const expected = Math.min(
    Math.floor((Number(mine.price) * mine.rate) / 10_000),
    Number(mine.ride_cap),
    room(
      mine.day_cap,
      others.filter(({ day }) => day === mine.day),
    ),
    room(
      mine.month_cap,
      others.filter(({ day }) => day.slice(0, 7) === mine.day.slice(0, 7)),
    ),
  );
  expect(costs(mine)).toBe(expected);
  expect(costs(mine)).toBeGreaterThanOrEqual(0);
  if (mine.free) expect(Number(mine.taken)).toBe(0);
  expect((await takenFor(nawaina, rideId)).entries).toBe(Number(mine.taken) > 0 ? 1 : 0);
  const said = { amount: Number(mine.taken), wouldBe: Number(mine.would), isFree: mine.free };
  const receipt = await receiptOf(captain, rideId);
  if (receipt) {
    expect(receipt).toMatchObject(said);
    seen.receipts += 1;
    seen.limits.add(receipt.limit);
  }
  // What the offer said, or less when the price fell.
  if (Number(mine.price) === offer.price) {
    expect(offer.commission).toMatchObject(said);
  } else {
    expect(Number(mine.price)).toBeLessThan(offer.price);
    expect(said.wouldBe).toBeLessThanOrEqual(offer.commission.wouldBe);
  }
  seen.completed += 1;
  if (mine.free) seen.free += 1;
  if (said.wouldBe === 0) seen.none += 1;
}

test('AC-4 thousands of random rides: no cap of a ride is passed, none is below zero, every balance equals its lines', async () => {
  await Promise.all(
    lanes.map((lane) =>
      fc.assert(
        fc.asyncProperty(fc.array(step, { minLength: 6, maxLength: 14 }), async (steps) => {
          for (const one of steps) await perform(lane, one);
        }),
        { numRuns: SEQUENCES / lanes.length, endOnFailure: true },
      ),
    ),
  );
  await world.expectSound();
  // They went everywhere, so that the sentence above says something.
  expect([...seen.limits].map(String).sort()).toEqual(['day', 'month', 'null', 'ride']);
  expect(seen.completed).toBeGreaterThan(1_000);
  expect(seen.receipts).toBeGreaterThan(500);
  expect(seen.free).toBeGreaterThan(50);
  expect(seen.none).toBeGreaterThan(50);
}, 900_000);
