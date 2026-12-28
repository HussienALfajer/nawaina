// S-014: what the app of a captain needs beyond S-012: the way to draw, the car, and little data on the way.
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  clearStreets,
  good,
  HERE,
  type Json,
  listen,
  newCaptain,
  newCustomer,
  orderNow,
  rideIn,
  ring,
  sendPosition,
  THERE,
  until,
  workOf,
  works,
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

type Spot = { longitude: number; latitude: number };
const near = (one: Spot | undefined, other: Spot) =>
  Boolean(one) &&
  Math.abs((one?.longitude ?? 0) - other.longitude) < 0.002 &&
  Math.abs((one?.latitude ?? 0) - other.latitude) < 0.002;

test('AC-2 an offer has the way of the ride, for its map', async () => {
  const { nawaina } = world;
  await works(nawaina, captain, around(0));
  await orderNow(nawaina, customer);
  const line = (await ring(nawaina, captain)).line as Spot[];
  expect(line.length).toBeGreaterThan(2);
  expect(near(line[0], HERE)).toBe(true);
  expect(near(line.at(-1), THERE)).toBe(true);
});

test('AC-4 the way to the customer comes with the ride, and ends with the arrival', async () => {
  const { nawaina } = world;
  await works(nawaina, captain, around(5));
  await orderNow(nawaina, customer);
  const ride = good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  const toPickup = await until('the way to the customer', async () => {
    good(await sendPosition(nawaina, captain, around(5)));
    const now = (good(await workOf(nawaina, captain)).ride as Json).toPickup as {
      minutes: number;
      line: Spot[];
    };
    return now.line.length > 1 && now;
  });
  expect(near(toPickup.line[0], around(5))).toBe(true);
  expect(near(toPickup.line.at(-1), HERE)).toBe(true);
  const { seconds } = await world.way(around(5), HERE);
  expect(Math.abs(toPickup.minutes - seconds / 60)).toBeLessThanOrEqual(1);
  good(await act(nawaina, captain, ride.id, 'arrive'));
  expect((good(await workOf(nawaina, captain)).ride as Json).toPickup).toBeNull();
});

test('AC-4 the open connection sends the way and its prices once, and a question gets all of it', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const live = await listen(nawaina, captain);
  try {
    const rides = () => live.messages.map(({ data }) => data.ride as Json).filter((ride) => ride?.id === id);
    await until('the ride', async () => rides().length > 0);
    for (const part of ['line', 'turns', 'priceAlong']) expect(rides()[0]).toHaveProperty(part);
    // Something else about the same ride.
    good(await act(nawaina, captain, id, 'stop', { reason: 'customer_wants_out', place: around(0) }));
    const later = await until('the stop', async () => rides().find((ride) => ride.stop));
    for (const part of ['line', 'turns', 'priceAlong']) expect(later).not.toHaveProperty(part);
    const whole = good(await workOf(nawaina, captain)).ride as Json;
    for (const part of ['line', 'turns', 'priceAlong']) expect(whole).toHaveProperty(part);
  } finally {
    await live.close();
  }
});

test('AC-12 the captain sees the own car, and who sat in it', async () => {
  const { nawaina } = world;
  const about = good(await ask(nawaina, 'GET', 'captain/about', { token: captain.token }));
  expect(about.car).toEqual({
    vehicleType: 'taxi',
    model: expect.any(String),
    colour: expect.any(String),
    plate: captain.plate,
  });
  // How near a car has to be before the phone offers «وصلت».
  expect(about.nearMetres).toBe(150);
  expect((await ask(nawaina, 'GET', 'captain/about', { token: customer.token })).status).toBe(404);
  expect((await ask(nawaina, 'GET', 'captain/about', {})).status).toBe(401);

  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  const { rides } = good(await ask(nawaina, 'GET', 'captain/rides', { token: captain.token }));
  expect((rides as Json[])[0]).toMatchObject({ id, customer: 'خالد', received: price });
  // To a customer the same list says nothing about customers.
  const theirs = good(await ask(nawaina, 'GET', 'rides', { token: customer.token })).rides as Json[];
  expect(theirs[0]?.customer ?? null).toBeNull();
});
