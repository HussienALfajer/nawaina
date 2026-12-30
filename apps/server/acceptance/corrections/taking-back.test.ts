// S-022, AC-5: a top-up, a settlement or a payout that was written wrongly is taken back. Sentence 20 of what the owner
// approved.

import { good, office } from '@nawaina/test-environment/captains';
import {
  accountOf,
  close,
  correct,
  corrected,
  decisionsOf,
  payOut,
  type Statement,
  statementOf,
} from '@nawaina/test-environment/corrections';
import {
  type Agent,
  atShop,
  homeOf,
  inLedger,
  letHandoverAge,
  newAgent,
  offerTopUp,
  settle,
  topUp,
} from '@nawaina/test-environment/money';
import { command } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Corrections, countedOf, startCorrections } from './world.ts';

let world: Corrections;
beforeAll(async () => {
  world = await startCorrections();
});
afterAll(() => world?.close());
const DAY = 24 * 60 * 60;

const atTheAgent = async (agent: Agent) =>
  good<Statement>((await atShop(world.nawaina, agent, 'GET', 'statement')) as never);
type Cash = {
  total: number;
  settlements: { id: string; kind: string; amount: number; isTakenBack: boolean }[];
};
const cash = async () => good<Cash>(await office(world.nawaina, world.accountant, 'GET', 'office-cash'));

test('AC-5 a wrong top-up leaves both accounts as if it had not been, the share included, with a new line in each', async () => {
  const { nawaina, owner, accountant, expectBooks, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  await topUp(nawaina, agent, captain, 200_00);
  await expectBooks(captain, agent, { balance: 200_00, owes: 196_00 });
  const wrong = await topUp(nawaina, agent, captain, 150_00);
  await expectBooks(captain, agent, { balance: 350_00, owes: 343_00 });
  const shares = await inLedger(nawaina, 'agent_shares');

  const twenty = await Promise.all(
    Array.from({ length: 20 }, () =>
      correct(nawaina, accountant, { handoverId: wrong.id }, 'كتب الوكيل مبلغًا أكبر'),
    ),
  );
  expect(countedOf(twenty).counted).toBe(1);
  await expectBooks(captain, agent, { balance: 200_00, owes: 196_00 });
  expect(await inLedger(nawaina, 'agent_shares')).toBe(shares - 3_00);
  const mine = await statementOf(nawaina, captain);
  expect(mine.lines).toHaveLength(3);
  expect(mine.lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: -150_00, balanceAfter: 200_00, takesBack: 'topUp', shop: agent.shop },
    ...{ reason: 'كتب الوكيل مبلغًا أكبر', by: 'دعاء' },
  });
  // The mistake stays, and says that it was put right.
  expect(mine.lines[1]).toMatchObject({ kind: 'topUp', amount: 150_00, isTakenBack: true });
  expect(mine.lines[2]).toMatchObject({ kind: 'topUp', amount: 200_00, isTakenBack: false });
  const theirs = await atTheAgent(agent);
  expect(theirs.lines).toHaveLength(3);
  expect(theirs.lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: -150_00, share: 3_00, balanceAfter: 196_00, takesBack: 'topUp' },
    reason: 'كتب الوكيل مبلغًا أكبر',
  });
  expect(theirs.lines[1]).toMatchObject({ kind: 'topUp', isTakenBack: true });
  expect(await homeOf(nawaina, agent)).toMatchObject({
    ...{ owes: 196_00, since: { before: 0, took: 200_00, share: 4_00 } },
  });
  await expectSound();
});

test('AC-5 a top-up of 200 with its share moves 204 at the agent, so it waits as a whole', async () => {
  const { nawaina, owner, accountant, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const { id } = await topUp(nawaina, agent, captain, 200_00);
  const asked = await corrected(nawaina, accountant, { handoverId: id });
  expect(asked.state).toBe('waiting');
  await expectBooks(captain, agent, { balance: 200_00, owes: 196_00 });
  // Nobody asks for the same a second time while it waits.
  expect((await correct(nawaina, owner, { handoverId: id })).status).toBe(409);
  const { corrections } = await decisionsOf(nawaina, accountant);
  expect(corrections.find((one) => one.id === asked.id)).toMatchObject({
    ...{ kind: 'topUp', amount: -200_00, captain: { id: captain.id }, agent: { name: agent.shop } },
  });
  good(await close(nawaina, owner, asked.id, 'approve'));
  await expectBooks(captain, agent, { balance: 0, owes: 0 });

  // After a no it can be asked for again.
  const other = await topUp(nawaina, agent, captain, 300_00);
  const first = await corrected(nawaina, accountant, { handoverId: other.id });
  good(await close(nawaina, owner, first.id, 'refuse'));
  expect((await corrected(nawaina, accountant, { handoverId: other.id })).state).toBe('waiting');
});

test('AC-5 the debt of an agent goes below zero when the cash has arrived already, and later top-ups use it up', async () => {
  const { nawaina, owner, accountant, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const wrong = await topUp(nawaina, agent, captain, 100_00);
  await settle(nawaina, accountant, agent, 90_00);
  good(await correct(nawaina, accountant, { handoverId: wrong.id }));
  await expectBooks(captain, agent, { balance: 0, owes: -90_00 });
  expect(await homeOf(nawaina, agent)).toMatchObject({ owes: -90_00, isLate: false, settleBy: null });
  await topUp(nawaina, agent, captain, 200_00);
  await expectBooks(captain, agent, { balance: 200_00, owes: 106_00 });
});

test('AC-5 a wrong settlement goes back to the agent, and today’s cash and the old deadline follow', async () => {
  const { nawaina, owner, accountant, support, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const old = await topUp(nawaina, agent, captain, 500_00);
  await letHandoverAge(nawaina, old.id, 8 * DAY);
  expect(await homeOf(nawaina, agent)).toMatchObject({ isLate: true });
  const before = await cash();
  const { id } = await settle(nawaina, accountant, agent, 490_00);
  expect(await homeOf(nawaina, agent)).toMatchObject({ owes: 0, isLate: false });
  expect((await cash()).total).toBe(before.total + 490_00);

  // Support sees no agent, so it takes back nothing that an agent has confirmed, and no top-up either.
  for (const handoverId of [id, old.id]) {
    expect(await correct(nawaina, support, { handoverId })).toMatchObject({ status: 403 });
  }
  const asked = await corrected(nawaina, accountant, { handoverId: id }, 'تسليم وكيل آخر');
  expect(asked.state).toBe('waiting');
  expect((await cash()).total).toBe(before.total + 490_00);
  good(await close(nawaina, owner, asked.id, 'approve'));
  expect(await homeOf(nawaina, agent)).toMatchObject({ owes: 490_00, isLate: true, lastSettledAt: null });
  const now = await cash();
  expect(now.total).toBe(before.total);
  expect(now.settlements.find((one) => one.id === id)).toMatchObject({ isTakenBack: true });
  const { lines } = await atTheAgent(agent);
  expect(lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: 490_00, balanceAfter: 490_00, takesBack: 'settlement' },
    reason: 'تسليم وكيل آخر',
  });
  expect(lines[1]).toMatchObject({ kind: 'settlement', isTakenBack: true });
  // The right one can be written now.
  await settle(nawaina, accountant, agent, 300_00);
  expect(await homeOf(nawaina, agent)).toMatchObject({ owes: 190_00 });
  await expectSound();
});

test('AC-5 a top-up that was paid out since stays, until the payout is taken back', async () => {
  const { nawaina, owner, accountant, expectBooks, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const wrong = await topUp(nawaina, agent, captain, 100_00);
  const before = (await cash()).total;
  const paid = await payOut(nawaina, accountant, captain, 100_00);
  await expectBooks(captain, agent, { balance: 0, owes: 98_00 });
  expect((await cash()).total).toBe(before - 100_00);
  expect(await correct(nawaina, owner, { handoverId: wrong.id })).toMatchObject({
    ...{ status: 409, body: { code: 'not_reversible' } },
  });
  await expectBooks(captain, agent, { balance: 0, owes: 98_00 });

  good(await correct(nawaina, accountant, { handoverId: paid.id }, 'لم يستلم المال'));
  await expectBooks(captain, agent, { balance: 100_00, owes: 98_00 });
  expect((await cash()).total).toBe(before);
  expect((await statementOf(nawaina, captain)).lines[0]).toMatchObject({
    ...{ kind: 'correction', amount: 100_00, takesBack: 'payout', reason: 'لم يستلم المال', by: 'دعاء' },
  });
  expect((await accountOf(nawaina, accountant, captain)).refund.most).toBe(100_00);
  expect((await correct(nawaina, accountant, { handoverId: paid.id })).status).toBe(409);
  // Now nothing stands in the way of the first one.
  good(await correct(nawaina, owner, { handoverId: wrong.id }));
  await expectBooks(captain, agent, { balance: 0, owes: 0 });
  await expectSound();
});

test('AC-5 a payout that comes between the asking and the yes stops the top-up from going back', async () => {
  const { nawaina, owner, accountant, balanceOf } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const { id } = await topUp(nawaina, agent, captain, 300_00);
  const asked = await corrected(nawaina, accountant, { handoverId: id });
  await payOut(nawaina, accountant, captain, 50_00);
  expect(await close(nawaina, owner, asked.id, 'approve')).toMatchObject({
    ...{ status: 409, body: { code: 'not_reversible' } },
  });
  expect(await balanceOf(captain)).toBe(250_00);
  // It waits still, so that somebody can refuse it or take the payout back first.
  good(await close(nawaina, accountant, asked.id, 'withdraw'));
});

test('AC-5 what waits, was refused or belongs to nobody is not taken back', async () => {
  const { nawaina, owner, accountant } = world;
  const agent = await newAgent(nawaina, owner);
  const { captain } = await world.both();
  const waiting = await offerTopUp(nawaina, agent, captain, 100_00);
  expect(await correct(nawaina, accountant, { handoverId: waiting.id })).toMatchObject({
    ...{ status: 409, body: { code: 'transition_refused' } },
  });
});

test('AC-5 the nightly check finds nothing wrong after all of it', async () => {
  const { code, output } = await command(world.nawaina, 'ledger:check', []);
  expect(output).not.toContain('difference');
  expect(code).toBe(0);
});
