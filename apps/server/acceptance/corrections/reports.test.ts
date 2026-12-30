// S-022, AC-1 and AC-2: a customer paid less than the price, the captain reports it, and the team decides. Sentence 18 of
// what the owner approved.
import { takenFor } from '@nawaina/test-environment/commission';
import {
  close,
  correct,
  decide,
  decisionsOf,
  listedRide,
  report,
  reportOf,
  statementOf,
} from '@nawaina/test-environment/corrections';
import { ask } from '@nawaina/test-environment/phones';
import { cancel, good, letTimePass, orderNow, rideOf, workOf } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Corrections, countedOf, startCorrections } from './world.ts';

let world: Corrections;
beforeAll(async () => {
  world = await startCorrections();
});
afterAll(() => world?.close());
const HOUR = 3_600;

test('AC-1 the customer paid 100 of 150: 15 are taken, and come back once with a reason when the team says yes', async () => {
  const { nawaina, support, balanceOf, expectSound } = world;
  const { captain, customer, rideId } = await world.ride(150_00, 100_00);
  const theirs = async () => ({ ...good(await rideOf(nawaina, customer, rideId)), now: null });
  const receipt = await theirs();
  expect(await balanceOf(captain)).toBe(-15_00);
  expect(await listedRide(nawaina, captain, rideId)).toMatchObject({ received: 100_00, report: null });
  expect((await listedRide(nawaina, captain, rideId)).reportUntil).not.toBeNull();

  good(await report(nawaina, captain, rideId, 100_00));
  // Nothing moves before somebody has asked the customer.
  expect(await balanceOf(captain)).toBe(-15_00);
  expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
    ...{ received: 100_00, reportUntil: null },
    report: { state: 'sent', amount: 100_00, returned: 0, words: null },
  });
  const waiting = await reportOf(nawaina, support, rideId);
  expect(waiting).toMatchObject({
    ...{ amount: 100_00, commission: 15_00, captain: { id: captain.id } },
    ride: { id: rideId, price: 150_00, received: 100_00 },
    customer: { firstName: 'خالد' },
  });

  good(await decide(nawaina, support, waiting.id, true));
  expect(await balanceOf(captain)).toBe(0);
  expect(await takenFor(nawaina, rideId)).toEqual({ entries: 1, amount: 15_00 });
  expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
    ...{ received: 100_00, report: { state: 'accepted', returned: 15_00 } },
  });
  const { lines, balance } = await statementOf(nawaina, captain);
  expect(balance).toBe(0);
  expect(lines).toHaveLength(2);
  expect(lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: 15_00, balanceAfter: 0, takesBack: 'commission', by: 'ريم' },
  });
  expect(lines[0]?.reason).toMatch(/\S/);
  expect(lines[1]).toMatchObject({ kind: 'commission', amount: -15_00, isTakenBack: true });
  // Neither the ride nor the receipt of the customer knows of it.
  expect(await theirs()).toEqual(receipt);
  // Once is once: neither the report nor the ride gives it back again.
  expect((await decide(nawaina, support, waiting.id, true)).status).toBe(409);
  expect((await correct(nawaina, support, { rideId })).status).toBe(409);
  expect(await balanceOf(captain)).toBe(0);
  expect((await decisionsOf(nawaina, support)).reports.map(({ id }) => id)).not.toContain(waiting.id);
  await expectSound();
});

test('AC-1 after a no the commission stays, and the captain reads the words', async () => {
  const { nawaina, accountant, balanceOf } = world;
  const { captain, customer, rideId } = await world.ride(150_00, 150_00);
  // Confirmed the full price too quickly, and says it now.
  good(await report(nawaina, captain, rideId, 100_00));
  const { id } = await reportOf(nawaina, accountant, rideId);
  for (const words of ['', '  \n']) expect((await decide(nawaina, accountant, id, words)).status).toBe(400);
  const words = 'قال الزبون إنه دفع السعر كاملًا.';
  good(await decide(nawaina, accountant, id, words));
  expect(await balanceOf(captain)).toBe(-15_00);
  expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
    ...{ received: 150_00, report: { state: 'refused', words, returned: 0 } },
  });
  expect((await decide(nawaina, accountant, id, true)).status).toBe(409);
  // One report per ride, also after a no.
  expect(await report(nawaina, captain, rideId, 50_00)).toMatchObject({ status: 409 });
  // The customer hears nothing of it.
  const theirs = await ask(nawaina, 'GET', 'rides', { token: customer.token });
  expect(JSON.stringify(theirs.body)).not.toContain(words);
});

test('AC-1 the receipt on the phone knows the report as well', async () => {
  const { nawaina, support } = world;
  const { captain, rideId } = await world.ride(150_00, 100_00);
  const receipt = async () => good(await workOf(nawaina, captain)).ride as Record<string, unknown>;
  expect(await receipt()).toMatchObject({ id: rideId, report: null });
  good(await report(nawaina, captain, rideId, 100_00));
  expect(await receipt()).toMatchObject({ report: { state: 'sent', amount: 100_00 } });
  good(await decide(nawaina, support, (await reportOf(nawaina, support, rideId)).id, true));
  expect(await receipt()).toMatchObject({ report: { state: 'accepted', returned: 15_00 } });
});

test('AC-1 a ride without a deduction is decided the same way, and nothing is posted', async () => {
  const { nawaina, support, terms, balanceOf } = world;
  await terms({ isFree: true });
  try {
    const { captain, rideId } = await world.ride(150_00, 100_00);
    good(await report(nawaina, captain, rideId, 100_00));
    const waiting = await reportOf(nawaina, support, rideId);
    expect(waiting.commission).toBe(0);
    good(await decide(nawaina, support, waiting.id, true));
    expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
      report: { state: 'accepted', returned: 0 },
    });
    expect(await balanceOf(captain)).toBe(0);
    expect((await statementOf(nawaina, captain)).lines).toEqual([]);
  } finally {
    await terms();
  }
});

test('AC-1 «دخلي» counts what was reported until the team says no', async () => {
  const { nawaina, support } = world;
  const { captain, rideId } = await world.ride(150_00, 150_00);
  const earned = async () =>
    good(await ask(nawaina, 'GET', 'captain/earnings?period=day', { token: captain.token }));
  expect(await earned()).toMatchObject({ received: 150_00, commission: 15_00, kept: 135_00 });
  good(await report(nawaina, captain, rideId, 100_00));
  expect(await earned()).toMatchObject({ received: 100_00, commission: 15_00, kept: 85_00 });
  const { id } = await reportOf(nawaina, support, rideId);
  good(await decide(nawaina, support, id, 'قال الزبون إنه دفع كاملًا.'));
  expect(await earned()).toMatchObject({ received: 150_00, commission: 15_00, kept: 135_00 });
});

test('AC-2 a second report, one of 48 hours later, and one on a ride of somebody else do not count', async () => {
  const { nawaina } = world;
  const { captain, customer, rideId } = await world.ride(150_00, 100_00);
  const stranger = await world.both();
  expect(await report(nawaina, stranger.captain, rideId, 100_00)).toMatchObject({
    ...{ status: 404, body: { code: 'not_found' } },
  });
  // As much as the price is no report, and below nothing there is nothing.
  for (const amount of [150_00, 200_00, -1, 0.5]) {
    expect((await report(nawaina, captain, rideId, amount)).status, String(amount)).toBe(400);
  }
  const twenty = await Promise.all(
    Array.from({ length: 20 }, () => report(nawaina, captain, rideId, 100_00)),
  );
  expect(countedOf(twenty)).toEqual({ counted: 1, codes: ['transition_refused'] });

  // The same request once more is no second one.
  const again = await world.ride(150_00, 100_00);
  const key = crypto.randomUUID();
  const same = await Promise.all(
    Array.from({ length: 10 }, () => report(nawaina, again.captain, again.rideId, 0, key)),
  );
  expect(countedOf(same).counted).toBe(10);
  expect(await listedRide(nawaina, again.captain, again.rideId)).toMatchObject({ report: { amount: 0 } });

  const late = await world.ride(150_00, 100_00);
  await letTimePass(nawaina, late.rideId, 48 * HOUR - 120);
  expect((await listedRide(nawaina, late.captain, late.rideId)).reportUntil).not.toBeNull();
  await letTimePass(nawaina, late.rideId, 180);
  expect((await listedRide(nawaina, late.captain, late.rideId)).reportUntil).toBeNull();
  expect(await report(nawaina, late.captain, late.rideId, 100_00)).toMatchObject({
    ...{ status: 409, body: { code: 'report_too_late' } },
  });

  // Of a ride that did not end with cash there is nothing to report.
  const { id } = await orderNow(nawaina, customer);
  expect((await report(nawaina, captain, id, 0)).status).toBe(404);
  good(await cancel(nawaina, customer, id));
});

test('AC-2 of many decisions at one moment one counts', async () => {
  const { nawaina, support, accountant, owner, balanceOf, expectSound } = world;
  for (let round = 0; round < 6; round += 1) {
    const { captain, rideId } = await world.ride(150_00, 100_00);
    good(await report(nawaina, captain, rideId, 100_00));
    const { id } = await reportOf(nawaina, support, rideId);
    const answers = await Promise.all(
      [support, accountant, owner, support, accountant, owner].map((staff, index) =>
        decide(nawaina, staff, id, index % 2 === round % 2 ? true : 'قال الزبون إنه دفع كاملًا.'),
      ),
    );
    expect(countedOf(answers)).toEqual({ counted: 1, codes: ['transition_refused'] });
    const { report: told } = await listedRide(nawaina, captain, rideId);
    expect(await balanceOf(captain)).toBe(told?.state === 'accepted' ? 0 : -15_00);
  }
  await expectSound();
});

test('AC-2 a yes above the limit of one person waits for the second, and the captain reads the answer only then', async () => {
  const { nawaina, support, accountant, owner, terms, balanceOf } = world;
  await terms({ capRide: 400_00, capDay: 1_000_00 });
  try {
    const { captain, rideId } = await world.ride(3_000_00, 1_000_00);
    expect(await balanceOf(captain)).toBe(-300_00);
    good(await report(nawaina, captain, rideId, 1_000_00));
    const { id } = await reportOf(nawaina, support, rideId);
    expect(good(await decide(nawaina, support, id, true))).toMatchObject({ state: 'waiting' });
    expect(await balanceOf(captain)).toBe(-300_00);
    expect(await listedRide(nawaina, captain, rideId)).toMatchObject({ report: { state: 'sent' } });
    // It waits as a correction now, and nobody decides it a second time.
    const now = await decisionsOf(nawaina, accountant);
    expect(now.reports.map((one) => one.id)).not.toContain(id);
    const mine = now.corrections.find((one) => one.captain?.id === captain.id);
    expect(mine).toMatchObject({ kind: 'commission', amount: 300_00, by: { name: 'ريم الأحمد' } });
    expect((await decide(nawaina, owner, id, true)).status).toBe(409);
    good(await close(nawaina, accountant, mine?.id ?? '', 'approve'));
    expect(await balanceOf(captain)).toBe(0);
    expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
      report: { state: 'accepted', returned: 300_00 },
    });
    expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({ by: 'ريم', approvedBy: 'دعاء' });

    // When the second person says no, somebody decides anew.
    const other = await world.ride(3_000_00, 1_000_00);
    good(await report(nawaina, other.captain, other.rideId, 1_000_00));
    const first = await reportOf(nawaina, support, other.rideId);
    good(await decide(nawaina, support, first.id, true));
    const { corrections } = await decisionsOf(nawaina, owner);
    const theirs = corrections.find((one) => one.captain?.id === other.captain.id);
    good(await close(nawaina, owner, theirs?.id ?? '', 'refuse'));
    expect(await balanceOf(other.captain)).toBe(-300_00);
    expect(await listedRide(nawaina, other.captain, other.rideId)).toMatchObject({
      report: { state: 'sent' },
    });
    const back = await reportOf(nawaina, support, other.rideId);
    good(await decide(nawaina, support, back.id, 'قال الزبون إنه دفع كاملًا.'));
    expect(await listedRide(nawaina, other.captain, other.rideId)).toMatchObject({
      report: { state: 'refused' },
    });
  } finally {
    await terms();
  }
});
