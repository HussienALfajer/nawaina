// S-028, AC-4 to AC-6: the minutes that a captain waits. Sentences 4 to 6 of what the owner approved.
import { commissionOf, ratesAre, takenFor } from '@nawaina/test-environment/commission';
import { discountOf } from '@nawaina/test-environment/complaints';
import { statementOf } from '@nawaina/test-environment/corrections';
import {
  acceptedFrom,
  lookAfter,
  owedBy,
  rideAt,
  rideFor,
  startedAfter,
} from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import {
  act,
  answerOf,
  around,
  cancel,
  FURTHER,
  good,
  HERE,
  letTimePass,
  marksOf,
  north,
  rideOf,
  sendPosition,
  setAtWork,
  THERE,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const MINUTE = 60;
const done = (two: { captain: Parameters<typeof setAtWork>[1] }) =>
  setAtWork(world.nawaina, two.captain, false);

test('AC-4 RIDE-22 the amount rises by 10 at 7:00 and 9:00, and stays at 70 from 19:00 on', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ waiting: null });
  good(await act(nawaina, two.captain, id, 'arrive'));
  const after = (minutes: number, seconds: number) =>
    lookAfter(nawaina, id, 'arrived', minutes * MINUTE + seconds, async () => {
      const [read, shown] = [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)];
      // AC-5: both read the same, and the same beginning.
      expect(shown.waiting).toEqual(read.waiting);
      expect(shown.cash).toEqual(read.cash);
      return read;
    });
  const table = [
    ...([
      [0, 1, 0],
      [4, 59, 0],
      [6, 59, 0],
    ] as const),
    ...([
      [7, 1, 10_00],
      [8, 59, 10_00],
      [9, 1, 20_00],
      [18, 59, 60_00],
    ] as const),
    ...([
      [19, 1, 70_00],
      [20, 1, 70_00],
      [55, 0, 70_00],
    ] as const),
  ];
  for (const [minutes, seconds, amount] of table) {
    const ride = await after(minutes, seconds);
    expect(ride.waiting, `${minutes}:${seconds}`).toMatchObject({ amount, most: 70_00 });
    expect(ride.cash).toMatchObject({ price: 160_00, waiting: amount, due: 160_00 + amount });
  }
  good(await act(nawaina, two.captain, id, 'withdraw'));
  // It looks for another captain by now, and would find the one of the next test.
  good(await cancel(nawaina, two.customer, id));
  await done(two);
});

test('AC-4 an arrival that is refused as too far, or taken over with a mark, starts no charge', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  const far = await act(nawaina, two.captain, id, 'arrive', { place: north(HERE, 400) });
  expect(far.body.code).toBe('too_far');
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ state: 'accepted', waiting: null });
  // A phone that does not know where it is.
  good(await act(nawaina, two.captain, id, 'arrive', { accuracy: 900 }));
  expect(await marksOf(nawaina, id)).toEqual(['place_unsure']);
  await letTimePass(nawaina, id, 12 * MINUTE);
  for (const ride of [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)]) {
    expect(ride).toMatchObject({ waiting: { since: null, amount: 0 }, cash: { due: 160_00 } });
  }
  const { code } = good(await rideOf(nawaina, two.customer, id));
  good(await act(nawaina, two.captain, id, 'start', { code }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ price: 160_00, cash: { waiting: 0 } });
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 160_00 }));
  await done(two);
});

test('AC-5 the captain without internet during the wait: the start comes later with its own time, and both read the same', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  // Fifteen minutes later the phone is back. The customer got in after nine and a half.
  await letTimePass(nawaina, id, 15 * MINUTE);
  const { code } = good(await rideOf(nawaina, two.customer, id));
  expect((await rideFor(nawaina, two.customer, id)).waiting?.amount).toBe(50_00);
  good(await act(nawaina, two.captain, id, 'start', { code, ago: 5.5 * MINUTE }));
  for (const ride of [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)]) {
    expect(ride).toMatchObject({ price: 180_00, waiting: { amount: 20_00 }, cash: { due: 180_00 } });
  }
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 180_00 }));
  await done(two);
});

test('AC-5 offline from before the arrival until after the start: no waiting, and no penalty for leaving', async () => {
  const { nawaina, both, balanceOf } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  await letTimePass(nawaina, id, 30 * MINUTE);
  const { code } = good(await rideOf(nawaina, two.customer, id));
  // Ten minutes at the door, of which we hear all at once.
  good(await act(nawaina, two.captain, id, 'arrive', { ago: 20 * MINUTE }));
  good(await act(nawaina, two.captain, id, 'start', { ago: 10 * MINUTE, code }));
  expect(await rideAt(nawaina, two.captain)).toMatchObject({
    price: 160_00,
    cash: { waiting: 0, due: 160_00 },
  });
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 160_00 }));
  expect(await balanceOf(two.captain)).toBe(-16_00);
  await done(two);

  const other = await both();
  const left = await acceptedFrom(nawaina, other);
  await letTimePass(nawaina, left, 30 * MINUTE);
  good(await act(nawaina, other.captain, left, 'arrive', { ago: 29 * MINUTE }));
  good(await act(nawaina, other.captain, left, 'no-show', { ago: 20 * MINUTE }));
  expect(await rideFor(nawaina, other.customer, left)).toMatchObject({
    ...{ state: 'no_show', ending: { why: 'unheard', penalty: null } },
  });
  expect(await owedBy(nawaina, other.customer)).toMatchObject({ owed: 0, penalties: [] });
  await done(other);
});

test('AC-5 a start that the phone places in the future ends the wait now', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  await letTimePass(nawaina, id, 8 * MINUTE);
  const { code } = good(await rideOf(nawaina, two.customer, id));
  good(await act(nawaina, two.captain, id, 'start', { code, ago: -30 * MINUTE }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ cash: { waiting: 10_00 } });
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 170_00 }));
  await done(two);
});

test('AC-6 a price of 160 and a waiting of 20: 180 in cash, and a commission of 18 within the caps', async () => {
  const { nawaina, both, balanceOf, terms, expectSound } = world;
  const two = await both();
  const id = await startedAfter(nawaina, two, 9);
  for (const ride of [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)]) {
    expect(ride).toMatchObject({
      ...{ price: 180_00, waiting: { amount: 20_00 } },
      cash: { price: 160_00, waiting: 20_00, discount: 0, penalties: 0, due: 180_00 },
    });
  }
  expect((await commissionOf(nawaina, two.captain)).amount).toBe(18_00);
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 180_00 }));
  expect(await balanceOf(two.captain)).toBe(-18_00);
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ receipt: { price: 180_00, received: 180_00 }, cash: { waiting: 20_00, due: 180_00 } },
  });
  const { lines } = await statementOf(nawaina, two.captain);
  expect(lines.map(({ kind, amount }) => [kind, amount])).toEqual([['commission', -18_00]]);
  await done(two);

  // The cap of one ride holds with the waiting too.
  await terms({ capRide: 17_00 });
  const capped = await both();
  const ride = await startedAfter(nawaina, capped, 9);
  good(await act(nawaina, capped.captain, ride, 'finish', { place: THERE, received: 180_00 }));
  expect((await takenFor(nawaina, ride)).amount).toBe(17_00);
  await done(capped);
  await terms();
  await expectSound();
});

test('AC-6 the waiting stays with a new destination, and when the customer gets out midway', async () => {
  const { nawaina, owner, both, costs } = world;
  const byKm = { opening: 50_00, kmInside: 100_00, kmOutside: 100_00, minute: 0, minimum: 10_00 };
  await ratesAre(nawaina, owner, byKm);
  const two = await both();
  const id = await startedAfter(nawaina, two, 9);
  const before = await rideFor(nawaina, two.customer, id);
  good(await sendPosition(nawaina, two.captain, HERE));
  const quote = good(
    await ask(nawaina, 'POST', `rides/${id}/destination`, {
      ...{ token: two.customer.token, body: { to: FURTHER } },
    }),
  );
  const price = Number(quote.price);
  expect(price).toBeGreaterThan(before.cash.price);
  // The sheet says what will be paid, and not the new price alone.
  expect(quote.cash).toMatchObject({ price, waiting: 20_00, due: price + 20_00 });
  const answer = { question: 'new_destination', quoteId: quote.id, answer: 'yes' } as const;
  good(await answerOf(nawaina, two.customer, id, answer));
  expect(await rideAt(nawaina, two.captain)).toMatchObject({
    ...{ price: price + 20_00, cash: { price, waiting: 20_00, due: price + 20_00 } },
  });
  const place = around(0);
  good(await act(nawaina, two.captain, id, 'stop', { reason: 'customer_wants_out', place }));
  const stopped = await rideAt(nawaina, two.captain);
  expect(stopped.cash.price).toBeLessThan(price);
  expect(stopped).toMatchObject({
    ...{ price: stopped.cash.price + 20_00, cash: { waiting: 20_00, due: stopped.cash.price + 20_00 } },
  });
  good(await act(nawaina, two.captain, id, 'finish', { place, received: stopped.cash.due }));
  await done(two);
  await costs(160_00);
});

test('AC-6 without internet the phone shows the driven part with the waiting, and that is what counts', async () => {
  const { nawaina, owner, both, costs } = world;
  const byKm = { opening: 50_00, kmInside: 100_00, kmOutside: 100_00, minute: 0, minimum: 10_00 };
  await ratesAre(nawaina, owner, byKm);
  const two = await both();
  const id = await startedAfter(nawaina, two, 9);
  const ride = await rideAt(nawaina, two.captain);
  const along = ride.priceAlong as { longitude: number; latitude: number; price: number }[];
  const point = along[Math.floor(along.length / 2)] as (typeof along)[number];
  // What a stop costs there, with everything that is due.
  expect(point.price).toBeLessThanOrEqual(ride.price);
  await letTimePass(nawaina, id, 10 * MINUTE);
  const { longitude, latitude, price } = point;
  const stop = { reason: 'customer_wants_out', shownPrice: price, place: { longitude, latitude } };
  good(await act(nawaina, two.captain, id, 'stop', { ...stop, ago: 5 * MINUTE }));
  expect(await rideAt(nawaina, two.captain)).toMatchObject({
    ...{ price, cash: { price: price - 20_00, waiting: 20_00, due: price } },
  });
  expect(await marksOf(nawaina, id)).toEqual([]);
  const end = { place: { longitude, latitude }, received: price };
  good(await act(nawaina, two.captain, id, 'finish', end));
  await done(two);
  await costs(160_00);
});

test('AC-6 a car that breaks down costs nothing, whatever the captain waited', async () => {
  const { nawaina, both, balanceOf } = world;
  const two = await both();
  const id = await startedAfter(nawaina, two, 9);
  good(await act(nawaina, two.captain, id, 'stop', { reason: 'car_broken' }));
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({ state: 'cancelled', cash: { due: 0 } });
  expect(await balanceOf(two.captain)).toBe(0);
  await done(two);
});

test('AC-6 a discount of 250 pays the 160 that were fixed with the order: 20 in cash, and 90 are left', async () => {
  const { nawaina, both, balanceOf, discount, costs, expectSound } = world;
  const two = await both();
  await discount(two.customer, 250_00);
  await costs(160_00);
  const id = await startedAfter(nawaina, two, 9);
  for (const ride of [await rideFor(nawaina, two.customer, id), await rideAt(nawaina, two.captain)]) {
    expect(ride).toMatchObject({
      ...{ price: 180_00, discount: { used: 160_00 } },
      cash: { price: 160_00, waiting: 20_00, discount: 160_00, penalties: 0, due: 20_00 },
    });
  }
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 20_00 }));
  expect(await discountOf(nawaina, two.customer)).toBe(90_00);
  expect(await balanceOf(two.captain)).toBe(160_00 - 18_00);
  await done(two);
  await expectSound();
});

test('AC-6 the database lets nothing but the waiting raise a price without a word of the customer', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await startedAfter(nawaina, two, 9);
  const add = (why: string, price: number, waiting: number, seconds: number | null) =>
    nawaina.query(
      'insert into ride_prices (ride_id, why, price, waiting, seconds) values ($1, $2, $3, $4, $5)',
      [id, why, price, waiting, seconds],
    );
  // Once more, more than the rule gives, and a price that forgets it.
  await expect(add('waiting', 200_00, 40_00, 13 * MINUTE)).rejects.toThrow();
  await expect(add('stopped', 190_00, 20_00, null)).rejects.toThrow();
  await expect(add('stopped', 150_00, 0, null)).rejects.toThrow();
  good(await act(nawaina, two.captain, id, 'finish', { place: THERE, received: 180_00 }));
  await done(two);
});
