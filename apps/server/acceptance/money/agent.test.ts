// S-020, AC-1 and AC-2: a shop signs in on a web page, and finds a captain by the number.

import { good, office } from '@nawaina/test-environment/captains';
import {
  addAgent,
  agentCodeFor,
  aShop,
  askForAgentCode,
  atShop,
  enterShop,
  homeOf,
  lookFor,
  newAgent,
  offerSettlement,
  signInAtShop,
  topUp,
  writeTopUp,
} from '@nawaina/test-environment/money';
import { codesFor, inventedNumber } from '@nawaina/test-environment/phones';
import { newCaptain } from '@nawaina/test-environment/rides';
import { cookieOf } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Money, startMoney } from './world.ts';

let world: Money;
beforeAll(async () => {
  world = await startMoney();
});
afterAll(() => world?.close());

test('AC-1 an agent who was added in the panel signs in with number and code, in a cookie no page can read', async () => {
  const { nawaina, owner } = world;
  const shop = aShop({ shop: 'بقالية النور' });
  const added = await addAgent(nawaina, owner, shop);
  expect(added).toMatchObject({ shop: 'بقالية النور', isActive: true, owes: 0, share: 20 });
  expect(added.number).toMatch(/^A-\d+$/);

  const code = await agentCodeFor(nawaina, shop.phone);
  const key = crypto.randomUUID();
  const entered = await enterShop(nawaina, shop.phone, code, key);
  expect(entered.status).toBe(201);
  const [cookie = ''] = entered.headers.getSetCookie();
  expect(cookie).toMatch(/^__Host-/);
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) {
    expect(cookie.toLowerCase()).toContain(flag.toLowerCase());
  }
  expect((await homeOf(nawaina, { cookie: cookieOf(entered) })).agent).toMatchObject({
    shop: 'بقالية النور',
  });
  // The secret stands in the cookie alone.
  const secret = cookieOf(entered).split('=')[1] ?? '';
  expect(await entered.text()).not.toContain(secret);

  // The answer was lost, and the phone asks again: it is inside, with the same session.
  const again = await enterShop(nawaina, shop.phone, code, key);
  expect(again.status).toBe(201);
  expect(cookieOf(again)).toBe(cookieOf(entered));
  // The code itself works once.
  expect((await enterShop(nawaina, shop.phone, code)).status).toBe(401);
});

test('AC-1 a number that is no agent gets no message, also when it belongs to a captain', async () => {
  const { nawaina } = world;
  const captain = await newCaptain(nawaina);
  const before = codesFor(nawaina, captain.number).length;
  for (const number of [inventedNumber(), captain.number]) {
    expect(await askForAgentCode(nawaina, number)).toMatchObject({
      status: 403,
      body: { code: 'not_an_agent' },
    });
  }
  expect(codesFor(nawaina, captain.number)).toHaveLength(before);
});

test('AC-1 a new phone ends the session of the old one, and leaving ends it too', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const cookie = await signInAtShop(nawaina, agent.phone);
  expect(await atShop(nawaina, agent, 'GET', 'home')).toMatchObject({
    status: 401,
    body: { code: 'signed_out' },
  });
  expect((await atShop(nawaina, { cookie }, 'GET', 'home')).status).toBe(200);
  expect((await atShop(nawaina, { cookie }, 'DELETE', 'sign-in/sessions/current')).status).toBe(204);
  expect((await atShop(nawaina, { cookie }, 'GET', 'home')).status).toBe(401);
});

test('AC-1 a stopped agent gets in and hands over, but cannot top up', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  await topUp(nawaina, agent, captain, 1_000_00);
  good(await office(nawaina, owner, 'POST', `agents/${agent.id}/stop`, { version: agent.version }));

  const cookie = await signInAtShop(nawaina, agent.phone);
  expect(await homeOf(nawaina, { cookie })).toMatchObject({ agent: { isActive: false }, owes: 980_00 });
  const refused = { status: 403, body: { code: 'agent_stopped' } };
  expect(await writeTopUp(nawaina, { cookie }, captain, 100_00)).toMatchObject(refused);
  expect(await lookFor(nawaina, { cookie }, captain.number)).toMatchObject(refused);
  const written = await offerSettlement(nawaina, owner, agent, 980_00);
  const home = good(await atShop(nawaina, { cookie }, 'POST', `settlements/${written.id}/confirm`));
  expect(home).toMatchObject({ owes: 0 });
});

test('AC-2 a number shows name, car and plate of the captain, and another number that nobody has it', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina, { name: 'أحمد الحلبي' });
  const found = await lookFor(nawaina, agent, captain.number);
  expect(found).toMatchObject({
    status: 200,
    body: { captain: { id: captain.id, firstName: 'أحمد', lastName: 'الحلبي', plate: captain.plate } },
  });
  expect((found.body.captain as { model: string }).model).not.toBe('');
  // What the shop did not ask for stays out: the number it typed itself, and how much the captain has.
  expect(JSON.stringify(found.body)).not.toMatch(/balance|suspen/i);

  const nobody = await lookFor(nawaina, agent, inventedNumber());
  expect(nobody).toMatchObject({ status: 200, body: { captain: null } });

  const looks = await nawaina.query<{ captain_id: string | null }>(
    'select captain_id from agent_lookups where agent_id = $1 order by id',
    [agent.id],
  );
  expect(looks.map((look) => look.captain_id)).toEqual([captain.id, null]);
});

test('AC-2 the 61st look of a Syrian day is refused, and the next day begins at midnight in Syria', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  for (let look = 1; look <= 60; look += 1) {
    expect(
      (await lookFor(nawaina, agent, look % 2 ? captain.number : inventedNumber())).status,
      `${look}`,
    ).toBe(200);
  }
  const refused = { status: 429, body: { code: 'lookups_used_up' } };
  expect(await lookFor(nawaina, agent, captain.number)).toMatchObject(refused);
  // Another shop is not touched by it.
  expect((await lookFor(nawaina, await newAgent(nawaina, owner), captain.number)).status).toBe(200);

  const moveTo = (moment: string) =>
    nawaina.query(
      `begin; set local session_replication_role = replica;
       update agent_lookups set looked_at = ${moment} where agent_id = '${agent.id}'; commit;`,
    );
  const midnight = `date_trunc('day', clock_timestamp(), 'Asia/Damascus')`;
  await moveTo(midnight);
  expect(await lookFor(nawaina, agent, captain.number)).toMatchObject(refused);
  await moveTo(`${midnight} - interval '1 millisecond'`);
  expect((await lookFor(nawaina, agent, captain.number)).status).toBe(200);
});

test('AC-2 a lost answer costs no second look, and nobody is topped up who was not looked up', async () => {
  const { nawaina, owner } = world;
  const agent = await newAgent(nawaina, owner);
  const captain = await newCaptain(nawaina);
  expect(await writeTopUp(nawaina, agent, captain, 100_00)).toMatchObject({
    status: 404,
    body: { code: 'not_found' },
  });
  const key = crypto.randomUUID();
  const first = await lookFor(nawaina, agent, captain.number, key);
  expect(await lookFor(nawaina, agent, captain.number, key)).toEqual(first);
  const [row] = await nawaina.query('select count(*)::int as looks from agent_lookups where agent_id = $1', [
    agent.id,
  ]);
  expect(row).toEqual({ looks: 1 });
});
