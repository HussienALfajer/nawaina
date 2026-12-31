// S-027, AC-1 and AC-3: the two patterns that follow the car, and what is left of its places. Sentence 24 of what the
// owner approved.
import { rowsWith } from '@nawaina/test-environment/leaving';
import {
  act,
  at,
  type Captain,
  type Customer,
  cancel,
  FURTHER,
  good,
  HERE,
  letTimePass,
  newCaptain,
  newCustomer,
  north,
  type Point,
  rideIn,
  setAtWork,
  works,
} from '@nawaina/test-environment/rides';
import {
  DAY,
  letItLook,
  letTheWorldAge,
  MINUTE,
  openSignals,
  signalAt,
  wasAt,
  writtenAs,
} from '@nawaina/test-environment/signals';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Signals, startSignals } from './world.ts';

let world: Signals;
beforeAll(async () => {
  world = await startSignals();
}, 120_000);
afterAll(() => world?.close());

/** On the straight line from the pickup point to the destination, which is 1,130 m long. */
const onTheWay = (share: number): Point =>
  at(
    HERE.longitude + (FURTHER.longitude - HERE.longitude) * share,
    HERE.latitude + (FURTHER.latitude - HERE.latitude) * share,
  );
const both = async () => ({
  captain: await newCaptain(world.nawaina),
  customer: await newCustomer(world.nawaina),
});
type Two = { captain: Captain; customer: Customer };

/** The captain stands at the door, somebody gives the ride up, and the car drives so far towards the destination. */
async function driveAfter(two: Two, how: 'customer' | 'captain' | 'no-show' | 'far', share = 1) {
  const { nawaina } = world;
  const { captain, customer } = two;
  const { id } = await rideIn(nawaina, 'arrived', two, { to: FURTHER });
  if (how === 'far') good(await wasAt(nawaina, captain, north(HERE, 400), 0));
  if (how === 'captain') good(await act(nawaina, captain, id, 'withdraw', { reason: 'car_broken' }));
  if (how === 'no-show') {
    await letTimePass(nawaina, id, 10 * MINUTE);
    good(await wasAt(nawaina, captain, HERE));
    good(await act(nawaina, captain, id, 'no-show'));
  } else good(await cancel(nawaina, customer, id));
  if (how === 'captain') good(await setAtWork(nawaina, captain));
  for (const part of [0.3, 0.6, 1]) {
    good(await wasAt(nawaina, captain, onTheWay(share * part)));
  }
  return id;
}
const drives = (captain: Captain) => openSignals(world.nawaina, world.owner, captain, 'drives');

test('AC-1 and AC-3 three drives after a cancellation at the door make a signal; two and a short or an old one do not', async () => {
  const { nawaina, owner } = world;
  const [often, short, old, far] = [await both(), await both(), await both(), await both()];
  const rest = async ({ captain }: Two) => good(await setAtWork(nawaina, captain, false));
  await driveAfter(old, 'customer');
  await rest(old);
  await letTheWorldAge(nawaina, 16 * MINUTE);
  await letItLook(nawaina);
  await letTheWorldAge(nawaina, 14 * DAY);

  const rides: string[] = [];
  for (const how of ['customer', 'captain', 'no-show'] as const) {
    rides.push(await driveAfter(often, how));
    await rest(often);
    if (how !== 'no-show') {
      await driveAfter(old, 'customer');
      await rest(old);
    }
    // 1,130 m of 1,000 with the whole way, and 850 with three quarters of it.
    await driveAfter(short, 'customer', how === 'customer' ? 0.75 : 1);
    await rest(short);
    await driveAfter(far, how === 'customer' ? 'far' : 'customer');
    await rest(far);
    // The car has left the way before the next ride, and each is judged for itself.
    await letTheWorldAge(nawaina, 16 * MINUTE);
    await letItLook(nawaina);
  }
  await expect.poll(() => drives(often.captain), { timeout: 20_000 }).toHaveLength(1);
  for (const { captain } of [short, old, far]) expect(await drives(captain)).toEqual([]);
  const [signal] = await drives(often.captain);
  const { evidence } = await signalAt(nawaina, owner, signal?.id ?? '');
  expect(evidence.map(({ rideId }) => rideId)).toEqual(rides);
  for (const { metres } of evidence) {
    expect(Number(metres)).toBeGreaterThan(1_000);
    expect(Number(metres)).toBeLessThan(1_250);
  }
});

test('AC-3 what a captain drives while off work counts for nothing, also when work begins again within the 15 minutes', async () => {
  const { nawaina } = world;
  const [stopped, control] = [await both(), await both()];
  for (let time = 0; time < 3; time += 1) {
    const { id } = await rideIn(nawaina, 'arrived', stopped, { to: FURTHER });
    good(await cancel(nawaina, stopped.customer, id));
    good(await setAtWork(nawaina, stopped.captain, false));
    // Drives to where the customer wanted, and works again from there.
    good(await setAtWork(nawaina, stopped.captain));
    good(await wasAt(nawaina, stopped.captain, onTheWay(0.98)));
    good(await wasAt(nawaina, stopped.captain, onTheWay(1)));
    good(await setAtWork(nawaina, stopped.captain, false));
    // Somebody whose signal comes shows that the server has looked.
    await driveAfter(control, 'customer');
    good(await setAtWork(nawaina, control.captain, false));
    await letTheWorldAge(nawaina, 16 * MINUTE);
  }
  await letItLook(nawaina);
  await expect.poll(() => drives(control.captain), { timeout: 20_000 }).toHaveLength(1);
  expect(await drives(stopped.captain)).toEqual([]);
});

test('AC-3 the places after a cancellation are gone within the hour, and none is kept of a captain who is off work', async () => {
  const { nawaina } = world;
  const two = await both();
  // Nobody else of the tests was ever at these two.
  const [during, after] = [at(37.0453311, 36.5863137), at(37.0468713, 36.5867319)];
  const { id } = await rideIn(nawaina, 'arrived', two, { to: FURTHER });
  good(await cancel(nawaina, two.customer, id));
  good(await wasAt(nawaina, two.captain, during));
  good(await wasAt(nawaina, two.captain, onTheWay(0.9)));
  good(await setAtWork(nawaina, two.captain, false));
  await wasAt(nawaina, two.captain, after);
  expect(await rowsWith(nawaina, await writtenAs(nawaina, after))).toEqual([]);

  await letTheWorldAge(nawaina, 16 * MINUTE);
  await letItLook(nawaina);
  const words = await writtenAs(nawaina, during);
  await expect.poll(() => rowsWith(nawaina, words), { timeout: 20_000 }).toEqual([]);
  // The last place of whoever stopped working is no trace either.
  expect(await rowsWith(nawaina, await writtenAs(nawaina, onTheWay(0.9)))).toEqual([]);
});

test('AC-1 «a place that no car can reach»: three jumps above 200 km/h in an hour, or one place that the phone calls made up', async () => {
  const { nawaina, owner } = world;
  const [jumping, twice, slow, faked, honest] = await Promise.all(
    Array.from({ length: 5 }, () => newCaptain(nawaina)),
  );
  const away = north(HERE, 4_000);
  /** From one end to the other, one minute each: 240 km/h, and 150 with 2,500 m. */
  const jump = async (captain: Captain | undefined, times: number, place = away) => {
    if (!captain) throw new Error('There are five captains');
    await works(nawaina, captain, HERE);
    // Everything before was long ago.
    await nawaina.query(
      `update captain_work set place_at = place_at - interval '10 minutes' where captain_id = $1`,
      [captain.id],
    );
    for (let step = 0; step <= times; step += 1) {
      const where = step % 2 === 0 ? HERE : place;
      good(await wasAt(nawaina, captain, where, (times - step) * MINUTE));
    }
  };
  await jump(jumping, 3);
  await jump(twice, 2);
  await jump(slow, 3, north(HERE, 2_500));
  await jump(honest, 0);
  good(await wasAt(nawaina, honest as Captain, HERE, 0, false));
  await jump(faked, 0);
  good(await wasAt(nawaina, faked as Captain, HERE, 0, true));
  await letItLook(nawaina);
  const seen = (captain: Captain | undefined) => openSignals(nawaina, owner, captain as Captain, 'place');
  await expect.poll(() => seen(jumping), { timeout: 20_000 }).toHaveLength(1);
  expect(await seen(faked)).toHaveLength(1);
  for (const captain of [twice, slow, honest]) expect(await seen(captain)).toEqual([]);
  // Time and speed, and no place.
  const [signal] = await seen(jumping);
  const { evidence } = await signalAt(nawaina, owner, signal?.id ?? '');
  expect(evidence).toHaveLength(3);
  for (const { kmh } of evidence) expect(Number(kmh)).toBeGreaterThan(200);
  expect(JSON.stringify(evidence)).not.toMatch(/longitude|latitude|36\.6|37\.04/);
});
