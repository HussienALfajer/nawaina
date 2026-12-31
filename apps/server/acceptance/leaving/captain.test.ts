// S-027, AC-7 to AC-10 and AC-14: a captain deletes the account. Sentences 26, 27 and 28 of what the owner approved.
import { office } from '@nawaina/test-environment/captains';
import { drive } from '@nawaina/test-environment/commission';
import { answerComplaint, askOther, complained } from '@nawaina/test-environment/complaints';
import {
  accountOf,
  correct,
  corrected,
  offerPayout,
  payOut,
  report,
} from '@nawaina/test-environment/corrections';
import { booksOf, deleteAccount, leavingOf, rowsWith, waysToWrite } from '@nawaina/test-environment/leaving';
import { offerTopUp, say, topUp } from '@nawaina/test-environment/money';
import { ask, askForCode, newCustomer as customerWith } from '@nawaina/test-environment/phones';
import {
  accept,
  act,
  cancel,
  good,
  HERE,
  newCaptain,
  newCustomer,
  north,
  orderNow,
  rideIn,
  rideOf,
  ring,
  setAtWork,
  THERE,
  works,
} from '@nawaina/test-environment/rides';
import { press } from '@nawaina/test-environment/safety';
import { DAY, letTheWorldAge, writtenAs } from '@nawaina/test-environment/signals';
import { appeal, nameCar, suspend } from '@nawaina/test-environment/working';
import { write, writeToTeam } from '@nawaina/test-environment/writing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Leaving, MARK, NAMES, startLeaving } from './world.ts';

let world: Leaving;
beforeAll(async () => {
  world = await startLeaving();
}, 120_000);
afterAll(() => world?.close());

test('AC-7, AC-8 and AC-14 nothing holds the name, the number, the papers or the car of a captain who left, and the customer still opens the receipt', async () => {
  const { nawaina, support, agent, expectSound } = world;
  const captain = await world.working();
  const customer = await newCustomer(nawaina);
  await world.price(100_00);
  await works(nawaina, captain, HERE);
  const { id: rideId } = await orderNow(nawaina, customer);
  good(await accept(nawaina, captain, (await ring(nawaina, captain)).id));
  good(await write(nawaina, captain, rideId, `أنا ${NAMES.firstName}، ${MARK}`));
  good(await act(nawaina, captain, rideId, 'arrive'));
  const { code } = good(await rideOf(nawaina, customer, rideId));
  good(await act(nawaina, captain, rideId, 'start', { code }));
  const alarmAt = north(HERE, 419);
  await world.closedAlarm(captain, { rideId, plate: captain.plate, place: alarmAt });
  // The customer's own button remembers the car, too.
  await world.closedAlarm(customer, { rideId, plate: captain.plate });
  good(await act(nawaina, captain, rideId, 'finish', { place: THERE, received: 100_00 }));
  const complaint = await complained(nawaina, customer, rideId, { paid: 150_00, words: 'أخذ أكثر من السعر' });
  good(await askOther(nawaina, support, complaint.id));
  good(await answerComplaint(nawaina, captain, complaint.id, `لم آخذ شيئًا، ${MARK}`));
  await office(nawaina, support, 'POST', `complaints/${complaint.id}/close`, { reason: 'لا دليل' });
  good(await writeToTeam(nawaina, captain, `اسمي ${NAMES.lastName}`));
  good(await nameCar(nawaina, captain, { ...captain.about.car, plate: 'حلب 909091' }));
  const declined = await offerTopUp(nawaina, agent, captain, 50_00);
  good(await say(nawaina, captain, declined.id, 'decline'));
  good(await setAtWork(nawaina, captain, false));

  const words = [
    ...Object.values(NAMES),
    MARK,
    ...waysToWrite(captain.number),
    captain.plate,
    captain.plate.replace(' ', ''),
    '909091',
  ];
  expect((await rowsWith(nawaina, words)).length).toBeGreaterThan(5);
  await letTheWorldAge(nawaina, 8 * DAY);
  const before = await booksOf(nawaina);
  good(await deleteAccount(nawaina, captain));

  expect(await rowsWith(nawaina, words)).toEqual([]);
  expect(await rowsWith(nawaina, await writtenAs(nawaina, alarmAt))).toEqual([]);
  for (const table of ['photos', 'documents', 'car_changes']) {
    expect(await nawaina.query(`select 1 from ${table} where captain_id = $1`, [captain.id])).toEqual([]);
  }
  expect(await booksOf(nawaina)).toEqual(before);
  await expectSound();

  const ride = await rideOf(nawaina, customer, rideId);
  expect(ride.status).toBe(200);
  expect(JSON.stringify(ride.body)).toContain('كابتن سابق');
  expect(ride.body).toMatchObject({ price: 100_00, state: 'completed' });
  const list = await ask(nawaina, 'GET', 'rides', { token: customer.token });
  expect([list.status, JSON.stringify(list.body).includes('كابتن سابق')]).toEqual([200, true]);
  for (const path of [`rides/${rideId}/messages`, 'rides/current', `complaints/${complaint.id}`]) {
    expect([path, (await ask(nawaina, 'GET', path, { token: customer.token })).status]).toEqual([path, 200]);
  }
  const { owner } = world;
  for (const path of ['captains', 'rides', `rides/${rideId}`, `complaints/${complaint.id}`, 'money']) {
    expect([path, (await office(nawaina, owner, 'GET', path)).status]).toEqual([path, 200]);
  }
  // Nobody finds them among the captains, and nobody can be sent to them.
  expect(JSON.stringify((await office(nawaina, owner, 'GET', 'captains')).body)).not.toContain(captain.id);
  expect(await ask(nawaina, 'GET', 'captain/work', { token: captain.token })).toMatchObject({
    ...{ status: 401, body: { code: 'signed_out', reason: 'account_deleted' } },
  });
  // The number belongs to no captain any more, and while nobody new may apply it gets no code either.
  expect(await askForCode(nawaina, captain.number, 'captain')).toMatchObject({
    ...{ status: 403, body: { code: 'not_a_captain' } },
  });
});

test('AC-7 nor does what the team passed on, also when the captain had given that ride back', async () => {
  const { nawaina, support } = world;
  const captain = await world.working();
  const customer = await newCustomer(nawaina);
  const { id: rideId } = await rideIn(nawaina, 'accepted', { customer, captain });
  good(
    await office(nawaina, support, 'POST', `rides/${rideId}/passed-on`, {
      ...{ captainId: captain.id, words: `${NAMES.firstName} على الطريق، ${MARK}` },
    }),
  );
  good(await act(nawaina, captain, rideId, 'withdraw'));
  // Somebody else has the ride by the time that these words are kept, and they are still about the first one.
  const next = await world.working();
  await works(nawaina, next, HERE);
  good(await accept(nawaina, next, (await ring(nawaina, next)).id));
  good(
    await office(nawaina, support, 'POST', `rides/${rideId}/passed-on`, {
      ...{ captainId: captain.id, words: `سيتأخر ${NAMES.firstName}، ${MARK}` },
    }),
  );
  const stranger = await world.working();
  expect(
    await office(nawaina, support, 'POST', `rides/${rideId}/passed-on`, {
      ...{ captainId: stranger.id, words: 'كلام عن كابتن لم يأخذ الرحلة' },
    }),
  ).toMatchObject({ status: 404 });
  good(await cancel(nawaina, customer, rideId));
  // The next test wants the requests for itself.
  good(await setAtWork(nawaina, next, false));
  await letTheWorldAge(nawaina, 8 * DAY);
  good(await deleteAccount(nawaina, captain));
  expect(await rowsWith(nawaina, [MARK])).toEqual([]);
});

test('AC-9 refused until seven days after the last ride, with the day from which it works', async () => {
  const { nawaina } = world;
  const two = await world.both();
  await world.price(100_00);
  await world.terms({ isFree: true });
  await drive(nawaina, two);
  await world.terms();
  const { captain } = two;
  await letTheWorldAge(nawaina, 6 * DAY);
  const { blocked } = await leavingOf(nawaina, captain);
  expect(blocked).toMatchObject({
    ...{ reason: 'recent_ride', from: expect.any(String), rideAt: expect.any(String) },
  });
  // The seven days are a setting, so the phone hears when the ride ended.
  const days =
    (new Date(String(blocked?.from)).getTime() - new Date(String(blocked?.rideAt)).getTime()) / 1_000;
  expect(days).toBeCloseTo(7 * DAY, 0);
  const wait = new Date(String(blocked?.from)).getTime() - Date.now();
  expect(wait).toBeGreaterThan(0.99 * DAY * 1_000 - 60_000);
  expect(wait).toBeLessThan(DAY * 1_000);
  expect(await deleteAccount(nawaina, captain)).toMatchObject({
    ...{ status: 409, body: { code: 'deletion_blocked', reason: 'recent_ride' } },
  });
  await letTheWorldAge(nawaina, DAY + 60);
  expect((await leavingOf(nawaina, captain)).blocked).toBeNull();
  good(await deleteAccount(nawaina, captain));
});

test('AC-9 a ride, an alarm, a cash hand-over, a waiting correction and an open complaint stand in the way', async () => {
  const { nawaina, agent, support, accountant } = world;
  const captain = await newCaptain(nawaina);
  const customer = await newCustomer(nawaina);
  const refusedFor = async (reason: string) => {
    expect((await leavingOf(nawaina, captain)).blocked).toMatchObject({ reason });
    expect(await deleteAccount(nawaina, captain)).toMatchObject({
      ...{ status: 409, body: { code: 'deletion_blocked', reason } },
    });
  };
  const waiting = await offerTopUp(nawaina, agent, captain, 50_00);
  await refusedFor('handover');
  good(await say(nawaina, captain, waiting.id, 'decline'));
  // Above the limit of one person, so it waits for a second one.
  const { id: correctionId, state } = await corrected(nawaina, support, {
    ...{ captainId: captain.id, amount: 5_000_00 },
  });
  expect(state).toBe('waiting');
  await refusedFor('correction');
  await office(nawaina, accountant, 'POST', `corrections/${correctionId}/refuse`, {});

  await world.price(100_00);
  await world.terms({ isFree: true });
  const { id, price } = await rideIn(nawaina, 'in_progress', { customer, captain });
  await refusedFor('ride');
  const { id: alarmId } = good(await press(nawaina, captain, { rideId: id, plate: captain.plate }));
  good(await act(nawaina, captain, id, 'finish', { place: THERE, received: price - 40_00 }));
  await refusedFor('alarm');
  await office(nawaina, support, 'POST', `alarms/${alarmId}/follow`, {});
  await office(nawaina, support, 'POST', `alarms/${alarmId}/close`, { reason: 'ضغط بالخطأ' });
  await setAtWork(nawaina, captain, false);
  // «The customer paid less» is a correction that waits, too.
  good(await report(nawaina, captain, id, 60_00));
  await refusedFor('correction');
  const [waitingReport] = await nawaina.query<{ id: string }>(
    'select id from non_payment_reports where ride_id = $1',
    [id],
  );
  await office(nawaina, support, 'POST', `non-payments/${waitingReport?.id}`, {
    ...{ paidLess: false, words: 'دفع كاملًا' },
  });
  const complaint = await complained(nawaina, customer, id, { kind: 'driving', words: 'قاد بسرعة' });
  await letTheWorldAge(nawaina, 8 * DAY);
  await refusedFor('complaint');
  await office(nawaina, support, 'POST', `complaints/${complaint.id}/close`, { reason: 'تكلمنا معه' });
  await world.terms();
  expect((await leavingOf(nawaina, captain)).blocked).toBeNull();
  good(await deleteAccount(nawaina, captain));
});

test('AC-9 of an accepted offer and a deletion at the same moment exactly one wins', async () => {
  const { nawaina } = world;
  await world.terms({ isFree: true });
  for (let round = 0; round < 8; round += 1) {
    const { captain, customer } = await world.both();
    await works(nawaina, captain, HERE);
    const { id } = await orderNow(nawaina, customer);
    const offer = await ring(nawaina, captain);
    const [accepted, deleted] = await Promise.all([
      accept(nawaina, captain, offer.id),
      deleteAccount(nawaina, captain),
    ]);
    const ride = good(await rideOf(nawaina, customer, id));
    if (accepted.status < 300) {
      expect(deleted).toMatchObject({ status: 409, body: { code: 'deletion_blocked', reason: 'ride' } });
      expect(ride.state).toBe('accepted');
    } else {
      expect(deleted.status).toBe(200);
      expect(accepted.status).toBeLessThan(500);
      expect(ride.state).not.toBe('accepted');
    }
    good(await ask(nawaina, 'POST', `rides/${id}/cancel`, { token: customer.token, body: {} }));
    if (deleted.status !== 200) await setAtWork(nawaina, captain, false);
  }
  await world.terms();
});

test('AC-10 whoever paid in 260 and got 52 as a gift leaves only after 260 were paid out and confirmed', async () => {
  const { nawaina, agent, accountant } = world;
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 260_00);
  expect(
    await corrected(nawaina, accountant, { captainId: captain.id, amount: 52_00 }, 'هدية'),
  ).toMatchObject({
    state: 'posted',
  });
  expect(await leavingOf(nawaina, captain)).toMatchObject({
    ...{ blocked: { reason: 'balance' }, refund: 260_00, gifts: 52_00, debt: 0 },
  });
  const refused = { status: 409, body: { code: 'deletion_blocked', reason: 'balance' } };
  expect(await deleteAccount(nawaina, captain)).toMatchObject(refused);
  await payOut(nawaina, accountant, captain, 200_00);
  expect(await deleteAccount(nawaina, captain)).toMatchObject(refused);
  // Written and not confirmed: the cash may still lie in the office.
  const last = await offerPayout(nawaina, accountant, captain, 60_00);
  expect(await deleteAccount(nawaina, captain)).toMatchObject({
    ...{ status: 409, body: { code: 'deletion_blocked', reason: 'handover' } },
  });
  good(await say(nawaina, captain, last.id, 'confirm'));
  expect(await leavingOf(nawaina, captain)).toMatchObject({ blocked: null, refund: 0, gifts: 52_00 });
  const before = await booksOf(nawaina);
  good(await deleteAccount(nawaina, captain));
  expect(await booksOf(nawaina)).toEqual(before);
  expect(await world.balanceOf(captain)).toBe(52_00);
  // The team can still open the account of whoever left, and puts nothing on it any more.
  expect(await accountOf(nawaina, accountant, captain)).toMatchObject({ balance: 52_00 });
  expect(await correct(nawaina, accountant, { captainId: captain.id, amount: 10_00 })).toMatchObject({
    ...{ status: 409, body: { code: 'transition_refused' } },
  });
  expect(await world.balanceOf(captain)).toBe(52_00);
});

test("AC-10 what is left of the captain's own cash below ten is named, and not called a gift", async () => {
  const { nawaina, agent, accountant } = world;
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 100_00);
  await corrected(nawaina, accountant, { captainId: captain.id, amount: -3_50 });
  const sums = { refund: 90_00, rest: 6_50, gifts: 0, debt: 0 };
  expect(await leavingOf(nawaina, captain)).toMatchObject({ blocked: { reason: 'balance' }, ...sums });
  await payOut(nawaina, accountant, captain, 90_00);
  expect(await leavingOf(nawaina, captain)).toMatchObject({ blocked: null, ...sums, refund: 0 });
  good(await deleteAccount(nawaina, captain));
  expect(await world.balanceOf(captain)).toBe(6_50);
});

test('AC-8 whoever left stands neither among the balances to look after nor among the appeals that wait', async () => {
  const { nawaina, owner, reviewer, accountant } = world;
  type Money = { captains: { id: string; state: string }[]; counts: Record<string, number>; sums: object };
  const money = async () => (await office(nawaina, owner, 'GET', 'money')).body as unknown as Money;
  const before = await money();
  const [empty, owes, appeals] = [
    await newCaptain(nawaina),
    await newCaptain(nawaina),
    await newCaptain(nawaina),
  ];
  await corrected(nawaina, accountant, { captainId: owes.id, amount: -80_00 });
  expect((await suspend(nawaina, reviewer, appeals)).status).toBe(204);
  good(await appeal(nawaina, appeals, 'لم أفعل ذلك.'));
  const listed = async () => JSON.stringify((await office(nawaina, reviewer, 'GET', 'suspensions')).body);
  expect(await listed()).toContain(appeals.id);
  for (const one of [empty, owes, appeals]) good(await deleteAccount(nawaina, one));
  expect(await listed()).not.toContain(appeals.id);
  // Only the debt is still to be seen, and every sum holds it.
  const after = await money();
  expect(after.counts).toEqual({
    ...{ ...before.counts, all: Number(before.counts.all) + 1 },
    belowZero: Number(before.counts.belowZero) + 1,
  });
  const ids = after.captains.map(({ id }) => id);
  expect([ids.includes(empty.id), ids.includes(appeals.id)]).toEqual([false, false]);
  expect(after.captains.find(({ id }) => id === owes.id)).toMatchObject({ state: 'belowZero' });
  await world.expectSound();
});

test('AC-10 whoever owes 80 reads it and may leave, and the debt stays in the ledger', async () => {
  const { nawaina, accountant } = world;
  const captain = await newCaptain(nawaina);
  await corrected(nawaina, accountant, { captainId: captain.id, amount: -80_00 });
  expect(await leavingOf(nawaina, captain)).toMatchObject({ blocked: null, refund: 0, debt: 80_00 });
  good(await deleteAccount(nawaina, captain));
  expect(await world.balanceOf(captain)).toBe(-80_00);
  await world.expectSound();
});

test('AC-14 the account of the same number as a customer goes on when the captain leaves', async () => {
  const { nawaina } = world;
  const captain = await newCaptain(nawaina);
  const customer = await customerWith(nawaina, captain.number);
  good(await deleteAccount(nawaina, captain));
  expect(good(await ask(nawaina, 'GET', 'me/about', { token: customer.token })).number).toBe(captain.number);
});
