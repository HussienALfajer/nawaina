// S-024, AC-9 to AC-11: both sides rate, and nobody can tell who gave what. Sentence 23 of what the owner approved.
import { randomUUID } from 'node:crypto';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  type Json,
  letTimePass,
  newCaptain,
  newCustomer,
  orderNow,
  rideIn,
  rideOf,
  ring,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { letANightPass, rate, wholeRide } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
});
beforeEach(async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  [customer, captain] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
});
afterAll(() => world?.close());

const DAY = 86_400;
const night = async () => {
  await letANightPass(world.nawaina);
  await restart();
};
const restart = async () => {
  await world.nawaina.stopServer();
  await world.nawaina.startServer({ development: true, codes: 'terminal' });
};
/** What the captain reads of themselves. */
const mine = async ({ token } = captain) =>
  good(await ask(world.nawaina, 'GET', 'captain/rating', { token })) as Json & {
    average: number | null;
    tags: { tag: string; count: number }[];
  };
/** What this customer reads of the captain on a ride that is on. */
const captainSeen = async (rideId: string) =>
  ((good(await rideOf(world.nawaina, customer, rideId)) as Json).captain as Json).rating;
const listed = async (who: 'customer' | 'captain', rideId: string) => {
  const { nawaina } = world;
  const [path, { token }] =
    who === 'customer' ? (['rides', customer] as const) : (['captain/rides', captain] as const);
  const { rides } = good(await ask(nawaina, 'GET', path, { token })) as { rides: (Json & { id: string })[] };
  return rides.find(({ id }) => id === rideId) as Json;
};

test('AC-9 each side rates once, five at once included, and a second one is refused', async () => {
  const { nawaina } = world;
  const id = await wholeRide(nawaina, { customer, captain });
  const key = randomUUID();
  const same = await Promise.all(
    [1, 2, 3, 4, 5].map(() => rate(nawaina, customer, id, 5, ['clean_car', 'on_time'], key)),
  );
  for (const answer of same) expect(good(answer)).toEqual(good(same[0] as (typeof same)[number]));
  for (const stars of [1, 5]) {
    expect(await rate(nawaina, customer, id, stars)).toMatchObject({
      status: 409,
      body: { code: 'rating_closed', reason: 'given' },
    });
  }
  // The other side has one of its own.
  good(await rate(nawaina, captain, id, 4, ['polite']));
  expect((await rate(nawaina, captain, id, 4)).body.code).toBe('rating_closed');
  expect((await listed('customer', id)).myRating).toEqual({ stars: 5, tags: ['clean_car', 'on_time'] });
  expect((await listed('captain', id)).myRating).toEqual({ stars: 4, tags: ['polite'] });
  expect(await nawaina.query('select ride_id from ratings')).toHaveLength(2);
});

test('AC-9 of two different ones at once exactly one counts', async () => {
  const { nawaina } = world;
  const id = await wholeRide(nawaina, { customer, captain });
  const answers = await Promise.all([1, 2, 3, 4, 5].map((stars) => rate(nawaina, customer, id, stars)));
  expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409, 409, 409, 409]);
});

test('AC-9 on day 7 it counts, on day 8 it is refused', async () => {
  const { nawaina } = world;
  const id = await wholeRide(nawaina, { customer, captain });
  const { rateUntil } = await listed('customer', id);
  expect(new Date(String(rateUntil)).getTime() - Date.now()).toBeGreaterThan(6.99 * DAY * 1_000);
  await letTimePass(nawaina, id, 7 * DAY - 3_600);
  good(await rate(nawaina, customer, id, 5));
  await letTimePass(nawaina, id, 3_700);
  expect(await rate(nawaina, captain, id, 5)).toMatchObject({
    status: 409,
    body: { code: 'rating_closed', reason: 'too_late' },
  });
  expect((await listed('captain', id)).rateUntil).toBeNull();
});

test('AC-9 nobody rates the ride of somebody else, one that was not completed, or with other words', async () => {
  const { nawaina } = world;
  const cancelled = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await cancel(nawaina, customer, cancelled.id));
  const running = await rideIn(nawaina, 'in_progress', { customer, captain });
  for (const { id } of [cancelled, running]) {
    for (const phone of [customer, captain]) {
      expect(await rate(nawaina, phone, id, 5)).toMatchObject({
        status: 409,
        body: { code: 'transition_refused' },
      });
    }
  }
  await clearStreets(nawaina);
  const id = await wholeRide(nawaina, { customer, captain });
  const [stranger, another] = [await newCustomer(nawaina), await newCaptain(nawaina)];
  const nothing = await rate(nawaina, stranger, randomUUID(), 5);
  for (const phone of [stranger, another]) {
    const { status, body } = await rate(nawaina, phone, id, 1);
    expect([status, body.code, body.title]).toEqual([404, nothing.body.code, nothing.body.title]);
  }
  for (const [stars, tags] of [
    [0, []],
    [6, []],
    [4.5, []],
    [5, ['سائق رائع']],
    // Those of the other side.
    [2, ['did_not_pay_all']],
    [5, ['clean_car', 'clean_car']],
  ] as [number, string[]][]) {
    expect((await rate(nawaina, customer, id, stars, tags)).status, `${stars} ${tags}`).toBe(400);
  }
  expect(await nawaina.query('select 1 from ratings')).toEqual([]);
});

test('AC-10 four are «جديد», five are an average, and after that only three new ones and a midnight change it', async () => {
  const { nawaina } = world;
  const rideAndRate = async (stars: number, tags: string[] = []) => {
    const id = await wholeRide(nawaina, { customer, captain });
    good(await rate(nawaina, customer, id, stars, tags));
    good(await rate(nawaina, captain, id, stars));
  };
  /** Both places where it is read: the ride of the customer and the offer of the captain. */
  const everywhere = async () => {
    await clearStreetsButKeepRatings(nawaina);
    await works(nawaina, captain, HERE);
    const { id } = await orderNow(nawaina, customer);
    const offer = await ring(nawaina, captain);
    const onOffer = (offer.customer as Json).rating;
    good(await accept(nawaina, captain, offer.id));
    const seen = [await captainSeen(id), onOffer, (await mine()).average];
    good(await cancel(nawaina, customer, id));
    return seen;
  };
  for (const stars of [5, 5, 5, 4]) await rideAndRate(stars, ['calm_driving']);
  await night();
  expect(await everywhere()).toEqual([null, null, null]);
  expect((await mine()).tags).toEqual([]);

  await rideAndRate(4, ['calm_driving', 'clean_car']);
  await night();
  // (5 + 5 + 5 + 4 + 4) / 5
  expect(await everywhere()).toEqual([4.6, 4.6, 4.6]);
  expect((await mine()).tags).toEqual([
    { tag: 'calm_driving', count: 5 },
    { tag: 'clean_car', count: 1 },
  ]);

  await rideAndRate(1, ['late']);
  await rideAndRate(1);
  await night();
  expect(await everywhere()).toEqual([4.6, 4.6, 4.6]);
  await rideAndRate(1);
  // Three new ones, and it is still the same day.
  await restart();
  expect(await everywhere()).toEqual([4.6, 4.6, 4.6]);
  await night();
  // 26 / 8 = 3.25
  expect(await everywhere()).toEqual([3.3, 3.3, 3.3]);
  expect((await mine()).tags).toContainEqual({ tag: 'late', count: 1 });
});

test('AC-10 it covers the last 100', async () => {
  const { nawaina } = world;
  const id = await wholeRide(nawaina, { customer, captain });
  good(await rate(nawaina, customer, id, 1));
  // 100 with five stars after that one, straight into the tables, because 100 rides take minutes.
  await nawaina.query(`set session_replication_role = replica;
    insert into ratings (ride_id, side, customer_id, captain_id, stars, tags, given_at)
    select gen_random_uuid(), 'customer', '${customer.id}', '${captain.id}', 5, '{}', clock_timestamp() + n * interval '1 millisecond'
    from generate_series(1, 100) n`);
  await night();
  expect((await mine()).average).toBe(5);
});

test('AC-11 nothing that the rated one can ask for changes with a rating', async () => {
  const { nawaina } = world;
  const id = await wholeRide(nawaina, { customer, captain });
  const all = async (phone: Customer | Captain, paths: string[]) => {
    const answers = [];
    for (const path of paths) answers.push(good(await ask(nawaina, 'GET', path, { token: phone.token })));
    return JSON.parse(JSON.stringify(answers, (key, value) => (key === 'now' ? undefined : value)));
  };
  const ofCaptain = ['captain/work', 'captain/rides', `captain/rides/${id}`, 'captain/rating'];
  const ofCustomer = ['rides/current', 'rides', `rides/${id}`];
  const before = [await all(captain, ofCaptain), await all(customer, ofCustomer)];
  good(await rate(nawaina, customer, id, 1, ['unkind']));
  expect(await all(captain, ofCaptain)).toEqual(before[0]);
  const after = await all(customer, ofCustomer);
  good(await rate(nawaina, captain, id, 1, ['unkind']));
  expect(await all(customer, ofCustomer)).toEqual(after);
  // Not in what a new average brings either.
  await night();
  expect(JSON.stringify(await all(captain, ofCaptain))).not.toContain('unkind');
});

test('AC-11 a low average gets the same offers in the same order', async () => {
  const { nawaina } = world;
  const better = await newCaptain(nawaina);
  await nawaina.query(`set session_replication_role = replica;
    insert into ratings (ride_id, side, customer_id, captain_id, stars, tags, given_at)
    select gen_random_uuid(), 'customer', '${customer.id}', c::uuid, s, '{}', clock_timestamp()
    from generate_series(1, 10) n, (values ('${captain.id}', 1), ('${better.id}', 5)) as v (c, s)`);
  await night();
  expect([(await mine()).average, (await mine(better)).average]).toEqual([1, 5]);
  await nawaina.query(`insert into setting_changes (name, value, made_by, reason)
    values ('captainsPerRound', '1', gen_random_uuid(), 'a test')`);
  // The nearer one is asked first, whatever people think of them.
  await works(nawaina, captain, HERE);
  await works(nawaina, better, { longitude: 37.054061, latitude: 36.588885 });
  await orderNow(nawaina, customer);
  await ring(nawaina, captain);
  expect(good(await workOf(nawaina, better)).offer).toBeNull();
});

/** Rides are cleared so that each pass begins on an empty street. The averages stay. */
async function clearStreetsButKeepRatings(nawaina: typeof world.nawaina) {
  await nawaina.query(`set session_replication_role = replica;
    update ride_offers set answer = 'missed', answered_at = now() where answer is null;
    update captain_work set at_work_since = null, missed = 0, asked_at = null`);
}
