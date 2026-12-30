// S-021, AC-1, AC-2, AC-5 and AC-12: what a ride costs a captain, and that it is what the offer said. Sentences 10, 11
// and 17 of what the owner approved.
import {
  type Commission,
  commissionOf,
  drive,
  letItBeAnotherDay,
  letMidnightPass,
  offered,
  ratesAre,
  takeAndStart,
  takenFor,
} from '@nawaina/test-environment/commission';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  answerOf,
  around,
  cancel,
  clearStreets,
  FURTHER,
  good,
  letTimePass,
  rideIn,
  rideOf,
  setAtWork,
  THERE,
  workOf,
} from '@nawaina/test-environment/rides';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

let world: CommissionWorld;
beforeAll(async () => {
  world = await startCommission();
}, 120_000);
afterAll(() => world?.close());
/** So that a shorter and a longer way have other prices, and none reaches the cap of a ride. */
const BY_KM = { opening: 50_00, kmInside: 300_00, kmOutside: 300_00, minute: 0, minimum: 10_00 };
/** Whoever reaches the margin is paused (AC-8), and that is not what these tests are about. */
const terms = (some: Parameters<CommissionWorld['terms']>[0] = {}) =>
  world.terms({ margin: 100_000_00, ...some });
beforeEach(() => terms());
// An order that nobody took would ring for the captain of the next test.
afterEach(() => clearStreets(world.nawaina));

/** Whole ride at this price, and what the ledger took for it. */
async function costOf(both: Awaited<ReturnType<CommissionWorld['both']>>, price: number) {
  await world.price(price);
  const { offer, receipt, rideId } = await drive(world.nawaina, both);
  const { amount } = await takenFor(world.nawaina, rideId);
  // The offer, the receipt and the ledger never differ.
  expect([offer.commission.amount, receipt.amount]).toEqual([amount, amount]);
  return { amount, commission: offer.commission };
}

test('AC-1 a ride of 150 costs 15, and one of 1,200 costs 100 and not 120', async () => {
  const both = await world.both();
  const small = await costOf(both, 150_00);
  expect(small.amount).toBe(15_00);
  expect(small.commission).toMatchObject({ isFree: false, rate: 1_000, limit: null, wouldBe: 15_00 });
  const large = await costOf(both, 1_200_00);
  expect(large.amount).toBe(100_00);
  expect(large.commission).toMatchObject({ limit: 'ride', cap: 100_00 });
  expect(await world.balanceOf(both.captain)).toBe(-115_00);
  await world.expectSound();
});

test('AC-1 after 192 on a day a ride of 150 costs 8, then nothing, and tomorrow 15 again', async () => {
  const both = await world.both();
  await world.price(1_200_00);
  await drive(world.nawaina, both);
  await costOf(both, 920_00);
  expect(await world.balanceOf(both.captain)).toBe(-192_00);
  const last = await costOf(both, 150_00);
  expect(last.amount).toBe(8_00);
  expect(last.commission).toMatchObject({ limit: 'day', cap: 200_00, left: 8_00 });
  const none = await costOf(both, 150_00);
  expect(none.amount).toBe(0);
  expect(none.commission).toMatchObject({ limit: 'day', cap: 200_00, left: 0 });
  await letMidnightPass(world.nawaina, both.captain);
  expect((await costOf(both, 150_00)).amount).toBe(15_00);
});

test('AC-1 the same at the cap of the month', async () => {
  const both = await world.both();
  // 3,742 on another day of this month, with one ride that was ordered under other caps of the ride and the day.
  await terms({ capRide: 100_000_00, capDay: 100_000_00 });
  expect((await costOf(both, 37_420_00)).amount).toBe(3_742_00);
  await letItBeAnotherDay(world.nawaina, both.captain);
  await terms();
  const last = await costOf(both, 150_00);
  expect(last.amount).toBe(8_00);
  expect(last.commission).toMatchObject({ limit: 'month', cap: 3_750_00, left: 8_00 });
  const none = await costOf(both, 150_00);
  expect(none.amount).toBe(0);
  expect(none.commission).toMatchObject({ limit: 'month', left: 0 });
});

test('AC-1 a commission is rounded down to the minor unit', async () => {
  const both = await world.both();
  await terms({ rate: 333 });
  // 3.33% of 170 SYP are 5.661.
  expect((await costOf(both, 170_00)).amount).toBe(5_66);
});

test('AC-2 midnight after the offer and before the acceptance changes nothing', async () => {
  const both = await world.both();
  await costOf(both, 1_200_00);
  await costOf(both, 920_00);
  await world.price(150_00);
  const found = await offered(world.nawaina, both);
  expect(found.offer.commission.amount).toBe(8_00);
  await letMidnightPass(world.nawaina, both.captain);
  await takeAndStart(world.nawaina, both, found);
  expect((await commissionOf(world.nawaina, both.captain)).amount).toBe(8_00);
  good(await act(world.nawaina, both.captain, found.rideId, 'finish', { place: THERE, received: 150_00 }));
  expect(await takenFor(world.nawaina, found.rideId)).toEqual({ entries: 1, amount: 8_00 });
  // It belongs to the day of its offer, so the new day is still empty.
  await costOf(both, 1_200_00);
  await costOf(both, 920_00);
  expect((await costOf(both, 150_00)).amount).toBe(8_00);
});

test('AC-1 the day of an offer is the one in Syria, where it begins three hours before the one of the server', async () => {
  const both = await world.both();
  await world.price(150_00);
  const { offer } = await offered(world.nawaina, both);
  for (const [sent, day] of [
    ['2026-12-28T20:59:59Z', '2026-12-28'],
    ['2026-12-28T21:30:00Z', '2026-12-29'],
    ['2026-12-31T21:00:00Z', '2027-01-01'],
  ]) {
    const { captain } = await world.both();
    const [kept] = await world.nawaina.query<{ day: string }>(
      `insert into ride_offers (ride_id, search, round, captain_id, sent_at, ends_at, metres, seconds, answer, answered_at)
       select ride_id, search, round, $2, $3::timestamptz, $3::timestamptz + interval '15 seconds', metres, seconds,
         'missed', $3::timestamptz + interval '15 seconds'
       from ride_offers where id = $1 returning day::text`,
      [offer.id, captain.id, sent],
    );
    expect(kept?.day, sent).toBe(day);
  }
});

test('AC-2 midnight and other terms during the ride change nothing', async () => {
  const both = await world.both();
  await world.price(150_00);
  const found = await offered(world.nawaina, both);
  await takeAndStart(world.nawaina, both, found);
  await letTimePass(world.nawaina, found.rideId, 3_600);
  await letMidnightPass(world.nawaina, both.captain);
  await terms({ rate: 3_000, capRide: 5_00 });
  expect((await commissionOf(world.nawaina, both.captain)).amount).toBe(15_00);
  good(await act(world.nawaina, both.captain, found.rideId, 'finish', { place: THERE, received: 150_00 }));
  expect(await takenFor(world.nawaina, found.rideId)).toEqual({ entries: 1, amount: 15_00 });
  await setAtWork(world.nawaina, both.captain, false);
  // The next price is made under the new ones.
  expect((await costOf(both, 150_00)).amount).toBe(5_00);
});

test('AC-2 terms that change between the price and the order do not count for that ride', async () => {
  const both = await world.both();
  await world.price(150_00);
  const { nawaina } = world;
  const { token } = both.customer;
  const from = { longitude: 37.0421743, latitude: 36.5854085 };
  const quote = good(
    await ask(nawaina, 'POST', 'quotes', { token, body: { from, to: THERE, vehicleType: 'taxi' } }),
  );
  await terms({ rate: 2_000 });
  good(await setAtWork(nawaina, both.captain));
  good(await ask(nawaina, 'POST', 'rides', { token, body: { quoteId: quote.id } }));
  const sent = new Date().toISOString();
  await ask(nawaina, 'POST', 'captain/position', {
    token: both.captain.token,
    body: { place: from, accuracy: 8, takenAt: sent, sentAt: sent },
  });
  await expect
    .poll(
      async () => {
        const { offer } = good(await workOf(nawaina, both.captain));
        return (offer as { commission: Commission } | null)?.commission.amount;
      },
      { timeout: 20_000 },
    )
    .toBe(15_00);
  await setAtWork(nawaina, both.captain, false);
});

test('AC-2 a new destination shows the new deduction with the new price, and that is taken', async () => {
  const { nawaina, owner } = world;
  const both = await world.both();
  await ratesAre(nawaina, owner, BY_KM);
  const { id, price } = await rideIn(nawaina, 'accepted', both);
  const before = await commissionOf(nawaina, both.captain);
  expect(before.amount).toBe(Math.floor(price / 10));
  const quote = good(
    await ask(nawaina, 'POST', `rides/${id}/destination`, {
      ...{ token: both.customer.token, body: { to: FURTHER } },
    }),
  );
  expect(Number(quote.price)).toBeGreaterThan(price);
  good(
    await answerOf(nawaina, both.customer, id, {
      ...{ question: 'new_destination', quoteId: quote.id, answer: 'yes' },
    }),
  );
  const ride = good(await workOf(nawaina, both.captain)).ride as { price: number; commission: Commission };
  expect(ride.price).toBe(quote.price);
  expect(ride.commission.amount).toBe(Math.floor(Number(quote.price) / 10));
  good(await act(nawaina, both.captain, id, 'arrive'));
  const { code } = good(await rideOf(nawaina, both.customer, id));
  good(await act(nawaina, both.captain, id, 'start', { code }));
  good(await act(nawaina, both.captain, id, 'finish', { place: FURTHER, received: Number(quote.price) }));
  expect(await takenFor(nawaina, id)).toEqual({ entries: 1, amount: ride.commission.amount });
  await setAtWork(nawaina, both.captain, false);
});

test('AC-5 stopped because the customer wanted out: the commission follows the lower price', async () => {
  const { nawaina, owner } = world;
  const both = await world.both();
  await ratesAre(nawaina, owner, BY_KM);
  const { id, price } = await rideIn(nawaina, 'in_progress', both);
  const place = around(0);
  good(await act(nawaina, both.captain, id, 'stop', { reason: 'customer_wants_out', place }));
  const stopped = good(await workOf(nawaina, both.captain)).ride as { price: number; commission: Commission };
  expect(stopped.price).toBeLessThan(price);
  expect(stopped.commission.amount).toBe(Math.min(100_00, Math.floor(stopped.price / 10)));
  good(await act(nawaina, both.captain, id, 'finish', { place, received: stopped.price }));
  expect(await takenFor(nawaina, id)).toEqual({ entries: 1, amount: stopped.commission.amount });
  await setAtWork(nawaina, both.captain, false);
});

test('AC-5 without internet the lower price is one that the phone was given to show, and never less', async () => {
  const both = await world.both();
  await ratesAre(world.nawaina, world.owner, BY_KM);
  const { id, price } = await rideIn(world.nawaina, 'in_progress', both, { to: FURTHER });
  const { priceAlong } = good(await workOf(world.nawaina, both.captain)).ride as {
    priceAlong: { price: number }[];
  };
  const least = Math.min(...priceAlong.map((point) => point.price));
  expect(least).toBeGreaterThan(0);
  expect(least).toBeLessThan(price);
  await letTimePass(world.nawaina, id, 600);
  const stop = { place: THERE, reason: 'customer_wants_out', shownPrice: 0, ago: 300 };
  expect(good(await act(world.nawaina, both.captain, id, 'stop', stop)).price).toBe(least);
  good(await act(world.nawaina, both.captain, id, 'finish', { place: THERE, received: least, ago: 280 }));
  expect((await takenFor(world.nawaina, id)).amount).toBe(least / 10);
});

test('AC-5 the commission follows the price, whatever was received', async () => {
  const both = await world.both();
  await world.price(150_00);
  const { rideId } = await drive(world.nawaina, both, { received: 100_00 });
  expect(await takenFor(world.nawaina, rideId)).toEqual({ entries: 1, amount: 15_00 });
});

test('AC-5 cancelled, no-show and broken down cost nothing, and take nothing from the caps', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.price(150_00);
  const cancelled = await rideIn(nawaina, 'accepted', both);
  good(await cancel(nawaina, both.customer, cancelled.id));
  const waited = await rideIn(nawaina, 'arrived', both);
  await letTimePass(nawaina, waited.id, 3_600);
  good(await act(nawaina, both.captain, waited.id, 'no-show'));
  const broken = await rideIn(nawaina, 'in_progress', both);
  good(await act(nawaina, both.captain, broken.id, 'stop', { reason: 'car_broken' }));
  await setAtWork(nawaina, both.captain, false);
  for (const { id } of [cancelled, waited, broken]) {
    expect(await takenFor(nawaina, id)).toEqual({ entries: 0, amount: 0 });
  }
  expect(await world.balanceOf(both.captain)).toBe(0);
  expect((await costOf(both, 150_00)).commission).toMatchObject({ amount: 15_00, limit: null });
});

test('AC-5 a ride that one captain gave back costs whoever drives it, and only them', async () => {
  const { nawaina } = world;
  const first = await world.both();
  const second = await world.both();
  await world.price(150_00);
  const found = await offered(nawaina, first);
  good(await accept(nawaina, first.captain, found.offer.id));
  good(await act(nawaina, first.captain, found.rideId, 'withdraw'));
  await setAtWork(nawaina, first.captain, false);
  const now = new Date().toISOString();
  good(await setAtWork(nawaina, second.captain));
  const place = { longitude: 37.0421743, latitude: 36.5854085 };
  const { token } = second.captain;
  good(
    await ask(nawaina, 'POST', 'captain/position', {
      token,
      body: { place, accuracy: 8, takenAt: now, sentAt: now },
    }),
  );
  await expect
    .poll(async () => good(await workOf(nawaina, second.captain)).offer, { timeout: 20_000 })
    .not.toBeNull();
  const offer = good(await workOf(nawaina, second.captain)).offer as unknown as typeof found.offer;
  await takeAndStart(
    nawaina,
    { captain: second.captain, customer: first.customer },
    { rideId: found.rideId, offer },
  );
  good(await act(nawaina, second.captain, found.rideId, 'finish', { place: THERE, received: 150_00 }));
  expect(await takenFor(nawaina, found.rideId)).toEqual({ entries: 1, amount: 15_00 });
  expect([await world.balanceOf(first.captain), await world.balanceOf(second.captain)]).toEqual([0, -15_00]);
  await setAtWork(nawaina, second.captain, false);
});

test('AC-12 a ride that ended without internet costs what its offer said, also a day later', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.price(150_00);
  const found = await offered(nawaina, both);
  await takeAndStart(nawaina, both, found);
  await letTimePass(nawaina, found.rideId, 24 * 3_600);
  await letMidnightPass(nawaina, both.captain);
  await terms({ rate: 3_000 });
  good(
    await act(nawaina, both.captain, found.rideId, 'finish', {
      ...{ place: THERE, received: 150_00, ago: 20 * 3_600 },
    }),
  );
  expect(await commissionOf(nawaina, both.captain)).toMatchObject({ amount: 15_00, isFree: false });
  expect(await takenFor(nawaina, found.rideId)).toEqual({ entries: 1, amount: 15_00 });
  await setAtWork(nawaina, both.captain, false);
});
