// S-021, AC-13: the team finds the captains who are paused, below zero or low, and whoever needs attention stands first.

import { office } from '@nawaina/test-environment/captains';
import { drive, letMidnightPass } from '@nawaina/test-environment/commission';
import { topUp } from '@nawaina/test-environment/money';
import { ask } from '@nawaina/test-environment/phones';
import { good } from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type CommissionWorld, startCommission } from './world.ts';

type Row = { id: string; balance: number; commissionToday: number; state: string; plate: string };
type Page = {
  captains: Row[];
  counts: { all: number; paused: number; belowZero: number; low: number };
  sums: { commissionToday: number; commissionYesterday: number; wouldBeToday: number };
  terms: { isFree: boolean; freeUntil: string | null };
};
let world: CommissionWorld;
let accountant: Staff;
type Both = Awaited<ReturnType<CommissionWorld['both']>>;
const who = {} as Record<'paused' | 'deepest' | 'belowZero' | 'low' | 'enough', Both>;

beforeAll(async () => {
  world = await startCommission();
  const { nawaina, agent } = world;
  accountant = await openAccount(nawaina, 'accountant');
  for (const name of ['enough', 'low', 'belowZero', 'deepest', 'paused'] as const) {
    who[name] = await world.both();
  }
  const costs = async (both: Both, price: number) => {
    await world.price(price);
    return drive(nawaina, both);
  };
  await topUp(nawaina, agent, who.enough.captain, 300_00);
  await costs(who.enough, 150_00);
  await topUp(nawaina, agent, who.low.captain, 50_00);
  await costs(who.low, 250_00);
  await costs(who.belowZero, 150_00);
  // The lowest balance of all, and a top-up after it: requests come, so somebody else needs attention first.
  await world.terms({ capRide: 1_000_00, capDay: 1_000_00 });
  await costs(who.deepest, 3_000_00);
  await topUp(nawaina, agent, who.deepest.captain, 10_00);
  await costs(who.paused, 2_000_00);
  await world.terms();
}, 180_000);
afterAll(() => world?.close());

const read = async (query = '', staff: Pick<Staff, 'cookie'> = accountant) =>
  good(await office(world.nawaina, staff, 'GET', `money${query}`)) as unknown as Page;

test('AC-13 whoever needs attention stands first, each with the state that the captain reads too', async () => {
  const { captains, counts } = await read();
  expect(captains.map(({ id, state, balance }) => [id, state, balance])).toEqual([
    [who.paused.captain.id, 'paused', -200_00],
    [who.deepest.captain.id, 'belowZero', -290_00],
    [who.belowZero.captain.id, 'belowZero', -15_00],
    [who.low.captain.id, 'low', 25_00],
    [who.enough.captain.id, 'enough', 285_00],
  ]);
  expect(counts).toEqual({ all: 5, paused: 1, belowZero: 2, low: 1 });
  for (const { captain } of Object.values(who)) {
    const { money } = good(await ask(world.nawaina, 'GET', 'captain/work', { token: captain.token }));
    const { standing } = money as { standing: { state: string } };
    expect(standing.state).toBe(captains.find(({ id }) => id === captain.id)?.state);
  }
});

test('AC-13 the panel filters them, and finds one by the plate within a filter', async () => {
  const shown = async (query: string) => (await read(query)).captains.map(({ id }) => id);
  expect(await shown('?show=paused')).toEqual([who.paused.captain.id]);
  expect(await shown('?show=belowZero')).toEqual([who.deepest.captain.id, who.belowZero.captain.id]);
  expect(await shown('?show=low')).toEqual([who.low.captain.id]);
  const plate = who.belowZero.captain.plate.split(' ')[1];
  expect(await shown(`?show=belowZero&find=${plate}`)).toEqual([who.belowZero.captain.id]);
  expect(await shown(`?show=paused&find=${plate}`)).toEqual([]);
  expect((await office(world.nawaina, accountant, 'GET', 'money?show=nobody')).status).toBe(400);
});

test('AC-13 today counts today and yesterday yesterday, by the day of the ride', async () => {
  const { nawaina } = world;
  const before = await read();
  expect(before.sums).toMatchObject({ commissionToday: 555_00, commissionYesterday: 0 });
  expect(before.captains.map(({ commissionToday }) => commissionToday)).toEqual([
    200_00, 300_00, 15_00, 25_00, 15_00,
  ]);
  await letMidnightPass(nawaina, who.enough.captain);
  const after = await read();
  expect(after.sums).toMatchObject({ commissionToday: 540_00, commissionYesterday: 15_00 });
  expect(after.terms).toEqual({ isFree: false, freeUntil: null });
});

test('AC-13 the page of one captain says the caps, and the team reads what the captain reads', async () => {
  const { captain } = who.belowZero;
  const theirs = good(await ask(world.nawaina, 'GET', 'captain/balance', { token: captain.token }));
  const ours = good(await office(world.nawaina, accountant, 'GET', `captains/${captain.id}/balance`));
  const { now: _, ...same } = theirs;
  expect(ours).toMatchObject(same);
  expect(ours).toMatchObject({
    caps: { day: { taken: 15_00, cap: 200_00 } },
    standing: { state: 'belowZero' },
  });
});

test('AC-13 while it is free the page says what it would have been', async () => {
  await world.terms({ isFree: true });
  await world.price(150_00);
  await drive(world.nawaina, who.enough);
  const { sums, terms, counts } = await read();
  expect(sums.wouldBeToday).toBe(15_00);
  expect(terms).toEqual({ isFree: true, freeUntil: null });
  expect(counts.paused).toBe(0);
  await world.terms();
});
