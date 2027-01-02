// S-029, AC-5 and AC-6: whether a captain is near in Aleppo, what nobody learns by asking, and how long captains have
// on this road. Sentence 18 of what the owner approved.
import {
  AT_GARAGE,
  BEYOND_6_KM,
  BEYOND_6_KM_OF_AZAZ,
  chosen,
  GARAGE,
  isNear,
  priceOf,
  WITHIN_6_KM,
  WITHIN_6_KM_OF_AZAZ,
} from '@nawaina/test-environment/aleppo';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  clearStreets,
  good,
  HERE,
  letTimePass,
  newCustomer,
  offerOf,
  order,
  orderNow,
  rideOf,
  ring,
  setAtWork,
  sleep,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
beforeAll(async () => {
  world = await startAleppo();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const noCaptain = { status: 409, body: { code: 'no_captain_near' } };
const ridesOf = (id: string) =>
  world.nawaina.query('select id from rides where customer_id = $1', [id]).then((rows) => rows.length);

test('AC-5 without a captain within 6 km the answer is no, nothing is sent, and an order from outside is refused', async () => {
  const { nawaina } = world;
  const { customer, captain } = await world.two();
  const quote = await priceOf(nawaina, customer, { from: chosen(world.aleppo.garage), to: HERE });
  expect(quote.price).toBe(900_00);
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: false });
  expect(await order(nawaina, customer, quote.id)).toMatchObject(noCaptain);
  // One in Azaz is not near, one off work neither, and one a few metres too far neither.
  await works(nawaina, captain, HERE);
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: false });
  await works(nawaina, captain, BEYOND_6_KM);
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: false });
  expect(await order(nawaina, customer, quote.id)).toMatchObject(noCaptain);
  expect(await ridesOf(customer.id)).toBe(0);
});

test('AC-5 with one of this type of car the answer is yes, and nothing else about them', async () => {
  const { nawaina } = world;
  const { customer, captain } = await world.two();
  await works(nawaina, captain, WITHIN_6_KM);
  const quote = await priceOf(nawaina, customer, { from: GARAGE, to: HERE });
  // No field for who, where or how far.
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: true });
  expect(JSON.stringify(quote)).not.toContain(captain.id);
  const own = await priceOf(nawaina, customer, { from: GARAGE, to: HERE, vehicleType: 'private' });
  expect(good(await isNear(nawaina, customer, own.id))).toEqual({ isNear: false });
  good(await setAtWork(nawaina, captain, false));
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: false });

  await works(nawaina, captain, WITHIN_6_KM);
  const { id } = good(await order(nawaina, customer, quote.id));
  const offer = await ring(nawaina, captain);
  expect(offer).toMatchObject({ way: 'from_aleppo', price: 900_00 });
  good(await accept(nawaina, captain, offer.id));
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({ state: 'accepted', way: 'from_aleppo' });
  // Somebody on a ride is not free.
  const other = await newCustomer(nawaina);
  const second = await priceOf(nawaina, other, { from: GARAGE, to: HERE });
  expect(good(await isNear(nawaina, other, second.id))).toEqual({ isNear: false });
});

test('AC-5 the seventh question in a minute is refused, also when all come at the same moment', async () => {
  const { nawaina } = world;
  const { customer, captain } = await world.two();
  await works(nawaina, captain, AT_GARAGE);
  const quote = await priceOf(nawaina, customer, { from: GARAGE, to: HERE });
  const answers = await Promise.all(Array.from({ length: 10 }, () => isNear(nawaina, customer, quote.id)));
  expect(answers.filter(({ status }) => status < 300)).toHaveLength(6);
  const refusals = answers.filter(({ status }) => status === 429);
  expect(refusals).toHaveLength(4);
  expect(refusals[0]?.body).toMatchObject({ code: 'too_many_tries', waitsUntil: expect.any(String) });
  // An order looks again, so it counts as a question. Another customer is not held up.
  expect((await order(nawaina, customer, quote.id)).status).toBe(429);
  const other = await newCustomer(nawaina);
  const second = await priceOf(nawaina, other, { from: GARAGE, to: HERE });
  expect(good(await isNear(nawaina, other, second.id))).toEqual({ isNear: true });
  // A minute later.
  await nawaina.query(`update near_questions set asked_at = asked_at - interval '61 seconds'`);
  expect(good(await isNear(nawaina, customer, quote.id))).toEqual({ isNear: true });
});

test('AC-5 over a day there is a limit too, however slowly somebody asks', async () => {
  const { nawaina } = world;
  const { customer, captain } = await world.two();
  await works(nawaina, captain, AT_GARAGE);
  const quote = await priceOf(nawaina, customer, { from: GARAGE, to: HERE });
  good(await isNear(nawaina, customer, quote.id));
  // One every half an hour, the first of them 19 and a half hours ago.
  await nawaina.query(
    `insert into near_questions (customer_id, asked_at)
     select customer_id, asked_at - interval '30 minutes' * step
     from near_questions, generate_series(1, 39) as step where customer_id = (
       select customer_id from ride_quotes where id = $1)`,
    [quote.id],
  );
  const refused = await isNear(nawaina, customer, quote.id);
  expect(refused.status).toBe(429);
  const waits = Date.parse(String(refused.body.waitsUntil)) - Date.now();
  expect(waits / 3_600_000).toBeCloseTo(4.5, 1);
  // Whoever was told with the last question that somebody is near can still order.
  const ride = good(await order(nawaina, customer, quote.id));
  expect(ride).toMatchObject({ id: expect.any(String) });
  await nawaina.query(`update near_questions set asked_at = asked_at - interval '5 hours'`);
  const later = await priceOf(nawaina, customer, { from: GARAGE, to: HERE });
  good(await isNear(nawaina, customer, later.id));
});

test('AC-5 orders that find nobody count too, so nobody asks with them', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const quote = await priceOf(nawaina, customer, { from: GARAGE, to: HERE });
  const tries: number[] = [];
  for (let index = 0; index < 8; index += 1) tries.push((await order(nawaina, customer, quote.id)).status);
  expect(tries).toEqual([409, 409, 409, 409, 409, 409, 429, 429]);
});

test('AC-5 only the customer of a price asks with it, and only on the way back', async () => {
  const { nawaina } = world;
  const [khaled, stranger] = await Promise.all([newCustomer(nawaina), newCustomer(nawaina)]);
  const quote = await priceOf(nawaina, khaled, { from: GARAGE, to: HERE });
  expect((await isNear(nawaina, stranger, quote.id)).status).toBe(404);
  const there = await priceOf(nawaina, khaled, { to: GARAGE });
  expect((await isNear(nawaina, khaled, there.id)).status).toBe(409);
  expect((await ask(nawaina, 'POST', `quotes/${quote.id}/captain-near`, { body: {} })).status).toBe(401);
});

const secondsBetween = (from: unknown, to: unknown) =>
  (Date.parse(String(to)) - Date.parse(String(from))) / 1_000;

test('AC-6 in both directions a captain has 30 seconds and the search 180; inside Azaz nothing changes', async () => {
  const { nawaina } = world;
  for (const [from, to, rings, searches] of [
    [HERE, GARAGE, 30, 180],
    [GARAGE, HERE, 30, 180],
    [HERE, THERE, 15, 90],
  ] as const) {
    await clearStreets(nawaina);
    const two = await world.two();
    await works(nawaina, two.captain, from);
    const ride = await orderNow(nawaina, two.customer, { from, to });
    const offer = await ring(nawaina, two.captain);
    expect(secondsBetween(offer.sentAt, offer.endsAt)).toBeCloseTo(rings, 0);
    expect(secondsBetween(ride.createdAt, ride.searchEndsAt)).toBeCloseTo(searches, 0);
    // A captain who withdraws gives the next search the same time.
    good(await accept(nawaina, two.captain, offer.id));
    good(await act(nawaina, two.captain, ride.id, 'withdraw'));
    const again = good(await rideOf(nawaina, two.customer, ride.id));
    expect(secondsBetween(again.now, again.searchEndsAt)).toBeGreaterThan(searches - 3);
  }
});

test('AC-6 the search ends after 180 seconds and not before', async () => {
  const { nawaina } = world;
  const customer = await newCustomer(nawaina);
  const { id } = await orderNow(nawaina, customer, { to: GARAGE });
  const state = async () => good(await rideOf(nawaina, customer, id)).state;
  await letTimePass(nawaina, id, 174);
  await sleep(2_000);
  expect(await state()).toBe('searching');
  await until('the end of the search', async () => (await state()) === 'no_car', 10_000);
}, 30_000);

test('AC-6 a captain 6.1 km away gets no offer, one a bit nearer gets it, and a ride inside Azaz stays as it was', async () => {
  const { nawaina } = world;
  for (const [pickup, to, near, far] of [
    [HERE, GARAGE, WITHIN_6_KM_OF_AZAZ, BEYOND_6_KM_OF_AZAZ],
    [GARAGE, HERE, WITHIN_6_KM, BEYOND_6_KM],
  ] as const) {
    expect((await world.way(near, pickup)).metres).toBeLessThan(6_000);
    const away = (await world.way(far, pickup)).metres;
    expect(away).toBeGreaterThan(6_000);
    expect(away).toBeLessThan(6_200);
    await clearStreets(nawaina);
    const [two, other] = await Promise.all([world.two(), world.two()]);
    await works(nawaina, two.captain, near);
    await works(nawaina, other.captain, far);
    await orderNow(nawaina, two.customer, { from: pickup, to });
    await ring(nawaina, two.captain);
    await sleep(1_500);
    expect(await offerOf(nawaina, other.captain)).toBeNull();
  }
  // Inside Azaz 3 km is the most, as before.
  await clearStreets(nawaina);
  const two = await world.two();
  await works(nawaina, two.captain, WITHIN_6_KM_OF_AZAZ);
  await orderNow(nawaina, two.customer);
  await sleep(2_000);
  expect(await offerOf(nawaina, two.captain)).toBeNull();
});
