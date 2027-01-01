// S-028, AC-1 to AC-3: what cancelling costs, and when. Sentences 1 to 3 of what the owner approved.
import { randomUUID } from 'node:crypto';
import {
  acceptedFrom,
  cancelShown,
  closer,
  lookAfter,
  metresBetween,
  owedBy,
  promisedSeconds,
  rideFor,
  startedAfter,
} from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  good,
  HERE,
  letTimePass,
  newCaptain,
  north,
  order,
  orderNow,
  quoteFor,
  ring,
  sendPosition,
  setAtWork,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const PENALTY = 50_00;
/** 1.5 km away as the bird flies, so that the car can come nearer. */
const FAR = around(5);
const MINUTE = 60;
type Two = Awaited<ReturnType<Penalties['both']>>;
const costOf = async ({ customer }: Two, id: string) =>
  (await rideFor(world.nawaina, customer, id)).cancelling;
/** What cancelling costs so many seconds after the acceptance. */
const costAfter = (two: Two, id: string, seconds: number) =>
  lookAfter(
    world.nawaina,
    id,
    'accepted',
    seconds,
    async () => (await costOf(two, id)) as NonNullable<Awaited<ReturnType<typeof costOf>>>,
  );
const isCancelled = async (two: Two, id: string) =>
  (await rideFor(world.nawaina, two.customer, id)).state === 'cancelled';

test('AC-1 free 1:59 after the acceptance and 50 at 2:01, and the cancellation costs what the page says', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  expect(await costAfter(two, id, 119)).toMatchObject({
    ...{ costs: 0, why: 'just_accepted', penalty: PENALTY },
  });
  expect(await costAfter(two, id, 121)).toMatchObject({ costs: PENALTY, why: null, penalty: PENALTY });
  const ended = good(await cancelShown(nawaina, two.customer, id, PENALTY));
  expect(ended).toMatchObject({
    ...{ state: 'cancelled', endedBy: 'customer' },
    ending: { why: null, byTeam: false, penalty: { amount: PENALTY, why: 'cancelled', state: 'open' } },
  });
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: PENALTY, mustTalk: false });

  const early = await both();
  const other = await acceptedFrom(nawaina, early);
  good(await sendPosition(nawaina, early.captain, HERE));
  await letTimePass(nawaina, other, 100);
  // Older phones and a free one show nothing.
  expect(good(await cancelShown(nawaina, early.customer, other))).toMatchObject({
    ...{ state: 'cancelled', ending: { why: 'just_accepted', penalty: null } },
  });
  expect(await owedBy(nawaina, early.customer)).toMatchObject({ owed: 0, penalties: [] });
});

test('AC-1 free when the captain is 5:01 later than promised, and not at 4:59', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two, FAR);
  const promised = await promisedSeconds(nawaina, id);
  expect(promised).toBeGreaterThan(30);
  // Near the door at last, so that only the time decides.
  good(await sendPosition(nawaina, two.captain, await closer(nawaina, FAR, HERE, 1_000)));
  expect(await costAfter(two, id, promised + 5 * MINUTE - 1)).toMatchObject({ costs: PENALTY, why: null });
  expect(await costAfter(two, id, promised + 5 * MINUTE + 1)).toMatchObject({ costs: 0, why: 'late' });
  // It came, and too late.
  good(await act(nawaina, two.captain, id, 'arrive'));
  expect(await costOf(two, id)).toMatchObject({ costs: 0, why: 'late' });
  good(await cancelShown(nawaina, two.customer, id, 0));
  expect((await rideFor(nawaina, two.customer, id)).ending).toMatchObject({ why: 'late', penalty: null });

  // Who came in time does not become late by waiting.
  const inTime = await both();
  const other = await acceptedFrom(nawaina, inTime);
  good(await act(nawaina, inTime.captain, other, 'arrive'));
  await letTimePass(nawaina, other, 12 * MINUTE);
  expect(await costOf(inTime, other)).toMatchObject({ costs: PENALTY, lateFrom: null });
});

test('AC-1 free when the car came 99 m nearer, and not with 101 m', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two, FAR);
  await letTimePass(nawaina, id, 3 * MINUTE);
  good(await sendPosition(nawaina, two.captain, await closer(nawaina, FAR, HERE, 99)));
  expect(await costOf(two, id)).toMatchObject({ costs: 0, why: 'not_nearer' });
  good(await sendPosition(nawaina, two.captain, await closer(nawaina, FAR, HERE, 101)));
  expect(await costOf(two, id)).toMatchObject({ costs: PENALTY, why: null });
  // And it may turn around again: the last place counts.
  good(await sendPosition(nawaina, two.captain, FAR));
  expect(await costOf(two, id)).toMatchObject({ costs: 0, why: 'not_nearer' });
  good(await cancelShown(nawaina, two.customer, id, 0));
  expect((await rideFor(nawaina, two.customer, id)).ending).toMatchObject({
    why: 'not_nearer',
    penalty: null,
  });
});

test('AC-1 free when nobody has heard of the car since the acceptance', async () => {
  const { nawaina, both } = world;
  const two = await both();
  // At the door before the acceptance, and silent since then.
  const id = await acceptedFrom(nawaina, two);
  await letTimePass(nawaina, id, 3 * MINUTE);
  expect(await costOf(two, id)).toMatchObject({ costs: 0, why: 'not_nearer' });
  good(await sendPosition(nawaina, two.captain, HERE));
  expect(await costOf(two, id)).toMatchObject({ costs: PENALTY });
  good(await cancelShown(nawaina, two.customer, id, PENALTY));
});

test('AC-1 within 150 m of the pickup point it costs 50, however little the car moved', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two, north(HERE, 145));
  await letTimePass(nawaina, id, 3 * MINUTE);
  const place = north(HERE, 140);
  expect(await metresBetween(nawaina, place, HERE)).toBeLessThan(150);
  good(await sendPosition(nawaina, two.captain, place));
  expect(await costOf(two, id)).toMatchObject({ costs: PENALTY, why: null });
  good(await cancelShown(nawaina, two.customer, id, PENALTY));
});

test('AC-1 a second captain after a withdrawal starts the two minutes anew', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, id, 10 * MINUTE);
  good(await act(nawaina, two.captain, id, 'withdraw'));
  // While nobody has accepted there is nothing to read, and nothing to pay.
  expect(await costOf(two, id)).toBeNull();
  good(await setAtWork(nawaina, two.captain, false));
  const next = { ...two, captain: await newCaptain(nawaina) };
  await works(nawaina, next.captain, HERE);
  good(await accept(nawaina, next.captain, (await ring(nawaina, next.captain)).id));
  good(await sendPosition(nawaina, next.captain, HERE));
  expect(await costAfter(next, id, 119)).toMatchObject({ costs: 0, why: 'just_accepted' });
  expect(await costAfter(next, id, 121)).toMatchObject({ costs: PENALTY });
  const { ending } = good(await cancelShown(nawaina, two.customer, id, PENALTY)) as never as {
    ending: { penalty: { id: string } };
  };
  const [owner] = await nawaina.query<{ captain: string }>(
    'select captain_id::text as captain from ride_penalties where id = $1',
    [ending.penalty.id],
  );
  expect(owner?.captain).toBe(next.captain.id);
});

test('AC-2 a page that says «مجاني» and a press after the two minutes: refused, the ride goes on, and the page says 50', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, id, 125);
  for (const shown of [undefined, 0, 40_00]) {
    expect(await cancelShown(nawaina, two.customer, id, shown)).toMatchObject({
      ...{ status: 409, body: { code: 'cancel_costs_more', costs: PENALTY } },
    });
  }
  expect(await rideFor(nawaina, two.customer, id)).toMatchObject({
    ...{ state: 'accepted', cancelling: { costs: PENALTY } },
  });
  expect((await owedBy(nawaina, two.customer)).penalties).toEqual([]);
  // Said again with what the page shows now, five times.
  const key = randomUUID();
  const send = () => cancelShown(nawaina, two.customer, id, PENALTY, key);
  const answers = [...(await Promise.all([send(), send(), send(), send()])), await send()];
  for (const answer of answers) expect(answer).toMatchObject({ status: 200, body: { state: 'cancelled' } });
  const { penalties, owed } = await owedBy(nawaina, two.customer);
  expect([penalties.length, owed]).toEqual([1, PENALTY]);
});

test('AC-2 what has become cheaper meanwhile costs less than the page said', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two, FAR);
  await letTimePass(nawaina, id, 3 * MINUTE);
  expect(good(await cancelShown(nawaina, two.customer, id, PENALTY))).toMatchObject({
    ...{ state: 'cancelled', ending: { penalty: null } },
  });
});

test('AC-3 a captain who withdraws, a broken car and a search without a car cost nothing', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const withdrawn = await acceptedFrom(nawaina, two);
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, withdrawn, 4 * MINUTE);
  good(await act(nawaina, two.captain, withdrawn, 'withdraw'));
  // Nobody is there any more, so nobody can be let down.
  good(await cancelShown(nawaina, two.customer, withdrawn));
  expect(await isCancelled(two, withdrawn)).toBe(true);
  expect((await rideFor(nawaina, two.customer, withdrawn)).ending).toBeNull();

  const broken = await startedAfter(nawaina, two, 9);
  good(await act(nawaina, two.captain, broken, 'stop', { reason: 'car_broken' }));
  expect(await rideFor(nawaina, two.customer, broken)).toMatchObject({ state: 'cancelled', ending: null });
  good(await setAtWork(nawaina, two.captain, false));

  const { id } = await orderNow(nawaina, two.customer);
  await nawaina.query(`update rides set search_ends_at = clock_timestamp(), next_step_at = clock_timestamp()
    where id = '${id}'`);
  await expect
    .poll(async () => (await rideFor(nawaina, two.customer, id)).state, { timeout: 15_000 })
    .toBe('no_car');
  expect(await owedBy(nawaina, two.customer)).toEqual({ owed: 0, mustTalk: false, penalties: [] });
});

test('AC-3 giving up an order that was accepted three minutes ago does not end the ride: the app shows it with its cost', async () => {
  const { nawaina, both } = world;
  const two = await both();
  await works(nawaina, two.captain, HERE);
  const key = randomUUID();
  const quote = good(await quoteFor(nawaina, two.customer));
  const { id } = good(await order(nawaina, two.customer, quote.id, key)) as { id: string };
  good(await accept(nawaina, two.captain, (await ring(nawaina, two.captain)).id));
  good(await sendPosition(nawaina, two.captain, HERE));
  await letTimePass(nawaina, id, 3 * MINUTE);
  const giveUp = (orderKey: string) =>
    ask(nawaina, 'POST', 'rides/give-up', { token: two.customer.token, body: { orderKey } });
  expect(good(await giveUp(key))).toMatchObject({
    ride: { id, state: 'accepted', cancelling: { costs: PENALTY } },
  });
  expect((await owedBy(nawaina, two.customer)).penalties).toEqual([]);
  good(await cancelShown(nawaina, two.customer, id, PENALTY));

  // While it is free it ends, as before.
  const free = await both();
  await works(nawaina, free.captain, HERE);
  const other = randomUUID();
  const price = good(await quoteFor(nawaina, free.customer));
  good(await order(nawaina, free.customer, price.id, other));
  good(await accept(nawaina, free.captain, (await ring(nawaina, free.captain)).id));
  const ended = await ask(nawaina, 'POST', 'rides/give-up', {
    ...{ token: free.customer.token, body: { orderKey: other } },
  });
  expect(good(ended)).toMatchObject({ ride: { state: 'cancelled', ending: { penalty: null } } });
});
