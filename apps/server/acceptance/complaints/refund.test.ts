// S-026, AC-1, AC-4 and AC-6: money that was taken wrongly comes back, once. Sentences 17, 20 and 22 of what the owner
// approved.
import { randomUUID } from 'node:crypto';
import {
  casesOf,
  complain,
  complaintAt,
  complaintOf,
  discountOf,
  refund,
  refunded,
  takeBack,
  takenBack,
} from '@nawaina/test-environment/complaints';
import { close, decisionsOf, statementOf } from '@nawaina/test-environment/corrections';
import { ask } from '@nawaina/test-environment/phones';
import { good, letTimePass, newCustomer } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { countedOf } from '../corrections/world.ts';
import { type Complaints, startComplaints } from './world.ts';

let world: Complaints;
beforeAll(async () => {
  world = await startComplaints();
}, 120_000);
afterAll(() => world?.close());
const HOURS = 3_600;

test('AC-1 MON-20 paid 200 of 150: 50 leave the captain and become a discount, once, also when sent 50 times at once', async () => {
  const { nawaina, support, balanceOf, expectSound } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  const before = await balanceOf(captain);
  const answers = await Promise.all(
    Array.from({ length: 50 }, () => refund(nawaina, support, complaint.id, 200_00)),
  );
  expect(countedOf(answers)).toEqual({ counted: 1, codes: ['complaint_closed'] });
  expect(await balanceOf(captain)).toBe(before - 50_00);
  expect(await discountOf(nawaina, customer)).toBe(50_00);
  await expectSound();
});

test('AC-1 MON-13 the same request 50 times gives the same answer 50 times and moves the money once', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  const before = await balanceOf(captain);
  const key = randomUUID();
  const answers = await Promise.all(
    Array.from({ length: 50 }, () => refund(nawaina, support, complaint.id, 200_00, 'خطأ', key)),
  );
  for (const answer of answers) expect(answer).toEqual(answers[0]);
  expect(good(answers[0] as never)).toMatchObject({ state: 'posted' });
  expect([await balanceOf(captain), await discountOf(nawaina, customer)]).toEqual([before - 50_00, 50_00]);
});

test('AC-1 both read the reason as it was written, the captain also what was confirmed, and the commission stays', async () => {
  const { nawaina, support } = world;
  const { captain, customer, complaint, rideId } = await world.complaint(150_00, 200_00);
  const reason = 'السعر مقفل، ولا يزيد «بسبب الزحام».\nأعدنا 40.';
  // Less than the customer had said.
  await refunded(nawaina, support, complaint.id, 190_00, reason);
  expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({
    ...{ state: 'closed', isMine: true, paid: 200_00, confirmed: 190_00, refund: 40_00, reason },
  });
  const read = await complaintOf(nawaina, captain, complaint.id);
  expect(read).toMatchObject({
    ...{ state: 'closed', isMine: false, paid: 200_00, confirmed: 190_00, refund: 40_00, reason },
    ride: { id: rideId, price: 150_00, cashDue: 150_00 },
  });
  // The ride is told and the name is not, and what the customer wrote stays with the team.
  expect(JSON.stringify(read)).not.toContain('خالد');
  expect(read.words).toBeNull();
  expect((await casesOf(nawaina, captain, 'captain')).closed.map(({ id }) => id)).toEqual([complaint.id]);
  const { lines } = await statementOf(nawaina, captain);
  expect(lines[0]).toMatchObject({ kind: 'refund', amount: -40_00, reason });
  expect(lines[1]).toMatchObject({ kind: 'commission', amount: -15_00 });
});

test('AC-4 MON-15 above 200 it waits: whoever asked does not approve, the owner neither, and both numbers stand still', async () => {
  const { nawaina, support, owner, accountant, balanceOf, expectSound } = world;
  for (const [asker, other] of [
    [support, owner],
    [owner, accountant],
  ] as const) {
    const { captain, customer, complaint } = await world.complaint(150_00, 400_00);
    const before = await balanceOf(captain);
    const { state, correctionId } = await refunded(nawaina, asker, complaint.id, 400_00);
    expect(state).toBe('waiting');
    expect([await balanceOf(captain), await discountOf(nawaina, customer)]).toEqual([before, 0]);
    // Nobody reads a decision that is none yet.
    expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({ state: 'open', reason: null });
    expect((await casesOf(nawaina, captain, 'captain')).closed).toEqual([]);
    expect(
      (await decisionsOf(nawaina, other)).corrections.find(({ id }) => id === correctionId),
    ).toMatchObject({ kind: 'refund', amount: -250_00, by: { id: asker.id } });
    expect((await close(nawaina, asker, correctionId, 'approve')).status).toBe(403);
    // Nor by asking for the same again.
    expect((await refund(nawaina, asker, complaint.id, 400_00)).status).toBe(409);
    expect(await balanceOf(captain)).toBe(before);
    good(await close(nawaina, other, correctionId, 'approve'));
    expect([await balanceOf(captain), await discountOf(nawaina, customer)]).toEqual([
      before - 250_00,
      250_00,
    ]);
    expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({
      ...{ state: 'closed', refund: 250_00 },
    });
  }
  await expectSound();
});

test('AC-4 the limit counts what one person moved for that captain on that day, over all complaints', async () => {
  const { nawaina, support, owner } = world;
  const { captain } = await world.both();
  // So that the captain still hears of a ride when so much was taken from the balance (CAP-17).
  await world.terms({ margin: 1_000_00 });
  // Somebody new each time, because a discount would change what the next ride costs.
  const paidTooMuch = async (extra: number) =>
    (await world.complaint(100_00, 100_00 + extra, { captain, customer: await newCustomer(nawaina) }))
      .complaint;
  const states: string[] = [];
  for (const extra of [150_00, 60_00, 50_00, 10_00]) {
    states.push((await refunded(nawaina, support, (await paidTooMuch(extra)).id, 100_00 + extra)).state);
  }
  expect(states).toEqual(['posted', 'waiting', 'posted', 'waiting']);
  // Another person begins anew.
  expect((await refunded(nawaina, owner, (await paidTooMuch(200_00)).id, 300_00)).state).toBe('posted');
});

test('AC-4 a refusal and a withdrawal give the complaint back, and it can be decided again', async () => {
  const { nawaina, support, accountant, owner, balanceOf } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 400_00);
  const before = await balanceOf(captain);
  for (const [who, how] of [
    [accountant, 'refuse'],
    [support, 'withdraw'],
  ] as const) {
    const { correctionId } = await refunded(nawaina, support, complaint.id, 400_00);
    good(await close(nawaina, who, correctionId, how));
    expect(await complaintAt(nawaina, owner, complaint.id)).toMatchObject({ state: 'open' });
    expect(await balanceOf(captain)).toBe(before);
  }
  expect((await refunded(nawaina, support, complaint.id, 200_00)).state).toBe('posted');
  expect(await discountOf(nawaina, customer)).toBe(50_00);
});

test('AC-6 the confirmed amount is at most what was said, more than what was due, and leaves whole tens', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  const before = await balanceOf(captain);
  for (const paid of [210_00, 150_00, 140_00, 0, -200_00, 185_00, 199_99, 1.5]) {
    const answer = await refund(nawaina, support, complaint.id, paid);
    expect([400, 409, 422], `${paid}`).toContain(answer.status);
  }
  expect([await balanceOf(captain), await discountOf(nawaina, customer)]).toEqual([before, 0]);
  expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({ state: 'open' });
  await refunded(nawaina, support, complaint.id, 160_00);
  expect(await discountOf(nawaina, customer)).toBe(10_00);
});

test('AC-6 not above the cash due, a second one, no captain, eight days: each is refused with words of its own', async () => {
  const { nawaina } = world;
  const { customer, captain, rideId } = await world.ride(150_00);
  for (const paid of [150_00, 100_00, 0, 155_00]) {
    const answer = await complain(nawaina, customer, rideId, { paid });
    expect(answer.status, `${paid}`).toBeGreaterThanOrEqual(400);
    expect(answer.body.code).toBe('amount_not_allowed');
  }
  // An amount belongs to that kind alone, and the other kinds need words.
  expect((await complain(nawaina, customer, rideId, { kind: 'driving', paid: 200_00 })).status).toBe(400);
  expect((await complain(nawaina, customer, rideId, { kind: 'driving' })).status).toBe(400);
  expect((await complain(nawaina, customer, rideId, {})).status).toBe(400);
  expect((await complain(nawaina, captain, rideId, { paid: 200_00 })).status).toBe(400);

  const key = randomUUID();
  const first = good(await complain(nawaina, customer, rideId, { paid: 200_00, key }));
  expect(good(await complain(nawaina, customer, rideId, { paid: 200_00, key }))).toEqual(first);
  const twice = await Promise.all(
    [1, 2, 3].map(() => complain(nawaina, customer, rideId, { kind: 'other', words: 'شيء آخر حدث' })),
  );
  for (const answer of twice)
    expect(answer).toMatchObject({ status: 409, body: { code: 'complaint_exists' } });

  const old = await world.ride(150_00);
  await letTimePass(nawaina, old.rideId, 7 * 24 * HOURS - 600);
  const young = await world.ride(150_00);
  await letTimePass(nawaina, young.rideId, 7 * 24 * HOURS + 600);
  good(await complain(nawaina, old.customer, old.rideId, { paid: 200_00 }));
  expect(await complain(nawaina, young.customer, young.rideId, { paid: 200_00 })).toMatchObject({
    ...{ status: 409, body: { code: 'complaint_closed', reason: 'late' } },
  });
  // Somebody else's ride does not exist.
  expect((await complain(nawaina, young.customer, rideId, { paid: 200_00 })).status).toBe(404);
});

test('AC-5 a wrong refund is taken back once, the complaint stays closed, and a used discount is not taken back', async () => {
  const { nawaina, support, balanceOf, expectSound } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  const before = await balanceOf(captain);
  expect((await takeBack(nawaina, support, complaint.id)).status).toBe(409);
  await refunded(nawaina, support, complaint.id, 200_00);
  const answers = await Promise.all([1, 2, 3, 4, 5].map(() => takeBack(nawaina, support, complaint.id)));
  expect(countedOf(answers).counted).toBe(1);
  expect([await balanceOf(captain), await discountOf(nawaina, customer)]).toEqual([before, 0]);
  expect(await complaintOf(nawaina, customer, complaint.id)).toMatchObject({ state: 'closed' });
  expect((await refund(nawaina, support, complaint.id, 200_00)).body.code).toBe('complaint_closed');
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: 50_00, takesBack: 'refund', reason: 'خطأ منا' },
  });

  const spent = await world.complaint(150_00, 200_00);
  await refunded(nawaina, support, spent.complaint.id, 200_00);
  await world.ride(160_00, 110_00, { captain, customer: spent.customer });
  expect((await takeBack(nawaina, support, spent.complaint.id)).status).toBe(409);
  await expectSound();
});

test('AC-5 whoever has read the decision hears once more when the refund is taken back', async () => {
  const { nawaina, support } = world;
  const { captain, customer, complaint } = await world.complaint(150_00, 200_00);
  await refunded(nawaina, support, complaint.id, 200_00);
  const phones = [
    { phone: customer, app: 'customer' },
    { phone: captain, app: 'captain' },
  ] as const;
  const read = async ({ token }: { token: string }) =>
    good(await ask(nawaina, 'POST', `complaints/${complaint.id}/read`, { token, body: {} }));
  const waiting = async () =>
    Promise.all(phones.map(async ({ phone, app }) => (await casesOf(nawaina, phone, app)).closed));
  for (const { phone } of phones) await read(phone);
  expect(await waiting()).toEqual([[], []]);
  good(await takeBack(nawaina, support, complaint.id));
  for (const closed of await waiting()) {
    expect(closed).toMatchObject([{ id: complaint.id, refund: 50_00, takenBack: 'خطأ منا' }]);
  }
  for (const { phone } of phones) await read(phone);
  expect(await waiting()).toEqual([[], []]);
});

test('who is not asked cannot decide, and an accountant approves without reading complaints', async () => {
  const { nawaina, accountant, support } = world;
  const { complaint } = await world.complaint(150_00, 200_00);
  expect((await refund(nawaina, accountant, complaint.id, 200_00)).status).toBe(403);
  expect((await refund(nawaina, { cookie: '' }, complaint.id, 200_00)).status).toBe(401);
  await expect(complaintAt(nawaina, accountant, complaint.id)).rejects.toThrow('403');
  await refunded(nawaina, support, complaint.id, 200_00);
  expect(await takenBack(nawaina, support, complaint.id)).toMatchObject({ state: 'posted' });
});
