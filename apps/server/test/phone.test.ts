import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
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
