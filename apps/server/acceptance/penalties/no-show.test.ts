// S-028, AC-7: a customer who did not come, and a captain who can show that they were there. Sentence 7 of what the
// owner approved.
import { acceptedFrom, owedBy, promisedSeconds, rideAt, rideFor } from '@nawaina/test-environment/penalties';
import {
  act,
  around,
  good,
  HERE,
  letTimePass,
  marksOf,
  north,
  setAtWork,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

const MINUTE = 60;
type Two = Awaited<ReturnType<Penalties['both']>>;
/** Both pages say the same: why there is none, or the penalty. */
async function endingOf(two: Two, id: string) {
  const { nawaina } = world;
  const [forCustomer, forCaptain] = [
    await rideFor(nawaina, two.customer, id),
    await rideAt(nawaina, two.captain),
  ];
  expect(forCustomer.state).toBe('no_show');
  expect(forCaptain.ending?.why).toBe(forCustomer.ending?.why);
  expect(forCaptain.ending?.penalty?.amount).toBe(forCustomer.ending?.penalty?.amount);
  good(await setAtWork(nawaina, two.captain, false));
  return forCustomer;
}

test('AC-7 RIDE-31 after the free minutes at the door it is the penalty alone, never a waiting with it', async () => {
  const { nawaina, both, balanceOf } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  // Long enough for a waiting of 30.
  await letTimePass(nawaina, id, 11 * MINUTE);
  expect((await rideFor(nawaina, two.customer, id)).waiting?.amount).toBe(30_00);
  good(await act(nawaina, two.captain, id, 'no-show'));
  expect(await endingOf(two, id)).toMatchObject({
    ...{ ending: { why: null, penalty: { why: 'no_show', amount: 50_00, state: 'open' } } },
    cash: { waiting: 0, due: 0 },
  });
  expect(await owedBy(nawaina, two.customer)).toMatchObject({ owed: 50_00 });
  // Written down for the captain, and not paid by anybody yet.
  expect(await balanceOf(two.captain)).toBe(0);
  const prices = await nawaina.query('select why from ride_prices where ride_id = $1', [id]);
  expect(prices).toEqual([{ why: 'order' }]);
});

test('AC-7 from 400 m away the ride ends without a penalty', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  await letTimePass(nawaina, id, 6 * MINUTE);
  good(await act(nawaina, two.captain, id, 'no-show', { place: north(HERE, 400) }));
  expect((await endingOf(two, id)).ending).toMatchObject({ why: 'place', penalty: null });
});

test('AC-7 a phone that does not know its place, now or at the arrival, gets none', async () => {
  const { nawaina, both } = world;
  for (const [arrival, leaving] of [
    [{}, { place: null, accuracy: null }],
    [{}, { accuracy: 700 }],
    [{ accuracy: 700 }, {}],
  ] as const) {
    const two = await both();
    const id = await acceptedFrom(nawaina, two);
    good(await act(nawaina, two.captain, id, 'arrive', arrival));
    await letTimePass(nawaina, id, 6 * MINUTE);
    good(await act(nawaina, two.captain, id, 'no-show', leaving));
    expect((await endingOf(two, id)).ending).toMatchObject({ why: 'place', penalty: null });
  }
});

test('AC-7 taken over late with a mark it ends without one', async () => {
  const { nawaina, both } = world;
  const far = await both();
  const id = await acceptedFrom(nawaina, far);
  await letTimePass(nawaina, id, 40 * MINUTE);
  good(await act(nawaina, far.captain, id, 'arrive', { ago: 39 * MINUTE, place: north(HERE, 400) }));
  expect(await marksOf(nawaina, id)).toEqual(['late_too_far']);
  good(await act(nawaina, far.captain, id, 'no-show', { ago: 30 * MINUTE }));
  expect((await endingOf(far, id)).ending?.penalty).toBeNull();

  const early = await both();
  const other = await acceptedFrom(nawaina, early);
  good(await act(nawaina, early.captain, other, 'arrive'));
  await letTimePass(nawaina, other, 20 * MINUTE);
  // Left after two minutes, and said so eighteen minutes later.
  good(await act(nawaina, early.captain, other, 'no-show', { ago: 18 * MINUTE }));
  expect(await marksOf(nawaina, other)).toEqual(['late_too_early']);
  expect((await endingOf(early, other)).ending?.penalty).toBeNull();
  expect(await owedBy(nawaina, early.customer)).toMatchObject({ owed: 0 });
});

test('AC-7 who left without internet after the free minutes gets it: we knew of the arrival', async () => {
  const { nawaina, both } = world;
  const two = await both();
  const id = await acceptedFrom(nawaina, two);
  good(await act(nawaina, two.captain, id, 'arrive'));
  await letTimePass(nawaina, id, 30 * MINUTE);
  good(await act(nawaina, two.captain, id, 'no-show', { ago: 20 * MINUTE }));
  expect((await endingOf(two, id)).ending).toMatchObject({ why: null, penalty: { amount: 50_00 } });
});

test('AC-7 a captain who came 5:01 after the promised time gets none, and one who came at 4:50 does', async () => {
  const { nawaina, both } = world;
  for (const [late, why] of [
    [5 * MINUTE + 1, 'late'],
    [4 * MINUTE + 50, null],
  ] as const) {
    const two = await both();
    const id = await acceptedFrom(nawaina, two, around(5));
    await letTimePass(nawaina, id, (await promisedSeconds(nawaina, id)) + late);
    good(await act(nawaina, two.captain, id, 'arrive'));
    await letTimePass(nawaina, id, 6 * MINUTE);
    good(await act(nawaina, two.captain, id, 'no-show'));
    const { ending } = await endingOf(two, id);
    expect(ending?.why).toBe(why);
    expect(ending?.penalty?.amount).toBe(why ? undefined : 50_00);
  }
});

test('AC-7 the penalty is whole tens of the opening amount, and at least 10', async () => {
  const { nawaina, both, costs } = world;
  for (const [opening, amount] of [
    [57_00, 50_00],
    [3_00, 10_00],
    [120_00, 120_00],
  ] as const) {
    await costs(160_00, opening);
    const two = await both();
    const id = await acceptedFrom(nawaina, two);
    good(await act(nawaina, two.captain, id, 'arrive'));
    await letTimePass(nawaina, id, 6 * MINUTE);
    good(await act(nawaina, two.captain, id, 'no-show'));
    expect((await endingOf(two, id)).ending?.penalty?.amount).toBe(amount);
  }
  await costs(160_00);
});
