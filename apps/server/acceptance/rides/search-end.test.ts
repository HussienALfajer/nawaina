// S-012, AC-5: the search ends after 90 seconds, also when the server was away in the middle. Sentence 16
// of what the owner approved. It really waits.
import {
  AROUND,
  accept,
  around,
  type Captain,
  type Customer,
  good,
  newCaptain,
  newCustomer,
  offerOf,
  orderNow,
  rideOf,
  sleep,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { keepSending, type Rides, startRides } from './world.ts';

let world: Rides;
let khaled: Customer;
let captains: Captain[];
beforeAll(async () => {
  world = await startRides();
  khaled = await newCustomer(world.nawaina);
  captains = await Promise.all(AROUND.map(() => newCaptain(world.nawaina)));
}, 120_000);
afterAll(() => world?.close());

test('AC-5 without an acceptance it is no_car after 90 seconds, also when the server was killed after 40', async () => {
  const { nawaina } = world;
  const standing = captains.map((captain, index) => ({ captain, place: around(index) }));
  await Promise.all(standing.map(({ captain, place }) => works(nawaina, captain, place)));
  const stop = keepSending(nawaina, standing);
  try {
    const { id } = await orderNow(nawaina, khaled);
    const begun = Date.now();
    const state = async () => good(await rideOf(nawaina, khaled, id)).state;
    const offers = () =>
      nawaina.query<{ captain: string }>('select captain_id as captain from ride_offers where ride_id = $1', [
        id,
      ]);
    await sleep(begun + 40_000 - Date.now());
    const before = await offers();
    expect(before.length).toBeGreaterThanOrEqual(6);
    await nawaina.stopServer();
    await nawaina.startServer();
    expect(await state()).toBe('searching');
    await sleep(begun + 86_000 - Date.now());
    expect(await state()).toBe('searching');
    await until('the end of the search', async () => (await state()) === 'no_car', 10_000);
    const lasted = Date.now() - begun;
    expect(lasted).toBeGreaterThan(89_000);
    // Two seconds for the network belong to a ring that ended with the search.
    expect(lasted).toBeLessThan(95_000);

    const asked = (await offers()).map(({ captain }) => captain);
    expect(asked).toHaveLength(8);
    expect(new Set(asked).size).toBe(8);
    for (const captain of captains) expect(await offerOf(nawaina, captain)).toBeNull();
    const [last] = await nawaina.query<{ id: string }>(
      'select id from ride_offers where ride_id = $1 limit 1',
      [id],
    );
    expect((await accept(nawaina, captains[0] as Captain, last?.id)).status).toBeGreaterThanOrEqual(400);
    expect(good(await rideOf(nawaina, khaled, id))).toMatchObject({ state: 'no_car', captain: null });
  } finally {
    await stop();
  }
}, 150_000);
