// S-028, AC-11: what holds after any sequence of rides, cancellations, minutes of waiting, discounts, objections and
// waivers. Sentence 11 of what the owner approved. Eighteen customers live beside each other, each with a place, a kind
// of car and two captains of their own.
import { randomUUID } from 'node:crypto';
import { ratesAre, takenFor } from '@nawaina/test-environment/commission';
import { complained, discountOf, refunded } from '@nawaina/test-environment/complaints';
import { close } from '@nawaina/test-environment/corrections';
import { inLedger } from '@nawaina/test-environment/money';
import {
  allow,
  type Cash,
  cancelShown,
  decidePenalty,
  object,
  owedBy,
  rideAt,
  rideFor,
  waive,
} from '@nawaina/test-environment/penalties';
import {
  AROUND,
  accept,
  act,
  type Captain,
  type Customer,
  changeSetting,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  order,
  type Point,
  quoteFor,
  rideOf,
  ring,
  sendPosition,
  setAtWork,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

const SEQUENCES = 270;
const MINUTE = 60;
const LIMIT = 3;

type Owing = { id: string; captain: 0 | 1; amount: number; state: 'open' | 'objected' };
type Lane = {
  captains: [Captain, Captain];
  customer: Customer;
  place: Point;
  /** What the test itself has counted. */
  balances: [number, number];
  discount: number;
  /** The oldest first. */
  penalties: Owing[];
  isAllowed: boolean;
};
let world: Penalties;
let lanes: Lane[];
beforeAll(async () => {
  world = await startPenalties();
  const { nawaina } = world;
  await nawaina.startSecondServer();
  await changeSetting(nawaina, 'pickupMaxMetres', 500);
  await changeSetting(nawaina, 'positionFreshSeconds', 300);
  // A margin that nobody reaches: whoever is paused drives nowhere.
  await world.terms({ margin: 100_000_00 });
  lanes = await Promise.all(
    [HERE, ...AROUND].flatMap((place) =>
      (['taxi', 'private'] as const).map(
        async (vehicleType): Promise<Lane> => ({
          ...{ place, customer: await newCustomer(nawaina), balances: [0, 0], discount: 0, penalties: [] },
          captains: [await newCaptain(nawaina, { vehicleType }), await newCaptain(nawaina, { vehicleType })],
          isAllowed: false,
        }),
      ),
    ),
  );
}, 180_000);
afterAll(() => world?.close());

const tens = (least: number, most: number) => fc.integer({ min: least, max: most }).map((ten) => ten * 10_00);
const step = fc.oneof(
  {
    weight: 20,
    arbitrary: fc.record({
      do: fc.constant('ride' as const),
      captain: fc.constantFrom(0 as const, 1 as const),
      minutes: fc.integer({ min: 0, max: 22 }),
      ends: fc.constantFrom(
        ...(['finish', 'finish', 'finish', 'offline', 'stop', 'broken'] as const),
        ...(['free', 'late', 'late', 'nobody', 'nobody', 'withdraw'] as const),
      ),
      /** All of it, the ride alone, or something else. */
      pays: fc.oneof(
        fc.constant('all' as const),
        fc.constant('all' as const),
        fc.constant('ride' as const),
        tens(0, 30),
      ),
      again: fc.boolean(),
      /** Meanwhile somebody tries to object and to waive what this ride collects. */
      meddles: fc.boolean(),
      tooMuch: fc.option(tens(1, 20), { nil: null, freq: 2 }),
    }),
  },
  { weight: 4, arbitrary: fc.record({ do: fc.constant('object' as const), which: fc.nat(5) }) },
  {
    weight: 4,
    arbitrary: fc.record({ do: fc.constant('decide' as const), which: fc.nat(5), keeps: fc.boolean() }),
  },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('waive' as const), which: fc.nat(5) }) },
  {
    weight: 1,
    arbitrary: fc.record({ do: fc.constant('price' as const), opening: tens(1, 30), km: tens(0, 15) }),
  },
);
type Step = typeof step extends fc.Arbitrary<infer T> ? T : never;
type Ride = Extract<Step, { do: 'ride' }>;

let prices = Promise.resolve();
const seen = {
  ...{ completed: 0, made: 0, moved: 0, own: 0, skipped: 0, waited: 0, refused: 0, objected: 0, waived: 0 },
  ...{ discounts: 0, meddled: 0 },
};
const sumOf = (penalties: Owing[]) =>
  penalties.filter(({ state }) => state === 'open').reduce((sum, { amount }) => sum + amount, 0);

async function perform(lane: Lane, what: Step): Promise<void> {
  const { nawaina, owner, support } = world;
  const chosen =
    'which' in what ? lane.penalties[what.which % Math.max(1, lane.penalties.length)] : undefined;
  switch (what.do) {
    case 'ride':
      await ride(lane, what);
      break;
    case 'object': {
      if (!chosen) break;
      const answer = await object(nawaina, lane.customer, chosen.id);
      if (answer.status < 300) {
        expect(chosen.state).toBe('open');
        chosen.state = 'objected';
        seen.objected += 1;
      } else expect(answer.body.code).toBe('penalty_closed');
      break;
    }
    case 'decide':
      if (chosen?.state !== 'objected') break;
      good(await decidePenalty(nawaina, support, chosen.id, what.keeps ? 'keep' : 'waive', 'بعد النظر فيه'));
      if (what.keeps) chosen.state = 'open';
      else lane.penalties = lane.penalties.filter((one) => one !== chosen);
      break;
    case 'waive':
      if (chosen?.state !== 'open') break;
      good(await waive(nawaina, support, lane.customer, chosen.id));
      lane.penalties = lane.penalties.filter((one) => one !== chosen);
      seen.waived += 1;
      break;
    case 'price': {
      const { opening, km } = what;
      const rates = { opening, kmInside: km, kmOutside: km, minute: 0, minimum: 10_00 };
      // One after the other, because each is based on the one before.
      prices = prices.then(() => ratesAre(nawaina, owner, rates));
      await prices;
    }
  }
  expect({
    owed: (await owedBy(nawaina, lane.customer)).owed,
    discount: await discountOf(nawaina, lane.customer),
    balances: await Promise.all(lane.captains.map(({ id }) => inLedger(nawaina, 'captain_balance', id))),
  }).toEqual({ owed: sumOf(lane.penalties), discount: lane.discount, balances: lane.balances });
}

async function ride(lane: Lane, what: Ride): Promise<void> {
  const { nawaina, support, accountant } = world;
  const { customer, place } = lane;
  const captain = lane.captains[what.captain];
  const asked = { from: place, vehicleType: captain.vehicleType };
  const quote = good(await quoteFor(nawaina, customer, asked)) as never as {
    id: string;
    price: number;
    cash: Cash;
  };
  const fixed = Math.min(lane.discount, quote.price);
  const owed = sumOf(lane.penalties);
  expect(quote.cash).toEqual({
    ...{ price: quote.price, waiting: 0, discount: fixed, penalties: owed },
    due: quote.price - fixed + owed,
  });
  if (lane.penalties.length >= LIMIT && !lane.isAllowed) {
    expect((await order(nawaina, customer, quote.id)).body.code).toBe('penalties_open');
    good(await allow(nawaina, support, customer));
    lane.isAllowed = true;
    seen.refused += 1;
  }
  await works(nawaina, captain, place);
  const ordered = good(await order(nawaina, customer, quote.id)) as never as { id: string; cash: Cash };
  const { id } = ordered;
  expect(ordered.cash).toEqual(quote.cash);
  const collecting = lane.penalties.filter(({ state }) => state === 'open');
  good(await accept(nawaina, captain, (await ring(nawaina, captain, 60_000)).id));
  if (what.meddles && collecting[0]) {
    const answers = [
      await object(nawaina, customer, collecting[0].id),
      await waive(nawaina, support, customer, collecting[0].id),
    ];
    for (const answer of answers) expect(answer.body.code).toBe('penalty_closed');
    seen.meddled += 1;
  }
  const over = () => setAtWork(nawaina, captain, false);
  /** It ended, and the customer owes a penalty for it. */
  const letDown = async () => {
    const { ending } = await rideFor(nawaina, customer, id);
    const penalty = ending?.penalty;
    if (!penalty) throw new Error(`No penalty: ${JSON.stringify(ending)}`);
    lane.penalties.push({ id: penalty.id, captain: what.captain, amount: penalty.amount, state: 'open' });
    lane.isAllowed = false;
    seen.made += 1;
  };
  switch (what.ends) {
    case 'free':
      good(await cancelShown(nawaina, customer, id));
      return void (await over());
    case 'withdraw':
      good(await act(nawaina, captain, id, 'withdraw'));
      good(await cancelShown(nawaina, customer, id));
      return void (await over());
    case 'late':
      good(await sendPosition(nawaina, captain, place));
      await letTimePass(nawaina, id, 3 * MINUTE);
      good(await cancelShown(nawaina, customer, id, 10_000_00));
      await letDown();
      return void (await over());
  }
  good(await act(nawaina, captain, id, 'arrive', { place }));
  if (what.ends === 'nobody') {
    await letTimePass(nawaina, id, (6 + what.minutes) * MINUTE);
    good(await act(nawaina, captain, id, 'no-show', { place }));
    await letDown();
    return void (await over());
  }
  await letTimePass(nawaina, id, what.minutes * MINUTE + 5);
  const { code } = good(await rideOf(nawaina, customer, id));
  good(await act(nawaina, captain, id, 'start', { place, code }));
  const waiting = Math.floor((Math.min(15, Math.max(0, what.minutes - 5)) * 5_00) / 10_00) * 10_00;
  expect((await rideFor(nawaina, customer, id)).cash).toEqual({
    ...quote.cash,
    ...{ waiting, due: quote.cash.due + waiting },
  });
  if (waiting > 0) seen.waited += 1;
  if (what.ends === 'broken') {
    good(await act(nawaina, captain, id, 'stop', { place, reason: 'car_broken' }));
    return void (await over());
  }
  if (what.ends === 'stop')
    good(await act(nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out' }));
  if (what.ends === 'offline') await letTimePass(nawaina, id, 30 * MINUTE);
  const { cash } = await rideAt(nawaina, captain);
  const used = Math.min(fixed, cash.price);
  expect(cash).toMatchObject({ waiting, discount: used, penalties: owed });
  const forTheRide = cash.price - used + waiting;
  expect(cash.due).toBe(forTheRide + owed);
  const received = what.pays === 'all' ? cash.due : what.pays === 'ride' ? forTheRide : what.pays;
  const how = {
    ...{ place: what.ends === 'stop' ? place : THERE, key: randomUUID(), received },
    happenedAt: new Date(Date.now() - (what.ends === 'offline' ? 15 * MINUTE * 1_000 : 0)).toISOString(),
  };
  const send = () => act(nawaina, captain, id, 'finish', how);
  for (const answer of what.again ? await Promise.all([send(), send(), send()]) : [await send()])
    good(answer);
  await over();
  seen.completed += 1;
  lane.isAllowed = false;
  lane.discount -= used;
  lane.balances[what.captain] += used - (await takenFor(nawaina, id)).amount;
  let rest = received - forTheRide;
  for (const penalty of collecting) {
    if (rest < penalty.amount) {
      seen.skipped += 1;
      continue;
    }
    rest -= penalty.amount;
    lane.penalties = lane.penalties.filter((one) => one !== penalty);
    if (penalty.captain === what.captain) seen.own += 1;
    else {
      lane.balances[what.captain] -= penalty.amount;
      lane.balances[penalty.captain] += penalty.amount;
      seen.moved += 1;
    }
  }
  if (what.tooMuch === null) return;
  const due = (await rideFor(nawaina, customer, id)).cash.due;
  const complaint = await complained(nawaina, customer, id, { paid: due + what.tooMuch });
  const { state, correctionId } = await refunded(nawaina, support, complaint.id, due + what.tooMuch);
  if (state === 'waiting') good(await close(nawaina, accountant, correctionId, 'approve'));
  lane.discount += what.tooMuch;
  lane.balances[what.captain] -= what.tooMuch;
  seen.discounts += 1;
}

test('AC-11 thousands of random rides: every penalty is paid at most once, and the captains together have as much as before', async () => {
  await Promise.all(
    lanes.map((lane) =>
      fc.assert(
        fc.asyncProperty(fc.array(step, { minLength: 8, maxLength: 16 }), async (steps) => {
          for (const one of steps) await perform(lane, one);
        }),
        { numRuns: SEQUENCES / lanes.length, endOnFailure: true },
      ),
    ),
  );
  const { nawaina } = world;
  await world.expectSound();
  const [moved] = await nawaina.query<{ sum: string; most: number; wrong: number }>(`
    select coalesce(sum(l.amount), 0)::text as sum,
      (select max(n)::int from (select count(distinct id) as n from ledger_entries where kind = 'penalty_moved'
        group by source_id) as each) as most,
      count(*) filter (where a.kind <> 'captain_balance')::int as wrong
    from ledger_entries e join ledger_lines l on l.entry_id = e.id join ledger_accounts a on a.id = l.account_id
    where e.kind = 'penalty_moved'`);
  expect(moved).toEqual({ sum: '0', most: 1, wrong: 0 });
  // Every ride came to an end, and none of them holds a penalty back.
  const stuck = await nawaina.query(`select id from rides where ended_by is null
    union all select id from ride_penalties where state in ('open', 'objected') and collected_by is not null`);
  expect(stuck).toEqual([]);
  // They went everywhere, so that the sentences above say something.
  expect(seen.completed).toBeGreaterThan(700);
  expect(seen.made).toBeGreaterThan(300);
  expect(seen.moved).toBeGreaterThan(100);
  expect(seen.own).toBeGreaterThan(50);
  expect(seen.skipped).toBeGreaterThan(50);
  expect(seen.waited).toBeGreaterThan(300);
  expect(seen.refused).toBeGreaterThan(20);
  expect(seen.objected).toBeGreaterThan(50);
  expect(seen.waived).toBeGreaterThan(20);
  expect(seen.discounts).toBeGreaterThan(100);
  expect(seen.meddled).toBeGreaterThan(50);
}, 900_000);
