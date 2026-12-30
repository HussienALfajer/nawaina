// S-021, AC-10: «دخلي» says what the rides and the ledger say, by Syrian days and with weeks from Saturday.
import { type Commission, drive, letMidnightPass, takenFor } from '@nawaina/test-environment/commission';
import { ask } from '@nawaina/test-environment/phones';
import { good } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

type Part = {
  from: string;
  to: string;
  rideId: string | null;
  received: number;
  commission: number;
  rides: number;
};
type Earnings = {
  period: string;
  from: string;
  to: string;
  earlier: string | null;
  later: string | null;
  first: string | null;
  received: number;
  commission: number;
  kept: number;
  rides: number;
  isFree: boolean;
  parts: Part[];
};
type Driven = { id: string; daysAgo: number; received: number; commission: number };

let world: CommissionWorld;
let both: Awaited<ReturnType<CommissionWorld['both']>>;
const driven: Driven[] = [];
beforeAll(async () => {
  world = await startCommission();
  // Nobody is paused here (AC-8).
  await world.terms({ margin: 100_000_00 });
  both = await world.both();
  // Prices and what was received, with so many midnights after each: over two months and at least five weeks. The
  // first is 31 days old, because 30 days before the 31st of a month is the same month.
  const days: [number, number, number][] = [
    [150_00, 150_00, 0],
    [1_200_00, 1_000_00, 0],
    [920_00, 920_00, 0],
    [150_00, 150_00, 1],
    [200_00, 200_00, 1],
    [310_00, 300_00, 4],
    [150_00, 0, 7],
    [470_00, 500_00, 1],
    [150_00, 150_00, 17],
    [240_00, 240_00, 0],
    [180_00, 180_00, 0],
  ];
  for (const [price, received, midnights] of days) {
    await world.price(price);
    const { rideId } = await drive(world.nawaina, both, { received });
    const { amount } = await takenFor(world.nawaina, rideId);
    driven.push({ id: rideId, daysAgo: 0, received: received || price, commission: amount });
    if (midnights === 0) continue;
    await letMidnightPass(world.nawaina, both.captain, midnights);
    for (const ride of driven) ride.daysAgo += midnights;
  }
}, 180_000);
afterAll(() => world?.close());

const DAY = 86_400_000;
/** Midnight of a day in Syria, written as if it were in UTC, so that days can be counted. */
const today = () => Math.floor((Date.now() + 3 * 3_600_000) / DAY) * DAY;
const written = (day: number) => new Date(day).toISOString().slice(0, 10);
const dayOf = ({ daysAgo }: Driven) => today() - daysAgo * DAY;
const read = async (period: string, at?: string, { token } = both.captain) =>
  good(
    await ask(world.nawaina, 'GET', `captain/earnings?period=${period}${at ? `&at=${at}` : ''}`, { token }),
  ) as unknown as Earnings;

/** From the first to the last day of the period around this day. */
function around(period: string, day: number): [number, number] {
  if (period === 'day') return [day, day];
  if (period === 'week') {
    // Saturday is 6.
    const saturday = day - ((new Date(day).getUTCDay() + 1) % 7) * DAY;
    return [saturday, saturday + 6 * DAY];
  }
  const date = new Date(day);
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()];
  return [Date.UTC(year, month, 1), Date.UTC(year, month + 1, 0)];
}
const sum = (rides: Driven[], of: 'received' | 'commission') =>
  rides.reduce((all, ride) => all + ride[of], 0);

test.each(['day', 'week', 'month'])('AC-10 every %s equals its rides and the ledger', async (period) => {
  const days = new Set(driven.flatMap((ride) => [dayOf(ride), dayOf(ride) - DAY]));
  for (const day of [...days, today()]) {
    const [from, to] = around(period, day);
    const mine = driven.filter((ride) => dayOf(ride) >= from && dayOf(ride) <= to);
    const found = await read(period, written(day));
    const [received, commission] = [sum(mine, 'received'), sum(mine, 'commission')];
    expect(found, `${period} ${written(day)}`).toMatchObject({
      ...{ period, from: written(from), to: written(to), rides: mine.length },
      ...{ received, commission, kept: received - commission, isFree: false },
    });
    // The parts say the same once more, and leave nothing out.
    expect(sum(found.parts as unknown as Driven[], 'received')).toBe(received);
    expect(sum(found.parts as unknown as Driven[], 'commission')).toBe(commission);
    expect(found.parts.reduce((all, { rides }) => all + rides, 0)).toBe(mine.length);
    if (period === 'day') {
      expect(found.parts.map(({ rideId }) => rideId).sort()).toEqual(mine.map(({ id }) => id).sort());
    } else {
      for (const part of found.parts) {
        const inPart = driven.filter(
          (ride) => written(dayOf(ride)) >= part.from && written(dayOf(ride)) <= part.to,
        );
        expect(part).toMatchObject({
          ...{ rideId: null, rides: inPart.length },
          ...{ received: sum(inPart, 'received'), commission: sum(inPart, 'commission') },
        });
      }
    }
  }
});

test('AC-10 without a day it is the present one, and it leads back to the first ride and no further', async () => {
  for (const period of ['day', 'week', 'month']) {
    const present = await read(period);
    expect(present.from).toBe(written(around(period, today())[0]));
    expect(present.later).toBeNull();
    const oldest = Math.min(...driven.map(dayOf));
    expect(present.first).toBe(written(oldest));
    let [at, steps] = [present, 0];
    while (at.earlier) {
      const next = await read(period, at.earlier);
      expect(next.to < at.from).toBe(true);
      expect(next.later && next.later >= at.from && next.later <= at.to).toBe(true);
      [at, steps] = [next, steps + 1];
    }
    expect(at.from <= written(oldest) && at.to >= written(oldest)).toBe(true);
    expect(steps).toBeGreaterThan(0);
  }
});

test('AC-10 every ride can be worked out again, in «دخلي» and in «رحلاتي», and no customer reads it', async () => {
  type Shown = Commission & { id: string; price: number; day: string };
  const today = (await read('day')).parts as unknown as { commission: number; ride: Shown }[];
  for (const { commission, ride } of today) {
    expect(ride.amount).toBe(commission);
    expect(commission).toBe(Math.min(Math.floor(ride.price / 10), ride.left ?? ride.cap ?? Infinity));
  }
  const { rides } = good(await ask(world.nawaina, 'GET', 'captain/rides', { token: both.captain.token }));
  const listed = rides as unknown as { id: string; commission: Shown }[];
  for (const ride of driven) {
    const found = listed.find(({ id }) => id === ride.id);
    expect(found?.commission).toMatchObject({ amount: ride.commission, day: written(dayOf(ride)) });
  }
  const theirs = good(await ask(world.nawaina, 'GET', 'rides', { token: both.customer.token }));
  expect(JSON.stringify(theirs)).not.toMatch(/"commission":\{/);
});

test('AC-10 each captain reads their own, and nobody reads it without a session', async () => {
  const stranger = await world.both();
  expect(await read('month', undefined, stranger.captain)).toMatchObject({
    ...{ rides: 0, received: 0, commission: 0, parts: [], first: null, earlier: null, later: null },
  });
  expect((await ask(world.nawaina, 'GET', 'captain/earnings?period=day')).status).toBe(401);
  expect(
    (await ask(world.nawaina, 'GET', 'captain/earnings?period=year', { token: both.captain.token })).status,
  ).toBe(400);
});

test('AC-10 «رصيدي» says what was taken today and this month, and every line what it comes from', async () => {
  type Line = { kind: string; amount: number; ride: (Commission & { id: string; price: number }) | null };
  const balance = good(
    await ask(world.nawaina, 'GET', 'captain/balance', { token: both.captain.token }),
  ) as unknown as {
    caps: { day: { taken: number; cap: number }; month: { taken: number; cap: number } };
    lines: Line[];
  };
  const month = written(today()).slice(0, 7);
  expect(balance.caps).toEqual({
    day: {
      taken: sum(
        driven.filter(({ daysAgo }) => daysAgo === 0),
        'commission',
      ),
      cap: 200_00,
    },
    month: {
      taken: sum(
        driven.filter((ride) => written(dayOf(ride)).startsWith(month)),
        'commission',
      ),
      cap: 3_750_00,
    },
  });
  const paid = driven.filter(({ commission }) => commission > 0).reverse();
  expect(balance.lines.map(({ amount, ride }) => [ride?.id, amount])).toEqual(
    paid.map(({ id, commission }) => [id, -commission]),
  );
  // The deduction can be worked out by hand from its line.
  for (const { amount, ride } of balance.lines) {
    if (!ride) throw new Error('A commission without its ride');
    const byRate = Math.floor((ride.price * ride.rate) / 10_000);
    expect(-amount).toBe(Math.min(byRate, ride.limit === 'ride' ? (ride.cap ?? 0) : (ride.left ?? byRate)));
  }
});
