// S-022, AC-8 and AC-9: who may do what, and what stays written down of it.
import { good, linesOf, office } from '@nawaina/test-environment/captains';
import {
  accountOf,
  cancelPayout,
  close,
  correct,
  corrected,
  decide,
  decisionsOf,
  offerPayout,
  report,
  reportOf,
  statementOf,
  writePayout,
} from '@nawaina/test-environment/corrections';
import { newAgent, settle, topUp } from '@nawaina/test-environment/money';
import { ask } from '@nawaina/test-environment/phones';
import { openAccount, type Role } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Corrections, startCorrections } from './world.ts';

let world: Corrections;
beforeAll(async () => {
  world = await startCorrections();
});
afterAll(() => world?.close());
const refused = { status: 403, body: { code: 'not_allowed' } };

test('AC-8 support corrects and decides reports, approves and returns nothing, and sees no agent', async () => {
  const { nawaina, support, owner, accountant } = world;
  const agent = await newAgent(nawaina, owner, { shop: 'مكتبة الياسمين' });
  const { captain, rideId } = await world.ride(150_00, 100_00);
  await topUp(nawaina, agent, captain, 100_00);
  const settled = await settle(nawaina, accountant, agent, 50_00);
  good(await report(nawaina, captain, rideId, 100_00));

  expect((await accountOf(nawaina, support, captain)).balance).toBe(85_00);
  const waiting = await corrected(nawaina, owner, { captainId: captain.id, amount: 300_00 });
  const settlement = await corrected(nawaina, accountant, { handoverId: settled.id });
  expect(settlement.state).toBe('posted');
  expect((await decisionsOf(nawaina, support)).corrections.map(({ id }) => id)).toContain(waiting.id);
  for (const how of ['approve', 'refuse'] as const) {
    expect(await close(nawaina, support, waiting.id, how)).toMatchObject(refused);
  }
  expect(await writePayout(nawaina, support, captain, 10_00)).toMatchObject(refused);
  const { id } = await offerPayout(nawaina, accountant, captain, 10_00);
  expect(await cancelPayout(nawaina, support, id)).toMatchObject(refused);
  for (const path of ['money', 'agents', `agents/${agent.id}`, 'office-cash']) {
    expect(await office(nawaina, support, 'GET', path), path).toMatchObject(refused);
  }
  good(await decide(nawaina, support, (await reportOf(nawaina, support, rideId)).id, true));
});

test('AC-8 support does not learn from the list what is settled with an agent', async () => {
  const { nawaina, support, owner, accountant, agent } = world;
  const { captain } = await world.both();
  await topUp(nawaina, agent, captain, 500_00);
  const { id } = await settle(nawaina, accountant, agent, 300_00);
  const asked = await corrected(nawaina, accountant, { handoverId: id });
  expect(asked.state).toBe('waiting');
  expect((await decisionsOf(nawaina, owner)).corrections.map((one) => one.id)).toContain(asked.id);
  expect((await decisionsOf(nawaina, support)).corrections.map((one) => one.id)).not.toContain(asked.id);
  // A top-up concerns the captain too, so it stands there, without the shop.
  const paid = await topUp(nawaina, agent, captain, 500_00);
  const wrong = await corrected(nawaina, accountant, { handoverId: paid.id });
  const seen = async (person: typeof support) =>
    (await decisionsOf(nawaina, person)).corrections.find((one) => one.id === wrong.id);
  expect(await seen(support)).toMatchObject({ agent: null, captain: { id: captain.id } });
  expect(await seen(owner)).toMatchObject({ agent: { id: agent.id } });
  expect((await accountOf(nawaina, support, captain)).waiting).toMatchObject([{ agent: null }]);
});

test('AC-8 no other role, no phone and nobody without a session has a way in', async () => {
  const { nawaina, agent } = world;
  const { captain, customer, rideId } = await world.ride(150_00, 100_00);
  const none = crypto.randomUUID();
  const doors: [string, string, unknown?][] = [
    ['GET', `corrections/captains/${captain.id}/balance`],
    ['GET', 'decisions'],
    ['POST', 'corrections', { captainId: captain.id, amount: 10_00, reason: 'هدية' }],
    ['POST', `corrections/${none}/approve`, {}],
    ['POST', `corrections/${none}/refuse`, {}],
    ['POST', `corrections/${none}/withdraw`, {}],
    ['POST', `non-payments/${none}`, { paidLess: true }],
    ['POST', `non-payments/${none}/number`, {}],
    ['POST', `captains/${captain.id}/payouts`, { amount: 10_00 }],
    ['POST', `payouts/${none}/cancel`, {}],
  ];
  for (const role of ['phoneAgent', 'captainReviewer'] as Role[]) {
    const person = await openAccount(nawaina, role);
    for (const [method, path, body] of doors) {
      expect(await office(nawaina, person, method, path, body), `${role} ${path}`).toMatchObject(refused);
    }
  }
  for (const [method, path, body] of doors) {
    expect((await office(nawaina, { cookie: '' }, method, path, body)).status, path).toBe(401);
    expect((await office(nawaina, { cookie: agent.cookie }, method, path, body)).status, path).toBe(401);
  }
  const say = (token?: string) =>
    ask(nawaina, 'POST', `captain/rides/${rideId}/non-payment`, {
      body: { amount: 0 },
      ...(token && { token }),
    });
  expect((await say()).status).toBe(401);
  // The other app has nothing at this address, like everywhere.
  expect((await say(customer.token)).status).toBe(404);
});

test('AC-8 the owner takes the right away, and it counts from the next request on', async () => {
  const { nawaina, owner, support } = world;
  const { captain } = await world.both();
  const turn = async (isOn: boolean) => {
    const [row] = await nawaina.query<{ version: number }>(
      `select version from role_permissions where role = 'support' and permission = 'correctBalances'`,
    );
    const cell = { role: 'support', permission: 'correctBalances', isOn, version: row?.version };
    good(await office(nawaina, owner, 'PUT', 'permissions', cell));
  };
  await turn(false);
  expect(await correct(nawaina, support, { captainId: captain.id, amount: 10_00 })).toMatchObject(refused);
  expect(await office(nawaina, support, 'GET', `corrections/captains/${captain.id}/balance`)).toMatchObject(
    refused,
  );
  await turn(true);
  good(await correct(nawaina, support, { captainId: captain.id, amount: 10_00 }));
});

test('AC-9 every action stands in the log with who, whom and why, and never with a name or a number', async () => {
  const { nawaina, support, accountant, owner, agent } = world;
  const { captain, customer, rideId } = await world.ride(150_00, 100_00);
  await topUp(nawaina, agent, captain, 100_00);
  good(await correct(nawaina, support, { captainId: captain.id, amount: 20_00 }, 'هدية من نوينا'));
  const one = await corrected(nawaina, support, { captainId: captain.id, amount: 400_00 }, 'تعويض عن رحلة');
  good(await close(nawaina, accountant, one.id, 'approve'));
  const two = await corrected(nawaina, support, { captainId: captain.id, amount: 400_00 }, 'تعويض ثانٍ');
  good(await close(nawaina, owner, two.id, 'refuse'));
  const three = await corrected(nawaina, support, { captainId: captain.id, amount: 400_00 }, 'تعويض ثالث');
  good(await close(nawaina, support, three.id, 'withdraw'));
  good(await report(nawaina, captain, rideId, 100_00));
  const { id } = await reportOf(nawaina, support, rideId);
  const { number } = good<{ number: string }>(
    await office(nawaina, support, 'POST', `non-payments/${id}/number`, {}),
  );
  expect(number).toBe(customer.number);
  good(await decide(nawaina, support, id, 'قال الزبون إنه دفع كاملًا.'));
  const payout = await offerPayout(nawaina, accountant, captain, 50_00);
  good(await cancelPayout(nawaina, owner, payout.id));

  const mine = (await linesOf(nawaina, 'money')).filter(({ subject }) => subject === captain.id).reverse();
  expect(mine.map(({ action, staff_id }) => [action, staff_id])).toEqual([
    ['correction_made', support.id],
    ['correction_asked', support.id],
    ['correction_approved', accountant.id],
    ['correction_asked', support.id],
    ['correction_refused', owner.id],
    ['correction_asked', support.id],
    ['correction_withdrawn', support.id],
    ['report_refused', support.id],
    ['payout_written', accountant.id],
    ['payout_cancelled', owner.id],
  ]);
  const shown = await linesOf(nawaina, 'people');
  expect(shown.find(({ action }) => action === 'number_shown')).toMatchObject({ staff_id: support.id });
  const written = JSON.stringify([mine, shown]);
  for (const secret of [customer.number, captain.number, 'خالد', 'هدية', 'تعويض']) {
    expect(written).not.toContain(secret);
  }
  // The page of the log puts the names and the reasons to it.
  type Shown = { action: string; reason?: string; amount?: number; subject?: { id: string; name: string } };
  const { lines } = good<{ lines: Shown[] }>(await office(nawaina, owner, 'GET', 'log?kind=money'));
  const read = lines.filter(({ subject }) => subject?.id === captain.id);
  expect(read).toHaveLength(10);
  expect(read.find(({ action }) => action === 'correction_approved')).toMatchObject({
    ...{ reason: 'تعويض عن رحلة', amount: 400_00 },
  });
  expect(read.find(({ action }) => action === 'report_refused')).toMatchObject({
    reason: 'قال الزبون إنه دفع كاملًا.',
  });
  expect(read[0]?.subject?.name).toMatch(/\S/);
});

test('AC-9 the captain reads first names and reasons, and nobody of the team in full', async () => {
  const { nawaina, support } = world;
  const { captain } = await world.both();
  good(await correct(nawaina, support, { captainId: captain.id, amount: 20_00 }, 'هدية من نوينا'));
  const all = await statementOf(nawaina, captain);
  expect(all.lines[0]).toMatchObject({ by: 'ريم', reason: 'هدية من نوينا' });
  expect(JSON.stringify(all)).not.toContain('الأحمد');
  expect(JSON.stringify(all)).not.toContain(support.id);
});

test('AC-9 the database keeps a report and a correction as they were, also from the server', async () => {
  const { nawaina, support } = world;
  const { captain, rideId } = await world.ride(150_00, 100_00);
  good(await report(nawaina, captain, rideId, 100_00));
  const { id } = await corrected(nawaina, support, { captainId: captain.id, amount: 400_00 });
  for (const change of [
    `update non_payment_reports set amount = 0 where ride_id = '${rideId}'`,
    `delete from non_payment_reports where ride_id = '${rideId}'`,
    `update corrections set amount = 1000 where id = '${id}'`,
    `update corrections set state = 'posted', approved_by = asked_by where id = '${id}'`,
    `update corrections set state = 'posted', approved_by = gen_random_uuid() where id = '${id}'`,
    `delete from corrections where id = '${id}'`,
  ]) {
    await expect(nawaina.query(change), change).rejects.toThrow();
  }
});
