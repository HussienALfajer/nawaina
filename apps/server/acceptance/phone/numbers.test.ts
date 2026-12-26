// S-009, AC-1 and AC-2 on the server: the same examples as the apps (packages/mobile/acceptance).
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { askForCode, withoutSharedLimits } from '@nawaina/test-environment/phones';
import { afterAll, beforeAll, expect, test } from 'vitest';
import examples from '../../../../packages/mobile/acceptance/phone-numbers.json' with { type: 'json' };
import { cleanNumber } from '../../src/phone/number.ts';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment({ development: true });
  await withoutSharedLimits(nawaina);
});
afterAll(() => nawaina?.close());

test('AC-1 the file has at least 40 examples of 12 countries, wrong ones included', () => {
  expect(examples.length).toBeGreaterThanOrEqual(40);
  expect(new Set(examples.map(({ country }) => country)).size).toBeGreaterThanOrEqual(12);
  expect(examples.filter(({ number }) => !number).length).toBeGreaterThanOrEqual(5);
});

test.each(examples)('AC-1 AC-2 «$typed» in $country is $is', ({ typed, country, is, number, shown }) => {
  expect(cleanNumber(typed, country)).toMatchObject({ is, ...(number && { number, shown }) });
});

test('AC-1 the server takes one clean form and checks it again', async () => {
  for (const number of [
    '0944000123',
    '963944000123',
    '00963944000123',
    '+963 944 000 123',
    '+9630944000123',
  ]) {
    expect(await askForCode(nawaina, number), number).toMatchObject({
      status: 400,
      body: { code: 'validation_failed' },
    });
  }
  for (const number of ['+9639440001234', '+963744000123', '+96394400012', '+999944000123']) {
    expect(await askForCode(nawaina, number), number).toMatchObject({
      status: 400,
      body: { code: 'validation_failed' },
    });
  }
  expect((await askForCode(nawaina, '+963944000123')).status).toBe(201);
});

test('AC-2 a landline and a range nobody knows are not blocked', async () => {
  expect((await askForCode(nawaina, '+963212000123')).status).toBe(201);
  expect((await askForCode(nawaina, '+963914000123')).status).toBe(201);
});
