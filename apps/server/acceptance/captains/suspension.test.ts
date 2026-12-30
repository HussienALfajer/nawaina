// S-018, AC-4 to AC-6: a suspension during a search and during a ride, and what the captain reads of it.
import { randomUUID } from 'node:crypto';
import type { TestEnvironment } from '@nawaina/test-environment';
import { good, linesOf, office } from '@nawaina/test-environment/captains';
import { ask } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  around,
  cancel,
  changeSetting,
  clearStreets,
  HERE,
  listen,
  newCaptain,
  newCustomer,
  offerOf,
  orderNow,
  rideIn,
  rideOf,
  ring,
  sendPosition,
  setAtWork,
  sleep,
  THERE,
  until,
  works,
} from '@nawaina/test-environment/rides';
import { openAccount, type Staff } from '@nawaina/test-environment/staff';
import { nowOf, restore, suspend, suspensionOf } from '@nawaina/test-environment/working';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startWorkingOffice } from './world.ts';

let nawaina: TestEnvironment;
let reviewer: Staff;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ nawaina, reviewer, close } = await startWorkingOffice());
});
afterAll(() => close?.());
beforeEach(() => clearStreets(nawaina));

const REASON = 'طلب مبلغًا فوق السعر في رحلتين هذا الأسبوع.';

test('AC-4 an open offer goes to the next, and none comes from that moment', async () => {
  // One after another, or all of them would ring already.
  await changeSetting(nawaina, 'captainsPerRound', 1);
  const [stopped, next] = [await newCaptain(nawaina), await newCaptain(nawaina)];
  await works(nawaina, stopped, HERE);
  await works(nawaina, next, around(3));
  const customer = await newCustomer(nawaina);
  await orderNow(nawaina, customer);
  const offer = await ring(nawaina, stopped);

  good(await suspend(nawaina, reviewer, stopped, REASON));
  expect(await nowOf(nawaina, stopped)).toMatchObject({
    ...{ atWork: false, offer: null, suspension: { reason: REASON, paper: null, appeal: null } },
  });
  const passedOn = await ring(nawaina, next);
  // It did not wait until the first one had run out.
  expect(Date.parse(passedOn.endsAt)).toBeGreaterThan(Date.parse(offer.endsAt));
  const [{ early } = { early: false }] = await nawaina.query<{ early: boolean }>(
    `select sent_at < $2::timestamptz as early from ride_offers where id = $1`,
    [passedOn.id, offer.endsAt],
  );
  expect(early).toBe(true);
  expect((await accept(nawaina, stopped, offer.id)).status).toBeGreaterThanOrEqual(400);
  good(await accept(nawaina, next, passedOn.id));

  expect(await setAtWork(nawaina, stopped)).toMatchObject({ status: 409, body: { code: 'suspended' } });
  await sendPosition(nawaina, stopped, HERE);
  const { id: later } = await orderNow(nawaina, await newCustomer(nawaina));
  await sleep(3_000);
  expect(await offerOf(nawaina, stopped)).toBeNull();
  expect(
    await nawaina.query('select from ride_offers where ride_id = $1 and captain_id = $2', [
      later,
      stopped.id,
    ]),
  ).toHaveLength(0);
  await changeSetting(nawaina, 'captainsPerRound', 3);
});

test('AC-4 the other captain of the car can start at once', async () => {
  const [first, second] = [await newCaptain(nawaina), await newCaptain(nawaina)];
  await nawaina.query('update captains set plate = $1 where id = $2', [first.plate, second.id]);
  good(await setAtWork(nawaina, first));
  expect(await setAtWork(nawaina, second)).toMatchObject({ body: { code: 'car_busy' } });
  good(await suspend(nawaina, reviewer, first));
  good(await setAtWork(nawaina, second));
});

test('AC-4 the database refuses a start and an offer to a suspended captain by itself', async () => {
  const captain = await newCaptain(nawaina);
  good(await setAtWork(nawaina, captain));
  good(await suspend(nawaina, reviewer, captain));
  await expect(
    nawaina.query('update captain_work set at_work_since = now() where captain_id = $1', [captain.id]),
  ).rejects.toThrow();
  // Work goes on for nobody by a mistake of the server either.
  const { id } = await orderNow(nawaina, await newCustomer(nawaina));
  await expect(
    nawaina.query(
      `insert into ride_offers (ride_id, search, round, captain_id, ends_at, metres, seconds)
       values ($1, 1, 1, $2, clock_timestamp() + interval '15 seconds', 5, 5)`,
      [id, captain.id],
    ),
  ).rejects.toThrow(/suspended/);
});

test('AC-4 «اقبل» and a suspension at the same moment: the ride is on, or the captain is off', async () => {
  for (let round = 0; round < 8; round += 1) {
    const captain = await newCaptain(nawaina);
    const customer = await newCustomer(nawaina);
    await works(nawaina, captain, HERE);
    const { id } = await orderNow(nawaina, customer);
    const offer = await ring(nawaina, captain);
    const [accepted, suspended] = await Promise.all([
      accept(nawaina, captain, offer.id),
      suspend(nawaina, reviewer, captain),
    ]);
    good(suspended);
    const ride = good(await rideOf(nawaina, customer, id));
    const now = await nowOf(nawaina, captain);
    if (accepted.status < 300) {
      expect(ride.state).toBe('accepted');
      expect(now).toMatchObject({ atWork: true, suspension: null, ride: { id } });
      good(await act(nawaina, captain, id, 'withdraw'));
    } else expect(ride.state).not.toBe('accepted');
    expect(await nowOf(nawaina, captain)).toMatchObject({
      ...{ atWork: false, offer: null, suspension: { reason: REASON } },
    });
    await cancel(nawaina, customer, id);
  }
});

test('AC-5 a ride runs to its receipt, and the news come only then', async () => {
  const captain = await newCaptain(nawaina);
  const customer = await newCustomer(nawaina);
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  const live = await listen(nawaina, captain);
  good(await suspend(nawaina, reviewer, captain, REASON));
  await sleep(3_500);
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: true, suspension: null, ride: { id } });
  expect(JSON.stringify(live.messages)).not.toContain(REASON);
  // The panel says it at once.
  expect(good(await office(nawaina, reviewer, 'GET', `captains/${captain.id}`))).toMatchObject({
    state: 'stopped',
  });

  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price }));
  expect(good(await rideOf(nawaina, customer, id))).toMatchObject({
    ...{ state: 'completed', receipt: { price, received: price } },
  });
  expect(await nowOf(nawaina, captain)).toMatchObject({
    ...{ atWork: false, offer: null, suspension: { reason: REASON } },
  });
  await until('the news on the open connection', async () => JSON.stringify(live.messages).includes(REASON));
  await live.close();
  expect(await setAtWork(nawaina, captain)).toMatchObject({ body: { code: 'suspended' } });
  // Their rides stay open to them.
  const { rides } = good<{ rides: { id: string }[] }>(
    await ask(nawaina, 'GET', 'captain/rides', { token: captain.token }),
  );
  expect(rides.map((ride) => ride.id)).toContain(id);
});

test('AC-5 also after a ride that the customer cancels, and nothing is said when it was lifted before the end', async () => {
  const captain = await newCaptain(nawaina);
  const customer = await newCustomer(nawaina);
  const { id } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(await suspend(nawaina, reviewer, captain));
  good(await cancel(nawaina, customer, id));
  expect(await nowOf(nawaina, captain)).toMatchObject({ atWork: false, suspension: { reason: REASON } });
  good(await restore(nawaina, reviewer, await suspensionOf(nawaina, reviewer, captain)));

  const second = await rideIn(nawaina, 'accepted', { customer: await newCustomer(nawaina), captain });
  good(await suspend(nawaina, reviewer, captain));
  good(await restore(nawaina, reviewer, await suspensionOf(nawaina, reviewer, captain)));
  good(await act(nawaina, captain, second.id, 'withdraw'));
  expect(await nowOf(nawaina, captain)).toMatchObject({ suspension: null, news: null });
});

test('AC-6 no suspension without a written reason, and the captain reads exactly that and no name', async () => {
  const captain = await newCaptain(nawaina);
  for (const reason of ['', '   ', null, 'ن'.repeat(301)]) {
    expect((await suspend(nawaina, reviewer, captain, reason)).status, String(reason)).toBe(400);
  }
  const without = await office(nawaina, reviewer, 'POST', `captains/${captain.id}/suspend`, { paper: null });
  expect(without.status).toBe(400);
  expect((await nowOf(nawaina, captain)).suspension).toBeNull();
  await expect(
    nawaina.query(`insert into suspensions (id, captain_id, reason, suspended_by) values ($1, $2, ' ', $3)`, [
      ...[randomUUID(), captain.id, reviewer.id],
    ]),
  ).rejects.toThrow();

  const words = 'شكاوى متكررة: 3 زبائن في يومين، «لم يصل».';
  good(await suspend(nawaina, reviewer, captain, words));
  const now = await nowOf(nawaina, captain);
  expect(now.suspension?.reason).toBe(words);
  expect(JSON.stringify(now)).not.toContain(reviewer.name);
  expect(JSON.stringify(now)).not.toContain(reviewer.id);
  // What was written stays as it was written, whoever tries.
  await expect(
    nawaina.query(`update suspensions set reason = 'سبب آخر' where captain_id = $1`, [captain.id]),
  ).rejects.toThrow();
  // Two people who press at once make one suspension.
  expect(await suspend(nawaina, reviewer, captain, 'مرة ثانية')).toMatchObject({
    ...{ status: 409, body: { code: 'application_changed' } },
  });
  expect(await suspensionOf(nawaina, reviewer, captain)).toMatchObject({ reason: words, by: reviewer.name });
  const [line] = (await linesOf(nawaina)).filter(({ subject }) => subject === captain.id);
  expect(line).toMatchObject({ action: 'captain_suspended', staff_id: reviewer.id });
  // The log can never be erased, so what is said about a person is not in it.
  expect(JSON.stringify(line)).not.toContain('زبائن');
});

test('AC-6 whoever may not review captains suspends nobody and reads no reason', async () => {
  const captain = await newCaptain(nawaina);
  const support = await openAccount(nawaina, 'support', 'رنا');
  expect((await suspend(nawaina, support, captain)).status).toBe(403);
  good(await suspend(nawaina, reviewer, captain));
  const { id, version } = await suspensionOf(nawaina, reviewer, captain);
  for (const [method, path, body] of [
    ['GET', 'suspensions', undefined],
    ['GET', 'expiring', undefined],
    ['GET', 'changes', undefined],
    ['GET', `appeals/${id}`, undefined],
    ['POST', `captains/${captain.id}/restore`, { version }],
  ] as const) {
    expect((await office(nawaina, support, method, path, body)).status, path).toBe(403);
  }
  const file = good(await office(nawaina, support, 'GET', `captains/${captain.id}`));
  expect(file).toMatchObject({ state: 'stopped' });
  expect(JSON.stringify(file)).not.toContain('فوق السعر');
});
