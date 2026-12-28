// S-012, AC-16 and AC-17: what happened without internet, and the state on two ways. Sentence 19 of what
// the owner approved.
import { randomUUID } from 'node:crypto';
import {
  accept,
  act,
  around,
  type Captain,
  type Customer,
  cancel,
  clearStreets,
  eventsOf,
  good,
  HERE,
  type Json,
  letTimePass,
  listen,
  marksOf,
  newCaptain,
  newCustomer,
  north,
  orderNow,
  rideIn,
  rideOf,
  ring,
  sendPosition,
  signInAgain,
  THERE,
  until,
  workOf,
  works,
} from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from './world.ts';

let world: Rides;
let customer: Customer;
let captain: Captain;
beforeAll(async () => {
  world = await startRides();
  [customer, captain] = await Promise.all([newCustomer(world.nawaina), newCaptain(world.nawaina)]);
});
afterAll(() => world?.close());
beforeEach(() => clearStreets(world.nawaina));

const theRide = async (id: string) => good(await rideOf(world.nawaina, customer, id));
const MINUTE = 60;
/** The phone of these tests is 20 minutes ahead. */
const clock = 20 * MINUTE;
/** Within the seconds that the test itself needed. */
const expectAgo = (moment: Date | string | undefined, minutes: number) => {
  const ago = (Date.now() - new Date(moment ?? 0).getTime()) / 60_000;
  expect(ago).toBeGreaterThan(minutes - 0.05);
  expect(ago).toBeLessThan(minutes + 0.3);
};

test('AC-16 arrival, start and end an hour late from a phone with a wrong clock: completed, at the right times', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  // Accepted 75 minutes ago, and silent since then.
  await letTimePass(nawaina, id, 75 * MINUTE);
  const { code } = await theRide(id);
  good(await act(nawaina, captain, id, 'arrive', { ago: 60 * MINUTE, clock }));
  good(await act(nawaina, captain, id, 'start', { ago: 57 * MINUTE, clock, code }));
  good(await act(nawaina, captain, id, 'finish', { ago: 45 * MINUTE, clock, place: THERE, received: price }));
  const ride = await theRide(id);
  expect(ride).toMatchObject({ state: 'completed', receipt: { price, received: price } });
  const steps = Object.fromEntries(
    (ride.steps as { state: string; at: string }[]).map(({ state, at }) => [state, at]),
  );
  expectAgo(steps.accepted, 75);
  expectAgo(steps.arrived, 60);
  expectAgo(steps.in_progress, 57);
  expectAgo(steps.completed, 45);
  // Both times are kept.
  for (const { to, sent } of await eventsOf(nawaina, id)) {
    if (to === 'arrived' || to === 'in_progress' || to === 'completed') expectAgo(sent, 0);
  }
  expect(await marksOf(nawaina, id)).toEqual([]);
});

test('AC-16 a late arrival that was too far away is taken over and marked, and so is a no-show that was too early', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  await letTimePass(nawaina, id, 75 * MINUTE);
  good(await act(nawaina, captain, id, 'arrive', { ago: 60 * MINUTE, clock, place: north(HERE, 400) }));
  expect((await theRide(id)).state).toBe('arrived');
  expect(await marksOf(nawaina, id)).toEqual(['late_too_far']);
  good(await act(nawaina, captain, id, 'no-show', { ago: 58 * MINUTE, clock }));
  expect((await theRide(id)).state).toBe('no_show');
  expect(await marksOf(nawaina, id)).toEqual(['late_too_far', 'late_too_early']);
});

test('AC-16 whoever was heard at that time cannot say that it happened late', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  await letTimePass(nawaina, id, 30 * MINUTE);
  good(await sendPosition(nawaina, captain, north(HERE, 400)));
  await letTimePass(nawaina, id, 20 * MINUTE);
  const place = north(HERE, 400);
  const answer = await act(nawaina, captain, id, 'arrive', { ago: 20 * MINUTE, place });
  expect(answer).toMatchObject({ status: 409, body: { code: 'too_far' } });
  expect((await theRide(id)).state).toBe('accepted');
});

test('AC-16 cancelled meanwhile: it stays cancelled and holds the late actions and the amount beside it', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  await letTimePass(nawaina, id, 75 * MINUTE);
  const { code } = await theRide(id);
  good(await cancel(nawaina, customer, id));
  const before = await theRide(id);
  const key = randomUUID();
  // A phone that repeats a request says the same time again.
  const [now, happenedAt] = [0, 45 * MINUTE].map((ago) =>
    new Date(Date.now() + (clock - ago) * 1_000).toISOString(),
  );
  const finish = { place: THERE, received: price, key, happenedAt, sentAt: now };
  const answers = [
    await act(nawaina, captain, id, 'arrive', { ago: 60 * MINUTE, clock }),
    await act(nawaina, captain, id, 'start', { ago: 57 * MINUTE, clock, code }),
    await act(nawaina, captain, id, 'finish', finish),
  ];
  // The captain is told that it had ended.
  for (const answer of answers) {
    expect(answer).toMatchObject({ status: 200, body: { id, state: 'cancelled' } });
  }
  expect(await theRide(id)).toMatchObject({ ...{ state: 'cancelled', receipt: null }, steps: before.steps });
  const lines = (await eventsOf(nawaina, id)).filter(({ kind }) => kind.startsWith('late_'));
  expect(lines.map(({ kind }) => kind)).toEqual(['late_arrive', 'late_start', 'late_finish']);
  for (const [index, minutes] of [60, 57, 45].entries()) expectAgo(lines[index]?.happened, minutes);
  const [amount] = await nawaina.query<{ details: Json }>(
    `select details from ride_events where ride_id = $1 and kind = 'late_finish'`,
    [id],
  );
  expect(amount?.details).toMatchObject({ received: price });
  expect(await marksOf(nawaina, id)).toEqual(['late_after_end']);
  // Said again, it is not written again.
  const written = await eventsOf(nawaina, id);
  expect((await act(nawaina, captain, id, 'finish', finish)).status).toBe(200);
  expect(await eventsOf(nawaina, id)).toEqual(written);
});

test('AC-16 the last late step may be only seconds old: its amount is written down all the same', async () => {
  const { nawaina } = world;
  const { id, price } = await rideIn(nawaina, 'accepted', { customer, captain });
  await letTimePass(nawaina, id, 30 * MINUTE);
  good(await cancel(nawaina, customer, id));
  // Without a late step before it, a ride that has ended takes nothing.
  expect((await act(nawaina, captain, id, 'finish', { place: THERE, received: price })).status).toBe(409);
  good(await act(nawaina, captain, id, 'arrive', { ago: 20 * MINUTE }));
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  const [amount] = await nawaina.query<{ details: Json }>(
    `select details from ride_events where ride_id = $1 and kind = 'late_finish'`,
    [id],
  );
  expect(amount?.details).toMatchObject({ received: price });
});

/** The states in the order of an ordinary ride. */
const ORDER = ['searching', 'accepted', 'arrived', 'in_progress', 'completed'];

test('AC-17 the open connection and the phone that asks see the same ride, and versions only grow', async () => {
  const { nawaina } = world;
  await works(nawaina, captain, around(1));
  const live = await listen(nawaina, customer);
  expect(live.status).toBe(200);
  const seen: Json[] = [];
  let isOver = false;
  // Three phones that ask as often as they can.
  const asking = (async (id: Promise<string>) => {
    const ride = await id;
    while (!isOver) seen.push(await theRide(ride));
  }).bind(null);
  let known = (_: string) => {};
  const id = new Promise<string>((done) => {
    known = done;
  });
  const phones = [asking(id), asking(id), asking(id)];
  const ride = await orderNow(nawaina, customer);
  known(ride.id);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  for (const place of [around(0)]) good(await sendPosition(nawaina, captain, place));
  good(await act(nawaina, captain, ride.id, 'arrive'));
  const { code } = await theRide(ride.id);
  good(await act(nawaina, captain, ride.id, 'start', { code }));
  good(await act(nawaina, captain, ride.id, 'finish', { place: THERE, received: ride.price }));
  const last = await theRide(ride.id);
  await until('the end over the open connection', async () =>
    live.messages.some(({ data }) => (data.ride as Json | null)?.state === 'completed'),
  );
  isOver = true;
  await Promise.all(phones);
  await live.close();

  const pushed = live.messages.flatMap(({ data }) => (data.ride ? [data.ride as Json] : []));
  const timeless = ({ now: _, ...rest }: Json) => rest;
  expect(timeless(pushed.at(-1) ?? {})).toEqual(timeless(last));
  const versions = pushed.map(({ version }) => Number(version));
  expect(versions).toEqual([...versions].sort((one, other) => one - other));
  // One version is one state of the ride, whichever way it came, and a higher one is never an older state.
  const byVersion = new Map<number, string>();
  for (const one of [...pushed, ...seen]) {
    const { version, state, price, code: shownCode } = one;
    const what = JSON.stringify({ state, price, shownCode });
    expect(byVersion.get(Number(version)) ?? what).toBe(what);
    byVersion.set(Number(version), what);
  }
  const states = [...byVersion]
    .sort(([one], [other]) => one - other)
    .map(([, what]) => ORDER.indexOf(JSON.parse(what).state));
  expect(states).toEqual([...states].sort((one, other) => one - other));
});

test('AC-17 after the connection broke, asking shows the same ride, and a new connection begins with it', async () => {
  const { nawaina } = world;
  const { id } = await rideIn(nawaina, 'arrived', { customer, captain });
  const [forCustomer, forCaptain] = [await listen(nawaina, customer), await listen(nawaina, captain)];
  await until('the first state', async () => forCustomer.messages.length && forCaptain.messages.length);
  await nawaina.stopServer();
  await until('the end of both connections', async () => !forCustomer.isOpen() && !forCaptain.isOpen());
  await nawaina.startServer();
  const asked = await theRide(id);
  expect(asked.state).toBe('arrived');
  expect(forCustomer.messages.at(-1)?.data.ride).toMatchObject({ version: asked.version });

  const again = await listen(nawaina, customer);
  await until('the state', async () => again.messages.length);
  expect(again.messages[0]?.data.ride).toMatchObject({ id, state: 'arrived', version: asked.version });
  // And it is alive: what the captain does arrives by itself.
  good(await act(nawaina, captain, id, 'start', { code: asked.code }));
  await until('the start', async () =>
    again.messages.some(({ data }) => (data.ride as Json | null)?.state === 'in_progress'),
  );
  await again.close();
});

test('AC-17 an offer, its end and a cancelled ride reach the captain over the open connection', async () => {
  const { nawaina } = world;
  await works(nawaina, captain, HERE);
  const live = await listen(nawaina, captain);
  const last = () => live.messages.at(-1)?.data ?? {};
  const { id } = await orderNow(nawaina, customer);
  await until('the offer', async () => last().offer);
  good(await cancel(nawaina, customer, id));
  await until('the end of the offer', async () => last().offer === null);
  expect(last().lastOffer).toMatchObject({ answer: 'cancelled' });

  const second = await orderNow(nawaina, customer);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  good(await cancel(nawaina, customer, second.id));
  await until('the cancelled ride', async () => (last().ride as Json | null)?.state === 'cancelled');
  expect(good(await workOf(nawaina, captain)).ride).toMatchObject({ id: second.id, state: 'cancelled' });

  // A phone that was signed out hears nothing more.
  const token = await signInAgain(nawaina, captain, 'captain');
  captain = { ...captain, token };
  await orderNow(nawaina, customer);
  await until('the end of the old connection', async () => !live.isOpen());
  const { length } = live.messages;
  expect(live.messages.slice(length - 1)[0]?.data.offer ?? null).toBeNull();
  await live.close();
});
