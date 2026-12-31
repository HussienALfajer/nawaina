// S-027, AC-12 and AC-13: whoever was suspended, left and comes back. Sentence 29 of what the owner approved.
import { createHash } from 'node:crypto';
import { fadi, openApplication, readApplication } from '@nawaina/test-environment/captains';
import { comesBack, deleteAccount, leavingOf, rowsWith } from '@nawaina/test-environment/leaving';
import { ask, codeFor, inventedNumber } from '@nawaina/test-environment/phones';
import { good, newCaptain, order, orderNow, quoteFor } from '@nawaina/test-environment/rides';
import {
  customerAt,
  DAY,
  letItLook,
  letTheWorldAge,
  restoreCustomer,
  suspendCustomer,
  suspensionAt,
} from '@nawaina/test-environment/signals';
import { suspend } from '@nawaina/test-environment/working';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Leaving, startLeaving } from './world.ts';

let world: Leaving;
beforeAll(async () => {
  world = await startLeaving();
}, 120_000);
afterAll(() => world?.close());

const REASON = 'لم تدفع أجرة ثلاث رحلات.';
/** Suspended, and then gone. */
async function leaves(reason = REASON) {
  const { nawaina, support } = world;
  const customer = await comesBack(nawaina, inventedNumber());
  expect((await suspendCustomer(nawaina, support, customer, reason)).status).toBe(204);
  expect((await leavingOf(nawaina, customer)).isSuspended).toBe(true);
  good(await deleteAccount(nawaina, customer));
  return customer;
}

test('AC-12 the same number within a year is suspended with the old reason, another number is not', async () => {
  const { nawaina, support } = world;
  const { number } = await leaves();
  await letTheWorldAge(nawaina, 364 * DAY);
  const back = await comesBack(nawaina, number);
  expect(back.isNew).toBe(true);
  expect(await suspensionAt(nawaina, back)).toMatchObject({ reason: REASON });
  const quote = good(await quoteFor(nawaina, back));
  expect(await order(nawaina, back, quote.id)).toMatchObject({
    ...{ status: 403, body: { code: 'account_suspended' } },
  });
  const other = await comesBack(nawaina, inventedNumber());
  expect(await suspensionAt(nawaina, other)).toBeNull();
  // The team reads it in the file of this person, and in nobody else's.
  expect((await customerAt(nawaina, support, back)).suspension).toMatchObject({ reason: REASON, by: null });
  expect((await customerAt(nawaina, support, other)).suspension).toBeNull();
  await orderNow(nawaina, other);
  // The team can give the account back, and then it stays so, also after another deletion.
  await restoreCustomer(nawaina, support, back);
  good(await deleteAccount(nawaina, back));
  expect(await suspensionAt(nawaina, await comesBack(nawaina, number))).toBeNull();
});

/** «غيّر رقمك», with the code that comes to the new number. */
async function changes(customer: { token: string }, number: string) {
  const { nawaina } = world;
  const body = { number, code: await codeFor(nawaina, number) };
  good(await ask(nawaina, 'PUT', 'me/phone', { token: customer.token, body }));
}

test('AC-12 the suspension also comes back when somebody signs up with another number and changes to this one', async () => {
  const { nawaina, support } = world;
  const { number } = await leaves();
  const other = await comesBack(nawaina, inventedNumber());
  expect(await suspensionAt(nawaina, other)).toBeNull();
  await changes(other, number);
  expect(await suspensionAt(nawaina, other)).toMatchObject({ reason: REASON });
  const quote = good(await quoteFor(nawaina, other));
  expect(await order(nawaina, other, quote.id)).toMatchObject({
    ...{ status: 403, body: { code: 'account_suspended' } },
  });
  // Given back with yet another number, the first one is free, too.
  await changes(other, inventedNumber());
  expect((await restoreCustomer(nawaina, support, other)).status).toBe(204);
  good(await deleteAccount(nawaina, other));
  expect(await suspensionAt(nawaina, await comesBack(nawaina, number))).toBeNull();
});

test('AC-12 changing the number before the deletion does not free the old one, until the team gives the account back', async () => {
  const { nawaina, support } = world;
  const customer = await comesBack(nawaina, inventedNumber());
  expect((await suspendCustomer(nawaina, support, customer, REASON)).status).toBe(204);
  const second = inventedNumber();
  await changes(customer, second);
  good(await deleteAccount(nawaina, customer));
  const third = inventedNumber();
  const back = await comesBack(nawaina, second);
  expect(await suspensionAt(nawaina, back)).toMatchObject({ reason: REASON });
  await changes(back, third);
  good(await deleteAccount(nawaina, back));
  // All three belong to one suspension, and one decision ends it for all of them.
  const returned = await comesBack(nawaina, customer.number);
  expect(await suspensionAt(nawaina, returned)).toMatchObject({ reason: REASON });
  expect((await restoreCustomer(nawaina, support, returned)).status).toBe(204);
  for (const number of [second, third]) {
    expect(await suspensionAt(nawaina, await comesBack(nawaina, number))).toBeNull();
  }
  await changes(returned, inventedNumber());
  expect(await suspensionAt(nawaina, await comesBack(nawaina, customer.number))).toBeNull();
  good(await deleteAccount(nawaina, returned));
});

test('AC-12 giving an account back also frees whoever was suspended only because of its old number', async () => {
  const { nawaina, support } = world;
  const customer = await comesBack(nawaina, inventedNumber());
  expect((await suspendCustomer(nawaina, support, customer, REASON)).status).toBe(204);
  await changes(customer, inventedNumber());
  // Somebody has the old number now, and both accounts are open.
  const next = await comesBack(nawaina, customer.number);
  expect(await suspensionAt(nawaina, next)).toMatchObject({ reason: REASON });
  expect((await restoreCustomer(nawaina, support, customer)).status).toBe(204);
  for (const one of [customer, next]) expect(await suspensionAt(nawaina, one)).toBeNull();
  await orderNow(nawaina, await comesBack(nawaina, inventedNumber()));
  // And it does not come back with a deletion.
  good(await deleteAccount(nawaina, next));
  expect(await suspensionAt(nawaina, await comesBack(nawaina, customer.number))).toBeNull();
});

test('AC-12 giving back whoever has the old number does not end what the team decided about the first one', async () => {
  const { nawaina, support } = world;
  const customer = await comesBack(nawaina, inventedNumber());
  expect((await suspendCustomer(nawaina, support, customer, REASON)).status).toBe(204);
  await changes(customer, inventedNumber());
  const next = await comesBack(nawaina, customer.number);
  expect((await restoreCustomer(nawaina, support, next)).status).toBe(204);
  expect(await suspensionAt(nawaina, next)).toBeNull();
  expect(await suspensionAt(nawaina, customer)).toMatchObject({ reason: REASON });
  good(await deleteAccount(nawaina, customer));
});

test('AC-12 a second suspension counts its own year on a number that an older one had', async () => {
  const { nawaina, support } = world;
  const { number } = await leaves();
  const other = await comesBack(nawaina, inventedNumber());
  await letTheWorldAge(nawaina, 300 * DAY);
  expect((await suspendCustomer(nawaina, support, other, REASON)).status).toBe(204);
  await changes(other, number);
  good(await deleteAccount(nawaina, other));
  await letTheWorldAge(nawaina, 100 * DAY);
  const back = await comesBack(nawaina, number);
  expect(await suspensionAt(nawaina, back)).toMatchObject({ reason: REASON });
  good(await deleteAccount(nawaina, back));
});

test('AC-12 changing the number and deleting again does not extend the year either', async () => {
  const { nawaina } = world;
  const { number } = await leaves();
  await letTheWorldAge(nawaina, 200 * DAY);
  const back = await comesBack(nawaina, number);
  const second = inventedNumber();
  await changes(back, second);
  good(await deleteAccount(nawaina, back));
  const returned = await comesBack(nawaina, second);
  expect(await suspensionAt(nawaina, returned)).toMatchObject({ reason: REASON });
  good(await deleteAccount(nawaina, returned));
  await letTheWorldAge(nawaina, 166 * DAY);
  for (const one of [number, second]) {
    expect(await suspensionAt(nawaina, await comesBack(nawaina, one))).toBeNull();
  }
});

test('AC-12 the suspension ends a year after the first deletion, and deleting again does not extend it', async () => {
  const { nawaina } = world;
  // Words of its own, because they are looked for in every table at the end.
  const reason = 'لم يخرج إلى أربع رحلات.';
  const { number } = await leaves(reason);
  const kept = await leaves(reason);
  await letTheWorldAge(nawaina, 200 * DAY);
  const back = await comesBack(nawaina, number);
  expect(await suspensionAt(nawaina, back)).toMatchObject({ reason });
  good(await deleteAccount(nawaina, back));
  // Somebody who stays signed in is free on the same day.
  const stays = await comesBack(nawaina, kept.number);
  await letTheWorldAge(nawaina, 166 * DAY);
  expect(await suspensionAt(nawaina, stays)).toBeNull();
  await orderNow(nawaina, stays);
  const free = await comesBack(nawaina, number);
  expect(free.isNew).toBe(true);
  expect(await suspensionAt(nawaina, free)).toBeNull();
  await orderNow(nawaina, free);
  // The mark itself is erased too, with the reason.
  await letItLook(nawaina);
  await expect
    .poll(async () => (await rowsWith(nawaina, [reason])).filter((row) => !row.startsWith('audit_log')), {
      timeout: 20_000,
    })
    .toHaveLength(1);
});

test('AC-12 the reviewer reads the reason with an application of that number', async () => {
  const { nawaina, reviewer } = world;
  const { number } = await leaves('طلب رحلات ولم يخرج إليها.');
  const { id } = await openApplication(nawaina, reviewer, { ...fadi(), number });
  expect(JSON.stringify(await readApplication(nawaina, reviewer, id))).toContain('طلب رحلات ولم يخرج إليها.');
  const { id: ordinary } = await openApplication(nawaina, reviewer, fadi());
  expect(JSON.stringify(await readApplication(nawaina, reviewer, ordinary))).not.toContain('طلب رحلات');
});

test('AC-12 a suspended captain who leaves and applies again shows the old reason to the reviewer', async () => {
  const { nawaina, reviewer } = world;
  const captain = await newCaptain(nawaina);
  expect((await suspend(nawaina, reviewer, captain, 'طلب مبلغًا فوق السعر.')).status).toBe(204);
  good(await deleteAccount(nawaina, captain));
  const { id } = await openApplication(nawaina, reviewer, { ...fadi(), number: captain.number });
  expect(JSON.stringify(await readApplication(nawaina, reviewer, id))).toContain('طلب مبلغًا فوق السعر.');
});

test('AC-13 no plain mark of the number is kept: whoever has only the database tries all numbers in vain', async () => {
  const { nawaina } = world;
  const { number } = await leaves();
  const written = [number, number.slice(1), `0${number.slice(4)}`, number.slice(4), `customer ${number}`];
  const marks = written.flatMap((word) =>
    ['md5', 'sha1', 'sha224', 'sha256', 'sha384', 'sha512'].flatMap((way) => {
      const hash = createHash(way).update(word);
      const digest = hash.digest();
      return [digest.toString('hex'), digest.toString('base64'), digest.toString('base64url')];
    }),
  );
  expect(await rowsWith(nawaina, [...marks, ...written])).toEqual([]);
  // Past our code the row has a mark at all, as long as such a keyed one is.
  const kept = await nawaina.query<{ length: number }>(
    `select octet_length(fingerprint) as length from suspended_numbers`,
  );
  expect(kept.length).toBeGreaterThan(0);
  for (const { length } of kept) expect(length).toBe(32);
});
