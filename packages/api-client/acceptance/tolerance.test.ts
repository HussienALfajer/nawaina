// AC-13, ADR-0005 point 2: an installed app meets answers from a newer server.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createSignInCode, getMe } from '../src/index.ts';

const answers: Record<string, [number, object]> = {
  '/v1/me': [200, { firstName: 'خالد', lastName: 'الحسن', number: '+963944000123' }],
  '/v1/sign-in/codes': [429, { status: 429, code: 'a-code-from-the-future', requestId: 'abc' }],
};
const server = createServer((request, response) => {
  const [status, body] = answers[request.url ?? ''] ?? [404, {}];
  response
    .writeHead(status, { 'Content-Type': 'application/json' })
    .end(JSON.stringify({ ...body, aFieldFromTheFuture: { nested: [1, 2, 3] } }));
});
beforeAll(() => new Promise<void>((done) => server.listen(0, '127.0.0.1', done)));
afterAll(() => server.close());
const baseUrl = () => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

test('AC-13 an unknown field does not stop the client from returning the person', async () => {
  const { data, error } = await getMe({ baseUrl: baseUrl(), headers: { Authorization: 'Bearer x' } });
  expect(error).toBeUndefined();
  expect(data?.firstName).toBe('خالد');
});

test('AC-13 an unknown code is still an answer with the number of the request', async () => {
  const { error } = await createSignInCode({
    baseUrl: baseUrl(),
    body: { number: '+963944000123', app: 'customer' },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
  });
  expect(error).toMatchObject({ code: 'a-code-from-the-future', requestId: 'abc' });
});
