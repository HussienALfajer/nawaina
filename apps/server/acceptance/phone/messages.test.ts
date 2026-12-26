// S-009, AC-5: how many messages go out, and who still gets one.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  askForCode,
  changeSetting,
  codesFor,
  inventedNumber,
  newCaptain,
  newCustomer,
  withoutSharedLimits,
} from '@nawaina/test-environment/phones';
import { afterEach, beforeEach, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeEach(async () => {
  nawaina = await startTestEnvironment({ development: true });
});
afterEach(() => nawaina?.close());

const errorsIn = (output: string) => output.split('\n').filter((line) => line.includes('"level":"error"'));

test('AC-5 the sixth message of a Syrian day is not sent, the next day it is, and other numbers are not stopped', async () => {
  await withoutSharedLimits(nawaina);
  const number = inventedNumber();
  // At the same moment as well.
  const answers = await Promise.all(Array.from({ length: 9 }, () => askForCode(nawaina, number)));
  expect(answers.filter(({ status }) => status === 201)).toHaveLength(5);
  const refused = answers.filter(({ status }) => status !== 201);
  for (const { status, body } of refused) {
    expect(status).toBe(429);
    expect(body).toMatchObject({ code: 'too_many_messages', reason: 'number' });
  }
  expect(codesFor(nawaina, number)).toHaveLength(5);
  expect((await askForCode(nawaina, inventedNumber())).status).toBe(201);

  // The day of Syria, which has been three hours ahead of UTC since 2022: its first second counts, and the
  // last one of yesterday does not.
  const sentAfterMidnight = (seconds: number) =>
    nawaina.query(
      `update sign_in_messages
       set sent_at = date_trunc('day', now() at time zone 'Asia/Damascus') at time zone 'Asia/Damascus'
         + make_interval(secs => $2)
       where number = $1`,
      [number, seconds],
    );
  await sentAfterMidnight(0);
  expect((await askForCode(nawaina, number)).body).toMatchObject({ reason: 'number' });
  await sentAfterMidnight(-1);
  expect((await askForCode(nawaina, number)).status).toBe(201);
});

test('AC-5 the messages of both apps count for one number', async () => {
  await withoutSharedLimits(nawaina);
  const { number } = await newCustomer(nawaina);
  await newCaptain(nawaina, number);
  for (let sent = 1; sent < 5; sent += 1) {
    expect((await askForCode(nawaina, number, sent % 2 ? 'captain' : 'customer')).status).toBe(201);
  }
  expect((await askForCode(nawaina, number, 'captain')).body).toMatchObject({ reason: 'number' });
});

test('AC-5 INV-11 a request that is sent again brings no second message', async () => {
  await withoutSharedLimits(nawaina);
  const [number, key] = [inventedNumber(), randomUUID()];
  for (let again = 0; again < 7; again += 1) {
    expect((await askForCode(nawaina, number, 'customer', key)).status).toBeLessThan(300);
  }
  expect(codesFor(nawaina, number)).toHaveLength(1);
});

for (const [name, setting] of [
  ['of an address in an hour', 'codesPerAddressPerHour'],
  ['of Syria in a day', 'messagesToSyriaPerDay'],
] as const) {
  test(`AC-5 when the limit ${name} is reached, only numbers with an account get a code, and an error is logged`, async () => {
    await withoutSharedLimits(nawaina);
    const customer = await newCustomer(nawaina);
    const captain = await newCaptain(nawaina);
    await askForCode(nawaina, inventedNumber());
    expect(errorsIn(nawaina.serverOutput())).toEqual([]);

    await changeSetting(nawaina, setting, 2);
    const stranger = inventedNumber();
    expect(await askForCode(nawaina, stranger)).toMatchObject({
      status: 429,
      body: { code: 'too_many_messages', reason: 'shared' },
    });
    expect(codesFor(nawaina, stranger)).toEqual([]);
    expect((await askForCode(nawaina, customer.number)).status).toBe(201);
    expect((await askForCode(nawaina, captain.number, 'captain')).status).toBe(201);
    const errors = errorsIn(nawaina.serverOutput());
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join()).not.toContain(stranger.slice(4));
  });
}

test('AC-5 the limit of another country does not stop Syria', async () => {
  await withoutSharedLimits(nawaina);
  await changeSetting(nawaina, 'messagesPerCountryPerDay', 1);
  expect((await askForCode(nawaina, '+4915112345678')).status).toBe(201);
  expect((await askForCode(nawaina, '+4915112345679')).body).toMatchObject({ reason: 'shared' });
  expect((await askForCode(nawaina, '+905320001234')).status).toBe(201);
  expect((await askForCode(nawaina, inventedNumber())).status).toBe(201);
});
