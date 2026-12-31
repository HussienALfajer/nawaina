// S-026, AC-5: what holds after any sequence of rides, refunds, refunds that are taken back, and cancellations.
// Sentences 17 to 21 of what the owner approved. Eighteen customers live beside each other, each with a captain, a place
// and a kind of car of their own.
import { randomUUID } from 'node:crypto';
import { ratesAre, takenFor } from '@nawaina/test-environment/commission';
import {
  complained,
  type Discount,
  discountOf,
  refunded,
  takeBack,
} from '@nawaina/test-environment/complaints';
import { close } from '@nawaina/test-environment/corrections';
import { inLedger } from '@nawaina/test-environment/money';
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
  works,
} from '@nawaina/test-environment/rides';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Complaints, startComplaints } from './world.ts';

const SEQUENCES = 324;

type Refund = { complaintId: string; amount: number };
type Lane = {
  captain: Captain;
  customer: Customer;
  place: Point;
  /** What the test itself has counted. */
  discount: number;
  balance: number;
  refunds: Refund[];
};
let world: Complaints;
let lanes: Lane[];
beforeAll(async () => {
  world = await startComplaints();
  const { nawaina } = world;
  await nawaina.startSecondServer();
  // So that nobody hears of an order at another place, and a position holds between two requests.
  await changeSetting(nawaina, 'pickupMaxMetres', 500);
  await changeSetting(nawaina, 'positionFreshSeconds', 300);
  // A margin that nobody reaches: whoever is paused drives nowhere.
  await world.terms({ margin: 100_000_00 });
  lanes = await Promise.all(
    [HERE, ...AROUND].flatMap((place) =>
      (['taxi', 'private'] as const).map(async (vehicleType) => ({
        ...{ place, customer: await newCustomer(nawaina), discount: 0, balance: 0, refunds: [] },
        captain: await newCaptain(nawaina, { vehicleType }),
      })),
    ),
  );
  for (const { captain, place } of lanes) await works(nawaina, captain, place);
}, 180_000);
afterAll(() => world?.close());

const tens = (least: number, most: number) => fc.integer({ min: least, max: most }).map((ten) => ten * 10_00);
const step = fc.oneof(
  {
    weight: 20,
    arbitrary: fc.record({
      do: fc.constant('ride' as const),
      ends: fc.constantFrom(
        ...(['finish', 'finish', 'finish', 'finish', 'late', 'stop'] as const),
        ...(['cancel', 'withdraw', 'broken'] as const),
      ),
      again: fc.boolean(),
      /** While the ride is under way somebody takes a refund back. */
      meanwhile: fc.constantFrom(false, false, true),
      /** Afterwards the customer says to have paid so much more than was due. */
      tooMuch: fc.option(tens(1, 40), { nil: null, freq: 2 }),
      /** And the team confirms this part of it. */
      part: fc.constantFrom(0.5, 1, 1, 1),
    }),
  },
  { weight: 3, arbitrary: fc.record({ do: fc.constant('back' as const) }) },
  {
    weight: 1,
    arbitrary: fc.record({ do: fc.constant('price' as const), opening: tens(1, 40), km: tens(0, 15) }),
  },
);
type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;
type Ride = Extract<Step, { do: 'ride' }>;

let prices = Promise.resolve();
const seen = { completed: 0, used: 0, whole: 0, refunds: 0, back: 0, kept: 0, unused: 0 };

async function perform(lane: Lane, what: Step): Promise<void> {
  const { nawaina, owner } = world;
  if (what.do === 'back') await giveBack(lane, 0);
  else if (what.do === 'ride') await ride(lane, what);
  else {
    const { opening, km } = what;
    const rates = { opening, kmInside: km, kmOutside: km, minute: 0, minimum: 10_00 };
    // One after the other, because each is based on the one before.
    prices = prices.then(() => ratesAre(nawaina, owner, rates));
    await prices;
  }
  expect({
    discount: await discountOf(nawaina, lane.customer),
    balance: await inLedger(nawaina, 'captain_balance', lane.captain.id),
  }).toEqual({ discount: lane.discount, balance: lane.balance });
}

/** The last refund, which goes back exactly when what is not fixed on a running ride covers it. */
async function giveBack(lane: Lane, fixed: number): Promise<void> {
  const { nawaina, support, accountant } = world;
  const last = lane.refunds.at(-1);
  if (!last) return;
  let answer = await takeBack(nawaina, support, last.complaintId);
  if (answer.status < 300 && answer.body.state === 'waiting') {
    answer = await close(nawaina, accountant, String(answer.body.id), 'approve');
    // It would wait for ever, and nobody could ask again.
    if (answer.status >= 300) {
      const [row] = await nawaina.query<{ id: string }>(
        `select id from corrections where state = 'waiting' and captain_id = $1`,
        [lane.captain.id],
      );
      good(await close(nawaina, accountant, row?.id ?? '', 'refuse'));
    }
  }
  if (lane.discount - fixed >= last.amount) {
    good(answer);
    lane.refunds.pop();
    lane.discount -= last.amount;
    lane.balance += last.amount;
    seen.back += 1;
  } else {
    expect(answer.status).toBe(409);
    seen.kept += 1;
  }
}

async function ride(lane: Lane, { ends, again, meanwhile, tooMuch, part }: Ride): Promise<void> {
  const { nawaina, support, accountant } = world;
  const { captain, customer, place } = lane;
  good(await sendPosition(nawaina, captain, place));
  const ordered = await orderNow(nawaina, customer, { from: place, vehicleType: captain.vehicleType });
  const { id } = ordered;
  const fixed = Math.min(lane.discount, Number(ordered.price));
  expect((ordered.discount as Discount | null)?.used ?? 0).toBe(fixed);
  const offer = await ring(nawaina, captain, 60_000);
  good(await accept(nawaina, captain, offer.id));
  if (meanwhile) await giveBack(lane, fixed);
  if (ends === 'withdraw' || ends === 'cancel') {
    if (ends === 'withdraw') good(await act(nawaina, captain, id, 'withdraw'));
    await cancel(nawaina, customer, id);
    if (fixed > 0) seen.unused += 1;
    return;
  }
  good(await act(nawaina, captain, id, 'arrive', { place }));
  const { code } = good(await rideOf(nawaina, customer, id));
  good(await act(nawaina, captain, id, 'start', { place, code }));
  let due = 0;
  if (ends === 'broken') {
    good(await act(nawaina, captain, id, 'stop', { place, reason: 'car_broken' }));
    if (fixed > 0) seen.unused += 1;
  } else {
    if (ends === 'stop')
      good(await act(nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out' }));
    if (ends === 'late') await letTimePass(nawaina, id, 1_800);
    const price = Number(good(await rideOf(nawaina, customer, id)).price);
    const used = Math.min(fixed, price);
    due = price - used;
    const how = {
      ...{ place: ends === 'stop' ? place : THERE, key: randomUUID(), received: due },
      happenedAt: new Date(Date.now() - (ends === 'late' ? 900_000 : 0)).toISOString(),
    };
    const send = () => act(nawaina, captain, id, 'finish', how);
    for (const answer of again ? await Promise.all([send(), send(), send()]) : [await send()]) good(answer);
    lane.discount -= used;
    lane.balance += used - (await takenFor(nawaina, id)).amount;
    seen.completed += 1;
    if (used > 0) seen.used += 1;
    if (used > 0 && due === 0) seen.whole += 1;
  }
  if (tooMuch === null) return;
  const complaint = await complained(nawaina, customer, id, { paid: due + tooMuch });
  const amount = Math.max(10_00, Math.floor((tooMuch * part) / 10_00) * 10_00);
  const { state, correctionId } = await refunded(nawaina, support, complaint.id, due + amount);
  if (state === 'waiting') good(await close(nawaina, accountant, correctionId, 'approve'));
  lane.refunds.push({ complaintId: complaint.id, amount });
  lane.discount += amount;
  lane.balance -= amount;
  seen.refunds += 1;
}

test('AC-5 thousands of random rides: no discount below zero, every balance equals its lines, and nobody gets cash for one', async () => {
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
  const { nawaina } = world;
  await world.expectSound();
  // Below zero not even in between: the sums of the lines in the order in which they were written.
  const below = await nawaina.query(`
    select account_id from (
      select l.account_id, -sum(l.amount) over (partition by l.account_id order by l.number) as held
      from ledger_lines l join ledger_accounts a on a.id = l.account_id where a.kind = 'customer_discount') as run
    where held < 0`);
  expect(below).toEqual([]);
  // A discount comes from the balance of a captain and goes to one, and nowhere else. So it is never cash, and never
  // somebody else's.
  const partners = await nawaina.query<{ partner: string }>(`
    select distinct a.kind as partner from ledger_lines l join ledger_accounts a on a.id = l.account_id
    where a.kind <> 'customer_discount' and l.entry_id in (select x.entry_id from ledger_lines x
      join ledger_accounts b on b.id = x.account_id where b.kind = 'customer_discount')`);
  expect(partners).toEqual([{ partner: 'captain_balance' }]);
  // They went everywhere, so that the sentences above say something.
  expect(seen.completed).toBeGreaterThan(1_000);
  expect(seen.used).toBeGreaterThan(500);
  expect(seen.whole).toBeGreaterThan(100);
  expect(seen.refunds).toBeGreaterThan(500);
  expect(seen.back).toBeGreaterThan(50);
  expect(seen.kept).toBeGreaterThan(50);
  expect(seen.unused).toBeGreaterThan(50);
}, 900_000);
