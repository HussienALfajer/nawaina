// S-023, AC-1 to AC-3 and AC-15: what the server tells whoever opens the link of a shared ride. Sentences 1 and 2 of
// what the owner approved.
import { randomBytes } from 'node:crypto';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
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
  sendPosition,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import { familySees, share, stopSharing, tokenOf } from '@nawaina/test-environment/safety';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  [customer, captain] = await Promise.all([
    newCustomer(world.nawaina, 'خالد'),
    newCaptain(world.nawaina, { name: 'أحمد العلي' }),
  ]);
});
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const linkOf = async (rideId: string) => String(good(await share(world.nawaina, customer, rideId)).url);
/** What differs between two answers to nothing but the moment and the request. */
const bare = ({ status, body: { requestId: _, ...body } }: { status: number; body: Json }) => ({
  status,
  body,
});
const guessed = () => `/r/${randomBytes(16).toString('base64url')}`;

test('AC-1 the family sees first names, car, plate, place and arrival, and nothing else about anybody', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  const { code } = good(await rideOf(nawaina, customer, id));
  const url = await linkOf(id);
  expect(tokenOf(url).length).toBeGreaterThanOrEqual(22);
  const seen = good(await familySees(nawaina, url));
  expect(seen).toMatchObject({
    state: 'coming',
    firstName: 'خالد',
    captain: { firstName: 'أحمد', vehicleType: 'taxi', plate: captain.plate, position: HERE },
  });
  const about = seen.captain as Json;
  expect(about.model).toBeTruthy();
  expect(about.colour).toBeTruthy();
  expect(about.positionAt).toBeTruthy();
  expect(about.minutes).toBeTypeOf('number');
  const all = JSON.stringify(seen);
  for (const secret of [customer.number, captain.number, String(code), 'الحسن', 'العلي', id, customer.id]) {
    expect(all, secret).not.toContain(secret);
  }
  // Without the plus, and without the country.
  for (const { number } of [customer, captain]) expect(all).not.toContain(number.slice(4));
  expect(all).not.toMatch(new RegExp(`\\b${price}\\b`));
  expect(all).not.toMatch(/price|number|code|phone|lastName/i);
});

test('AC-1 the same link opens the ride under way, and no line of the log holds it', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const url = await linkOf(id);
  expect(await linkOf(id)).toBe(url);
  good(await sendPosition(nawaina, captain, around(0)));
  const seen = good(await familySees(nawaina, url));
  expect(seen).toMatchObject({ state: 'riding', captain: { position: around(0) } });
  // Also not when something goes wrong with it.
  await familySees(nawaina, `${url}%zz`);
  expect(nawaina.serverOutput()).not.toContain(tokenOf(url));
  // The database alone opens nothing.
  const [row] = await nawaina.query<{ all: string }>('select row_to_json(l)::text as all from share_links l');
  expect(row?.all).not.toContain(tokenOf(url));
});

test('AC-1 only the customer of the ride shares it, and only while a captain drives', async () => {
  const { nawaina } = world;
  const other = await newCustomer(nawaina, 'سعاد');
  await works(nawaina, captain, HERE);
  const { id } = await orderNow(nawaina, customer);
  expect((await share(nawaina, customer, id)).status).toBe(409);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  expect((await share(nawaina, other, id)).status).toBe(404);
  expect((await share(nawaina, captain, id)).status).toBe(404);
  expect((await share(nawaina, customer, id)).status).toBe(200);
});

test('AC-2 after the arrival the next answer has no map, captain or plate, and two hours later nothing', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const url = await linkOf(id);
  good(await sendPosition(nawaina, captain, THERE));
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  const seen = good(await familySees(nawaina, url));
  expect(seen).toMatchObject({ state: 'arrived', firstName: 'خالد' });
  expect(seen.endedAt).toBeTruthy();
  expect(new Date(String(seen.linkEndsAt)).getTime() - new Date(String(seen.endedAt)).getTime()).toBe(
    2 * 3_600_000,
  );
  const all = JSON.stringify(seen);
  expect(all).not.toContain(captain.plate);
  expect(all).not.toContain('أحمد');
  expect(all).not.toMatch(/longitude|latitude|position|line/);

  await letTimePass(nawaina, id, 2 * 3_600 - 30);
  expect((await familySees(nawaina, url)).status).toBe(200);
  await letTimePass(nawaina, id, 31);
  const over = bare(await familySees(nawaina, url));
  expect(over).toMatchObject({ status: 404, body: { code: 'share_over' } });
  expect(over).toEqual(bare(await familySees(nawaina, guessed())));
});

test('AC-2 after «أوقف المشاركة» the link answers like one that never existed, and a new one is another', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await linkOf(id);
  expect(good(await rideOf(nawaina, customer, id)).shareUrl).toBe(url);
  good(await stopSharing(nawaina, customer, id));
  expect(good(await rideOf(nawaina, customer, id)).shareUrl ?? null).toBeNull();
  const never = bare(await familySees(nawaina, guessed()));
  expect(bare(await familySees(nawaina, url))).toEqual(never);
  for (const strange of ['/r/1', '/r/%00', `/r/${'a'.repeat(500)}`]) {
    expect(bare(await familySees(nawaina, strange))).toEqual(never);
  }
  const next = await linkOf(id);
  expect(next).not.toBe(url);
  expect((await familySees(nawaina, next)).status).toBe(200);
  expect(bare(await familySees(nawaina, url))).toEqual(never);
});

test('AC-2 the answer of the link may not be kept by anybody on the way', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await linkOf(id);
  const { headers } = await fetch(`${nawaina.apiUrl}/v1/shared-rides/${tokenOf(url)}`);
  expect(headers.get('cache-control')).toContain('no-store');
  expect(headers.get('x-robots-tag')).toContain('noindex');
  expect(headers.get('referrer-policy')).toBe('no-referrer');
});

test('AC-3 a ride that ends on the way says so and when, and never that somebody arrived', async () => {
  const { nawaina } = world;
  for (const reason of ['customer_wants_out', 'car_broken'] as const) {
    await clearStreets(nawaina);
    const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
    const url = await linkOf(id);
    good(await sendPosition(nawaina, captain, around(0)));
    good(await act(nawaina, captain, id, 'stop', { place: around(0), reason }));
    const ride = good(await rideOf(nawaina, customer, id));
    if (ride.endedBy === null) {
      good(await act(nawaina, captain, id, 'finish', { place: around(0), received: ride.price }));
    }
    const seen = good(await familySees(nawaina, url));
    expect(seen.state, reason).toBe('broke');
    expect(seen.endedAt).toBeTruthy();
    expect(JSON.stringify(seen)).not.toContain(captain.plate);
  }
});

test('AC-3 a ride that is cancelled before the start did not take place', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await linkOf(id);
  good(await cancel(nawaina, customer, id));
  const seen = good(await familySees(nawaina, url));
  expect(seen.state).toBe('cancelled');
  expect(JSON.stringify(seen)).not.toContain(captain.plate);
});

test('AC-3 when the captain withdraws the page looks for another car and shows it under the same link', async () => {
  const { nawaina } = world;
  const second = await newCaptain(nawaina, { name: 'سامر النجار' });
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const url = await linkOf(id);
  good(await act(nawaina, captain, id, 'withdraw'));
  const seen = good(await familySees(nawaina, url));
  expect(seen.state).toBe('searching');
  expect(JSON.stringify(seen)).not.toContain(captain.plate);
  await works(nawaina, second, around(0));
  good(await accept(nawaina, second, (await ring(nawaina, second)).id));
  expect(good(await familySees(nawaina, url))).toMatchObject({
    state: 'coming',
    captain: { firstName: 'سامر', plate: second.plate },
  });
  expect(good(await rideOf(nawaina, customer, id)).shareUrl).toBe(url);
});

test('AC-15 the family and the customer read the same time of the last place', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const url = await linkOf(id);
  await letTimePass(nawaina, id, 90);
  const [ride, seen] = [good(await rideOf(nawaina, customer, id)), good(await familySees(nawaina, url))];
  const at = (seen.captain as Json).positionAt;
  expect(at).toBe((ride.captain as Json).positionAt);
  expect(new Date(String(seen.now)).getTime() - new Date(String(at)).getTime()).toBeGreaterThan(60_000);
});

test('a link needs no sign-in, and a request with one gets the same', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  const token = tokenOf(await linkOf(id));
  const answer = await ask(nawaina, 'GET', `shared-rides/${token}`, { token: captain.token });
  expect(answer.status).toBe(200);
});
