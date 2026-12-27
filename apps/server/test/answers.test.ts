import { randomUUID } from 'node:crypto';
import { connect } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
});
afterAll(() => nawaina?.close());

const send = (body: string, key = randomUUID()) =>
  fetch(`${nawaina.apiUrl}/v1/sign-in/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body,
  });
/** Refused with 401 as long as the server works: nobody has asked for a code to these numbers. */
const enterAs = (person: number) =>
  JSON.stringify({
    number: `+9639440001${String(person).padStart(2, '0')}`,
    app: 'customer',
    code: '123456',
  });
const ENTER = enterAs(0);

test('a body that is no JSON and an unknown address are problems with a code', async () => {
  const broken = await send('{"app":');
  expect(broken.status).toBe(400);
  expect(await broken.json()).toMatchObject({ code: 'validation_failed' });

  const nowhere = await fetch(`${nawaina.apiUrl}/v1/nowhere`);
  expect(nowhere.status).toBe(404);
  expect(nowhere.headers.get('content-type')).toContain('application/problem+json');
  expect(await nowhere.json()).toMatchObject({ code: 'not_found' });
});

test('a connection is still good after as long as the mobile apps may use it again', async () => {
  const { hostname, port } = new URL(nawaina.apiUrl);
  const connection = connect(Number(port), hostname);
  let heard = '';
  connection.setEncoding('utf8').on('data', (text) => {
    heard += text;
  });
  const ask = () => connection.write('GET /v1/nowhere HTTP/1.1\r\nHost: nawaina\r\n\r\n');
  const answers = () => heard.split('HTTP/1.1 404').length - 1;
  try {
    ask();
    await expect.poll(answers, { timeout: 10_000 }).toBe(1);
    // Dart uses it again for 15 seconds.
    await sleep(16_000);
    expect(connection.readableEnded).toBe(false);
    ask();
    await expect.poll(answers, { timeout: 10_000 }).toBe(2);
  } finally {
    connection.destroy();
  }
});

test('INV-12 the log names the request, and holds neither its key nor its query', async () => {
  const key = randomUUID();
  const answer = await send(ENTER, key);
  const id = answer.headers.get('x-request-id') ?? 'missing';
  await fetch(`${nawaina.apiUrl}/v1/nowhere?name=Invented`);
  await expect.poll(() => nawaina.serverOutput()).toContain(id);
  await expect.poll(() => nawaina.serverOutput()).toContain('/v1/nowhere');
  expect(nawaina.serverOutput()).not.toContain(key);
  expect(nawaina.serverOutput()).not.toContain('Invented');
});

test('a database that hangs or is gone is a 503 before the applications give up, and comes back', async () => {
  expect((await fetch(`${nawaina.apiUrl}/health`)).status).toBe(200);

  await nawaina.freezeDatabase();
  const started = Date.now();
  const key = randomUUID();
  const stuck = await send(ENTER, key).finally(() => nawaina.thawDatabase());
  expect(stuck.status).toBe(503);
  expect(await stuck.json()).toMatchObject({ code: 'database_unavailable' });
  expect(Date.now() - started).toBeLessThan(12_000);
  expect((await send(ENTER, key)).status).toBe(401);

  await nawaina.stopDatabase();
  const gone = await fetch(`${nawaina.apiUrl}/health`).finally(() => nawaina.startDatabase());
  expect(gone.status).toBe(503);
  expect((await fetch(`${nawaina.apiUrl}/health`)).status).toBe(200);
});

test('a database that goes away in the middle of requests does not end the server', async () => {
  const answers: (number | string)[] = [];
  let going = true;
  // Each with a number of their own, because the requests of one number wait for each other.
  const customer = async (_: unknown, person: number) => {
    while (going) {
      const answer = await send(enterAs(person)).then(
        ({ status }) => status,
        (error) => String(error.cause?.code ?? error),
      );
      answers.push(answer);
      if (answer !== 401) await new Promise((done) => setTimeout(done, 50));
    }
  };
  const customers = Array.from({ length: 20 }, customer);
  try {
    await expect.poll(() => answers.length, { timeout: 20_000 }).toBeGreaterThan(100);
    await nawaina.stopDatabase();
    await expect.poll(() => answers.at(-1)).not.toBe(401);
  } finally {
    going = false;
    await Promise.all(customers);
    await nawaina.startDatabase();
  }
  // An answer to every request, never a connection that the server dropped.
  expect([...new Set(answers)].sort()).toEqual([401, 503]);
  expect((await fetch(`${nawaina.apiUrl}/health`)).status).toBe(200);
});
