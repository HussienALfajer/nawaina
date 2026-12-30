// S-022, AC-3, AC-4 and AC-6: corrections by hand, the second person, and the commission of a marked ride. Sentence 19 of
// what the owner approved.
import { good, linesOf } from '@nawaina/test-environment/captains';
import { takenFor } from '@nawaina/test-environment/commission';
import {
  accountOf,
  close,
  correct,
  corrected,
  decide,
  decisionsOf,
  listedRide,
  report,
  reportOf,
  statementOf,
} from '@nawaina/test-environment/corrections';
import { inLedger, newAgent, topUp } from '@nawaina/test-environment/money';
import { openAccount } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Corrections, countedOf, startCorrections } from './world.ts';

let world: Corrections;
beforeAll(async () => {
  world = await startCorrections();
});
afterAll(() => world?.close());
const refused = { status: 403, body: { code: 'own_request' } };
const mark = (rideId: string) =>
  world.nawaina.query(`begin; set local session_replication_role = replica;
    update rides set marks = array['reason_disputed'] where id = '${rideId}'; commit;`);

test('AC-3 150 and then 60 for the same captain on one day: the second waits for somebody else', async () => {
  const { nawaina, support, accountant, owner, balanceOf, expectSound } = world;
  const { captain } = await world.both();
  expect((await accountOf(nawaina, support, captain)).alone).toBe(200_00);
  const first = await corrected(nawaina, support, { captainId: captain.id, amount: 150_00 }, 'خُصم مرتين');
  expect(first.state).toBe('posted');
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: 150_00, reason: 'خُصم مرتين', by: 'ريم', approvedBy: null },
  });
  expect((await accountOf(nawaina, support, captain)).alone).toBe(50_00);
  const second = await corrected(nawaina, support, { captainId: captain.id, amount: 60_00 }, 'تعويض');
  expect(second.state).toBe('waiting');
  expect(await balanceOf(captain)).toBe(150_00);
  expect((await statementOf(nawaina, captain)).lines).toHaveLength(1);

  // Support asks and never approves. Whoever asked does not either, and the captain sees nothing until then.
  expect(await close(nawaina, support, second.id, 'approve')).toMatchObject({ status: 403 });
  const { corrections, limit } = await decisionsOf(nawaina, accountant);
  expect(limit).toBe(200_00);
  expect(corrections.find(({ id }) => id === second.id)).toMatchObject({
    ...{ kind: 'amount', amount: 60_00, reason: 'تعويض', captain: { id: captain.id } },
    by: { id: support.id, name: 'ريم الأحمد' },
  });
  good(await close(nawaina, accountant, second.id, 'approve'));
  expect(await balanceOf(captain)).toBe(210_00);
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ amount: 60_00, reason: 'تعويض', by: 'ريم', approvedBy: 'دعاء' },
  });
  // What two people did does not use up what one may do.
  expect(await corrected(nawaina, support, { captainId: captain.id, amount: 50_00 })).toMatchObject({
    state: 'posted',
  });
  // Another person and another captain begin anew.
  expect((await corrected(nawaina, owner, { captainId: captain.id, amount: -200_00 })).state).toBe('posted');
  expect(await balanceOf(captain)).toBe(60_00);
  await expectSound();
});

test('AC-3 nobody approves what they asked for, the owner neither, and nobody can say who they are', async () => {
  const { nawaina, accountant, owner, balanceOf } = world;
  const { captain } = await world.both();
  for (const [asker, other] of [
    [owner, accountant],
    [accountant, owner],
  ] as const) {
    const { id, state } = await corrected(nawaina, asker, { captainId: captain.id, amount: 300_00 });
    expect(state).toBe('waiting');
    for (const how of ['approve', 'refuse'] as const) {
      expect(await close(nawaina, asker, id, how)).toMatchObject(refused);
    }
    // Only whoever asked takes it back.
    expect(await close(nawaina, other, id, 'withdraw')).toMatchObject({ status: 403 });
    good(await close(nawaina, other, id, 'approve'));
    const [entry] = await nawaina.query(
      'select maker_id, approver_id from ledger_entries where source_id = $1',
      [id],
    );
    expect(entry).toEqual({ maker_id: asker.id, approver_id: other.id });
  }
  expect(await balanceOf(captain)).toBe(600_00);
  // A second person in the request changes nothing.
  const { state } = good(
    await correct(nawaina, owner, {
      ...{ captainId: captain.id, amount: 300_00, approverId: accountant.id, supportId: accountant.id },
    } as never),
  );
  expect(state).toBe('waiting');
  expect(await balanceOf(captain)).toBe(600_00);
});

test('AC-3 a correction needs a reason, an amount and one thing that it is about', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain } = await world.both();
  const captainId = captain.id;
  for (const reason of ['', ' \n '])
    expect((await correct(nawaina, support, { captainId, amount: 10_00 }, reason)).status).toBe(400);
  for (const what of [
    { captainId, amount: 0 },
    { captainId, amount: 0.5 },
    { captainId },
    { captainId, amount: 10_00, rideId: crypto.randomUUID() },
    {},
  ]) {
    expect((await correct(nawaina, support, what as never)).status, JSON.stringify(what)).toBe(400);
  }
  for (const what of [
    { captainId: crypto.randomUUID(), amount: 10_00 },
    { rideId: crypto.randomUUID() },
    { handoverId: crypto.randomUUID() },
  ]) {
    expect(await correct(nawaina, support, what)).toMatchObject({ status: 404 });
  }
  expect(await balanceOf(captain)).toBe(0);
  const key = crypto.randomUUID();
  const same = await Promise.all(
    Array.from({ length: 20 }, () =>
      correct(nawaina, support, { captainId, amount: 40_00 }, 'مرة واحدة', key),
    ),
  );
  expect(countedOf(same).counted).toBe(20);
  expect(await balanceOf(captain)).toBe(40_00);
});

test('AC-3 whoever stands before a line or a report reads first whether it will wait', async () => {
  const { nawaina, support, accountant, owner } = world;
  // Of nobody else, so that only what is moved here counts.
  const agent = await newAgent(nawaina, owner, { shop: 'مكتبة الياسمين' });
  const { captain, customer } = await world.both();
  const second = async (handoverId: string) =>
    (await accountOf(nawaina, accountant, captain)).lines.find((one) => one.handoverId === handoverId)
      ?.needsSecond;
  const { shareRate } = await topUp(nawaina, agent, captain, 200_00);
  expect(shareRate).toBeGreaterThan(0);
  const [whole, small, large] = [
    (await topUp(nawaina, agent, captain, 200_00)).id,
    (await topUp(nawaina, agent, captain, 100_00)).id,
    (await topUp(nawaina, agent, captain, 500_00)).id,
  ];
  // 200 and the share of the shop are more than 200 on the account of the shop.
  expect(await second(whole)).toBe('share');
  expect(await second(small)).toBeNull();
  expect(await second(large)).toBe('limit');
  expect((await corrected(nawaina, accountant, { handoverId: whole })).state).toBe('waiting');
  // What was moved for another captain counts for the shop.
  const { captain: another } = await world.both();
  const theirs = await topUp(nawaina, agent, another, 150_00);
  expect((await corrected(nawaina, accountant, { handoverId: theirs.id })).state).toBe('posted');
  expect(await second(small)).toBe('agent');
  good(await correct(nawaina, accountant, { captainId: captain.id, amount: 150_00 }));
  expect(await second(small)).toBe('captain');
  expect((await corrected(nawaina, accountant, { handoverId: small })).state).toBe('waiting');

  const { rideId } = await world.ride(150_00, 100_00, { captain, customer });
  good(await report(nawaina, captain, rideId, 100_00));
  const its = async (person: typeof support) => (await reportOf(nawaina, person, rideId)).needsSecond;
  expect(await its(support)).toBe(false);
  good(await correct(nawaina, support, { captainId: captain.id, amount: 190_00 }));
  expect(await its(support)).toBe(true);
  expect(await its(accountant)).toBe(false);
});

test('AC-4 of many approvals, refusals and a withdrawal at one moment one counts', async () => {
  const { nawaina, accountant, support, owner, balanceOf, expectSound } = world;
  const third = await openAccount(nawaina, 'accountant', 'هدى');
  for (let round = 0; round < 10; round += 1) {
    const { captain } = await world.both();
    const { id } = await corrected(nawaina, support, { captainId: captain.id, amount: 500_00 });
    const answers = await Promise.all([
      close(nawaina, accountant, id, 'approve'),
      ...(round % 2 ? [] : [close(nawaina, support, id, 'withdraw'), close(nawaina, owner, id, 'refuse')]),
      close(nawaina, owner, id, 'approve'),
      close(nawaina, third, id, 'approve'),
    ]);
    expect(countedOf(answers)).toEqual({ counted: 1, codes: ['correction_closed'] });
    const [row] = await nawaina.query<{ state: string }>('select state from corrections where id = $1', [id]);
    expect(await balanceOf(captain)).toBe(row?.state === 'posted' ? 500_00 : 0);
    const { corrections } = await decisionsOf(nawaina, owner);
    expect(corrections.map((one) => one.id)).not.toContain(id);
  }
  await expectSound();
});

test('AC-3 fifty at one moment never get past the limit of one person', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain } = await world.both();
  const answers = await Promise.all(
    Array.from({ length: 50 }, () => corrected(nawaina, support, { captainId: captain.id, amount: 30_00 })),
  );
  expect(answers.filter(({ state }) => state === 'posted')).toHaveLength(6);
  expect(answers.filter(({ state }) => state === 'waiting')).toHaveLength(44);
  expect(await balanceOf(captain)).toBe(180_00);
});

test('AC-6 the commission of a marked ride comes back once, with a reason, and of no other ride', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, rideId } = await world.ride(150_00);
  expect(await correct(nawaina, support, { rideId })).toMatchObject({
    ...{ status: 409, body: { code: 'transition_refused' } },
  });
  await mark(rideId);
  const answers = await Promise.all(
    Array.from({ length: 10 }, () => correct(nawaina, support, { rideId }, 'نزل الزبون قبل الوجهة')),
  );
  expect(countedOf(answers).counted).toBe(1);
  expect(await balanceOf(captain)).toBe(0);
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ amount: 15_00, takesBack: 'commission', reason: 'نزل الزبون قبل الوجهة', by: 'ريم' },
  });
  // The day has its room again, as if the ride had cost nothing.
  expect(good(await correctAgainIsRefused(rideId))).toEqual({ entries: 1, amount: 15_00 });
});
/** A second time finds nothing to give back, and what was taken stands in the books. */
async function correctAgainIsRefused(rideId: string) {
  expect((await correct(world.nawaina, world.owner, { rideId })).status).toBe(409);
  return { status: 200, body: await takenFor(world.nawaina, rideId) };
}

test('AC-6 without a mark the report decides: before the answer, and after a no', async () => {
  const { nawaina, support, balanceOf } = world;
  const { captain, rideId } = await world.ride(150_00, 100_00);
  good(await report(nawaina, captain, rideId, 100_00));
  const around = { status: 409, body: { code: 'transition_refused' } };
  expect(await correct(nawaina, support, { rideId })).toMatchObject(around);
  good(await decide(nawaina, support, (await reportOf(nawaina, support, rideId)).id, 'دفع كاملًا.'));
  expect(await correct(nawaina, support, { rideId })).toMatchObject(around);
  expect(await balanceOf(captain)).toBe(-15_00);
  // The database says the same to whoever gets past the server.
  await expect(
    nawaina.query(`insert into corrections (kind, ride_id, amount, reason, asked_by)
      values ('commission', '${rideId}', 1, 'اختبار', '${support.id}')`),
  ).rejects.toThrow();
  // With a mark it can still come back, and the captain sees that it did.
  await mark(rideId);
  good(await correct(nawaina, support, { rideId }, 'خطأ في الحساب'));
  expect(await listedRide(nawaina, captain, rideId)).toMatchObject({
    ...{ report: { state: 'refused' }, commission: { isReturned: true } },
  });
});

test('AC-6 with a report on a marked ride too, whichever is posted first closes the other', async () => {
  const { nawaina, support, accountant, terms, balanceOf, expectSound } = world;
  // The ride first: the report is answered with a yes.
  const one = await world.ride(150_00, 100_00);
  await mark(one.rideId);
  good(await report(nawaina, one.captain, one.rideId, 100_00));
  const { id } = await reportOf(nawaina, support, one.rideId);
  good(await correct(nawaina, support, { rideId: one.rideId }, 'خطأ في الحساب'));
  expect(await balanceOf(one.captain)).toBe(0);
  expect(await listedRide(nawaina, one.captain, one.rideId)).toMatchObject({
    report: { state: 'accepted', returned: 15_00 },
  });
  expect((await decide(nawaina, support, id, true)).status).toBe(409);

  // The report after the ride: a yes posts nothing more.
  const two = await world.ride(150_00, 100_00);
  await mark(two.rideId);
  good(await correct(nawaina, support, { rideId: two.rideId }));
  good(await report(nawaina, two.captain, two.rideId, 100_00));
  good(await decide(nawaina, support, (await reportOf(nawaina, support, two.rideId)).id, true));
  expect(await balanceOf(two.captain)).toBe(0);
  expect((await statementOf(nawaina, two.captain)).lines).toHaveLength(2);

  // One that waits for a second person is withdrawn by the one that is posted.
  await terms({ capRide: 400_00, capDay: 1_000_00 });
  try {
    const three = await world.ride(1_900_00, 100_00);
    await mark(three.rideId);
    good(await correct(nawaina, support, { captainId: three.captain.id, amount: 100_00 }));
    const waiting = await corrected(nawaina, support, { rideId: three.rideId });
    expect(waiting.state).toBe('waiting');
    good(await report(nawaina, three.captain, three.rideId, 100_00));
    const its = await reportOf(nawaina, accountant, three.rideId);
    good(await decide(nawaina, accountant, its.id, true));
    expect(await balanceOf(three.captain)).toBe(100_00);
    const [row] = await nawaina.query('select state from corrections where id = $1', [waiting.id]);
    expect(row).toEqual({ state: 'withdrawn' });
    // Whoever closed it stands in the log.
    const written = (await linesOf(nawaina, 'money')).filter(({ subject }) => subject === three.captain.id);
    expect(written.find(({ action }) => action === 'correction_withdrawn')).toMatchObject({
      staff_id: accountant.id,
    });
    expect(await close(nawaina, accountant, waiting.id, 'approve')).toMatchObject({
      ...{ status: 409, body: { code: 'correction_closed' } },
    });
  } finally {
    await terms();
  }
  await expectSound();
});

test('AC-6 a report and the page of the ride at one moment give it back once', async () => {
  const { nawaina, support, accountant, balanceOf } = world;
  for (let round = 0; round < 6; round += 1) {
    const { captain, rideId } = await world.ride(150_00, 100_00);
    await mark(rideId);
    good(await report(nawaina, captain, rideId, 100_00));
    const { id } = await reportOf(nawaina, support, rideId);
    const answers = await Promise.all([
      decide(nawaina, support, id, true),
      correct(nawaina, accountant, { rideId }),
    ]);
    expect(answers.some(({ status }) => status < 300)).toBe(true);
    expect(answers.every(({ status }) => status < 500)).toBe(true);
    expect(await balanceOf(captain)).toBe(0);
    expect((await listedRide(nawaina, captain, rideId)).report?.state).toBe('accepted');
  }
});

test('AC-3 taken back or corrected, what an agent owes changes only where it should', async () => {
  const { nawaina, owner, support, balanceOf } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  await topUp(nawaina, agent, captain, 100_00);
  good(await correct(nawaina, support, { captainId: captain.id, amount: -30_00 }, 'هدية كُتبت مرتين'));
  expect(await balanceOf(captain)).toBe(70_00);
  expect(await inLedger(nawaina, 'top_up_agent', agent.id)).toBe(98_00);
});
