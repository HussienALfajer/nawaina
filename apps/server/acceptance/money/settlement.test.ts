// S-020, AC-8 and AC-11: the shop hands the cash over, what is owed falls only after its yes, and the panel adds up.
import { good, office } from '@nawaina/test-environment/captains';
import {
  type Agent,
  answerSettlement,
  entriesOf,
  homeOf,
  inLedger,
  letHandoverAge,
  newAgent,
  offerSettlement,
  offerTopUp,
  type PanelAgent,
  say,
  settle,
  topUp,
  writeSettlement,
} from '@nawaina/test-environment/money';
import { newCaptain } from '@nawaina/test-environment/rides';
import { command } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Money, startMoney } from './world.ts';

let world: Money;
beforeAll(async () => {
  world = await startMoney();
});
afterAll(() => world?.close());

const DAY = 24 * 60 * 60;
const inPanel = async (agent: Pick<Agent, 'id'>) =>
  good<{ agent: PanelAgent }>(await office(world.nawaina, world.accountant, 'GET', `agents/${agent.id}`))
    .agent;
/** Cash that reached us without a hand-over, as a correction could make the debt fall. */
const lessOwed = (agent: Agent, amount: number) =>
  world.nawaina.query('select post_ledger_entry($1::jsonb)', [
    JSON.stringify({
      ...{
        idempotency_key: crypto.randomUUID(),
        position: 1,
        kind: 'manual_adjustment',
        source_type: 'support_case',
      },
      ...{ source_id: crypto.randomUUID(), maker_type: 'support', maker_id: world.owner.id, used_values: {} },
      reason: 'a test',
      lines: [
        { kind: 'support_cost', owner_id: null, amount, currency: 'SYP' },
        { kind: 'top_up_agent', owner_id: agent.id, amount: -amount, currency: 'SYP' },
      ],
    }),
  ]);

test('AC-8 the debt falls only after the agent confirmed, and a part is possible', async () => {
  const { nawaina, owner, accountant, expectBooks, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 1_000_00);

  const written = await offerSettlement(nawaina, accountant, agent, 500_00);
  expect(written).toMatchObject({ state: 'waiting', amount: 500_00, by: 'دعاء' });
  expect(await homeOf(nawaina, agent)).toMatchObject({
    ...{ owes: 980_00, settlement: { id: written.id, state: 'waiting', amount: 500_00, by: 'دعاء' } },
  });
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 980_00 });

  const key = crypto.randomUUID();
  const yes = await answerSettlement(nawaina, agent, written.id, 'confirm', key);
  expect(yes).toMatchObject({ status: 200, body: { owes: 480_00, settlement: { state: 'confirmed' } } });
  expect((await answerSettlement(nawaina, agent, written.id, 'confirm', key)).status).toBe(200);
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 480_00 });
  expect(await entriesOf(nawaina, written.id)).toEqual(['settlement']);

  // The rest is owed as before, also what is less than the smallest note.
  await settle(nawaina, accountant, agent, 480_00);
  await topUp(nawaina, agent, captain, 10_00);
  expect((await homeOf(nawaina, agent)).owes).toBe(9_80);
  expect(await writeSettlement(nawaina, accountant, agent, 10_00)).toMatchObject({
    ...{ status: 409, body: { code: 'more_than_owed' } },
  });
  await expectSound();
});

test('AC-8 refused, cancelled and late settlements change nothing, and one waits at a time', async () => {
  const { nawaina, owner, accountant, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 1_000_00);

  const no = await offerSettlement(nawaina, accountant, agent, 500_00);
  expect(await writeSettlement(nawaina, owner, agent, 100_00)).toMatchObject({
    ...{ status: 409, body: { code: 'handover_waiting' } },
  });
  good(await answerSettlement(nawaina, agent, no.id, 'decline'));
  expect((await inPanel(agent)).settlement).toMatchObject({ id: no.id, state: 'declined' });

  const taken = await offerSettlement(nawaina, accountant, agent, 500_00);
  good(await office(nawaina, accountant, 'POST', `settlements/${taken.id}/cancel`, {}));
  const late = await offerSettlement(nawaina, accountant, agent, 500_00);
  await letHandoverAge(nawaina, late.id, 15 * 60 + 1);
  for (const [id, reason] of [
    [no.id, 'declined'],
    [taken.id, 'cancelled'],
    [late.id, 'expired'],
  ] as const) {
    expect(await answerSettlement(nawaina, agent, id, 'confirm')).toMatchObject({
      ...{ status: 409, body: { code: 'handover_over', reason } },
    });
  }
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 980_00 });
  await settle(nawaina, accountant, agent, 980_00);
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 0 });
});

test('AC-8 more than is owed is refused, also when the debt fell while the settlement waited', async () => {
  const { nawaina, owner, accountant, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 1_000_00);
  for (const amount of [990_00, 5_000_00]) {
    expect(await writeSettlement(nawaina, accountant, agent, amount)).toMatchObject({
      ...{ status: 409, body: { code: 'more_than_owed' } },
    });
  }
  for (const amount of [0, -10_00, 5_00]) {
    expect((await writeSettlement(nawaina, accountant, agent, amount)).status).toBe(400);
  }

  const written = await offerSettlement(nawaina, accountant, agent, 980_00);
  await lessOwed(agent, 100_00);
  const key = crypto.randomUUID();
  const refused = { status: 409, body: { code: 'more_than_owed' } };
  expect(await answerSettlement(nawaina, agent, written.id, 'confirm', key)).toMatchObject(refused);
  expect(await answerSettlement(nawaina, agent, written.id, 'confirm', key)).toMatchObject(refused);
  // It ends there, so that somebody counts again and writes what is right.
  expect((await homeOf(nawaina, agent)).settlement).toMatchObject({ id: written.id, state: 'cancelled' });
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 880_00 });
  await settle(nawaina, accountant, agent, 880_00);
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 0 });
});

test('AC-8 without a most, the ledger posts a settlement as it did before', async () => {
  const { nawaina } = world;
  const id = crypto.randomUUID();
  const entry = (more: object) => ({
    ...{ idempotency_key: crypto.randomUUID(), position: 1, kind: 'settlement', source_type: 'settlement' },
    ...{ source_id: crypto.randomUUID(), maker_type: 'system', used_values: {}, ...more },
    lines: [
      { kind: 'cash_received', owner_id: null, amount: 100_00, currency: 'SYP' },
      { kind: 'top_up_agent', owner_id: id, amount: -100_00, currency: 'SYP' },
    ],
  });
  const post = (more: object) =>
    nawaina.query('select post_ledger_entry($1::jsonb)', [JSON.stringify(entry(more))]);
  await post({});
  expect(await inLedger(nawaina, 'top_up_agent', id)).toBe(-100_00);
});

test('AC-11 an agent is late while at least 10 SYP of a top-up older than 7 days are owed, also after a part', async () => {
  const { nawaina, owner, accountant } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const old = await topUp(nawaina, agent, captain, 1_000_00);
  const { settleBy } = await homeOf(nawaina, agent);
  const [{ answered_at }] = (await nawaina.query<{ answered_at: Date }>(
    'select answered_at from cash_handovers where id = $1',
    [old.id],
  )) as [{ answered_at: Date }];
  expect(Date.parse(settleBy ?? '')).toBe(answered_at.getTime() + 7 * DAY * 1_000);

  await letHandoverAge(nawaina, old.id, 7 * DAY - 60);
  expect(await inPanel(agent)).toMatchObject({ isLate: false });
  await letHandoverAge(nawaina, old.id, 120);
  await topUp(nawaina, agent, captain, 1_000_00);
  expect(await inPanel(agent)).toMatchObject({ isLate: true, owes: 1_960_00 });
  expect(await homeOf(nawaina, agent)).toMatchObject({ isLate: true });

  // The oldest is paid first: 970 of its 980 leave exactly 10 of it.
  await settle(nawaina, accountant, agent, 970_00);
  expect(await inPanel(agent)).toMatchObject({ isLate: true, owes: 990_00 });
  const { agents } = good<{ agents: PanelAgent[] }>(await office(nawaina, accountant, 'GET', 'agents'));
  expect(agents[0]).toMatchObject({ id: agent.id, isLate: true });
  await settle(nawaina, accountant, agent, 10_00);
  expect(await inPanel(agent)).toMatchObject({ isLate: false, owes: 980_00 });
  expect((await homeOf(nawaina, agent)).isLate).toBe(false);

  // Less than the smallest note cannot be handed over, so nobody is late for it.
  const small = await newAgent(nawaina, owner);
  const few = await topUp(nawaina, small, captain, 10_00);
  await letHandoverAge(nawaina, few.id, 30 * DAY);
  expect(await inPanel(small)).toMatchObject({ isLate: false, owes: 9_80 });
  expect((await homeOf(nawaina, small)).settleBy).toBeNull();
});

test('AC-11 the sums of «المال» equal the ledger, with the result of its daily check', async () => {
  const { nawaina, owner, accountant } = world;
  await topUp(nawaina, await newAgent(nawaina, owner), await newCaptain(nawaina), 730_00);
  const money = good(await office(nawaina, accountant, 'GET', 'money')) as {
    sums: { captains: number; agents: number; commissionToday: number; lateAgents: number };
    check: { at: string; isRight: boolean } | null;
    captains: { id: string; balance: number }[];
  };
  const sumOf = async (kind: string) => {
    const [row] = await nawaina.query<{ sum: string }>(
      `select coalesce(sum(l.amount), 0)::text as sum from ledger_accounts a join ledger_lines l on l.account_id = a.id
       where a.kind = $1`,
      [kind],
    );
    return Number(row?.sum);
  };
  expect(money.sums).toMatchObject({
    ...{
      captains: 0 - (await sumOf('captain_balance')),
      agents: await sumOf('top_up_agent'),
      commissionToday: 0,
    },
  });
  expect(money.check).toMatchObject({ isRight: true });

  // A check that found something says so.
  await nawaina.query(
    `insert into ledger_checks (started_at, ended_at, accounts, entries, differences)
     values (clock_timestamp(), clock_timestamp(), 1, 1, '[{"what":"balance"}]')`,
  );
  expect(good(await office(nawaina, accountant, 'GET', 'money'))).toMatchObject({
    check: { isRight: false },
  });
});

test('AC-11 a captain is found by name or plate, and by a balance below zero', async () => {
  const { nawaina, accountant } = world;
  const captain = await newCaptain(nawaina, { name: 'زياد المصري' });
  const poor = await newCaptain(nawaina, { name: 'سامر النجار' });
  await nawaina.query('select post_ledger_entry($1::jsonb)', [
    JSON.stringify({
      ...{ idempotency_key: crypto.randomUUID(), position: 1, kind: 'commission', source_type: 'ride' },
      ...{ source_id: crypto.randomUUID(), maker_type: 'system', used_values: {} },
      lines: [
        { kind: 'captain_balance', owner_id: poor.id, amount: 15_00, currency: 'SYP' },
        { kind: 'commission_earned', owner_id: null, amount: -15_00, currency: 'SYP' },
      ],
    }),
  ]);
  const find = async (query: string) =>
    (
      good(await office(nawaina, accountant, 'GET', `money?${query}`)) as {
        captains: { id: string; balance: number }[];
      }
    ).captains;
  const digits = captain.plate.replace(/\D/g, '');
  for (const words of ['زياد', 'المصري', 'زياد المصري', digits, captain.plate]) {
    expect(
      (await find(new URLSearchParams({ find: words }).toString())).map(({ id }) => id),
      words,
    ).toContain(captain.id);
  }
  expect(await find(new URLSearchParams({ find: 'لا أحد هنا' }).toString())).toEqual([]);
  expect((await find('show=belowZero')).map(({ id, balance }) => ({ id, balance }))).toEqual([
    { id: poor.id, balance: -15_00 },
  ]);
  // Whoever needs attention stands first.
  expect((await find(''))[0]).toMatchObject({ id: poor.id });
  expect(good(await office(nawaina, accountant, 'GET', 'money'))).toMatchObject({
    sums: { commissionToday: 15_00 },
  });
});

test('AC-11 «النقد في المكتب اليوم» is what was confirmed on this Syrian day', async () => {
  const { nawaina, owner, accountant } = world;
  const agent = await newAgent(nawaina, owner, { shop: 'بقالية الشام' });
  await topUp(nawaina, agent, await newCaptain(nawaina), 5_000_00);
  type Cash = {
    total: number;
    settlements: { id: string; shop: string; amount: number; by: string; at: string }[];
  };
  const cash = async () => good<Cash>(await office(nawaina, accountant, 'GET', 'office-cash'));
  const before = (await cash()).total;

  const first = await settle(nawaina, accountant, agent, 300_00);
  const second = await settle(nawaina, owner, agent, 200_00);
  const waiting = await offerSettlement(nawaina, accountant, agent, 100_00);
  const now = await cash();
  expect(now.total).toBe(before + 500_00);
  expect(now.settlements.slice(0, 2)).toMatchObject([
    { id: second.id, shop: 'بقالية الشام', amount: 200_00, by: 'سليم' },
    { id: first.id, shop: 'بقالية الشام', amount: 300_00, by: 'دعاء' },
  ]);
  expect(JSON.stringify(now)).not.toContain(waiting.id);

  const moveTo = (moment: string) =>
    nawaina.query(`begin; set local session_replication_role = replica;
      update cash_handovers set answered_at = ${moment} where id = '${first.id}';
      update ledger_entries set occurred_at = ${moment}, posted_at = ${moment} where source_id = '${first.id}'; commit;`);
  const midnight = `date_trunc('day', clock_timestamp(), 'Asia/Damascus')`;
  await moveTo(midnight);
  expect((await cash()).total).toBe(before + 500_00);
  await moveTo(`${midnight} - interval '1 millisecond'`);
  expect((await cash()).total).toBe(before + 200_00);
});

test('AC-11 the check of the ledger finds nothing wrong after all of it', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const { id } = await offerTopUp(nawaina, agent, captain, 100_00);
  good(await say(nawaina, captain, id, 'confirm'));
  const { code, output } = await command(nawaina, 'ledger:check', []);
  expect(output).not.toContain('difference');
  expect(code).toBe(0);
});
