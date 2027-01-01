// S-012, AC-19: what holds after any sequence of requests, repeated, late and at once. Sentence 22 of
// what the owner approved. Four customers press at random beside each other, and share twelve captains.
import { randomUUID } from 'node:crypto';
import { type Answer, ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  changeSetting,
  FURTHER,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  north,
  rideOf,
  sleep,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { keepSending, type Rides, startRides } from './world.ts';

const SEQUENCES = 1_000;
/** The table of the spec. */
const TABLE: Record<string, string[]> = {
  searching: ['accepted', 'no_car', 'cancelled'],
  accepted: ['arrived', 'searching', 'cancelled'],
  arrived: ['in_progress', 'no_show', 'searching', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
};

let world: Rides;
let customers: Customer[];
let captains: Captain[];
let stop: () => Promise<void>;
beforeAll(async () => {
  world = await startRides();
  await world.nawaina.startSecondServer();
  // Each order asks some of the captains and leaves others for the orders beside it.
  await changeSetting(world.nawaina, 'captainsPerRound', 4);
  // Nobody here talks to the team, and the orders go on.
  await changeSetting(world.nawaina, 'penaltiesBeforeTalk', 10);
  customers = await Promise.all([1, 2, 3, 4].map(() => newCustomer(world.nawaina)));
  captains = await Promise.all(Array.from({ length: 12 }, () => newCaptain(world.nawaina)));
  await Promise.all(captains.map((captain) => works(world.nawaina, captain, HERE)));
  stop = keepSending(
    world.nawaina,
    captains.map((captain, index) => ({ captain, place: index % 2 ? HERE : around(0) })),
  );
}, 120_000);
afterAll(async () => {
  await stop?.();
  await world?.close();
});

const late = fc.constantFrom(0, 0, 0, 90, 400);
const one = fc.oneof(
  // What an ordinary person does next, so that many rides get far.
  { weight: 14, arbitrary: fc.record({ do: fc.constant('next' as const), late }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('order' as const) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('cancel' as const) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('accept' as const), captain: fc.nat(11) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('refuse' as const), captain: fc.nat(11) }) },
  {
    weight: 6,
    arbitrary: fc.record({
      do: fc.constantFrom('arrive' as const, 'start' as const, 'no-show' as const, 'finish' as const),
      late,
      isFar: fc.boolean(),
      isRight: fc.boolean(),
      isStranger: fc.constantFrom(false, false, false, true),
    }),
  },
  // Seldom possible, so it is tried more often.
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('no-show' as const),
      late,
      isFar: fc.constant(false),
      isRight: fc.constant(true),
      isStranger: fc.constant(false),
    }),
  },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('withdraw' as const) }) },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('stop' as const),
      late,
      reason: fc.constantFrom('customer_wants_out', 'car_broken'),
      shownPrice: fc.constantFrom(100_00, 110_00, 900_00),
    }),
  },
  { weight: 3, arbitrary: fc.record({ do: fc.constant('destination' as const), agrees: fc.boolean() }) },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('answer' as const),
      question: fc.constantFrom('in_his_car' as const, 'stop_reason' as const),
      answer: fc.constantFrom('yes' as const, 'no' as const),
    }),
  },
  { weight: 3, arbitrary: fc.record({ do: fc.constant('repeat' as const) }) },
);
const step = fc.oneof(
  { weight: 6, arbitrary: fc.record({ at: fc.tuple(one) }) },
  { weight: 3, arbitrary: fc.record({ at: fc.array(one, { minLength: 2, maxLength: 4 }) }) },
  { weight: 2, arbitrary: fc.record({ pass: fc.constantFrom(20, 100, 301, 1_200) }) },
);
type One = typeof one extends fc.Arbitrary<infer T> ? T : never;

type Sent = () => Promise<Answer>;
/** What one customer did in one sequence, as this customer knows it. */
type Lane = {
  customer: Customer;
  ride: string;
  rides: Set<string>;
  agreed: Map<string, number>;
  last?: Sent;
};

const seenStates = new Set<string>();
const seenMoves = new Set<string>();

async function present({ ride }: Lane) {
  const [row] = await world.nawaina.query<{ state: string; captain: string | null }>(
    'select state, captain_id as captain from rides where id = $1',
    [ride || randomUUID()],
  );
  return { state: row?.state ?? 'none', captain: captains.find(({ id }) => id === row?.captain) };
}

/** Sends one request, so that the same one can be sent again. */
async function send(lane: Lane, make: (key: string) => Promise<Answer>): Promise<Answer> {
  const key = randomUUID();
  lane.last = () => make(key);
  return lane.last();
}

async function order(lane: Lane): Promise<Answer> {
  const { nawaina } = world;
  const { token } = lane.customer;
  const to = Math.random() < 0.5 ? THERE : FURTHER;
  const quote = good(
    await ask(nawaina, 'POST', 'quotes', { token, body: { from: HERE, to, vehicleType: 'taxi' } }),
  );
  lane.agreed.set(String(quote.id), Number(quote.price));
  const answer = await send(lane, (key) =>
    ask(nawaina, 'POST', 'rides', { token, key, body: { quoteId: quote.id } }),
  );
  if (answer.status === 201) lane.ride = String(answer.body.id);
  if (lane.ride) lane.rides.add(lane.ride);
  return answer;
}

async function acceptBy(lane: Lane, wanted?: number): Promise<Answer | undefined> {
  const offers = await offersOf(lane);
  const offer = offers[(wanted ?? 0) % Math.max(1, offers.length)];
  const captain = captains.find(({ id }) => id === offer?.captain);
  if (!offer || !captain) return undefined;
  return send(lane, (key) => accept(world.nawaina, captain, offer.id, key));
}

const offersOf = ({ ride }: Lane) =>
  world.nawaina.query<{ id: string; captain: string; open: boolean }>(
    `select id, captain_id as captain, answer is null and ends_at > now() as open
     from ride_offers where ride_id = $1 order by id desc limit 8`,
    [ride || randomUUID()],
  );

/** A captain accepts what rings. The server needs a moment to ask, and without waiting few rides begin. */
async function acceptWhatRings(lane: Lane): Promise<Answer | undefined> {
  const longest = Date.now() + 600;
  while (Date.now() < longest && !(await offersOf(lane)).some(({ open }) => open)) await sleep(30);
  return acceptBy(lane);
}

async function perform(lane: Lane, what: One): Promise<Answer | undefined> {
  const { nawaina } = world;
  const { token } = lane.customer;
  const { state, captain } = await present(lane);
  const byCaptain = async (
    action: 'arrive' | 'start' | 'withdraw' | 'no-show' | 'stop' | 'finish',
    how: Record<string, unknown> = {},
    who = captain ?? captains[0],
  ) => {
    if (!lane.ride || !who) return undefined;
    // `act` writes the moment, so a repeated request must not be made anew.
    const now = Date.now();
    const { ago = 0, ...more } = how as { ago?: number };
    const moment = {
      ...{ place: HERE, accuracy: 8 },
      happenedAt: new Date(now - ago * 1_000).toISOString(),
      sentAt: new Date(now).toISOString(),
    };
    const body = action === 'withdraw' ? {} : { ...moment, ...more };
    const path = `captain/rides/${lane.ride}/${action}`;
    return send(lane, (key) => ask(nawaina, 'POST', path, { token: who.token, key, body }));
  };
  const code = async () => String((await rideOf(nawaina, lane.customer, lane.ride)).body.code ?? '0000');
  const wrong = async () => String((Number(await code()) + 1) % 10_000).padStart(4, '0');

  switch (what.do) {
    case 'order':
      return order(lane);
    case 'next': {
      const ago = what.late;
      if (state === 'searching') return acceptWhatRings(lane);
      if (state === 'accepted') return byCaptain('arrive', { ago });
      if (state === 'arrived') return byCaptain('start', { ago, code: await code() });
      if (state === 'in_progress') return byCaptain('finish', { ago, place: THERE, received: 120_00 });
      return order(lane);
    }
    case 'cancel':
      return send(lane, (key) =>
        ask(nawaina, 'POST', `rides/${lane.ride || randomUUID()}/cancel`, { token, key, body: {} }),
      );
    case 'accept':
      return acceptBy(lane, what.captain);
    case 'refuse': {
      const who = captains[what.captain] as Captain;
      const [offer] = await nawaina.query<{ id: string }>(
        'select id from ride_offers where captain_id = $1 order by id desc limit 1',
        [who.id],
      );
      return send(lane, (key) =>
        ask(nawaina, 'POST', `captain/offers/${offer?.id ?? randomUUID()}/refuse`, {
          ...{ token: who.token, key, body: {} },
        }),
      );
    }
    case 'arrive':
    case 'start':
    case 'no-show':
    case 'finish': {
      const target = what.do === 'finish' ? THERE : HERE;
      return byCaptain(
        what.do,
        {
          ago: what.late,
          place: what.isFar ? north(target, 400) : target,
          ...(what.do === 'start' && { code: what.isRight ? await code() : await wrong() }),
          ...(what.do === 'finish' && { received: 150_00 }),
        },
        what.isStranger ? captains.find((one) => one !== captain) : undefined,
      );
    }
    case 'withdraw':
      return byCaptain('withdraw');
    case 'stop':
      return byCaptain('stop', {
        ...{ ago: what.late, reason: what.reason, shownPrice: what.shownPrice, place: around(0) },
      });
    case 'destination': {
      const path = `rides/${lane.ride || randomUUID()}`;
      const offered = await ask(nawaina, 'POST', `${path}/destination`, { token, body: { to: FURTHER } });
      if (offered.status !== 201) return offered;
      const quoteId = String(offered.body.id);
      // Only what the customer says yes to may ever become the price.
      if (what.agrees) lane.agreed.set(quoteId, Number(offered.body.price));
      const body = { question: 'new_destination', quoteId, answer: what.agrees ? 'yes' : 'no' };
      return send(lane, (key) => ask(nawaina, 'POST', `${path}/answers`, { token, key, body }));
    }
    case 'answer':
      return send(lane, (key) =>
        ask(nawaina, 'POST', `rides/${lane.ride || randomUUID()}/answers`, {
          ...{ token, key, body: { question: what.question, answer: what.answer } },
        }),
      );
    case 'repeat':
      return lane.last?.();
  }
}

async function check({ customer, rides, agreed }: Lane): Promise<void> {
  const { nawaina } = world;
  for (const id of rides) {
    // In one question: the server may end a search at any moment, also between two of them.
    const [ride] = await nawaina.query<{
      state: string;
      received: string | null;
      moves: { from: string | null; to: string }[];
      prices: { price: number; quote: string | null; why: string; waiting: number }[];
      rule: number;
    }>(
      `select state, received,
        (select json_agg(json_build_object('from', from_state, 'to', to_state) order by id)
          from ride_events where ride_id = r.id and to_state is not null) as moves,
        (select json_agg(json_build_object('price', price, 'quote', quote_id, 'why', why, 'waiting', waiting)
          order by id) from ride_prices where ride_id = r.id) as prices,
        (select least(15, greatest(0, max(seconds) / 60 - 5)) * 500 / 1000 * 1000
          from ride_prices where ride_id = r.id) as rule
      from rides r where id = $1`,
      [id],
    );
    if (!ride) throw new Error('A ride is gone');
    seenStates.add(ride.state);
    // Every transition is one of the spec and has its line, from the first to the present one.
    const { moves, prices } = ride;
    expect(moves[0]).toMatchObject({ from: null, to: 'searching' });
    for (const [index, { from, to }] of moves.slice(1).entries()) {
      expect(from).toBe(moves[index]?.to);
      expect(TABLE[from ?? ''] ?? [], `${from} to ${to}`).toContain(to);
      seenMoves.add(`${from} ${to}`);
    }
    expect(moves.at(-1)?.to).toBe(ride.state);

    // INV-2: each price is one that the customer agreed to, or lower than the one before it. The waiting alone comes
    // without a quote, once and by what the rule says: 5 SYP for each of 15 minutes after the first five.
    expect(prices[0]?.quote).toBeTruthy();
    for (const [index, { price, quote, why, waiting }] of prices.entries()) {
      const before = prices[index - 1];
      if (quote) expect(agreed.get(quote)).toBe(price - waiting);
      else if (why === 'waiting')
        expect([price, waiting]).toEqual([(before?.price ?? 0) + ride.rule, ride.rule]);
      else expect(price).toBeLessThanOrEqual(before?.price ?? 0);
      if (why !== 'waiting' && price > 0) expect(waiting).toBe(before?.waiting ?? 0);
    }
    expect(prices.filter(({ why }) => why === 'waiting').length).toBeLessThanOrEqual(1);
    const shown = good(await rideOf(nawaina, customer, id));
    expect(shown.price).toBe(prices.at(-1)?.price);
    expect(ride.received !== null).toBe(ride.state === 'completed');
    expect(shown.receipt).toEqual(
      ride.state === 'completed'
        ? expect.objectContaining({ price: shown.price, received: Number(ride.received) })
        : null,
    );
  }
  const twice = await nawaina.query(`
    select from rides where state in ('searching', 'accepted', 'arrived', 'in_progress')
      group by customer_id having count(*) > 1
    union all select from rides where state in ('accepted', 'arrived', 'in_progress')
      group by captain_id having count(*) > 1
    union all select from ride_offers where answer is null group by captain_id having count(*) > 1`);
  expect(twice).toEqual([]);
}

test(`AC-19 ${SEQUENCES} random sequences: only transitions of the spec, one active ride, no price without a yes`, async () => {
  const { nawaina } = world;
  await Promise.all(
    customers.map((customer) =>
      fc.assert(
        fc.asyncProperty(fc.array(step, { minLength: 4, maxLength: 12 }), async (steps) => {
          const lane: Lane = { customer, ride: '', rides: new Set(), agreed: new Map() };
          for (const one of steps) {
            if ('pass' in one) {
              if (lane.ride) await letTimePass(nawaina, lane.ride, one.pass);
              continue;
            }
            const answers = await Promise.all(one.at.map((what) => perform(lane, what)));
            for (const answer of answers) {
              expect(answer?.status ?? 200, JSON.stringify(answer?.body)).toBeLessThan(500);
            }
          }
          await check(lane);
          // The next sequence begins without a ride. A ride under way is finished, which is always possible.
          const { state, captain } = await present(lane);
          if (state === 'in_progress' && captain) {
            good(await act(nawaina, captain, lane.ride, 'stop', { reason: 'car_broken' }));
          } else if (['searching', 'accepted', 'arrived'].includes(state)) {
            const body = { shownPenalty: 1_000_00 };
            const { token } = customer;
            await ask(nawaina, 'POST', `rides/${lane.ride}/cancel`, { token, body });
            // The search may have ended by itself in between.
            expect(['cancelled', 'no_car']).toContain((await present(lane)).state);
          }
          // Whatever is owed is settled outside, so that no number of them stops the next sequence.
          await nawaina.query(`begin; set local session_replication_role = replica;
            update ride_penalties set state = 'lapsed', closed_at = clock_timestamp(), collected_by = null
            where customer_id = '${customer.id}' and state = 'open'; commit;`);
        }),
        { numRuns: SEQUENCES / customers.length, endOnFailure: true },
      ),
    ),
  );
  // They went everywhere, so that the sentence above says something.
  const all = Object.entries(TABLE).flatMap(([from, to]) => to.map((one) => `${from} ${one}`));
  expect([...seenMoves].sort()).toEqual(all.sort());
  for (const state of ['completed', 'cancelled', 'no_show', 'no_car']) expect(seenStates).toContain(state);
}, 900_000);
