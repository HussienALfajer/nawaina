// S-020, AC-4, AC-5 and AC-12: what happens at the same moment, across a standstill, and what the database refuses by
// itself. This file stops the server.
import { good, office } from '@nawaina/test-environment/captains';
import {
  addAgent,
  agentCodeFor,
  aShop,
  atShop,
  cancelTopUp,
  enterShop,
  entriesOf,
  letHandoverAge,
  moneyOf,
  newAgent,
  offerSettlement,
  offerTopUp,
  say,
  setTopUps,
  topUp,
  writeSettlement,
  writeTopUp,
} from '@nawaina/test-environment/money';
import { codeFor, enter, inventedNumber } from '@nawaina/test-environment/phones';
import { newCaptain } from '@nawaina/test-environment/rides';
import { cookieOf } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { codeOf, type Money, startMoney } from './world.ts';

let world: Money;
beforeAll(async () => {
  world = await startMoney();
});
afterAll(() => world?.close());
const ROUNDS = 12;

test('AC-5 fifty confirmations at once count once, with one key and with fifty', async () => {
  const { nawaina, owner, expectBooks, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const fifty = Array.from({ length: 50 });

  const one = await offerTopUp(nawaina, agent, captain, 1_000_00);
  const answers = await Promise.all(fifty.map(() => say(nawaina, captain, one.id, 'confirm')));
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(1);
  for (const { status, body } of answers.filter((answer) => answer.status !== 200)) {
    expect({ status, code: body.code, reason: body.reason }).toEqual({
      ...{ status: 409, code: 'handover_over', reason: 'confirmed' },
    });
  }
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 980_00 });

  const two = await offerTopUp(nawaina, agent, captain, 1_000_00);
  const key = crypto.randomUUID();
  const same = await Promise.all(fifty.map(() => say(nawaina, captain, two.id, 'confirm', key)));
  expect(same.map(({ status }) => status)).toEqual(fifty.map(() => 200));
  expect(await entriesOf(nawaina, two.id)).toHaveLength(2);
  await expectBooks(captain, agent, { balance: 2_000_00, owes: 1_960_00 });
  await expectSound();
});

test('AC-5 of a confirmation and a cancellation at one moment one counts, and the other side reads what happened', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  let confirmed = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    // Another one each time: a shop may not go on asking one who does not confirm.
    const captain = await newCaptain(nawaina);
    const { id } = await offerTopUp(nawaina, agent, captain, 100_00);
    const both = [() => say(nawaina, captain, id, 'confirm'), () => cancelTopUp(nawaina, agent, id)] as const;
    const [yes, no] = round % 2 ? [both[0](), both[1]()] : [both[1](), both[0]()].reverse();
    const [answer, taken] = [await yes, await no];
    const won = answer?.status === 200;
    expect([answer?.status, taken?.status].sort()).toEqual([200, 409]);
    expect((won ? taken : answer)?.body).toMatchObject({
      ...{ code: 'handover_over', reason: won ? 'confirmed' : 'cancelled' },
    });
    if (won) confirmed += 1;
    await expectBooks(captain, agent, { balance: won ? 100_00 : 0, owes: confirmed * 98_00 });
  }
});

test('AC-5 a captain has one hand-over that waits, whoever writes the second one', async () => {
  const { nawaina, owner } = world;
  const [agent, other] = [await newAgent(nawaina, owner), await newAgent(nawaina, owner)];
  const [captain, friend] = [await newCaptain(nawaina), await newCaptain(nawaina)];
  await offerTopUp(nawaina, agent, captain, 100_00);
  await expect(offerTopUp(nawaina, other, captain, 100_00)).rejects.toThrow('handover_waiting');
  expect(await writeTopUp(nawaina, agent, captain, 100_00)).toMatchObject({
    ...{ status: 409, body: { code: 'handover_waiting' } },
  });
  // One agent may have several captains who still have to say yes.
  expect(await offerTopUp(nawaina, agent, friend, 100_00)).toMatchObject({ state: 'waiting' });
  const copy = `insert into cash_handovers select (jsonb_populate_record(h, jsonb_build_object('id', uuidv7()))).*
    from cash_handovers h where h.captain_id = $1 and h.state = 'waiting'`;
  expect(await codeOf(nawaina.query(copy, [captain.id]))).toBe('23505');
});

test('AC-5 the database refuses a confirmed hand-over without its entries, and entries without a confirmation', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const { id } = await offerTopUp(nawaina, agent, captain, 100_00);
  const confirm = `update cash_handovers set state = 'confirmed', answered_at = clock_timestamp(), answered_by = $2 where id = $1`;
  expect(await codeOf(nawaina.query(confirm, [id, captain.id]))).not.toBe('nothing refused it');
  expect(await moneyOf(nawaina, captain)).toMatchObject({ balance: 0, handover: { id, state: 'waiting' } });

  const entry = {
    ...{ idempotency_key: id, position: 1, kind: 'top_up', source_type: 'top_up', source_id: id },
    ...{ maker_type: 'top_up_agent', maker_id: agent.id, used_values: {} },
    lines: [
      { kind: 'top_up_agent', owner_id: agent.id, amount: 100_00, currency: 'SYP' },
      { kind: 'captain_balance', owner_id: captain.id, amount: -100_00, currency: 'SYP' },
    ],
  };
  const post = nawaina.query('select post_ledger_entry($1::jsonb)', [JSON.stringify(entry)]);
  expect(await codeOf(post)).not.toBe('nothing refused it');
  expect((await moneyOf(nawaina, captain)).balance).toBe(0);
});

test('AC-5 what has ended never changes again, and a hand-over cannot be thrown away', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const done = await topUp(nawaina, agent, captain, 100_00);
  const taken = await offerTopUp(nawaina, agent, captain, 200_00);
  good(await cancelTopUp(nawaina, agent, taken.id));
  for (const change of [
    `update cash_handovers set state = 'cancelled' where id = '${done.id}'`,
    `update cash_handovers set amount = 50000 where id = '${done.id}'`,
    `update cash_handovers set state = 'waiting', answered_at = null, answered_by = null where id = '${taken.id}'`,
    `update cash_handovers set state = 'confirmed' where id = '${taken.id}'`,
    `delete from cash_handovers where id = '${taken.id}'`,
  ]) {
    expect(await codeOf(nawaina.query(change)), change).not.toBe('nothing refused it');
  }
});

test('AC-5 nobody is both sides: not the captain with the number of the shop', async () => {
  const { nawaina, owner } = world;
  const captain = await newCaptain(nawaina);
  const agent = await newAgent(nawaina, owner, { phone: captain.number });
  const both = await offerTopUp(nawaina, agent, captain, 100_00).catch((error: Error) => error.message);
  expect(both).toContain('not_allowed');
  // Past the server: a hand-over between two people, moved to the captain who has the shop.
  const other = await newCaptain(nawaina);
  await offerTopUp(nawaina, agent, other, 100_00);
  const copy = `insert into cash_handovers
    select (jsonb_populate_record(h, jsonb_build_object('id', uuidv7(), 'captain_id', $2::text))).*
    from cash_handovers h where h.captain_id = $1 and h.state = 'waiting'`;
  expect(await codeOf(nawaina.query(copy, [other.id, captain.id]))).not.toBe('nothing refused it');
  // Being an agent takes nothing from the captain: the number opens the app as before.
  const code = await codeFor(nawaina, captain.number, 'captain');
  expect((await enter(nawaina, captain.number, code, 'captain')).status).toBe(201);
});

test('AC-5 an office of ours settles with somebody else than its own member of the team', async () => {
  const { nawaina, owner, accountant } = world;
  const about = aShop({ shop: 'مكتب نوينا', ownShare: 0, staffId: accountant.id });
  const agent = await newAgent(nawaina, owner, about);
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  expect(await writeSettlement(nawaina, accountant, agent, 100_00)).toMatchObject({
    ...{ status: 403, body: { code: 'not_allowed' } },
  });
  const { id } = await offerSettlement(nawaina, owner, agent, 100_00);
  const own = `update cash_handovers set written_by = $2 where id = $1`;
  expect(await codeOf(nawaina.query(own, [id, accountant.id]))).not.toBe('nothing refused it');
  good(await office(nawaina, owner, 'POST', `settlements/${id}/cancel`, {}));
  const copy = `insert into cash_handovers
    select (jsonb_populate_record(h, jsonb_build_object('id', uuidv7(), 'written_by', $2::text, 'state', 'waiting',
      'answered_at', null, 'answered_by', null, 'ends_at', clock_timestamp() + interval '15 minutes'))).*
    from cash_handovers h where h.id = $1`;
  expect(await codeOf(nawaina.query(copy, [id, accountant.id]))).not.toBe('nothing refused it');
});

test('MON-18 a settlement that waits ends when another person confirms from now on', async () => {
  const { nawaina, owner, accountant } = world;
  const about = aShop({ ownShare: 0, staffId: owner.id });
  const agent = await newAgent(nawaina, owner, about);
  await topUp(nawaina, agent, await newCaptain(nawaina), 500_00);
  const { id } = await offerSettlement(nawaina, accountant, agent, 500_00);
  const change = { ...about, staffId: accountant.id, version: agent.version };
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}`, change));
  expect(await atShop(nawaina, agent, 'POST', `settlements/${id}/confirm`, {})).toMatchObject({
    ...{ status: 409, body: { code: 'handover_over', reason: 'cancelled' } },
  });
  // Not even past the server.
  await nawaina.query('update agents set staff_id = $2 where id = $1', [agent.id, owner.id]);
  const second = await offerSettlement(nawaina, accountant, agent, 500_00);
  await nawaina.query('update agents set staff_id = $2 where id = $1', [agent.id, accountant.id]);
  const yes = `update cash_handovers set state = 'confirmed', answered_by = $2 where id = $1`;
  expect(await codeOf(nawaina.query(yes, [second.id, agent.id]))).toBe('NW001');
});

test('a sign-in with the old number never outlives the change of the number', async () => {
  const { nawaina, owner } = world;
  for (let round = 0; round < ROUNDS; round += 1) {
    const about = aShop();
    const { id, version } = await addAgent(nawaina, owner, about);
    const code = await agentCodeFor(nawaina, about.phone);
    const changed = { ...about, phone: inventedNumber(), version };
    const [entered, saved] = await Promise.all([
      enterShop(nawaina, about.phone, code),
      office(nawaina, owner, 'POST', `agents/${id}`, changed),
    ]);
    good(saved);
    if (entered.status !== 201) {
      expect({ round, ...((await entered.json()) as object) }).toMatchObject({ code: 'not_an_agent' });
      continue;
    }
    const home = await atShop(nawaina, { cookie: cookieOf(entered) }, 'GET', 'home');
    expect(home.status, `round ${round}`).toBe(401);
  }
});

test('a shop that goes on asking a captain who does not confirm waits, and the captain is free for others', async () => {
  const { nawaina, owner } = world;
  const [agent, other] = [await newAgent(nawaina, owner), await newAgent(nawaina, owner)];
  const captain = await newCaptain(nawaina);
  for (let count = 0; count < 5; count += 1) {
    const { id } = await offerTopUp(nawaina, agent, captain, 100_00);
    good(count % 2 ? await cancelTopUp(nawaina, agent, id) : await say(nawaina, captain, id, 'decline'));
  }
  expect(await writeTopUp(nawaina, agent, captain, 100_00)).toMatchObject({
    ...{ status: 429, body: { code: 'too_many_top_ups' } },
  });
  await topUp(nawaina, other, captain, 100_00);
  await topUp(nawaina, agent, await newCaptain(nawaina), 100_00);
});

test('AC-4 an answer that arrives after a standstill of the server is refused when the time is over', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const [late, early] = [await newCaptain(nawaina), await newCaptain(nawaina)];
  const gone = await offerTopUp(nawaina, agent, late, 300_00);
  const good_ = await offerTopUp(nawaina, agent, early, 300_00);
  await nawaina.stopServer();
  await letHandoverAge(nawaina, gone.id, 15 * 60 + 1);
  await letHandoverAge(nawaina, good_.id, 5 * 60);
  await nawaina.startServer({ development: true });
  // The first thing that this server ever hears about it.
  expect(await say(nawaina, late, gone.id, 'confirm')).toMatchObject({
    ...{ status: 409, body: { code: 'handover_over', reason: 'expired' } },
  });
  good(await say(nawaina, early, good_.id, 'confirm'));
  await expectBooks(late, agent, { balance: 0, owes: 294_00 });
  await expectBooks(early, agent, { balance: 300_00, owes: 294_00 });
  // Nor does the database take it, whoever asks.
  const again = await offerTopUp(nawaina, agent, late, 100_00);
  await letHandoverAge(nawaina, again.id, 15 * 60 + 1);
  const confirm = `update cash_handovers set state = 'confirmed', answered_at = clock_timestamp(), answered_by = $2 where id = $1`;
  expect(await codeOf(nawaina.query(confirm, [again.id, late.id]))).toBe('NW001');
});

test('AC-12 closing top-ups or stopping the agent at the moment of a yes: posted, or cancelled, never half', async () => {
  const { nawaina, owner, expectBooks, expectSound } = world;
  const captain = await newCaptain(nawaina);
  for (let round = 0; round < ROUNDS; round += 1) {
    const agent = await newAgent(nawaina, owner);
    const before = (await moneyOf(nawaina, captain)).balance;
    const { id } = await offerTopUp(nawaina, agent, captain, 100_00);
    const close = () =>
      round % 2
        ? setTopUps(nawaina, owner, false)
        : office(nawaina, owner, 'POST', `agents/${agent.id}/stop`, { version: agent.version }).then(good);
    const [answer] = await Promise.all(
      round % 4 < 2
        ? [say(nawaina, captain, id, 'confirm'), close()]
        : [close().then(() => say(nawaina, captain, id, 'confirm'))],
    );
    const won = answer?.status === 200;
    if (!won)
      expect(answer).toMatchObject({ status: 409, body: { code: 'handover_over', reason: 'cancelled' } });
    if (round % 4 >= 2) expect(won).toBe(false);
    await expectBooks(captain, agent, { balance: before + (won ? 100_00 : 0), owes: won ? 98_00 : 0 });
    const [row] = await nawaina.query('select state from cash_handovers where id = $1', [id]);
    expect(row).toEqual({ state: won ? 'confirmed' : 'cancelled' });
    if (round % 2) await setTopUps(nawaina, owner, true);
  }
  await expectSound();
  // No top-up is written past a switch that is off, nor by a stopped shop.
  const agent = await newAgent(nawaina, owner);
  const waiting = await offerTopUp(nawaina, agent, captain, 100_00);
  good(await cancelTopUp(nawaina, agent, waiting.id));
  const copy = `insert into cash_handovers
    select (jsonb_populate_record(h, jsonb_build_object('id', uuidv7(), 'state', 'waiting', 'answered_at', null,
      'answered_by', null, 'ends_at', clock_timestamp() + interval '15 minutes'))).*
    from cash_handovers h where h.id = $1`;
  await setTopUps(nawaina, owner, false);
  expect(await codeOf(nawaina.query(copy, [waiting.id]))).toBe('NW001');
  await setTopUps(nawaina, owner, true);
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}/stop`, { version: agent.version }));
  expect(await codeOf(nawaina.query(copy, [waiting.id]))).toBe('NW001');
  expect((await addAgent(nawaina, owner)).isActive).toBe(true);
});
