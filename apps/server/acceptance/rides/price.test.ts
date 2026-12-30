// S-012, AC-13 to AC-15: what a ride costs in the end. Sentence 20 of what the owner approved.
import { randomUUID } from 'node:crypto';
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  answerOf,
  at,
  type Captain,
  type Customer,
  clearStreets,
  FURTHER,
  good,
  HERE,
  letTimePass,
  marksOf,
  newCaptain,
  newCustomer,
  rideIn,
  rideOf,
  sendPosition,
  THERE,
  workOf,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from './world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  [customer, captain] = await Promise.all([newCustomer(world.nawaina), newCaptain(world.nawaina)]);
});
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

/** 2.7 km away, and a place on the way there. */
const FAR = at(37.019455, 36.590178);
const MIDWAY = at(37.02429, 36.585991);
const MINIMUM = 100_00;

const theRide = async (id: string) => good(await rideOf(world.nawaina, customer, id));
const newDestination = (id: string, to = FURTHER) =>
  ask(world.nawaina, 'POST', `rides/${id}/destination`, { token: customer.token, body: { to } });
const agree = (id: string, quoteId: unknown, answer: 'yes' | 'no' = 'yes') =>
  answerOf(world.nawaina, customer, id, { question: 'new_destination', answer, quoteId });

for (const state of ['accepted', 'arrived', 'in_progress'] as const) {
  test(`AC-13 a new destination in ${state}: the price changes only after the customer agreed`, async () => {
    const { nawaina } = world;
    const { id, price } = await rideIn(nawaina, state, { customer, captain }, { to: FAR });
    const place = state === 'in_progress' ? MIDWAY : HERE;
    good(await sendPosition(nawaina, captain, place));
    const offered = good(await newDestination(id, THERE));
    // One opening amount over the driven part and the rest of the way.
    const [driven, rest] = [await world.way(HERE, place), await world.way(place, THERE)];
    const both = { metres: driven.metres + rest.metres, seconds: driven.seconds + rest.seconds };
    const wanted = world.cost(state === 'in_progress' ? both : await world.way(HERE, THERE));
    expect(offered.price).toBe(wanted);
    expect(wanted).not.toBe(price);
    expect(await theRide(id)).toMatchObject({ price, to: FAR, state });

    // Said no: everything stays, and the quote is of no use any more.
    good(await agree(id, offered.id, 'no'));
    expect(await agree(id, offered.id)).toMatchObject({ status: 409, body: { code: 'quote_expired' } });
    expect(await theRide(id)).toMatchObject({ price, to: FAR });

    const again = good(await newDestination(id, THERE));
    good(await agree(id, again.id));
    expect(await theRide(id)).toMatchObject({ price: wanted, to: THERE, state });
    // The captain is told.
    expect(good(await workOf(nawaina, captain)).ride).toMatchObject({ price: wanted, to: THERE });
  });
}

test('AC-13 a quote of another ride or of another customer changes nothing, and one that ran out neither', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  // An ordinary quote is not one for this ride.
  const ordinary = good(
    await ask(nawaina, 'POST', 'quotes', {
      token: customer.token,
      body: { from: HERE, to: FURTHER, vehicleType: 'taxi' },
    }),
  );
  expect((await agree(id, ordinary.id)).status).toBeGreaterThanOrEqual(400);
  expect((await agree(id, randomUUID())).status).toBe(404);
  const offered = good(await newDestination(id, FAR));
  await nawaina.query(`begin; set local session_replication_role = replica;
    update ride_quotes set ends_at = clock_timestamp() where id = '${offered.id}'; commit;`);
  expect(await agree(id, offered.id)).toMatchObject({ status: 409, body: { code: 'quote_expired' } });
  // Nor can a quote for this ride become a second ride.
  const second = await ask(nawaina, 'POST', 'rides', {
    token: customer.token,
    body: { quoteId: offered.id },
  });
  expect(second.status).toBeGreaterThanOrEqual(400);
  expect(await theRide(id)).toMatchObject({ price, to: THERE });
});

test('AC-13 nobody hears of a new destination while the phone of the captain is silent', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await letTimePass(nawaina, id, 31);
  expect(await newDestination(id)).toMatchObject({ status: 409, body: { code: 'captain_unreachable' } });
  good(await sendPosition(nawaina, captain, HERE));
  expect((await newDestination(id)).status).toBe(201);
  expect(await newDestination(id, at(36.91, 36.495))).toMatchObject({
    status: 409,
    body: { code: 'outside_service_area' },
  });
  expect(await theRide(id)).toMatchObject({ price, to: THERE });
});

test('AC-13 a detour of 3 km costs the customer nothing', async () => {
  const { nawaina } = world;
  const prices: unknown[] = [];
  for (const drives of [[MIDWAY], [THERE, FURTHER, THERE, HERE, MIDWAY]]) {
    await clearStreets(nawaina);
    const { id } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
    let metres = 0;
    let before = HERE;
    for (const place of drives) {
      metres += (await world.way(before, place)).metres;
      before = place;
      good(await sendPosition(nawaina, captain, place));
    }
    if (drives.length > 1) expect(metres).toBeGreaterThan((await world.way(HERE, MIDWAY)).metres + 3_000);
    prices.push(good(await newDestination(id)).price);
    const stopped = good(
      await act(nawaina, captain, id, 'stop', { place: MIDWAY, reason: 'customer_wants_out' }),
    );
    prices.push(stopped.price);
  }
  expect(prices.slice(2)).toEqual(prices.slice(0, 2));
});

test('AC-14 the customer gets out midway: the driven part, at least the minimum, never above the locked price', async () => {
  const { nawaina } = world;
  for (const { to, place, expected } of [
    { to: FAR, place: MIDWAY, expected: world.cost(await world.way(HERE, MIDWAY)) },
    { to: FAR, place: HERE, expected: MINIMUM },
    // Driven further than the destination.
    { to: THERE, place: FAR, expected: world.cost(await world.way(HERE, THERE)) },
  ]) {
    await clearStreets(nawaina);
    const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to });
    const stopped = await act(nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out' });
    expect(stopped).toMatchObject({ status: 200, body: { price: expected } });
    expect(expected).toBeLessThanOrEqual(price);
    // The customer sees the reason and the price, and may say that it is not right.
    expect(await theRide(id)).toMatchObject({
      price: expected,
      stop: { reason: 'customer_wants_out', isDisputed: false },
    });
    good(await answerOf(nawaina, customer, id, { question: 'stop_reason', answer: 'no' }));
    expect(await theRide(id)).toMatchObject({ stop: { isDisputed: true } });
    expect(await marksOf(nawaina, id)).toContain('reason_disputed');
    // It holds nothing up, and the amount is taken where the car stands.
    good(await act(nawaina, captain, id, 'finish', { place, received: expected }));
    expect(await theRide(id)).toMatchObject({
      state: 'completed',
      receipt: { price: expected, received: expected },
      stop: { reason: 'customer_wants_out', isDisputed: true },
    });
  }
});

test('AC-14 the car cannot go on: nothing to pay', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  good(await act(nawaina, captain, id, 'stop', { place: MIDWAY, reason: 'car_broken' }));
  expect(await theRide(id)).toMatchObject({
    ...{ state: 'cancelled', endedBy: 'captain', price: 0, receipt: null },
    stop: { reason: 'car_broken' },
  });
  // «هذا غير صحيح» also when it is over.
  good(await answerOf(nawaina, customer, id, { question: 'stop_reason', answer: 'no' }));
  expect(await theRide(id)).toMatchObject({ state: 'cancelled', stop: { isDisputed: true } });
});

test('AC-14 a stop without internet costs what the phone showed, from the table that came with the ride', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  const ride = good(await workOf(nawaina, captain)).ride as {
    priceAlong: { longitude: number; latitude: number; price: number }[];
  };
  const prices = ride.priceAlong.map((point) => point.price);
  expect(prices[0]).toBe(MINIMUM);
  expect(prices.at(-1)).toBe(price);
  expect(prices).toEqual([...prices].sort((one, other) => one - other));
  const shown = prices.find((one) => one > MINIMUM && one < price) ?? 0;
  expect(shown).toBeGreaterThan(MINIMUM);

  await letTimePass(nawaina, id, 600);
  const answer = await act(nawaina, captain, id, 'stop', {
    ...{ place: MIDWAY, reason: 'customer_wants_out', shownPrice: shown, ago: 300 },
  });
  expect(answer).toMatchObject({ status: 200, body: { price: shown } });
  good(await act(nawaina, captain, id, 'finish', { place: MIDWAY, received: shown, ago: 280 }));
  expect(await theRide(id)).toMatchObject({ state: 'completed', receipt: { price: shown, received: shown } });

  // INV-2: whatever a phone claims to have shown, never more than the locked price.
  await clearStreets(nawaina);
  const other = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  await letTimePass(nawaina, other.id, 600);
  good(
    await act(nawaina, captain, other.id, 'stop', {
      ...{ place: MIDWAY, reason: 'customer_wants_out', shownPrice: other.price * 3, ago: 300 },
    }),
  );
  expect(Number((await theRide(other.id)).price)).toBeLessThanOrEqual(other.price);

  // Nor less than the least of the table.
  await clearStreets(nawaina);
  const third = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  await letTimePass(nawaina, third.id, 600);
  const claimed = { place: MIDWAY, reason: 'customer_wants_out', shownPrice: 0, ago: 300 };
  expect(good(await act(nawaina, captain, third.id, 'stop', claimed)).price).toBe(MINIMUM);
});

test('AC-14 with internet the price is the one of the server, whatever the phone says that it showed', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain }, { to: FAR });
  good(await sendPosition(nawaina, captain, MIDWAY));
  const shownPrice = MINIMUM;
  const answer = good(
    await act(nawaina, captain, id, 'stop', { place: MIDWAY, reason: 'customer_wants_out', shownPrice }),
  );
  expect(answer.price).toBe(world.cost(await world.way(HERE, MIDWAY)));
});

test('AC-15 state, amount and receipt are there together or not at all', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const received = price - 10_00;
  const key = randomUUID();
  const now = new Date().toISOString();
  const body = { place: THERE, accuracy: 8, happenedAt: now, sentAt: now, received };
  const finish = () =>
    ask(nawaina, 'POST', `captain/rides/${id}/finish`, { token: captain.token, body, key });
  // The database fails at the line about the end, after or before everything else was written.
  await nawaina.query(`
    create function fail() returns trigger language plpgsql as $$ begin raise exception 'a test'; end $$;
    create trigger fail before insert on ride_events for each row when (new.to_state = 'completed')
      execute function fail();`);
  try {
    expect((await finish()).status).toBe(500);
    expect(await theRide(id)).toMatchObject({ state: 'in_progress', receipt: null, price });
  } finally {
    await nawaina.query('drop function fail cascade');
  }
  good(await finish());
  // The receipt shows both amounts when they differ.
  const receipt = { price, received };
  expect(await theRide(id)).toMatchObject({ state: 'completed', receipt });
  // Sent again because the answer was lost: the same ride, and nothing twice.
  expect(await finish()).toMatchObject({ status: 200, body: { state: 'completed' } });
  expect(await theRide(id)).toMatchObject({ state: 'completed', receipt });
  const second = await act(nawaina, captain, id, 'finish', { place: THERE, received: price });
  expect(second.body.code).toBe('transition_refused');
  expect(await theRide(id)).toMatchObject({ receipt });
});

test('AC-15 an end without an amount, or with one that is no amount, is refused', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  for (const received of [undefined, -1, 10.5, '100']) {
    const answer = await act(nawaina, captain, id, 'finish', { place: THERE, received });
    expect(answer).toMatchObject({ status: 400, body: { code: 'validation_failed' } });
  }
  expect((await theRide(id)).state).toBe('in_progress');
});
