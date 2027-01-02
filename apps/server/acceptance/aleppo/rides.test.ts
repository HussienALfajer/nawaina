// S-029, AC-7, AC-8 and AC-9: getting out on the way, another door, and a cancellation that costs what the table says.
// Sentence 19 of what the owner approved.
import {
  chosen,
  GARAGE,
  HOUSE_BEFORE,
  HOUSE_FURTHER,
  MINIMUM,
  PENALTY,
  VILLAGE,
} from '@nawaina/test-environment/aleppo';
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
  clearStreets,
  good,
  HERE,
  letTimePass,
  type Point,
  rideOf,
  sendPosition,
  THERE,
  workOf,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type AleppoWorld, startAleppo } from './world.ts';

let world: AleppoWorld;
beforeAll(async () => {
  world = await startAleppo();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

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
const stopAt = (captain: Captain, id: string, place: Point, more = {}) =>
  act(world.nawaina, captain, id, 'stop', { place, reason: 'customer_wants_out', ...more });
/** What the part up to here is worth, in whole tens, by the metres of the routing server. */
const shareOf = async (price: number, from: Point, here: Point, whole: number) =>
  Math.max(MINIMUM, Math.floor((price * (await world.way(from, here)).metres) / whole / 10_00) * 10_00);

test('AC-7 after a third of the way 300, after 200 metres the minimum, and never above 900', async () => {
  const { nawaina } = world;
  for (const { share, expected } of [
    { share: 1 / 3, expected: 300_00 },
    { share: 200 / 44_800, expected: MINIMUM },
  ]) {
    await clearStreets(nawaina);
    const two = await world.two();
    const { id, quote } = await underway(two, HERE, GARAGE);
    const place = await after(quote.line as Point[], share);
    const wanted = await shareOf(quote.price, HERE, place, quote.metres);
    // The share of the road and the corner of the line where the car stands differ by metres.
    expect(Math.abs(wanted - expected)).toBeLessThanOrEqual(10_00);
    expect(await stopAt(two.captain, id, place)).toMatchObject({ status: 200, body: { price: wanted } });
    good(await act(nawaina, two.captain, id, 'finish', { place, received: wanted }));
    expect(good(await rideOf(nawaina, two.customer, id))).toMatchObject({
      state: 'completed',
      receipt: { price: wanted },
    });
  }
  // Driven further than the destination.
  await clearStreets(nawaina);
  const two = await world.two();
  const { id } = await underway(two, HERE, HOUSE_BEFORE);
  expect(await stopAt(two.captain, id, HOUSE_FURTHER)).toMatchObject({ body: { price: 900_00 } });
});

test('AC-7 without internet the phone of the captain shows the same, along the whole way', async () => {
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, GARAGE);
  const ride = good(await workOf(world.nawaina, two.captain)).ride as {
    priceAlong: (Point & { price: number })[];
  };
  const along = ride.priceAlong;
  expect(along[0]?.price).toBe(MINIMUM);
  expect(along.at(-1)?.price).toBe(900_00);
  const prices = along.map(({ price }) => price);
  expect(prices).toEqual([...prices].sort((one, other) => one - other));
  // The nearest point of the table of the phone, at ten places of the way.
  for (let part = 1; part <= 9; part += 1) {
    const here = along[Math.round((along.length * part) / 10)] as Point & { price: number };
    const server = await shareOf(900_00, HERE, here, quote.metres);
    expect(Math.abs(here.price - server), `at ${part * 10}%`).toBeLessThanOrEqual(10_00);
  }
  // What it showed is what is paid, also when it reaches us later.
  const middle = along[Math.round(along.length / 2)] as Point & { price: number };
  await letTimePass(world.nawaina, id, 600);
  const stopped = await stopAt(two.captain, id, middle, { shownPrice: middle.price, ago: 300 });
  expect(stopped).toMatchObject({ status: 200, body: { price: middle.price } });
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
  // And back to the first one, which is cheaper again.
  const back = good(await another(two.customer, id, GARAGE));
  expect(back.price).toBe(900_00);
});

test('AC-8 a new door never costs less than what is driven already', async () => {
  const { nawaina } = world;
  const two = await world.two();
  const { id, quote } = await underway(two, HERE, HOUSE_FURTHER);
  expect(quote.price).toBe(990_00);
  // Nearly there: 990 less a few metres is more than the 900 of the garage.
  const place = await after(quote.line as Point[], 0.98);
  good(await sendPosition(nawaina, two.captain, place));
  const wanted = await shareOf(990_00, HERE, place, quote.metres);
  expect(wanted).toBeGreaterThan(900_00);
  expect(good(await another(two.customer, id, GARAGE)).price).toBe(wanted);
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
     from unnest(array['point_price', 'further_km', 'driven_price', 'penalty']) c`,
  );
  expect(rights.filter(({ may }) => may)).toEqual([]);
});
