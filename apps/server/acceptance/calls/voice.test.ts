// S-025, AC-2 to AC-4 and AC-10: two phones hear each other through our relay and in no other way. Sentences 13 and 14 of
// what the owner approved. Two browsers are the phones, because the sound of the apps is made by the same library.

import { createHmac } from 'node:crypto';
import { type Call, call, callSeen, openCalls, step } from '@nawaina/test-environment/calls';
import {
  type Captain,
  type Customer,
  clearStreets,
  good,
  newCaptain,
  newCustomer,
  rideIn,
  sleep,
  until,
} from '@nawaina/test-environment/rides';
import { askRelay, filledIn, openBrowser, openPhone } from '@nawaina/test-environment/voices';
import { startNetwork, WEAK } from '@nawaina/test-environment/weak-network';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { type Rides, startRides } from '../rides/world.ts';

let world: Rides;
let browser: Awaited<ReturnType<typeof openBrowser>>;
let khaled: Customer;
let ahmad: Captain;
let rideId: string;
let relayPort: number;
beforeAll(async () => {
  [world, browser] = await Promise.all([startRides({ calls: true }), openBrowser()]);
  await openCalls(world.nawaina);
  relayPort = world.nawaina.relay?.port ?? 0;
});
beforeEach(async () => {
  const { nawaina } = world;
  await clearStreets(nawaina);
  [khaled, ahmad] = await Promise.all([newCustomer(nawaina), newCaptain(nawaina)]);
  ({ id: rideId } = await rideIn(nawaina, 'accepted', { customer: khaled, captain: ahmad }));
});
afterAll(async () => {
  await browser?.close();
  await world?.close();
});

/** Khaled calls, both phones connect while it rings, and Ahmad answers. */
async function onTheLine(ports: [number, number] | [] = []) {
  const { nawaina } = world;
  const [here = undefined, there = undefined] = ports;
  const [caller, other] = await Promise.all([
    openPhone(nawaina, browser, khaled, rideId, { tone: 440, ...(here && { port: here }) }),
    openPhone(nawaina, browser, ahmad, rideId, { tone: 660, ...(there && { port: there }) }),
  ]);
  const close = () => Promise.all([caller.close(), other.close()]);
  try {
    const mine = good(await call(nawaina, khaled, rideId)) as Call;
    await caller.connect(mine);
    await other.connect((await callSeen(nawaina, ahmad, rideId)) as Call);
    await until(
      'the connection',
      async () => (await caller.isConnected()) && (await other.isConnected()),
      30_000,
    );
    return { id: mine.id, caller, other, close };
  } catch (error) {
    await close();
    throw error;
  }
}
type Line = Awaited<ReturnType<typeof onTheLine>>;
const answer = async ({ id, caller, other }: Line) => {
  good(await step(world.nawaina, ahmad, id, 'answer'));
  await Promise.all([caller.speak(), other.speak()]);
};

test('AC-2 both hear each other through the relay alone, connected before the answer and silent until then', async () => {
  const line = await onTheLine();
  const { caller, other } = line;
  try {
    await sleep(1_000);
    for (const phone of [caller, other]) expect((await phone.heard()).energy).toBeLessThan(0.000_1);
    await answer(line);
    const answered = Date.now();
    await until('both voices', async () => {
      const both = await Promise.all([caller.heard(), other.heard()]);
      return both.every(({ energy }) => energy > 0.001);
    });
    // The voice is there with the answer, not seconds later.
    expect(Date.now() - answered).toBeLessThan(2_000);
    const { own } = await askRelay(relayPort, (await caller.seen())?.relay as never);
    for (const phone of [caller, other]) {
      expect(await phone.heard()).toMatchObject({ local: 'relay', remote: 'relay', remoteAddress: own });
    }
    // Everything that the servers told either phone about the other one names one address: that of the relay.
    for (const phone of [caller, other]) {
      const its = phone.messages.map(
        ({ data }) => (data.ride as { call?: Call } | null)?.call?.signals ?? [],
      );
      const addresses = JSON.stringify(its).match(/\b\d{1,3}(\.\d{1,3}){3}\b/g) ?? [];
      expect(new Set(addresses.filter((address) => !/^(0\.0\.0\.0|127\.0\.0\.1)$/.test(address)))).toEqual(
        new Set([own]),
      );
    }
  } finally {
    await line.close();
  }
});

test('AC-3 on the weak network of the trial less than 15% of a minute is filled in', async () => {
  const networks = await Promise.all([startNetwork(relayPort, WEAK, 1), startNetwork(relayPort, WEAK, 2)]);
  try {
    const line = await onTheLine([networks[0].port, networks[1].port]);
    try {
      await answer(line);
      // As long as a person needs to say «ألو».
      await sleep(3_000);
      const phones = [line.caller, line.other];
      const before = await Promise.all(phones.map((phone) => phone.heard()));
      await sleep(60_000);
      const after = await Promise.all(phones.map((phone) => phone.heard()));
      const filled = after.map((to, at) => filledIn(before[at] ?? to, to));
      console.log(`AC-3 filled in: ${filled.map((part) => part.toFixed(1)).join('% and ')}%`);
      for (const [at, part] of filled.entries()) {
        // A minute of sound was played, or the part says nothing.
        expect((after[at]?.samples ?? 0) - (before[at]?.samples ?? 0)).toBeGreaterThan(55 * 48_000);
        expect(part).toBeLessThan(15);
      }
    } finally {
      await line.close();
    }
  } finally {
    for (const network of networks) network.close();
  }
}, 150_000);

test('AC-4 a network that is gone for 8 seconds: the voices come back by themselves in the same call', async () => {
  const network = await startNetwork(relayPort);
  try {
    const line = await onTheLine([network.port, relayPort]);
    try {
      await answer(line);
      await sleep(2_000);
      network.cut(true);
      await sleep(8_000);
      const silent = await Promise.all([line.caller.heard(), line.other.heard()]);
      network.cut(false);
      await until(
        'the voices',
        async () => {
          const now = await Promise.all([line.caller.heard(), line.other.heard()]);
          return now.every(({ packets }, at) => packets > (silent[at]?.packets ?? 0) + 25);
        },
        8_000,
      );
      expect(await callSeen(world.nawaina, khaled, rideId)).toMatchObject({ id: line.id, endedAt: null });
    } finally {
      await line.close();
    }
  } finally {
    network.close();
  }
});

test('AC-10 a valid password reaches nothing but the relay itself, and one whose hour is over opens nothing', async () => {
  const { nawaina } = world;
  const { relay } = good(await call(nawaina, khaled, rideId)) as Call;
  if (!relay) throw new Error('no relay');
  const others = ['127.0.0.1', '172.17.0.1', '10.0.0.1', '192.168.1.1', '169.254.169.254', '8.8.8.8'];
  const { enters, own, reaches } = await askRelay(relayPort, relay, others);
  expect(enters).toBe(200);
  expect(reaches).toEqual({ [own]: 200, ...Object.fromEntries(others.map((address) => [address, 403])) });

  const secret = nawaina.relay?.secret ?? '';
  const signed = (username: string, by = secret) => ({
    username,
    password: createHmac('sha1', by).update(username).digest('base64'),
  });
  const now = Math.floor(Date.now() / 1_000);
  // What this very password will be in an hour and a second.
  const old = relay.username.replace(/^\d+/, String(now - 1));
  expect((await askRelay(relayPort, signed(old))).enters).toBe(401);
  // Nobody makes one longer, and nobody without the secret makes any.
  const longer = { ...relay, username: relay.username.replace(/^\d+/, String(now + 90_000)) };
  expect((await askRelay(relayPort, longer)).enters).toBe(401);
  expect((await askRelay(relayPort, signed(relay.username, 'guessed'))).enters).toBe(401);
});
