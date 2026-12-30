// S-020, AC-9 to AC-13 below the screens: who may see and do what, the switch of the owner, and what captains read
// about shops.
import { good, office } from '@nawaina/test-environment/captains';
import {
  addAgent,
  aShop,
  atShop,
  cancelTopUp,
  homeOf,
  inLedger,
  lookFor,
  moneyOf,
  newAgent,
  offerSettlement,
  offerTopUp,
  type PanelAgent,
  say,
  setTopUps,
  settle,
  topUp,
  writeTopUp,
} from '@nawaina/test-environment/money';
import { ask, inventedNumber } from '@nawaina/test-environment/phones';
import { newCaptain, newCustomer } from '@nawaina/test-environment/rides';
import { openAccount, type Role, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Money, startMoney } from './world.ts';

let world: Money;
beforeAll(async () => {
  world = await startMoney();
});
afterAll(() => world?.close());

type Line = { kind: string; amount: number; balanceAfter: number; at: string; shop: string | null };
type Statement = { balance: number; lines: Line[]; next: string | null };

test('AC-10 an agent sees and answers only what is theirs', async () => {
  const { nawaina, owner } = world;
  const [agent, stranger] = [await newAgent(nawaina, owner), await newAgent(nawaina, owner)];
  const [captain, other] = [await newCaptain(nawaina), await newCaptain(nawaina)];
  await topUp(nawaina, agent, captain, 700_00);
  const waiting = await offerTopUp(nawaina, agent, captain, 100_00);
  const settlement = await offerSettlement(nawaina, owner, agent, 100_00);

  const gone = { status: 404, body: { code: 'not_found' } };
  expect(await cancelTopUp(nawaina, stranger, waiting.id)).toMatchObject(gone);
  for (const answer of ['confirm', 'decline'] as const) {
    expect(await atShop(nawaina, stranger, 'POST', `settlements/${settlement.id}/${answer}`)).toMatchObject(
      gone,
    );
    expect(await say(nawaina, other, waiting.id, answer)).toMatchObject(gone);
    // A settlement is no question for a captain, and a top-up none for the agent.
    expect(await say(nawaina, captain, settlement.id, answer)).toMatchObject(gone);
    expect(await atShop(nawaina, agent, 'POST', `settlements/${waiting.id}/${answer}`)).toMatchObject(gone);
  }
  const theirs = JSON.stringify([
    await homeOf(nawaina, stranger),
    (await atShop(nawaina, stranger, 'GET', 'statement')).body,
  ]);
  for (const secret of [
    captain.id,
    captain.plate,
    waiting.id,
    settlement.id,
    agent.id,
    agent.shop + agent.phone,
  ]) {
    expect(theirs).not.toContain(secret);
  }
  expect((await moneyOf(nawaina, other)).handover).toBeNull();
  // Each still works for whom it is meant.
  good(await say(nawaina, captain, waiting.id, 'confirm'));
  good(await atShop(nawaina, agent, 'POST', `settlements/${settlement.id}/confirm`));
});

test('AC-10 a captain, a customer, the team and nobody at all have no way in to another door', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const customer = await newCustomer(nawaina);
  const doors = {
    agent: ['agent/home', 'agent/statement', 'agent/live'],
    captain: ['captain/balance', 'captain/agents', 'captain/work'],
    panel: [
      'admin/money',
      'admin/agents',
      `admin/agents/${agent.id}`,
      'admin/office-cash',
      'admin/agent-settings',
    ],
  };
  const secret = agent.cookie.split('=')[1] ?? '';
  const tried = async (path: string, headers: Record<string, string>) => {
    const stop = new AbortController();
    const { status } = await fetch(`${nawaina.apiUrl}/v1/${path}`, { headers, signal: stop.signal });
    stop.abort();
    return status;
  };
  const refused = async (paths: string[], headers: Record<string, string>) => {
    for (const path of paths)
      expect([401, 403, 404], `${path} ${JSON.stringify(headers)}`).toContain(await tried(path, headers));
  };
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  await refused(
    [...doors.agent, ...doors.captain, ...doors.panel, `admin/captains/${captain.id}/balance`],
    {},
  );
  await refused([...doors.agent, ...doors.panel], bearer(captain.token));
  await refused([...doors.agent, ...doors.captain, ...doors.panel], bearer(customer.token));
  await refused([...doors.captain, ...doors.panel], { Cookie: agent.cookie });
  // The secret of the cookie opens nothing when a page sends it by hand.
  await refused([...doors.agent, ...doors.captain, 'me', 'live'], bearer(secret));
  await refused([...doors.agent, ...doors.captain], { Cookie: owner.cookie });
  await refused(doors.agent, { Cookie: agent.cookie.replace(secret, captain.token) });
});

test('AC-10 a role without the permission is refused below the screens, and so is reading alone when it writes', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 500_00);
  const waiting = await offerSettlement(nawaina, owner, agent, 100_00);
  const reads = ['money', 'agents', `agents/${agent.id}`, 'office-cash', `captains/${captain.id}/balance`];
  const writes: [string, unknown][] = [
    ['agents', aShop()],
    [`agents/${agent.id}`, { ...aShop({ phone: agent.phone }), version: agent.version }],
    [`agents/${agent.id}/stop`, { version: agent.version }],
    [`agents/${agent.id}/return`, { version: agent.version }],
    [`agents/${agent.id}/settlements`, { amount: 100_00 }],
    [`settlements/${waiting.id}/cancel`, {}],
  ];
  const refused = { status: 403, body: { code: 'not_allowed' } };
  for (const role of ['support', 'phoneAgent', 'captainReviewer'] as Role[]) {
    const person = await openAccount(nawaina, role);
    for (const path of reads)
      expect(await office(nawaina, person, 'GET', path), `${role} ${path}`).toMatchObject(refused);
    for (const [path, body] of writes) {
      expect(await office(nawaina, person, 'POST', path, body), `${role} ${path}`).toMatchObject(refused);
    }
  }
  const accountant = await openAccount(nawaina, 'accountant');
  for (const path of reads) expect((await office(nawaina, accountant, 'GET', path)).status, path).toBe(200);
  // What agents get and whether top-ups are open belongs to the owner alone.
  expect(await office(nawaina, accountant, 'GET', 'agent-settings')).toMatchObject(refused);
  for (const body of [{ topUpsOpen: false }, { share: 0 }, { topUpMax: 10_00 }]) {
    expect(await office(nawaina, accountant, 'POST', 'agent-settings', body)).toMatchObject(refused);
  }

  // Taken from the role, it counts from the next request on, and writing never stays without reading.
  const switchTo = (permission: string, isOn: boolean) =>
    office(nawaina, owner, 'GET', 'permissions').then(async ({ body }) => {
      const cells = JSON.stringify(body);
      const [row] = await nawaina.query<{ version: number }>(
        `select version from role_permissions where role = 'accountant' and permission = $1`,
        [permission],
      );
      expect(cells).toContain(permission);
      return office(nawaina, owner, 'PUT', 'permissions', {
        role: 'accountant',
        permission,
        isOn,
        version: row?.version,
      });
    });
  expect(await switchTo('readMoney', false)).toMatchObject({ status: 409 });
  good(await switchTo('changeMoney', false));
  for (const [path, body] of writes) {
    expect(await office(nawaina, accountant, 'POST', path, body), path).toMatchObject(refused);
  }
  expect((await office(nawaina, accountant, 'GET', 'money')).status).toBe(200);
  good(await switchTo('readMoney', false));
  for (const path of reads)
    expect(await office(nawaina, accountant, 'GET', path), path).toMatchObject(refused);
  good(await switchTo('readMoney', true));
  good(await switchTo('changeMoney', true));
  expect((await homeOf(nawaina, agent)).settlement).toMatchObject({ id: waiting.id, state: 'waiting' });
});

test('F043: the statement of a captain and of an agent has every line, with the balance after it', async () => {
  const { nawaina, owner, accountant } = world;
  const agent = await newAgent(nawaina, owner, { shop: 'صرافة السلام' });
  const captain = await newCaptain(nawaina);
  const amounts = Array.from({ length: 35 }, (_, index) => (index + 1) * 10_00);
  for (const amount of amounts) await topUp(nawaina, agent, captain, amount);
  await settle(nawaina, accountant, agent, 1_000_00);

  const read = async (from: (before?: string) => Promise<{ status: number; body: unknown }>) => {
    const all: Line[] = [];
    let page = good<Statement>((await from()) as never);
    const { balance } = page;
    for (all.push(...page.lines); page.next; all.push(...page.lines)) {
      page = good<Statement>((await from(page.next)) as never);
    }
    return { balance, lines: all };
  };
  const query = (before?: string) => (before ? `?before=${before}` : '');
  const mine = await read((before) =>
    ask(nawaina, 'GET', `captain/balance${query(before)}`, { token: captain.token }),
  );
  expect(mine.balance).toBe(await inLedger(nawaina, 'captain_balance', captain.id));
  expect(mine.lines.map(({ amount }) => amount)).toEqual([...amounts].reverse());
  expect(mine.lines[0]).toMatchObject({ kind: 'topUp', shop: 'صرافة السلام', balanceAfter: mine.balance });
  let left = mine.balance;
  for (const line of mine.lines) {
    expect(line.balanceAfter).toBe(left);
    left -= line.amount;
  }
  expect(left).toBe(0);
  const inPanel = await read((before) =>
    office(nawaina, accountant, 'GET', `captains/${captain.id}/balance${query(before)}`),
  );
  expect(inPanel.lines.map(({ amount, balanceAfter }) => [amount, balanceAfter])).toEqual(
    mine.lines.map(({ amount, balanceAfter }) => [amount, balanceAfter]),
  );

  // For the agent a top-up and its share are one line: what they took, and what they owe after it.
  const theirs = await read((before) => atShop(nawaina, agent, 'GET', `statement${query(before)}`));
  expect(theirs.balance).toBe(await inLedger(nawaina, 'top_up_agent', agent.id));
  expect(theirs.lines).toHaveLength(36);
  expect(theirs.lines[0]).toMatchObject({
    kind: 'settlement',
    amount: 1_000_00,
    balanceAfter: theirs.balance,
  });
  expect(theirs.lines[1]).toMatchObject({ kind: 'topUp', amount: 350_00, share: 7_00 });
  expect(theirs.lines[1]?.balanceAfter).toBe(theirs.balance + 1_000_00);
});

test('AC-12 while top-ups are closed none is written, both sides know it, and what waited is cancelled', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 100_00);
  const { id } = await offerTopUp(nawaina, agent, captain, 200_00);
  await setTopUps(nawaina, owner, false);

  expect(await writeTopUp(nawaina, agent, captain, 200_00)).toMatchObject({
    ...{ status: 409, body: { code: 'top_ups_closed' } },
  });
  expect(await lookFor(nawaina, agent, captain.number)).toMatchObject({ body: { code: 'top_ups_closed' } });
  expect(await homeOf(nawaina, agent)).toMatchObject({ topUpsOpen: false, hasBegun: true, owes: 98_00 });
  expect(await moneyOf(nawaina, captain)).toMatchObject({
    ...{ topUpsOpen: false, hasBegun: true, balance: 100_00, handover: { id, state: 'cancelled' } },
  });
  expect(await say(nawaina, captain, id, 'confirm')).toMatchObject({ body: { code: 'handover_over' } });
  // Handing over goes on.
  await settle(nawaina, owner, agent, 90_00);
  await setTopUps(nawaina, owner, true);
  await topUp(nawaina, agent, captain, 200_00);

  const lines = await nawaina.query<{ action: string; staff_id: string }>(
    `select action, staff_id from audit_log where kind = 'money' and action like 'top_ups_%' order by id desc limit 2`,
  );
  expect(lines).toEqual([
    { action: 'top_ups_opened', staff_id: owner.id },
    { action: 'top_ups_closed', staff_id: owner.id },
  ]);
});

test('AC-12 top-ups are closed until the owner opens them, and nobody has begun yet', async () => {
  const { nawaina } = world;
  const [first] = await nawaina.query<{ value: boolean }>(
    `select value from setting_changes where name = 'topUpsOpen' order by effective_at limit 1`,
  );
  expect(first).toEqual({ value: false });
});

test('AC-13 captains read who tops up, with hours, closed day and phone, and never a stopped shop', async () => {
  const { nawaina, owner } = world;
  const captain = await newCaptain(nawaina);
  const agent = await newAgent(nawaina, owner, {
    shop: 'مكتبة الأمل',
    opensAt: 8,
    closesAt: 20,
    closedDay: 5,
  });
  const list = async () =>
    good<{ agents: { id: string }[] }>(
      (await ask(nawaina, 'GET', 'captain/agents', { token: captain.token })) as never,
    );
  const found = (await list()).agents.find(({ id }) => id === agent.id);
  expect(found).toEqual({
    ...{
      id: agent.id,
      shop: 'مكتبة الأمل',
      address: 'قرب مدرسة مخترعة',
      opensAt: 8,
      closesAt: 20,
      closedDay: 5,
    },
    phone: agent.phone,
  });
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}/stop`, { version: agent.version }));
  expect((await list()).agents.map(({ id }) => id)).not.toContain(agent.id);
  const { agent: stopped } = good<{ agent: PanelAgent }>(
    await office(nawaina, owner, 'GET', `agents/${agent.id}`),
  );
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}/return`, { version: stopped.version }));
  expect((await list()).agents.map(({ id }) => id)).toContain(agent.id);
});

test('MON-18 whoever writes settlements chooses neither whose phone confirms them nor what stays there', async () => {
  const { nawaina, owner, accountant } = world;
  const about = aShop({ shop: 'مكتب نوينا', ownShare: 0, staffId: accountant.id });
  const added = await addAgent(nawaina, owner, about);
  const change = (staff: { cookie: string }, version: number, more: object) =>
    office(nawaina, staff, 'POST', `agents/${added.id}`, { ...about, ...more, version });
  const read = async () =>
    good<{ agent: PanelAgent }>(await office(nawaina, owner, 'GET', `agents/${added.id}`)).agent;
  const refused = { status: 403, body: { code: 'not_allowed' } };

  expect(await office(nawaina, accountant, 'POST', 'agents', aShop())).toMatchObject(refused);
  for (const more of [
    { phone: inventedNumber() },
    { ownShare: 100 },
    { ownShare: null },
    { staffId: null },
  ]) {
    expect(await change(accountant, added.version, more), JSON.stringify(more)).toMatchObject(refused);
  }
  expect(await read()).toMatchObject({ version: added.version, phone: about.phone, ownShare: 0 });
  const tried = await nawaina.query(
    `select 1 from audit_log where action = 'refused' and staff_id = $1 and subject = 'changeSettings'`,
    [accountant.id],
  );
  expect(tried.length).toBeGreaterThanOrEqual(5);

  // What captains read about the place is the daily work of the accountant.
  good(await change(accountant, added.version, { address: 'شارع مخترع آخر', closesAt: 20 }));
  const now = await read();
  expect(now).toMatchObject({ address: 'شارع مخترع آخر', closesAt: 20, phone: about.phone });
  good(await change(owner, now.version, { ownShare: 25, staffId: null }));

  const { lines } = good<{ lines: { action: string; changed?: string[]; share?: object }[] }>(
    await office(nawaina, owner, 'GET', 'log?kind=money'),
  );
  const [last, before] = lines.filter(({ action }) => action === 'agent_changed');
  expect(last?.changed?.toSorted()).toEqual(['address', 'hours', 'office', 'share']);
  expect(last?.share).toEqual({ old: 0, new: 25 });
  expect(before?.changed?.toSorted()).toEqual(['address', 'hours']);
  expect(before?.share).toBeUndefined();
});

test('the form of the panel refuses a number that is taken, wrong hours and an old version, and the log names nobody', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const make = (about: object) => office(nawaina, owner, 'POST', 'agents', aShop({ ...about }));
  expect(await make({ phone: agent.phone })).toMatchObject({ status: 409, body: { code: 'number_taken' } });
  for (const wrong of [
    { opensAt: 21, closesAt: 9 },
    { opensAt: 9, closesAt: 25 },
    { closedDay: 7 },
    { ownShare: 101 },
    { ownShare: -1 },
    { shop: ' ' },
    { phone: '0944' },
    { staffId: crypto.randomUUID() },
  ]) {
    expect((await make(wrong)).status, JSON.stringify(wrong)).toBe(400);
  }
  const added = await addAgent(nawaina, owner, { shop: 'محل جديد' });
  const change = { ...aShop({ shop: 'محل آخر', phone: inventedNumber() }), version: added.version };
  good(await office(nawaina, owner, 'POST', `agents/${added.id}`, change));
  expect(
    await office(nawaina, owner, 'POST', `agents/${added.id}`, { ...change, shop: 'ثالث' }),
  ).toMatchObject({
    ...{ status: 409, body: { code: 'transition_refused' } },
  });

  const written = await nawaina.query<{ action: string }>(
    `select action, new, old from audit_log where kind = 'money' and subject = $1 order by id`,
    [added.id],
  );
  expect(written.map(({ action }) => action)).toEqual(['agent_added', 'agent_changed']);
  expect(JSON.stringify(written)).not.toMatch(/محل|\+963/);
  const log = await send(nawaina, 'GET', 'admin/log?kind=money', { cookie: owner.cookie });
  expect(log.status).toBe(200);
  expect(await log.text()).toContain(added.id);
});
