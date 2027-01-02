// S-029, AC-7, AC-8 and AC-9: getting out on the way, another door, and a cancellation that costs what the table says.
// Sentence 19 of what the owner approved.
import {
  AIRPORT,
  ALEPPO,
  AT_GARAGE,
  chosen,
  GARAGE,
  HOUSE_BEFORE,
  HOUSE_FURTHER,
  PENALTY,
  priceOf,
  VILLAGE,
} from '@nawaina/test-environment/aleppo';
import { BORDER } from '@nawaina/test-environment/city';
import {
  cancelShown,
  lookAfter,
  owedBy,
  type PenaltyRide,
  rideFor,
} from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  type Captain,
  type Customer,
  changeSetting,
  clearStreets,
  good,
  HERE,
  letTimePass,
  marksOf,
  newCustomer,
  type Point,
  rideOf,
  sendPosition,
  THERE,
  workOf,
} from '@nawaina/test-environment/rides';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import type { DB } from '../../src/database/schema.generated.ts';
import { priceOfAStop } from '../../src/rides/quotes.ts';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
beforeAll(async () => {
  world = await startAleppo();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

/** A field north of the city, still in the service area. */
const BEHIND: Point = { longitude: 37.045, latitude: 36.622 };
type Both = { customer: Customer; captain: Captain };
/** On the way, at the price of the page. */
async function underway(two: Both, from: Parameters<AleppoWorld['ordered']>[1]['from'], to: Point) {
  const { nawaina } = world;
  const { ride, offer, quote } = await world.ordered(two, { from: from ?? HERE, to });
  const place = from ?? HERE;
  good(await accept(nawaina, two.captain, offer.id));
  good(await act(nawaina, two.captain, ride.id, 'arrive', { place }));
  const { code } = good(await rideOf(nawaina, two.customer, ride.id));
  good(await act(nawaina, two.captain, ride.id, 'start', { place, code }));
  return { id: ride.id, quote };
}
/** Where a car is that has driven this much of the way. */
async function after(line: Point[], share: number): Promise<Point> {
  const metres = (one: Point, other: Point) =>
    Math.hypot((one.longitude - other.longitude) * 89_700, (one.latitude - other.latitude) * 111_000);
  const pieces = line.slice(1).map((point, index) => metres(line[index] as Point, point));
  let left = pieces.reduce((all, one) => all + one, 0) * share;
  const index = pieces.findIndex((piece) => {
    left -= piece;
    return left <= 0;
  });
  return line[index + 1] as Point;
}
/** Whether this four-cornered or longer border has the place inside. */
function covers(border: Point[], { longitude, latitude }: Point): boolean {
  let isIn = false;
  for (const [index, one] of border.entries()) {
    const other = border.at(index - 1) as Point;
    if (one.latitude > latitude === other.latitude > latitude) continue;
    const at = (latitude - one.latitude) / (other.latitude - one.latitude);
    if (longitude < one.longitude + at * (other.longitude - one.longitude)) isIn = !isIn;
  }
  return isIn;
}
const stopAt = (captain: Captain, id: string, place: Point, more = {}) =>
  act(world.nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out', ...more });
/** By «حدود حلب» and the border of the city of Azaz: the city where the ride began, the road, or the other one. */
type Where = 'first' | 'road' | 'other';
/**
 * D-098: what getting out costs, in whole tens, by the metres of the routing server. Written out once more here, so that
 * a mistake in the server is no mistake of the test.
 */
async function outAt(price: number, from: Point, here: Point, whole: number, where: Where, rest = 50) {
  if (where === 'other') return price;
  const driven = (await world.way(from, here)).metres / whole;
  const paid = where === 'road' ? driven + ((1 - driven) * rest) / 100 : driven;
  const tens = Math.floor((price * paid) / 10_00 + 1e-9) * 10_00;
  return Math.min(price, where === 'first' ? Math.max(PENALTY, tens) : tens);
}

test('AC-7 in Azaz 200, after 10 km 550, in the middle of the road 670, and everywhere in Aleppo all of the 900', async () => {
  const { nawaina } = world;
  for (const { share, where, expected } of [
    { share: 200 / 44_800, where: 'first', expected: 200_00 },
    // Still among the villages of the service area, and the car has left the city.
    { share: 10 / 44.8, where: 'road', expected: 550_00 },
    { share: 1 / 2, where: 'road', expected: 670_00 },
    { share: 0.97, where: 'other', expected: 900_00 },
  ] as const) {
    await clearStreets(nawaina);
    const two = await world.two();
    const { id, quote } = await underway(two, HERE, GARAGE);
    const place = await after(quote.line as Point[], share);
    const wanted = await outAt(quote.price, HERE, place, quote.metres, where);
    // The share of the road and the corner of the line where the car stands differ by metres.
    expect(Math.abs(wanted - expected)).toBeLessThanOrEqual(10_00);
    expect(await stopAt(two.captain, id, place)).toMatchObject({ status: 200, body: { price: wanted } });
    good(await act(nawaina, two.captain, id, 'finish', { place, received: wanted }));
    expect(good(await rideOf(nawaina, two.customer, id))).toMatchObject({
      state: 'completed',
      receipt: { price: wanted },
    });
  }
});

test('AC-7 to the airport and out at the garage costs the airport, and nothing is ever above the price', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, AIRPORT);
  expect(quote.price).toBe(1_100_00);
  expect(await stopAt(two.captain, id, GARAGE)).toMatchObject({ body: { price: 1_100_00 } });

  // Driven further than the destination.
  await clearStreets(nawaina);
  const other = await world.two();
  const ride = await underway(other, HERE, HOUSE_BEFORE);
  expect(await stopAt(other.captain, ride.id, HOUSE_FURTHER)).toMatchObject({ body: { price: 900_00 } });
});

test('AC-7 back from Aleppo it is the same with the cities exchanged, and a broken car costs nothing', async () => {
  const { nawaina } = world;
  for (const { from, here, where } of [
    { from: GARAGE, here: AT_GARAGE, where: 'first' },
    // Still in Aleppo, and the driven part is more than the 200.
    { from: AIRPORT, here: GARAGE, where: 'first' },
    { from: GARAGE, here: undefined, where: 'road' },
    // A village before the city is still the road.
    { from: GARAGE, here: VILLAGE, where: 'road' },
    { from: GARAGE, here: THERE, where: 'other' },
  ] as const) {
    await clearStreets(nawaina);
    const two = await world.two();
    const { id, quote } = await underway(two, from, HERE);
    const place = here ?? (await after(quote.line as Point[], 0.5));
    const wanted = await outAt(quote.price, from, place, quote.metres, where);
    if (from === AIRPORT) expect(wanted).toBeGreaterThan(PENALTY);
    expect(await stopAt(two.captain, id, place)).toMatchObject({ body: { price: wanted } });
  }
  await clearStreets(nawaina);
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  const place = await after(quote.line as Point[], 0.5);
  good(await stopAt(two.captain, id, place, { reason: 'car_broken' }));
  const ended = good(await rideOf(nawaina, two.customer, id));
  expect(ended).toMatchObject({ state: 'cancelled', price: 0, stop: { isAsked: false } });
  expect(await marksOf(nawaina, id)).toEqual([]);
});

test('AC-7 whoever starts in a village has not left yet: 200 there, and the road begins behind the villages', async () => {
  const { nawaina } = world;
  for (const where of ['first', 'road'] as const) {
    await clearStreets(nawaina);
    const two = await world.two();
    const { id, quote } = await underway(two, VILLAGE, GARAGE);
    const place = where === 'first' ? VILLAGE : await after(quote.line as Point[], 0.5);
    const wanted = await outAt(quote.price, VILLAGE, place, quote.metres, where);
    if (where === 'first') expect(wanted).toBe(PENALTY);
    expect(await stopAt(two.captain, id, place)).toMatchObject({ body: { price: wanted } });
  }
});

test('AC-7 on the way to a village behind Azaz, getting out does not become cheaper again behind the city', async () => {
  const two = await world.two();
  const { id, quote } = await underway(two, GARAGE, BEHIND);
  const { priceAlong } = good(await workOf(world.nawaina, two.captain)).ride as {
    priceAlong: (Point & { price: number })[];
  };
  const prices = priceAlong.map(({ price }) => price);
  expect(prices).toEqual([...prices].sort((one, other) => one - other));
  const line = quote.line as Point[];
  const city = line.findLastIndex((point) => covers(BORDER, point));
  const behind = line[Math.round((city + line.length) / 2)] as Point;
  expect(covers(BORDER, behind)).toBe(false);
  expect(await stopAt(two.captain, id, behind)).toMatchObject({ body: { price: quote.price } });
});

test('AC-7 while the routing server is away, the place of the car still says in which city it is', async () => {
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  const pool = new pg.Pool({ connectionString: world.nawaina.serverDatabaseUrl, max: 2 });
  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  try {
    const nobody = { db, routingUrl: 'http://127.0.0.1:9' };
    const costs = (here: Point) => priceOfAStop(nobody, id, HERE, here);
    const line = quote.line as Point[];
    const arrives = line.findIndex((point) => covers(ALEPPO, point));
    expect(await costs(line[arrives] as Point)).toBe(900_00);
    expect(await costs(line[arrives - 1] as Point)).toBeLessThan(900_00);
    expect(await costs(HERE)).toBe(PENALTY);
    expect(Math.abs((await costs(await after(line, 0.5))) - 670_00)).toBeLessThanOrEqual(10_00);
  } finally {
    await db.destroy();
  }
});

test('AC-7 a phone that did not know its place well marks the ride, and a yes of the customer does not hide it', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  const place = await after(quote.line as Point[], 0.5);
  good(await stopAt(two.captain, id, place, { accuracy: 1_500 }));
  expect([...(await marksOf(nawaina, id))].sort()).toEqual(['place_unsure', 'stop_unconfirmed']);
  good(await answerOf(nawaina, two.customer, id, { question: 'stop_reason', answer: 'yes' }));
  expect(await marksOf(nawaina, id)).toEqual(['place_unsure']);
});

test('AC-7 without internet the phone of the captain shows the same, along the whole way', async () => {
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  const ride = good(await workOf(world.nawaina, two.captain)).ride as {
    priceAlong: (Point & { price: number })[];
  };
  const along = ride.priceAlong;
  expect(along[0]?.price).toBe(PENALTY);
  expect(along.at(-1)?.price).toBe(900_00);
  const prices = along.map(({ price }) => price);
  expect(prices).toEqual([...prices].sort((one, other) => one - other));
  // The nearest point of the table of the phone, at ten places of the way.
  for (let part = 1; part <= 9; part += 1) {
    const here = along[Math.round((along.length * part) / 10)] as Point & { price: number };
    const where = covers(ALEPPO, here) ? 'other' : covers(BORDER, here) ? 'first' : 'road';
    const server = await outAt(900_00, HERE, here, quote.metres, where);
    expect(Math.abs(here.price - server), `at ${part * 10}%`).toBeLessThanOrEqual(10_00);
  }
  // What it showed is what is paid, also when it reaches us later.
  const middle = along[Math.round(along.length / 2)] as Point & { price: number };
  await letTimePass(world.nawaina, id, 600);
  const stopped = await stopAt(two.captain, id, middle, { shownPrice: middle.price, ago: 300 });
  expect(stopped).toMatchObject({ status: 200, body: { price: middle.price } });
});

test('AC-7 the customer read the rule, and a part that rises later changes nothing for this ride', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  expect(quote.terms).toMatchObject({ stopRestPercent: 50, penalty: PENALTY });
  const inAzaz = await priceOf(nawaina, await newCustomer(nawaina), {
    ...{ from: HERE, to: THERE, vehicleType: 'taxi' },
  });
  expect(inAzaz.terms?.stopRestPercent ?? null).toBeNull();
  await changeSetting(nawaina, 'aleppoStopRestPercent', 100);
  try {
    const place = await after(quote.line as Point[], 0.5);
    const wanted = await outAt(900_00, HERE, place, quote.metres, 'road');
    expect(await stopAt(two.captain, id, place)).toMatchObject({ body: { price: wanted } });
    // And the next one goes by the new one.
    await clearStreets(nawaina);
    const next = await world.two();
    const later = await underway(next, HERE, GARAGE);
    expect(later.quote.terms).toMatchObject({ stopRestPercent: 100 });
    expect(await stopAt(next.captain, later.id, place)).toMatchObject({ body: { price: 900_00 } });
  } finally {
    await changeSetting(nawaina, 'aleppoStopRestPercent', 50);
  }
});

test('AC-7 the customer is asked whether they wanted it: marked until the yes, and a no is an objection', async () => {
  const { nawaina } = world;
  for (const answer of ['yes', 'no'] as const) {
    await clearStreets(nawaina);
    const two = await world.two();
    const { id, quote } = await underway(two, HERE, GARAGE);
    const place = await after(quote.line as Point[], 0.5);
    const { price } = good(await stopAt(two.captain, id, place));
    expect(good(await rideOf(nawaina, two.customer, id)).stop).toEqual({
      ...{ reason: 'customer_wants_out', isDisputed: false, isAsked: true },
      agreedPrice: 900_00,
    });
    good(await act(nawaina, two.captain, id, 'finish', { place, received: price }));
    expect(await marksOf(nawaina, id)).toEqual(['stop_unconfirmed']);
    const say = (what: 'yes' | 'no') =>
      answerOf(nawaina, two.customer, id, { question: 'stop_reason', answer: what });
    const said = good(await say(answer));
    expect(said).toMatchObject({ state: 'completed', price });
    expect(said.stop).toEqual({
      ...{ reason: 'customer_wants_out', isDisputed: answer === 'no', isAsked: false },
      agreedPrice: 900_00,
    });
    expect(await marksOf(nawaina, id)).toEqual(answer === 'no' ? ['reason_disputed'] : []);
    // Once more changes nothing, and after a yes a no is still an objection.
    good(await say('yes'));
    expect(await marksOf(nawaina, id)).toEqual(answer === 'no' ? ['reason_disputed'] : []);
    good(await say('no'));
    expect(await marksOf(nawaina, id)).toEqual(['reason_disputed']);
  }
  // Inside Azaz nobody is asked, and nothing is marked.
  await clearStreets(nawaina);
  const two = await world.two();
  const { id } = await underway(two, HERE, THERE);
  good(await stopAt(two.captain, id, HERE));
  expect(good(await rideOf(nawaina, two.customer, id)).stop).toMatchObject({ isAsked: false });
  expect(await marksOf(nawaina, id)).toEqual([]);
});

const another = (customer: Customer, id: string, to: Point) =>
  ask(world.nawaina, 'POST', `rides/${id}/destination`, { token: customer.token, body: { to } });
const agree = (customer: Customer, id: string, quoteId: unknown) =>
  answerOf(world.nawaina, customer, id, { question: 'new_destination', answer: 'yes', quoteId });

test('AC-8 another door in Aleppo has a price, and nothing changes before the customer agrees', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  good(await sendPosition(nawaina, two.captain, await after(quote.line as Point[], 0.5)));
  const offered = good(await another(two.customer, id, HOUSE_FURTHER));
  expect(offered).toMatchObject({ price: 990_00, way: 'to_aleppo', aleppo: { point: 'كراجات حلب' } });
  expect(good(await rideOf(nawaina, two.customer, id)).price).toBe(900_00);
  good(await agree(two.customer, id, offered.id));
  expect(good(await rideOf(nawaina, two.customer, id))).toMatchObject({ price: 990_00, to: HOUSE_FURTHER });
  expect(good(await workOf(nawaina, two.captain)).ride).toMatchObject({ price: 990_00, to: HOUSE_FURTHER });
  // And back to the first one: what was agreed stays.
  const back = good(await another(two.customer, id, GARAGE));
  expect(back.price).toBe(990_00);
});

test('AC-8 a new door never costs less than the agreed price, before the start and on the way', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { ride, offer } = await world.ordered(two, { from: HERE, to: AIRPORT });
  good(await accept(nawaina, two.captain, offer.id));
  const early = good(await another(two.customer, ride.id, GARAGE));
  expect(early).toMatchObject({ price: 1_100_00, aleppo: { point: 'كراجات حلب', pointPrice: 900_00 } });
  good(await agree(two.customer, ride.id, early.id));

  await clearStreets(nawaina);
  const other = await world.two();
  const { id, quote } = await underway(other, HERE, HOUSE_FURTHER);
  expect(quote.price).toBe(990_00);
  good(await sendPosition(nawaina, other.captain, await after(quote.line as Point[], 0.3)));
  const offered = good(await another(other.customer, id, GARAGE));
  expect(offered.price).toBe(990_00);
  good(await agree(other.customer, id, offered.id));
  // The share of a stop goes by the new way and the same price.
  const place = await after(quote.line as Point[], 0.5);
  const stopped = good(await stopAt(other.captain, id, place));
  expect(stopped.price).toBeGreaterThan(700_00);
  expect(stopped.price).toBeLessThan(990_00);
});

test('AC-8 on the way back another door in Azaz costs the same, and another kind of ride is refused', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, GARAGE, HERE);
  expect(quote).toMatchObject({ price: 900_00, way: 'from_aleppo' });
  good(await sendPosition(nawaina, two.captain, await after(quote.line as Point[], 0.4)));
  const offered = good(await another(two.customer, id, VILLAGE));
  expect(offered).toMatchObject({ price: 900_00, way: 'from_aleppo' });
  good(await agree(two.customer, id, offered.id));
  expect(good(await rideOf(nawaina, two.customer, id))).toMatchObject({ price: 900_00, to: VILLAGE });
  const other = { status: 409, body: { code: 'other_kind_of_ride' } };
  expect(await another(two.customer, id, HOUSE_FURTHER)).toMatchObject(other);

  await clearStreets(nawaina);
  const inAzaz = await world.two();
  const ride = await underway(inAzaz, HERE, THERE);
  good(await sendPosition(nawaina, inAzaz.captain, HERE));
  expect(await another(inAzaz.customer, ride.id, GARAGE)).toMatchObject(other);

  await clearStreets(nawaina);
  const there = await world.two();
  const going = await underway(there, HERE, GARAGE);
  good(await sendPosition(nawaina, there.captain, HERE));
  expect(await another(there.customer, going.id, THERE)).toMatchObject(other);
  expect(good(await rideOf(nawaina, there.customer, going.id))).toMatchObject({ price: 900_00 });
});

test('AC-9 a late cancellation on this road costs 200, and the price, the ride and the debt say so', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { ride, offer, quote } = await world.ordered(two, { to: chosen(world.aleppo.garage) });
  expect(quote.terms.penalty).toBe(PENALTY);
  good(await accept(nawaina, two.captain, offer.id));
  good(await sendPosition(nawaina, two.captain, HERE));
  const cancelling = await lookAfter(
    nawaina,
    ride.id,
    'accepted',
    121,
    async () =>
      (await rideFor(nawaina, two.customer, ride.id)).cancelling as NonNullable<PenaltyRide['cancelling']>,
  );
  expect(cancelling).toMatchObject({ costs: PENALTY, penalty: PENALTY });
  // The amount of Azaz is refused, because this customer would have read another one.
  expect(await cancelShown(nawaina, two.customer, ride.id, 50_00)).toMatchObject({
    status: 409,
    body: { code: 'cancel_costs_more', costs: PENALTY },
  });
  expect(good(await cancelShown(nawaina, two.customer, ride.id, PENALTY))).toMatchObject({
    state: 'cancelled',
    ending: { penalty: { amount: PENALTY, why: 'cancelled', state: 'open' } },
  });
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: PENALTY });
});

test('AC-1 the whole way to Aleppo and back: the cash is what the page said, and it stays when the table changes', async () => {
  const { nawaina } = world;
  const two = await world.two();
  for (const [from, to] of [
    [HERE, GARAGE],
    [GARAGE, HERE],
  ] as const) {
    await clearStreets(nawaina);
    const { id, quote } = await underway(two, from, to);
    good(await act(nawaina, two.captain, id, 'finish', { place: to, received: quote.price }));
    expect(good(await rideOf(nawaina, two.customer, id))).toMatchObject({
      state: 'completed',
      receipt: { price: 900_00, received: 900_00 },
    });
  }
});

test('AC-1 the database itself refuses a price that is not the one of the table, and the server cannot write its parts', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { quote } = await world.ordered(two, { to: GARAGE });
  // Past the trigger that keeps a quote as it is, so that the check of the price itself answers.
  const change = nawaina.query(`begin; set local session_replication_role = replica;
    update ride_quotes set price = price - 1000 where id = '${quote.id}'; commit;`);
  await expect(change).rejects.toThrow('ride_quotes_price_is_right');
  const rights = await nawaina.query<{ column: string; may: boolean }>(
    `select c as column, has_column_privilege('nawaina_server', 'ride_quotes', c, 'INSERT')
       or has_column_privilege('nawaina_server', 'ride_quotes', c, 'UPDATE') as may
     from unnest(array['point_price', 'further_km', 'agreed_price', 'stop_rest_percent', 'penalty']) c`,
  );
  expect(rights.filter(({ may }) => may)).toEqual([]);
});
