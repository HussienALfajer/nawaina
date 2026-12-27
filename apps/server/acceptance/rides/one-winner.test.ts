// S-012, AC-4: one ride, one captain. Sentence 14 of what the owner approved.
import {
  accept,
  act,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  good,
  HERE,
  newCaptain,
  newCustomer,
  offerOf,
  order,
  quoteFor,
  rideOf,
  ring,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from './world.ts';

const TIMES = 200;
let world: Rides;
let customers: Customer[];
let captains: Captain[];
beforeAll(async () => {
  world = await startRides();
  // Two servers on one database, as in production.
  await world.nawaina.startSecondServer();
  customers = await Promise.all(['خالد', 'هدى'].map((name) => newCustomer(world.nawaina, name)));
  captains = await Promise.all([1, 2, 3].map(() => newCaptain(world.nawaina)));
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const allAtWork = () => Promise.all(captains.map((captain) => works(world.nawaina, captain, HERE)));

test('AC-4 of three who accept at the same moment exactly one gets the ride, 200 times', async () => {
  const { nawaina } = world;
  const khaled = customers[0] as Customer;
  const winners = new Set<string>();
  for (let time = 0; time < TIMES; time += 1) {
    if (time % 10 === 0) await allAtWork();
    const ride = good(await order(nawaina, khaled, good(await quoteFor(nawaina, khaled)).id));
    const offers = await Promise.all(captains.map((captain) => ring(nawaina, captain)));
    const answers = await Promise.all(
      captains.map((captain, index) => accept(nawaina, captain, offers[index]?.id)),
    );
    const winner = answers.findIndex(({ status }) => status === 200);
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
    for (const [index, answer] of answers.entries()) {
      if (index !== winner) {
        expect(answer).toMatchObject({ status: 409, body: { code: 'offer_gone', reason: 'taken' } });
      }
    }
    const taken = captains[winner] as Captain;
    winners.add(taken.id);
    expect(good(await rideOf(nawaina, khaled, ride.id))).toMatchObject({
      state: 'accepted',
      captain: { plate: taken.plate },
    });
    good(await cancel(nawaina, khaled, ride.id));
  }
  // Otherwise they did not really get in each other's way.
  expect(winners.size).toBeGreaterThan(1);
}, 300_000);

test('AC-4 with two orders at once no captain is asked for both, and none has two rides', async () => {
  const { nawaina } = world;
  for (let time = 0; time < 50; time += 1) {
    if (time % 10 === 0) await allAtWork();
    const quotes = await Promise.all(
      customers.map(async (customer) => good(await quoteFor(nawaina, customer)).id),
    );
    const rides = await Promise.all(
      customers.map(async (customer, index) => good(await order(nawaina, customer, quotes[index]))),
    );
    const offers = await until('an offer for everybody', async () => {
      const all = await Promise.all(captains.map((captain) => offerOf(nawaina, captain)));
      return all.every(Boolean) && all;
    });
    // Twice each, as an impatient thumb does.
    await Promise.all(
      captains.flatMap((captain, index) => [1, 2].map(() => accept(nawaina, captain, offers[index]?.id))),
    );
    const active = await nawaina.query<{ captain: string; count: number }>(`
      select captain_id as captain, count(*)::int as count from rides
      where state in ('accepted', 'arrived', 'in_progress') group by captain_id`);
    expect(active.length).toBeGreaterThan(0);
    for (const { count } of active) expect(count).toBe(1);
    for (const [index, customer] of customers.entries()) {
      good(await cancel(nawaina, customer, rides[index]?.id));
    }
  }
}, 300_000);

test('AC-4 AC-8 whichever the server takes first counts when the customer cancels while a captain accepts', async () => {
  const { nawaina } = world;
  const khaled = customers[0] as Customer;
  const captain = captains[0] as Captain;
  const seen = new Set<string>();
  for (let time = 0; time < 30; time += 1) {
    await works(nawaina, captain, HERE);
    const ride = good(await order(nawaina, khaled, good(await quoteFor(nawaina, khaled)).id));
    const offer = await ring(nawaina, captain);
    const [cancelled, accepted] = await Promise.all([
      cancel(nawaina, khaled, ride.id),
      accept(nawaina, captain, offer.id),
    ]);
    // The cancelling works in both orders.
    expect(cancelled).toMatchObject({ status: 200, body: { state: 'cancelled' } });
    if (accepted.status === 200) {
      // The captain is told.
      expect(good(await workOf(nawaina, captain)).ride).toMatchObject({ id: ride.id, state: 'cancelled' });
      expect((await act(nawaina, captain, ride.id, 'arrive')).body.code).toBe('transition_refused');
    } else expect(accepted.body).toMatchObject({ code: 'offer_gone', reason: 'cancelled' });
    seen.add(String(accepted.status));
  }
  expect(seen.size).toBeGreaterThan(0);
});
