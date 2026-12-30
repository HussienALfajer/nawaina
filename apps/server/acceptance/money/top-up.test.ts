// S-020, AC-3, AC-4, AC-6 and AC-9: cash becomes a balance only when the captain says yes, once, and at the share that
// stood there when the shop wrote it.
import { good, office } from '@nawaina/test-environment/captains';
import {
  aShop,
  cancelTopUp,
  entriesOf,
  homeOf,
  inLedger,
  letHandoverAge,
  lookFor,
  moneyOf,
  newAgent,
  offerTopUp,
  say,
  topUp,
  writeTopUp,
} from '@nawaina/test-environment/money';
import { changeSetting } from '@nawaina/test-environment/phones';
import { listen, newCaptain, until } from '@nawaina/test-environment/rides';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Money, startMoney } from './world.ts';

let world: Money;
beforeAll(async () => {
  world = await startMoney();
});
afterAll(() => world?.close());
const over = (reason: string) => ({ status: 409, body: { code: 'handover_over', reason } });

test('AC-3 nothing is posted before the captain says yes, and then 1,000 for the captain and 980 on the agent', async () => {
  const { nawaina, owner, expectBooks, expectSound } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const written = await offerTopUp(nawaina, agent, captain, 1_000_00);
  expect(written).toMatchObject({ state: 'waiting', amount: 1_000_00, share: 20_00, shareRate: 20 });
  expect(Date.parse(written.endsAt) - Date.parse(written.createdAt)).toBe(15 * 60_000);

  await expectBooks(captain, agent, { balance: 0, owes: 0 });
  expect(await entriesOf(nawaina, written.id)).toEqual([]);
  expect(await moneyOf(nawaina, captain)).toMatchObject({
    balance: 0,
    handover: {
      id: written.id,
      state: 'waiting',
      amount: 1_000_00,
      shop: agent.shop,
      endsAt: written.endsAt,
    },
  });
  // The share is between the shop and us.
  expect(JSON.stringify(await moneyOf(nawaina, captain))).not.toMatch(/share/i);

  expect(await say(nawaina, captain, written.id, 'confirm')).toMatchObject({
    status: 200,
    body: { balance: 1_000_00, handover: { id: written.id, state: 'confirmed' } },
  });
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 980_00 });
  expect(await entriesOf(nawaina, written.id)).toEqual(['top_up', 'agent_share']);
  const home = await homeOf(nawaina, agent);
  expect(home.owes).toBe(980_00);
  expect(home.topUps.find((one) => one.id === written.id)).toMatchObject({ state: 'confirmed' });
  await expectSound();
});

test('AC-3 with an own share of 0% the agent owes the whole 1,000, and the second top-up comes on top', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner, { ownShare: 0 });
  const captain = await newCaptain(nawaina);
  const written = await topUp(nawaina, agent, captain, 1_000_00);
  expect(written.share).toBe(0);
  expect(await entriesOf(nawaina, written.id)).toEqual(['top_up']);
  await expectBooks(captain, agent, { balance: 1_000_00, owes: 1_000_00 });
  await topUp(nawaina, agent, captain, 10_00);
  await expectBooks(captain, agent, { balance: 1_010_00, owes: 1_010_00 });
});

test('AC-3 only whole tens of pounds above zero, and at most what one top-up may be', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  good(await lookFor(nawaina, agent, captain.number));
  for (const amount of [0, -10_00, 5_00, 10_50, 1, 5_010_00]) {
    const answer = await writeTopUp(nawaina, agent, captain, amount);
    expect(answer.status, `${amount}`).toBeGreaterThanOrEqual(400);
    expect(answer.status, `${amount}`).toBeLessThan(500);
  }
  expect(await writeTopUp(nawaina, agent, captain, 5_010_00)).toMatchObject({
    body: { code: 'amount_not_allowed' },
  });
  expect((await moneyOf(nawaina, captain)).handover).toBeNull();
  expect((await writeTopUp(nawaina, agent, captain, 5_000_00)).status).toBe(201);
});

test('AC-3 a captain hears of the question on the open connection, and the shop hears the answer on its own', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const phone = await listen(nawaina, captain);
  const shop = await fetch(`${nawaina.apiUrl}/v1/agent/live`, { headers: { Cookie: agent.cookie } });
  expect(shop.status).toBe(200);
  let heard = '';
  void (async () => {
    const decoder = new TextDecoder();
    for await (const part of shop.body ?? []) heard += decoder.decode(part, { stream: true });
  })().catch(() => {});
  try {
    const { id } = await offerTopUp(nawaina, agent, captain, 200_00);
    // Long before the server looks again by itself, every 15 seconds.
    await until('the question', async () => JSON.stringify(phone.messages.at(-1)?.data).includes(id), 5_000);
    good(await say(nawaina, captain, id, 'confirm'));
    await until('the answer', async () => heard.includes('"confirmed"'), 5_000);
  } finally {
    await phone.close();
    await shop.body?.cancel().catch(() => {});
  }
});

test('AC-4 a refusal and a cancellation post nothing, and an answer after them is refused', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);

  const refused = await offerTopUp(nawaina, agent, captain, 300_00);
  expect(await say(nawaina, captain, refused.id, 'decline')).toMatchObject({
    status: 200,
    body: { balance: 0, handover: { id: refused.id, state: 'declined' } },
  });
  expect((await homeOf(nawaina, agent)).topUps[0]).toMatchObject({ id: refused.id, state: 'declined' });
  expect(await say(nawaina, captain, refused.id, 'confirm')).toMatchObject(over('declined'));
  expect(await cancelTopUp(nawaina, agent, refused.id)).toMatchObject(over('declined'));

  const cancelled = await offerTopUp(nawaina, agent, captain, 300_00);
  expect((await cancelTopUp(nawaina, agent, cancelled.id)).status).toBe(200);
  // The captain still reads what became of it.
  expect((await moneyOf(nawaina, captain)).handover).toMatchObject({ id: cancelled.id, state: 'cancelled' });
  expect(await say(nawaina, captain, cancelled.id, 'confirm')).toMatchObject(over('cancelled'));
  expect(await say(nawaina, captain, cancelled.id, 'decline')).toMatchObject(over('cancelled'));

  await expectBooks(captain, agent, { balance: 0, owes: 0 });
  // The way is free for the right amount.
  await topUp(nawaina, agent, captain, 200_00);
  await expectBooks(captain, agent, { balance: 200_00, owes: 196_00 });
});

test('AC-4 after 15 minutes it is over for both sides, without anybody who closed it', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  const { id } = await offerTopUp(nawaina, agent, captain, 300_00);
  await letHandoverAge(nawaina, id, 15 * 60 - 20);
  expect((await moneyOf(nawaina, captain)).handover).toMatchObject({ id, state: 'waiting' });
  await letHandoverAge(nawaina, id, 21);
  expect((await moneyOf(nawaina, captain)).handover).toMatchObject({ id, state: 'expired' });
  expect((await homeOf(nawaina, agent)).topUps[0]).toMatchObject({ id, state: 'expired' });
  for (const answer of ['confirm', 'decline'] as const) {
    expect(await say(nawaina, captain, id, answer)).toMatchObject(over('expired'));
  }
  expect(await cancelTopUp(nawaina, agent, id)).toMatchObject(over('expired'));
  await expectBooks(captain, agent, { balance: 0, owes: 0 });
  // It blocks nobody: the same captain can be asked again.
  await topUp(nawaina, agent, captain, 300_00);
  await expectBooks(captain, agent, { balance: 300_00, owes: 294_00 });
});

test('AC-6 the same request again shows the result and posts nothing new, on both phones', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  good(await lookFor(nawaina, agent, captain.number));

  const writing = crypto.randomUUID();
  expect((await writeTopUp(nawaina, agent, captain, 400_00, writing)).status).toBe(201);
  const again = await writeTopUp(nawaina, agent, captain, 400_00, writing);
  expect(again.status).toBe(201);
  const [one, ...others] = again.body.topUps as { id: string; state: string }[];
  expect(others).toEqual([]);
  expect(await writeTopUp(nawaina, agent, captain, 500_00, writing)).toMatchObject({
    status: 409,
    body: { code: 'idempotency_key_reused' },
  });

  const id = one?.id ?? '';
  const yes = crypto.randomUUID();
  good(await say(nawaina, captain, id, 'confirm', yes));
  expect(await say(nawaina, captain, id, 'confirm', yes)).toMatchObject({
    status: 200,
    body: { balance: 400_00, handover: { id, state: 'confirmed' } },
  });
  // The shop repeats what it wrote, long after it was confirmed.
  const late = await writeTopUp(nawaina, agent, captain, 400_00, writing);
  expect(late).toMatchObject({ status: 201, body: { owes: 392_00 } });
  expect(late.body.topUps).toHaveLength(1);
  await expectBooks(captain, agent, { balance: 400_00, owes: 392_00 });
  expect(await entriesOf(nawaina, id)).toHaveLength(2);

  const next = await offerTopUp(nawaina, agent, captain, 100_00);
  const taking = crypto.randomUUID();
  expect((await cancelTopUp(nawaina, agent, next.id, taking)).status).toBe(200);
  expect((await cancelTopUp(nawaina, agent, next.id, taking)).status).toBe(200);
});

test('AC-9 a new share for everybody or for one agent leaves earlier and waiting top-ups at theirs', async () => {
  const { nawaina, owner, expectBooks } = world;
  const agent = await newAgent(nawaina, owner);
  const [first, second, third] = [
    await newCaptain(nawaina),
    await newCaptain(nawaina),
    await newCaptain(nawaina),
  ];
  await topUp(nawaina, agent, first, 1_000_00);
  const waiting = await offerTopUp(nawaina, agent, second, 1_000_00);

  good(await office(nawaina, owner, 'POST', 'agent-settings', { share: 50 }));
  expect((await homeOf(nawaina, agent)).agent.share).toBe(50);
  good(await say(nawaina, second, waiting.id, 'confirm'));
  await expectBooks(second, agent, { balance: 1_000_00, owes: 1_960_00 });

  const alsoWaiting = await offerTopUp(nawaina, agent, third, 1_000_00);
  expect(alsoWaiting).toMatchObject({ share: 50_00, shareRate: 50 });
  const { agent: now } = good<{ agent: { version: number } }>(
    await office(nawaina, owner, 'GET', `agents/${agent.id}`),
  );
  const own = { ...aShop({ phone: agent.phone, shop: agent.shop, ownShare: 1 }), version: now.version };
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}`, own));
  good(await say(nawaina, third, alsoWaiting.id, 'confirm'));
  await expectBooks(third, agent, { balance: 1_000_00, owes: 2_910_00 });

  // A tenth of a percent of the smallest top-up is one minor unit, and no rounding is ever needed.
  await topUp(nawaina, agent, first, 10_00);
  await expectBooks(first, agent, { balance: 1_010_00, owes: 2_919_99 });
  expect(await inLedger(nawaina, 'agent_shares')).toBeGreaterThan(0);
  await changeSetting(nawaina, 'agentShare', 20);
});
