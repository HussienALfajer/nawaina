import { randomUUID } from 'node:crypto';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
});
afterAll(() => nawaina?.close());

const send = (key: string | undefined, body: unknown) =>
  fetch(`${nawaina.apiUrl}/v1/connection-checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key === undefined ? {} : { 'Idempotency-Key': key }) },
    body: JSON.stringify(body),
  });

describe('AC-3: 50 requests with the same key at the same moment', () => {
  test('INV-11 one record, and all 50 answers carry its number', async () => {
    const before = await countRecords();
    const key = randomUUID();
    const answers = await Promise.all(Array.from({ length: 50 }, () => send(key, { app: 'admin' })));

    const statuses = answers.map((answer) => answer.status).sort();
    expect(statuses).toEqual([...Array(49).fill(200), 201]);
    const bodies = await Promise.all(answers.map((answer) => answer.json()));
    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);

    const records = await nawaina.connectionChecks();
    expect(records.length).toBe(before + 1);
    expect(records.at(-1)).toMatchObject({ number: bodies[0].number, id: bodies[0].id, app: 'admin' });
  });
});

describe('AC-4: a request the server must refuse', () => {
  test('a used key with another app gets 409 and leaves the record unchanged', async () => {
    const key = randomUUID();
    expect((await send(key, { app: 'admin' })).status).toBe(201);
    const before = await nawaina.connectionChecks();

    const answer = await send(key, { app: 'office' });
    expect(answer.status).toBe(409);
    expect(answer.headers.get('content-type')).toContain('application/problem+json');
    expect(await answer.json()).toMatchObject({
      status: 409,
      code: 'idempotency_key_reused',
      requestId: answer.headers.get('x-request-id'),
    });
    expect(await nawaina.connectionChecks()).toEqual(before);
  });

  test.each([
    ['an unknown app', randomUUID(), { app: 'somebody' }],
    ['no app', randomUUID(), {}],
    ['a missing key', undefined, { app: 'admin' }],
    ['a key that is not a UUID', 'again', { app: 'admin' }],
  ])('%s gets 400 and saves nothing', async (_, key, body) => {
    const before = await countRecords();
    const answer = await send(key, body);
    expect(answer.status).toBe(400);
    expect(answer.headers.get('content-type')).toContain('application/problem+json');
    expect(await answer.json()).toMatchObject({ status: 400, code: 'validation_failed' });
    expect(await countRecords()).toBe(before);
  });
});

describe('AC-8: the role the server uses', () => {
  test('is the one the running server connects with', async () => {
    expect((await send(randomUUID(), { app: 'admin' })).status).toBe(201);
    const [connections] = await nawaina.query<{ names: string[] }>(
      `select array_agg(distinct usename::text) as names from pg_stat_activity
       where datname = 'nawaina' and pid <> pg_backend_pid()`,
    );
    expect(connections?.names).toEqual([new URL(nawaina.serverDatabaseUrl).username]);
  });

  test.each([
    ['change a table', 'alter table connection_checks add column note text'],
    ['remove a table', 'drop table connection_checks'],
    ['add a table', 'create table another (id integer)'],
  ])('PostgreSQL refuses to %s', async (_, sql) => {
    const client = new pg.Client({ connectionString: nawaina.serverDatabaseUrl });
    await client.connect();
    try {
      // 42501 is insufficient_privilege: the table exists and the right is missing.
      await expect(client.query(sql)).rejects.toMatchObject({ code: '42501' });
    } finally {
      await client.end();
    }
  });
});

async function countRecords() {
  return (await nawaina.connectionChecks()).length;
}
