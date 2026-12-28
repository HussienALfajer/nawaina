import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { startPhoneLine } from '@nawaina/test-environment/phone-line';
import { ask, codeFor, enter, inventedNumber, KHALED } from '@nawaina/test-environment/phones';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ development: true });
});
afterAll(() => nawaina?.close());

test('INV-11 whoever lost the answer about themselves and corrected a word comes in all the same', async () => {
  const number = inventedNumber();
  const { body } = await enter(nawaina, number, await codeFor(nawaina, number));
  const token = String(body.token);
  const first = await ask(nawaina, 'POST', 'me', { body: { ...KHALED, lastName: 'الحسين' }, token });
  const second = await ask(nawaina, 'POST', 'me', { body: KHALED, token });
  expect(first.status).toBe(201);
  expect(second).toEqual(first);
  expect(await nawaina.query('select from customers where number = $1', [number])).toHaveLength(1);
  const session = String(second.body.token);
  expect((await ask(nawaina, 'GET', 'me', { token: session })).status).toBe(200);
});

test('what `pnpm check:phone` prepares in the database still fits it, also without a phone', async () => {
  const nothing = async () => {};
  const phone = {
    ...{ connect: nothing, disconnect: nothing, makeSmall: nothing, setNight: nothing },
    ...{ restoreScreen: nothing, screenshot: nothing, allowEverything: nothing, standAt: nothing },
  };
  const line = await startPhoneLine(nawaina, phone);
  try {
    const order = async (name: string, how: object = {}) => {
      const answer = await fetch(`http://127.0.0.1:${line.controlPort}/${name}`, {
        method: 'POST',
        body: JSON.stringify(how),
      });
      const text = await answer.text();
      expect(answer.status, text).toBe(200);
      return JSON.parse(text);
    };
    const { number } = await order('new-captain');
    await order('enter-elsewhere', { number, app: 'captain' });
    expect(await order('person', { number, app: 'captain' })).toEqual({ sessions: 1 });
  } finally {
    await line.close();
  }
});
