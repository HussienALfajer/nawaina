// S-021, AC-6: while it is free nothing is taken, and a captain sees what it would have been. Sentence 14 of what the
// owner approved.
import {
  drive,
  letMidnightPass,
  offered,
  standingOf,
  takeAndStart,
  takenFor,
} from '@nawaina/test-environment/commission';
import { topUp } from '@nawaina/test-environment/money';
import { ask } from '@nawaina/test-environment/phones';
import { act, good, setAtWork, THERE } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

let world: CommissionWorld;
beforeAll(async () => {
  world = await startCommission();
}, 120_000);
afterAll(() => world?.close());
beforeEach(() => world.terms({ isFree: true }));

type Both = Awaited<ReturnType<CommissionWorld['both']>>;
const balance = async ({ captain }: Both) =>
  good(await ask(world.nawaina, 'GET', 'captain/balance', { token: captain.token })) as {
    balance: number;
    lines: unknown[];
    free: { rides: number; wouldBe: number } | null;
  };
const rideAt = async (both: Both, price: number) => {
  await world.price(price);
  return drive(world.nawaina, both);
};

test('AC-6 a new Nawaina begins free, without an end', async () => {
  const { nawaina } = world;
  const terms = await nawaina.query<{ waived: boolean; starts: string }>(
    `select is_waived as waived, starts_at::text as starts from commission_terms order by starts_at limit 1`,
  );
  expect(terms).toEqual([{ waived: true, starts: '-infinity' }]);
});

test('AC-6 nothing is posted, and the sum it would have been stays under the same caps', async () => {
  const both = await world.both();
  const first = await rideAt(both, 1_200_00);
  expect(first.offer.commission).toMatchObject({ amount: 0, wouldBe: 100_00, isFree: true, limit: 'ride' });
  expect(first.receipt).toMatchObject({ amount: 0, wouldBe: 100_00, isFree: true });
  await rideAt(both, 920_00);
  const third = await rideAt(both, 150_00);
  expect(third.receipt).toMatchObject({ amount: 0, wouldBe: 8_00, limit: 'day', left: 8_00 });
  expect((await rideAt(both, 150_00)).receipt.wouldBe).toBe(0);
  for (const { rideId } of [first, third]) {
    expect(await takenFor(world.nawaina, rideId)).toEqual({ entries: 0, amount: 0 });
  }
  expect(await world.balanceOf(both.captain)).toBe(0);
  expect(await balance(both)).toMatchObject({ balance: 0, lines: [], free: { rides: 4, wouldBe: 200_00 } });
});

test('AC-6 a captain is never paused while it is free, and a balance stays as it is', async () => {
  const both = await world.both();
  await world.terms();
  await rideAt(both, 1_200_00);
  await rideAt(both, 1_200_00);
  expect(await standingOf(world.nawaina, both.captain)).toMatchObject({ state: 'paused' });
  await world.terms({ isFree: true });
  expect(await standingOf(world.nawaina, both.captain)).toMatchObject({ state: 'free', freeUntil: null });
  await rideAt(both, 150_00);
  expect(await world.balanceOf(both.captain)).toBe(-200_00);
  await topUp(world.nawaina, world.agent, both.captain, 50_00);
  expect(await world.balanceOf(both.captain)).toBe(-150_00);
});

test('AC-6 a ride ordered before the end of the free period stays free, and the next one costs', async () => {
  const { nawaina } = world;
  const both = await world.both();
  await world.price(1_200_00);
  const found = await offered(nawaina, both);
  await takeAndStart(nawaina, both, found);
  await world.terms();
  good(await act(nawaina, both.captain, found.rideId, 'finish', { place: THERE, received: 1_200_00 }));
  expect(await takenFor(nawaina, found.rideId)).toEqual({ entries: 0, amount: 0 });
  await setAtWork(nawaina, both.captain, false);
  // Free rides took nothing, so they leave the caps of the others alone.
  await drive(nawaina, both);
  const next = await drive(nawaina, both);
  expect(next.receipt).toMatchObject({ amount: 100_00, isFree: false });
  await letMidnightPass(nawaina, both.captain);
  expect(await world.balanceOf(both.captain)).toBe(-200_00);
});
