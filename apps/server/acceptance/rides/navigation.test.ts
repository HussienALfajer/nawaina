// S-015: a new way for a captain who drives another street, from the real routing server. What the app does with it
// is in packages/mobile/acceptance/navigation_test.dart.
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  around,
  type Captain,
  type Customer,
  clearStreets,
  eventsOf,
  good,
  HERE,
  type Json,
  newCaptain,
  newCustomer,
  rideIn,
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

type Spot = { longitude: number; latitude: number };
type Way = { metres: number; seconds: number; line: Spot[]; turns: (Json & { at: Spot; type: string })[] };
const metresBetween = (a: Spot, b: Spot) =>
  Math.hypot(
    (a.longitude - b.longitude) * 111_195 * Math.cos((a.latitude * Math.PI) / 180),
    (a.latitude - b.latitude) * 111_195,
  );
/** Degrees from north, clockwise, of the first 25 m. */
function directionOf({ line }: Way): number {
  const [first] = line as [Spot];
  const next = line.find((point) => metresBetween(first, point) > 25) ?? (line.at(-1) as Spot);
  const east = (next.longitude - first.longitude) * Math.cos((first.latitude * Math.PI) / 180);
  return ((Math.atan2(east, next.latitude - first.latitude) * 180) / Math.PI + 360) % 360;
}
const turned = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

const askWay = (id: unknown, place: Spot, { heading = null as number | null, token = captain.token } = {}) =>
  ask(world.nawaina, 'POST', `captain/rides/${id}/way`, { token, body: { place, heading } });
const wayFrom = async (...asked: Parameters<typeof askWay>) => good(await askWay(...asked)) as unknown as Way;

test('AC-3 the way from here to the customer, and in the ride to the destination, with every turn', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const toCustomer = await wayFrom(id, around(1));
  expect(metresBetween(toCustomer.line[0] as Spot, around(1))).toBeLessThan(200);
  expect(metresBetween(toCustomer.line.at(-1) as Spot, HERE)).toBeLessThan(200);
  const best = await world.way(around(1), HERE);
  expect(Math.abs(toCustomer.metres - best.metres)).toBeLessThanOrEqual(2);
  expect(Math.abs(toCustomer.seconds - best.seconds)).toBeLessThanOrEqual(2);
  expect(toCustomer.turns[0]?.type).toBe('depart');
  expect(toCustomer.turns.at(-1)?.type).toBe('arrive');
  expect(toCustomer.turns.length).toBeGreaterThan(2);
  for (const { at } of toCustomer.turns) expect(toCustomer.line).toContainEqual(at);

  good(await act(nawaina, captain, id, 'arrive'));
  const ready = await wayFrom(id, HERE);
  expect(metresBetween(ready.line.at(-1) as Spot, THERE)).toBeLessThan(200);
});

test('AC-3 it is there in under a second, and neither the price nor the ride changes', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const [before, eventsBefore] = [
    good(await workOf(nawaina, captain)).ride as Json,
    await eventsOf(nawaina, id),
  ];
  const started = performance.now();
  // A long way round: the best way from there costs far more than the ride.
  const way = await wayFrom(id, around(4));
  expect(performance.now() - started).toBeLessThan(1_000);
  expect(metresBetween(way.line.at(-1) as Spot, THERE)).toBeLessThan(200);
  expect(way.metres).toBeGreaterThan(before.metres as number);
  const after = good(await workOf(nawaina, captain)).ride as Json;
  for (const part of ['price', 'metres', 'minutes', 'line', 'turns', 'priceAlong', 'state', 'to']) {
    expect(after[part], part).toEqual(before[part]);
  }
  expect(after.price).toBe(price);
  expect(await eventsOf(nawaina, id)).toEqual(eventsBefore);
  const prices = await nawaina.query('select id from ride_prices where ride_id = $1', [id]);
  expect(prices).toHaveLength(1);
});

test('AC-3 the direction of the car counts: the new way does not begin with turning around', async () => {
  const { id } = await rideIn(world.nawaina, 'in_progress', { customer, captain });
  // On a street with both directions, 1.7 km before the destination.
  const middle = { longitude: 37.0345, latitude: 36.58166 };
  const best = directionOf(await wayFrom(id, middle));
  const same = await wayFrom(id, middle, { heading: Math.round(best) % 360 });
  expect(turned(directionOf(same), best)).toBeLessThan(60);
  const other = await wayFrom(id, middle, { heading: Math.round(best + 180) % 360 });
  expect(turned(directionOf(other), best)).toBeGreaterThan(90);
  expect(other.metres).toBeGreaterThan(same.metres);
  // In a yard no street has this direction nearby. A way is there all the same.
  expect((await wayFrom(id, around(1), { heading: 13 })).line.length).toBeGreaterThan(1);
});

test('AC-3 only the captain of the ride gets it, and only while it is on', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const other = await newCaptain(nawaina);
  expect((await askWay(id, HERE, { token: other.token })).status).toBe(404);
  expect((await askWay(id, HERE, { token: customer.token })).status).toBe(404);
  // Whoever was signed out hears at a ride what every stranger hears (AC-18 of the first ride).
  expect((await askWay(id, HERE, { token: 'nobody' })).status).toBe(404);
  expect((await askWay(id, HERE, { token: '' })).status).toBe(401);
  expect((await askWay(id, { longitude: 500, latitude: 3 })).status).toBe(400);
  expect((await askWay(id, HERE, { heading: 400 })).status).toBe(400);
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  const late = await askWay(id, HERE);
  expect(late.status).toBe(409);
  expect(late.body.code).toBe('transition_refused');
});

test('AC-3 a place without a way says so', async () => {
  const { id } = await rideIn(world.nawaina, 'in_progress', { customer, captain });
  const { routing } = world.nawaina;
  if (!routing) throw new Error('This Nawaina has no routing server.');
  await routing.freeze();
  try {
    const answer = await askWay(id, HERE);
    expect(answer.status).toBe(409);
    expect(answer.body.code).toBe('no_route');
  } finally {
    await routing.thaw();
  }
});
