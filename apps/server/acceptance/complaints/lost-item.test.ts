// S-026, AC-10: something was forgotten in the car.
import {
  casesOf,
  complaintsAt,
  type LostItem,
  letCasesAge,
  listedCase,
  lose,
  sayFound,
  writeFound,
  writeReturned,
} from '@nawaina/test-environment/complaints';
import {
  cancel,
  good,
  type Json,
  letTimePass,
  listen,
  orderNow,
  until,
} from '@nawaina/test-environment/rides';
import { panelSays } from '@nawaina/test-environment/safety';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { countedOf } from '../corrections/world.ts';
import { type Complaints, startComplaints } from './world.ts';

let world: Complaints;
beforeAll(async () => {
  world = await startComplaints();
}, 120_000);
afterAll(() => world?.close());

type Lost = Awaited<ReturnType<typeof lost>>;
const WORDS = 'حقيبة سوداء، في المقعد الخلفي';
async function lost() {
  const ride = await world.ride(150_00);
  const item = good(await lose(world.nawaina, ride.customer, ride.rideId, WORDS)) as LostItem;
  return { ...ride, item };
}
const ofCustomer = async ({ customer, rideId }: Lost) =>
  (await listedCase(world.nawaina, customer, 'customer', rideId)).lostItem;
const ofCaptain = async ({ captain, item }: Lost) =>
  (await casesOf(world.nawaina, captain, 'captain')).lostItems.find(({ id }) => id === item.id);
const ofTeam = async ({ item }: Lost) =>
  (await complaintsAt(world.nawaina, world.support)).lostItems.find(({ id }) => id === item.id);

test('AC-10 the captain is asked at once, answers in the app, and the customer and the team read it', async () => {
  const { nawaina } = world;
  const ride = await world.ride(150_00);
  const line = await listen(nawaina, ride.captain);
  const item = good(await lose(nawaina, ride.customer, ride.rideId, WORDS)) as LostItem;
  expect(item).toMatchObject({ state: 'asked', words: WORDS });
  await until(
    'the question on the phone',
    async () =>
      line.messages.some(({ data }) =>
        (data.cases as { lostItems?: Json[] } | undefined)?.lostItems?.some(({ id }) => id === item.id),
      ),
    3_000,
  );
  await line.close();
  const one = { ...ride, item };
  expect(await ofCaptain(one)).toMatchObject({ state: 'asked', words: WORDS });
  expect(await ofTeam(one)).toMatchObject({ state: 'asked' });
  // One open per ride, and the captain says it once.
  expect((await lose(nawaina, ride.customer, ride.rideId, 'مفاتيح')).status).toBe(409);
  const answers = await Promise.all(
    [true, false, true].map((found) => sayFound(nawaina, ride.captain, item.id, found)),
  );
  expect(countedOf(answers).counted).toBe(1);
  const state = (await ofCustomer(one))?.state;
  expect(['found', 'not_found']).toContain(state);
  expect(await ofTeam(one)).toMatchObject({ state });
  expect(await ofCaptain(one)).toMatchObject({ state });
});

test('AC-10 after an hour without an answer the team sees it, writes down what the captain says on the phone, and the customer reads it', async () => {
  const { nawaina, support, accountant } = world;
  for (const found of [true, false]) {
    const one = await lost();
    await letCasesAge(nawaina, 0.9);
    expect([(await ofCustomer(one))?.state, (await ofTeam(one))?.state]).toEqual(['asked', 'asked']);
    await letCasesAge(nawaina, 0.2);
    expect([(await ofCustomer(one))?.state, (await ofTeam(one))?.state]).toEqual(['late', 'late']);
    expect((await writeFound(nawaina, accountant, one.item.id, found)).status).toBe(403);
    good(await writeFound(nawaina, support, one.item.id, found));
    const state = found ? 'found' : 'not_found';
    expect([(await ofCustomer(one))?.state, (await ofCaptain(one))?.state]).toEqual([state, state]);
    // The app of the captain wakes up too late.
    expect((await sayFound(nawaina, one.captain, one.item.id, !found)).status).toBe(409);
  }
});

test('AC-10 the return is written down by the team, once, only of something that was found, and read by both', async () => {
  const { nawaina, support } = world;
  const one = await lost();
  expect((await writeReturned(nawaina, support, one.item.id)).status).toBe(409);
  good(await sayFound(nawaina, one.captain, one.item.id, true));
  expect(
    countedOf(await Promise.all([1, 2, 3].map(() => writeReturned(nawaina, support, one.item.id)))).counted,
  ).toBe(1);
  expect([(await ofCustomer(one))?.state, (await ofCaptain(one))?.state]).toEqual(['returned', 'returned']);
  const gone = await lost();
  good(await sayFound(nawaina, gone.captain, gone.item.id, false));
  expect((await writeReturned(nawaina, support, gone.item.id)).status).toBe(409);
});

test('AC-10 the same rides count as for a complaint, and only their own two people', async () => {
  const { nawaina } = world;
  const both = await world.both();
  const { id } = await orderNow(nawaina, both.customer);
  good(await cancel(nawaina, both.customer, id));
  expect((await lose(nawaina, both.customer, id, WORDS)).status).toBe(409);
  const old = await world.ride(150_00);
  await letTimePass(nawaina, old.rideId, 8 * 24 * 3_600);
  expect((await lose(nawaina, old.customer, old.rideId, WORDS)).status).toBe(409);
  expect((await listedCase(nawaina, old.customer, 'customer', old.rideId)).helpUntil).toBeNull();
  const one = await lost();
  expect((await listedCase(nawaina, one.customer, 'customer', one.rideId)).helpUntil).toBeTruthy();
  // A captain asks for nothing here, and a stranger is told nothing.
  expect((await lose(nawaina, one.captain, one.rideId, WORDS)).status).toBe(404);
  expect((await lose(nawaina, both.customer, one.rideId, WORDS)).status).toBe(404);
  expect((await sayFound(nawaina, both.captain, one.item.id, true)).status).toBe(404);
  expect((await sayFound(nawaina, one.customer, one.item.id, true)).status).toBe(404);
  expect((await lose(nawaina, one.customer, one.rideId, ' ')).status).toBe(400);
  expect((await panelSays(nawaina, world.accountant, 'GET', 'complaints')).status).toBe(403);
});
