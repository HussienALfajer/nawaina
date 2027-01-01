// S-028, AC-17: the numbers of waiting and cancelling, and from when a change counts (INV-8).
import { nextInSyria } from '@nawaina/test-environment/city';
import { acceptedFrom, rideFor, startedAfter } from '@nawaina/test-environment/penalties';
import { ask } from '@nawaina/test-environment/phones';
import { changeSetting, good, order, quoteFor, setAtWork } from '@nawaina/test-environment/rides';
import { letTheWorldAge } from '@nawaina/test-environment/signals';
import { atTheStartOfACode, changingCode, command, openAccount, send } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Penalties, startPenalties } from './world.ts';

let world: Penalties;
beforeAll(async () => {
  world = await startPenalties();
}, 120_000);
afterAll(() => world?.close());

type Value = { value: number; least: number; most: number; next: { value: number; startsAt: string } | null };
const read = async () => {
  const answer = await send(world.nawaina, 'GET', 'admin/settings', { cookie: world.owner.cookie });
  return ((await answer.json()) as { numbers: Record<string, Value> }).numbers;
};
async function change(numbers: Record<string, number>) {
  const answer = await send(world.nawaina, 'POST', 'admin/settings', {
    ...{ cookie: world.owner.cookie, body: { numbers } },
  });
  expect(answer.status).toBe(200);
}
/** The next midnight of Syria has come. */
const letMidnightCome = () =>
  letTheWorldAge(world.nawaina, Math.ceil((nextInSyria(0).getTime() - Date.now()) / 1_000) + 1);

test('AC-17 INV-8 what makes waiting or cancelling dearer starts at the next midnight, and the rest at once', async () => {
  const start = await read();
  const dearer = { waitingMinutePrice: 8_00, waitingMostMinutes: 20, captainLateMinutes: 9 };
  const shorter = { noShowMinutes: 3, freeCancelMinutes: 1 };
  await change({ ...dearer, ...shorter, penaltiesBeforeTalk: 2 });
  const now = await read();
  for (const [name, value] of Object.entries({ ...dearer, ...shorter })) {
    expect(now[name], name).toMatchObject({
      ...{ value: start[name]?.value, next: { value, startsAt: nextInSyria(0).toISOString() } },
    });
  }
  // Neither dearer nor cheaper.
  expect(now.penaltiesBeforeTalk).toMatchObject({ value: 2, next: null });
  await letMidnightCome();
  const after = await read();
  for (const [name, value] of Object.entries({ ...dearer, ...shorter })) {
    expect(after[name], name).toMatchObject({ value, next: null });
  }
  // And back: cheaper counts at once.
  await change(
    Object.fromEntries(
      Object.keys({ ...dearer, ...shorter }).map((name) => [name, start[name]?.value]),
    ) as never,
  );
  for (const name of Object.keys({ ...dearer, ...shorter })) {
    expect((await read())[name], name).toMatchObject({ value: start[name]?.value, next: null });
  }
});

test('AC-17 whoever takes a change back before midnight, or lowers it, is not surprised at midnight', async () => {
  await change({ waitingMinutePrice: 9_00 });
  await change({ waitingMinutePrice: 5_00 });
  expect((await read()).waitingMinutePrice).toMatchObject({ value: 5_00, next: null });
  await change({ waitingMinutePrice: 9_00 });
  await change({ waitingMinutePrice: 3_00 });
  expect((await read()).waitingMinutePrice).toMatchObject({ value: 3_00, next: null });
  await letMidnightCome();
  expect((await read()).waitingMinutePrice).toMatchObject({ value: 3_00, next: null });
  await change({ waitingMinutePrice: 5_00 });
  await letMidnightCome();
  // Taken back, and lowered afterwards: what was taken back does not come again at midnight.
  await change({ waitingMinutePrice: 9_00 });
  await change({ waitingMinutePrice: 5_00 });
  await change({ waitingMinutePrice: 4_00 });
  expect((await read()).waitingMinutePrice).toMatchObject({ value: 4_00, next: null });
  await letMidnightCome();
  expect((await read()).waitingMinutePrice).toMatchObject({ value: 4_00, next: null });
  await change({ waitingMinutePrice: 5_00 });
  await letMidnightCome();
});

test('AC-17 MON-5 a price made before keeps the old numbers, a new one has the new ones, and a lower one counts at once', async () => {
  const { nawaina, both, costs } = world;
  await costs(160_00);
  const old = await both();
  const quote = good(await quoteFor(nawaina, old.customer));
  expect(quote.terms).toEqual({
    ...{ freeMinutes: 5, minutePrice: 5_00, mostMinutes: 15, mostWaiting: 70_00 },
    ...{ freeCancelMinutes: 2, lateMinutes: 5, penalty: 50_00 },
  });
  // The hand of the clock: these count from now on.
  await changeSetting(nawaina, 'waitingMinutePrice', 10_00);
  await changeSetting(nawaina, 'noShowMinutes', 3);
  const fresh = await both();
  expect(good(await quoteFor(nawaina, fresh.customer)).terms).toMatchObject({
    ...{ freeMinutes: 3, minutePrice: 10_00, mostWaiting: 150_00 },
  });
  const dear = await startedAfter(nawaina, fresh, 9);
  expect(await rideFor(nawaina, fresh.customer, dear)).toMatchObject({ cash: { waiting: 60_00 } });
  good(
    await ask(nawaina, 'POST', `captain/rides/${dear}/stop`, {
      token: fresh.captain.token,
      body: {
        ...{ place: null, accuracy: null, reason: 'car_broken' },
        ...{ happenedAt: new Date().toISOString(), sentAt: new Date().toISOString() },
      },
    }),
  );
  await setAtWork(nawaina, fresh.captain, false);

  const { id } = good(await order(nawaina, old.customer, quote.id)) as { id: string };
  expect(await rideFor(nawaina, old.customer, id)).toMatchObject({
    ...{ terms: { freeMinutes: 5, minutePrice: 5_00 } },
  });
  good(await ask(nawaina, 'POST', `rides/${id}/cancel`, { token: old.customer.token, body: {} }));

  await change({ waitingMinutePrice: 2_00 });
  const cheap = await both();
  expect(good(await quoteFor(nawaina, cheap.customer)).terms).toMatchObject({ minutePrice: 2_00 });
  const ride = await acceptedFrom(nawaina, cheap);
  expect(await rideFor(nawaina, cheap.customer, ride)).toMatchObject({ terms: { minutePrice: 2_00 } });
});

test('a command that says what stands there already changes nothing and writes no line in the log', async () => {
  const { nawaina } = world;
  const lines = () =>
    nawaina.query(
      `select id from audit_log where action = 'setting_changed' and subject = 'freeCancelMinutes'`,
    );
  const before = await lines();
  const value = (await read()).freeCancelMinutes?.value;
  await atTheStartOfACode();
  const { email, password, secret } = await openAccount(nawaina);
  const { code, output } = await command(
    nawaina,
    'setting',
    ['freeCancelMinutes', String(value), '--reason', 'تجربة'],
    `${email}\n${password}\n${changingCode(secret)}\n`,
  );
  expect(code, output).toBe(0);
  expect(output).toContain('Nothing was changed');
  expect(await lines()).toEqual(before);
});
