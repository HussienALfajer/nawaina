// What the acceptance tests of S-004 leave open.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { captain, company, request, ride, startWorld, type World } from '../acceptance/ledger/world.ts';
import { postCommission, postReversal, type Request } from '../src/ledger/ledger.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

const commission = (rate: number, key: Request = request()) =>
  world.post((trx) => postCommission(trx, key, { source: ride(), payer: captain(), price: 333_33, rate }));

test('MON-5 an entry keeps the price and the rate that produced it, and when the event was', async () => {
  const occurredAt = new Date('2026-12-01T10:00:00.000Z');
  const id = await world.post((trx) =>
    postCommission(trx, request(), {
      source: ride(),
      payer: company(),
      price: 333_33,
      rate: 1000,
      occurredAt,
    }),
  );
  const rows = await world.nawaina.query(
    `select used_values, occurred_at, posted_at > now() - interval '1 minute' as just_now
     from ledger_entries where id = $1`,
    [id],
  );
  expect(rows).toEqual([
    { used_values: { price: 333_33, rate: 1000 }, occurred_at: occurredAt, just_now: true },
  ]);
});

test('INV-11 a used key is refused for a commission of zero too', async () => {
  const key = request();
  await commission(1000, key);
  await expect(commission(0, key)).rejects.toMatchObject({ code: 'idempotency_key_reused', status: 409 });
});

test('a reversal of an entry that does not exist is refused, and so is a key that is no UUID', async () => {
  const reversal = world.post((trx) =>
    postReversal(trx, request(), { entryId: randomUUID(), source: ride(), maker: 'system', reason: 'Gone' }),
  );
  await expect(reversal).rejects.toMatchObject({ code: 'validation_failed', status: 400 });
  await expect(commission(1000, { key: 'again', position: 1 })).rejects.toMatchObject({
    code: 'validation_failed',
  });
});

test('MON-15 a misspelt approver is refused instead of ignored', async () => {
  const client = new pg.Client({ connectionString: world.nawaina.serverDatabaseUrl });
  await client.connect();
  try {
    await expect(
      client.query('select post_ledger_entry($1::jsonb)', [JSON.stringify({ aprover_id: randomUUID() })]),
    ).rejects.toMatchObject({ code: 'NW001', message: 'validation_failed' });
  } finally {
    await client.end();
  }
});

test('only the server may post: the right does not come with every new role', async () => {
  const [row] = await world.nawaina.query(
    `select has_function_privilege('nawaina_server', 'post_ledger_entry(jsonb)', 'execute') as server,
       exists (select from pg_proc p, aclexplode(p.proacl) a
         where p.proname = 'post_ledger_entry' and a.grantee = 0) as everybody`,
  );
  expect(row).toEqual({ server: true, everybody: false });
});

test('MON-14 a check from before 03:00 Syrian time is made again, one from 03:00 is not', async () => {
  const count = async () => (await world.nawaina.query('select from ledger_checks')).length;
  await vi.waitFor(async () => expect(await count()).toBe(1), { timeout: 20_000 });
  const lastWasMade = async (offset: string) => {
    await world.nawaina.stopServer();
    await world.nawaina.query(
      `update ledger_checks set started_at = $1::interval +
         ((((now() at time zone 'Asia/Damascus') - interval '3 hours')::date + time '03:00')
           at time zone 'Asia/Damascus')`,
      [offset],
    );
    await world.nawaina.startServer();
  };
  await lastWasMade('0 seconds');
  // Nothing says that a server decided against a check, so give it time to be wrong.
  await new Promise((done) => setTimeout(done, 2_000));
  expect(await count()).toBe(1);
  await lastWasMade('-1 second');
  await vi.waitFor(async () => expect(await count()).toBe(2), { timeout: 20_000 });
});

test('pnpm ledger:check says what to do when the database does not answer', async () => {
  const child = spawn(process.execPath, ['scripts/ledger-check.mjs'], {
    cwd: resolve(import.meta.dirname, '../../..'),
    env: { ...process.env, DATABASE_URL: 'postgres://nawaina_server@127.0.0.1:1/nawaina' },
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  child.stderr.on('data', (text) => {
    output += text;
  });
  expect(await new Promise((done) => child.once('close', done))).toBe(1);
  expect(output).toContain('Is `pnpm start` running?');
  expect(output).not.toContain('    at ');
});
