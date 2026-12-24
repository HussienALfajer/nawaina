// What the acceptance tests of S-004 leave open.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { sql } from 'kysely';
import pg from 'pg';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { captain, company, request, ride, startWorld, type World } from '../acceptance/ledger/world.ts';
import { isDatabaseUnavailable } from '../src/database/is-database-unavailable.ts';
import { balanceOf, postCommission, postReversal, type Request } from '../src/ledger/ledger.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
});
afterAll(() => world?.close());

const commission = (rate: number, key: Request = request(), payer = captain()) =>
  world.post((trx) => postCommission(trx, key, { source: ride(), payer, price: 333_33, rate }));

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

test('INV-4 the server cannot run its own code with the rights of the owner of the ledger', async () => {
  const payer = captain();
  await commission(1000, request(), payer);
  const client = new pg.Client({ connectionString: world.nawaina.serverDatabaseUrl });
  await client.connect();
  try {
    // PostgreSQL looks for types among the temporary ones first, unless a function says otherwise.
    await client.query(`
      create function pg_temp.take_over(value pg_catalog.uuid) returns boolean language plpgsql as $$
      begin
        update public.ledger_balances set amount = 0;
        return true;
      end $$;
      create domain pg_temp.uuid as pg_catalog.uuid check (pg_temp.take_over(value))`);
    const lines = [
      { kind: 'captain_balance', owner_id: randomUUID(), amount: 100, currency: 'SYP' },
      { kind: 'commission_earned', amount: -100, currency: 'SYP' },
    ];
    const entry = {
      ...{ idempotency_key: randomUUID(), position: 1, kind: 'commission', used_values: {}, lines },
      ...{ source_type: 'ride', source_id: randomUUID(), maker_type: 'system' },
    };
    await client.query('select public.post_ledger_entry($1::jsonb)', [JSON.stringify(entry)]);
  } finally {
    await client.end();
  }
  expect(await balanceOf(world.db, payer)).toBe(-33_33);
  await world.expectSound();
});

test('INV-4 every function with the rights of the owner names pg_temp last', async () => {
  const functions = await world.nawaina.query<{ name: string; settings: string[] | null }>(
    `select p.proname as name, p.proconfig as settings from pg_proc p
     where p.prosecdef and p.pronamespace = 'public'::regnamespace`,
  );
  expect(functions.map(({ name }) => name)).toContain('post_ledger_entry');
  for (const { name, settings } of functions) {
    expect(settings, name).toEqual(['search_path=pg_catalog, pg_temp']);
  }
});

test.each([
  ['a top-up', { kind: 'top_up', source_type: 'top_up' }, 'top_up_agent'],
  ['a settlement', { kind: 'settlement', source_type: 'settlement' }, 'cash_received'],
])('MON-15 one person cannot credit a captain above the limit as %s', async (_, what, from) => {
  const receiver = captain();
  const entry = {
    ...{ idempotency_key: randomUUID(), position: 1, source_id: randomUUID(), used_values: {}, ...what },
    ...{ maker_type: 'support', maker_id: randomUUID() },
    lines: [
      {
        kind: from,
        owner_id: from === 'top_up_agent' ? randomUUID() : null,
        amount: 5000_00,
        currency: 'SYP',
      },
      { kind: 'captain_balance', owner_id: receiver.ownerId, amount: -5000_00, currency: 'SYP' },
    ],
  };
  await expect(
    sql`select post_ledger_entry(${JSON.stringify(entry)}::jsonb)`.execute(world.db),
  ).rejects.toBeInstanceOf(pg.DatabaseError);
  expect(await balanceOf(world.db, receiver)).toBe(0);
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

test('MON-14 a damaged balance too large to calculate with is still named', async () => {
  const payer = captain();
  await commission(1000, request(), payer);
  const change = (by: string) =>
    world.nawaina.query(
      `update ledger_balances set amount = amount + $2::bigint
       where account_id = (select id from ledger_accounts where owner_id = $1)`,
      [payer.ownerId, by],
    );
  await change('-9000000000000000000');
  try {
    const { code, output } = await ledgerCheck(world.nawaina.serverDatabaseUrl);
    expect(code).toBe(1);
    // The captain owes 33.33 SYP for the commission.
    expect(output).toContain(
      `${payer.ownerId}: the stored balance is 89999999999999966.67 SYP, its lines add up to -33.33 SYP`,
    );
  } finally {
    await change('9000000000000000000');
  }
});

test('INV-11 a transaction ended by a deadlock leaves nothing, and may be sent again', async () => {
  const [one, other] = [captain(), captain()];
  let waiting = 0;
  let go = () => {};
  const both = new Promise<void>((done) => {
    go = done;
  });
  const chargeInOrder = (payers: ReturnType<typeof captain>[], key = request().key) =>
    world.post(async (trx) => {
      for (const [index, payer] of payers.entries()) {
        await postCommission(
          trx,
          { key, position: index + 1 },
          { source: ride(), payer, price: 100_00, rate: 1000 },
        );
        if (index > 0) continue;
        if (++waiting === 2) go();
        await both;
      }
    });
  const settled = await Promise.allSettled([chargeInOrder([one, other]), chargeInOrder([other, one])]);
  const failed = settled.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
  expect(failed.map(({ code }) => code)).toEqual(['40P01']);
  expect(isDatabaseUnavailable(failed[0])).toBe(true);
  expect(await Promise.all([one, other].map((payer) => balanceOf(world.db, payer)))).toEqual([
    -10_00, -10_00,
  ]);
  await world.expectSound();
});

test('pnpm ledger:check says what to do when the database does not answer or is too old', async () => {
  const gone = await ledgerCheck('postgres://nawaina_server@127.0.0.1:1/nawaina');
  expect(gone.code).toBe(1);
  expect(gone.output).toContain('Is `pnpm start` running?');
  // Without our tables, like a database from before this version.
  const old = await ledgerCheck(world.nawaina.serverDatabaseUrl.replace(/nawaina$/, 'postgres'));
  expect(old.code).toBe(1);
  expect(old.output).toContain('`pnpm start` brings the database up to date');
  for (const { output } of [gone, old]) expect(output).not.toContain('    at ');
});

async function ledgerCheck(databaseUrl: string) {
  const child = spawn(process.execPath, ['scripts/ledger-check.mjs'], {
    cwd: resolve(import.meta.dirname, '../../..'),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (text) => {
      output += text;
    });
  }
  const code = await new Promise((done) => child.once('close', done));
  return { code, output };
}
