// AC-13, ADR-0005 point 2: an installed app meets answers from a newer server.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createConnectionCheck } from '../src/index.ts';

const answer = {
  id: '01981111-2222-7333-8444-555555555555',
  number: 12,
  app: 'an-app-from-the-future',
  receivedAt: '2026-12-24T11:05:00.000Z',
  aFieldFromTheFuture: { nested: [1, 2, 3] },
};
const server = createServer((_, response) => {
  response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
});
beforeAll(() => new Promise<void>((done) => server.listen(0, '127.0.0.1', done)));
afterAll(() => server.close());

test('AC-13 an unknown field and an unknown app value do not stop the client from returning the number', async () => {
  const { data, error } = await createConnectionCheck({
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    body: { app: 'office' },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
  });
  expect(error).toBeUndefined();
  expect(data?.number).toBe(12);
});
