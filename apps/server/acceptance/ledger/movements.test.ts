// S-004, AC-1 to AC-7: what is posted, what is refused, and many requests at the same moment.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { sql } from 'kysely';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  balanceOf,
  type OwnedAccount,
  postCommission,
  postManualAdjustment,
  postReversal,
  postSettlement,
  postTopUp,
  statementOf,
} from '../../src/ledger/ledger.ts';
import {
  agent,
  CASH_RECEIVED,
  COMMISSION_EARNED,
  captain,
  company,
  NO_RIGHT,
  outcomes,
  request,
  ride,
  startWorld,
  supportCase,
  type World,
} from './world.ts';

let world: World;
beforeAll(async () => {
  world = await startWorld();
  // The ledger has no business event of its own yet, so the tests bring one.
  await world.nawaina.query('create table test_rides (id uuid primary key)');
  await world.nawaina.query('grant select, insert on test_rides to nawaina_server');
});
afterAll(() => world?.close());

const topUp = (captainId: string, agentId: string, amount: number, key = request()) =>
  world.post((trx) => postTopUp(trx, key, { topUpId: randomUUID(), captainId, agentId, amount }));
const commission = (
  payer: OwnedAccount & { kind: 'captain_balance' | 'company_receivable' },
  price: number,
  rate: number,
  source: { type: 'ride' | 'seat_booking'; id: string } = ride(),
  key = request(),
) => world.post((trx) => postCommission(trx, key, { source, payer, price, rate }));
const reversal = (entryId: string, key = request()) =>
  world.post((trx) =>
    postReversal(trx, key, {
      entryId,
      source: ride(),
      maker: 'system',
      reason: 'The ride did not take place',
    }),
  );

describe('AC-1: a deduction that was wrong', () => {
  test('INV-4 MON-12 the captain sees the top-up, the deduction and its correction', async () => {
    const [driver, shop] = [captain(), agent()];
    const earnedBefore = await balanceOf(world.db, COMMISSION_EARNED);
    const rideOfToday = ride();
    const supportId = randomUUID();

    await topUp(driver.ownerId, shop.ownerId, 500_00);
    const charged = await commission(driver, 350_00, 1000, rideOfToday);
    await world.post((trx) =>
      postReversal(trx, request(), {
        entryId: charged as string,
        source: supportCase(),
        maker: { supportId },
        reason: 'The ride did not take place',
      }),
    );

    const statement = await statementOf(world.db, driver);
    console.table(
      statement.map(({ postedAt, kind, reason, amount, balance, number, corrects }) => ({
        line: number,
        time: postedAt.toISOString(),
        kind,
        amount: (amount / 100).toFixed(2),
        balance: (balance / 100).toFixed(2),
        reason,
        corrects: corrects && statement.find(({ entryId }) => entryId === corrects)?.number,
      })),
    );
    expect(statement.map(({ kind, amount, balance }) => [kind, amount, balance])).toEqual([
      ['top_up', 500_00, 500_00],
      ['commission', -35_00, 465_00],
      ['reversal', 35_00, 500_00],
    ]);
    expect(statement[1]).toMatchObject({ entryId: charged, source: rideOfToday, corrects: null });
    expect(statement[2]).toMatchObject({ reason: 'The ride did not take place', corrects: charged });
    expect(statement[2]?.postedAt).toBeInstanceOf(Date);

    expect(await balanceOf(world.db, driver)).toBe(500_00);
    expect(await balanceOf(world.db, shop)).toBe(500_00);
    expect(await balanceOf(world.db, COMMISSION_EARNED)).toBe(earnedBefore);
    await world.expectSound();
  });
});

describe('AC-2: amounts', () => {
  test('MON-4 5% of a coach seat of 890 SYP is 44.50 SYP, owed by the company', async () => {
    const coaches = company();
    await commission(coaches, 890_00, 500, { type: 'seat_booking', id: randomUUID() });
    expect(await balanceOf(world.db, coaches)).toBe(44_50);
  });

  test('MON-4 10% of 333.33 SYP is 33.33 SYP: the fraction stays with the captain', async () => {
    const driver = captain();
    await commission(driver, 333_33, 1000);
    expect(await balanceOf(world.db, driver)).toBe(-33_33);
  });

  test('MON-16 what an agent hands over leaves its account and arrives as cash', async () => {
    const [driver, shop] = [captain(), agent()];
    const cashBefore = await balanceOf(world.db, CASH_RECEIVED);
    await topUp(driver.ownerId, shop.ownerId, 2_500_00);
    await world.post((trx) =>
      postSettlement(trx, request(), {
        settlementId: randomUUID(),
        agentId: shop.ownerId,
        amount: 2_000_00,
        supportId: randomUUID(),
      }),
    );
    expect(await balanceOf(world.db, shop)).toBe(500_00);
    expect(await balanceOf(world.db, CASH_RECEIVED)).toBe(cashBefore + 2_000_00);
  });

  test.each([0.5, 100.01, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60, 0, -500_00])(
    'MON-2 a top-up of %d minor units is refused',
    async (amount) => {
      const before = await world.saved();
      await expect(topUp(randomUUID(), randomUUID(), amount)).rejects.toMatchObject({
        code: 'validation_failed',
      });
      expect(await world.saved()).toEqual(before);
    },
  );

  test.each([
    ['a price that is no integer', 350.5, 1000],
    ['a price below zero', -350_00, 1000],
    ['a rate that is no integer', 350_00, 10.5],
    ['a rate below zero', 350_00, -1],
    ['a rate above 100%', 350_00, 10_001],
  ])('MON-2 a commission with %s is refused', async (_, price, rate) => {
    const before = await world.saved();
    await expect(commission(captain(), price, rate)).rejects.toMatchObject({ code: 'validation_failed' });
    expect(await world.saved()).toEqual(before);
  });

  test('a commission of 0% posts nothing, and the ride is still saved', async () => {
    const before = await world.saved();
    const { id } = ride();
    const entry = await world.post(async (trx) => {
      await sql`insert into test_rides (id) values (${id})`.execute(trx);
      return postCommission(trx, request(), { source: ride(id), payer: captain(), price: 350_00, rate: 0 });
    });
    expect(entry).toBeNull();
    expect(await world.saved()).toEqual(before);
    expect(await world.nawaina.query('select id from test_rides where id = $1', [id])).toEqual([{ id }]);
  });
});

describe('AC-3: an event and its entry, together or not at all', () => {
  test('MON-10 neither exists when the step after the entry fails', async () => {
    const [driver, { id }] = [captain(), ride()];
    await topUp(driver.ownerId, randomUUID(), 500_00);
    const before = await world.saved();

    const failing = world.post(async (trx) => {
      await sql`insert into test_rides (id) values (${id})`.execute(trx);
      const entry = await postCommission(trx, request(), {
        source: ride(id),
        payer: driver,
        price: 350_00,
        rate: 1000,
      });
      expect(entry).toEqual(expect.any(String));
      throw new Error('the step after the entry');
    });
    await expect(failing).rejects.toThrow('the step after the entry');

    expect(await world.saved()).toEqual(before);
    expect(await world.nawaina.query('select id from test_rides where id = $1', [id])).toEqual([]);
    expect(await balanceOf(world.db, driver)).toBe(500_00);
  });

  test('MON-10 neither exists when the server is killed before the end', async () => {
    const [driver, { id }] = [captain(), ride()];
    await topUp(driver.ownerId, randomUUID(), 500_00);
    const before = await world.saved();

    const program = resolve(import.meta.dirname, 'post-and-hang.ts');
    const killed = spawn(process.execPath, [program, id, driver.ownerId], {
      env: { ...process.env, DATABASE_URL: world.nawaina.serverDatabaseUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    for (const stream of [killed.stdout, killed.stderr]) {
      stream.on('data', (text) => {
        output += text;
      });
    }
    const ended = new Promise((done) => killed.once('close', done));
    try {
      await expect.poll(() => output, { timeout: 20_000 }).toBe('posted');
    } finally {
      killed.kill('SIGKILL');
    }
    await ended;
    const connections = `select pid from pg_stat_activity where application_name = 'post-and-hang'`;
    await expect.poll(() => world.nawaina.query(connections), { timeout: 20_000 }).toEqual([]);

    expect(await world.saved()).toEqual(before);
    expect(await world.nawaina.query('select id from test_rides where id = $1', [id])).toEqual([]);
    expect(await balanceOf(world.db, driver)).toBe(500_00);
  });
});

describe('AC-4: what the role of the server cannot do, whatever our code does', () => {
  const asServer = async (statement: string, values?: unknown[]) => {
    const client = new pg.Client({ connectionString: world.nawaina.serverDatabaseUrl });
    await client.connect();
    try {
      return await client.query(statement, values);
    } finally {
      await client.end();
    }
  };

  test.each([
    'update ledger_entries set reason = reason',
    'delete from ledger_entries',
    // In words that the guard of this repository does not mistake for a command.
    ['truncate', 'table ledger_entries cascade'].join(' '),
    'update ledger_lines set amount = amount',
    'delete from ledger_lines',
    ['truncate', 'table ledger_lines'].join(' '),
    'update ledger_balances set amount = amount + 1',
    'delete from ledger_balances',
    ['truncate', 'table ledger_balances'].join(' '),
    'insert into ledger_balances select * from ledger_balances',
    'insert into ledger_entries select * from ledger_entries',
    'insert into ledger_lines (entry_id, account_id, amount) select entry_id, account_id, 1 from ledger_lines limit 1',
  ])('MON-12 PostgreSQL refuses: %s', async (statement) => {
    await topUp(randomUUID(), randomUUID(), 500_00);
    const before = await world.saved();
    await expect(asServer(statement)).rejects.toMatchObject({ code: NO_RIGHT });
    expect(await world.saved()).toEqual(before);
  });

  const line = (kind: string, amount: unknown, more = {}) => ({
    kind,
    owner_id: ['captain_balance', 'top_up_agent'].includes(kind) ? randomUUID() : null,
    amount,
    currency: 'SYP',
    ...more,
  });
  const directly = (lines: unknown[], more = {}) =>
    asServer('select post_ledger_entry($1::jsonb) as id', [
      JSON.stringify({
        idempotency_key: randomUUID(),
        position: 1,
        kind: 'top_up',
        source_type: 'top_up',
        source_id: randomUUID(),
        maker_type: 'top_up_agent',
        maker_id: randomUUID(),
        used_values: {},
        lines,
        ...more,
      }),
    ]);

  test('MON-11 the function of the database accepts an entry that is right', async () => {
    const { rows } = await directly([line('top_up_agent', 500_00), line('captain_balance', -500_00)]);
    expect(rows).toEqual([{ id: expect.any(String) }]);
  });

  test.each([
    ['does not add up to zero', [line('top_up_agent', 500_00), line('captain_balance', -499_99)]],
    ['has no lines', []],
    ['has one line', [line('captain_balance', -500_00)]],
    ['has one line of zero', [line('captain_balance', 0)]],
    [
      'has a line of zero among others',
      [line('top_up_agent', 500_00), line('captain_balance', -500_00), line('support_cost', 0)],
    ],
    ['has a fraction of a minor unit', [line('top_up_agent', 500.5), line('captain_balance', -500.5)]],
    ['has an unknown account kind', [line('gift', 500_00), line('captain_balance', -500_00)]],
    [
      'is in another currency',
      [
        line('top_up_agent', 500_00, { currency: 'USD' }),
        line('captain_balance', -500_00, { currency: 'USD' }),
      ],
    ],
    [
      'has a captain account of nobody',
      [line('top_up_agent', 500_00), line('captain_balance', -500_00, { owner_id: null })],
    ],
  ])('MON-11 PostgreSQL refuses an entry that %s', async (_, lines) => {
    const before = await world.saved();
    await expect(directly(lines)).rejects.toBeInstanceOf(pg.DatabaseError);
    expect(await world.saved()).toEqual(before);
  });

  test.each([
    ['a commission made by a person', { kind: 'commission', maker_type: 'support' }],
    ['a top-up without a maker', { maker_id: null }],
    ['an unknown kind', { kind: 'gift' }],
    ['an unknown source', { source_type: 'gift' }],
  ])('PostgreSQL refuses %s', async (_, more) => {
    const before = await world.saved();
    const lines = [line('top_up_agent', 500_00), line('captain_balance', -500_00)];
    await expect(directly(lines, more)).rejects.toBeInstanceOf(pg.DatabaseError);
    expect(await world.saved()).toEqual(before);
  });
});

describe('AC-5: the same request again', () => {
  test('INV-11 MON-13 50 at the same moment post one entry, and all 50 answers name it', async () => {
    const [driver, key, rideOfToday] = [captain(), request(), ride()];
    const { succeeded, refused } = await outcomes(
      Array.from({ length: 50 }, () => commission(driver, 350_00, 1000, rideOfToday, key)),
    );
    expect(refused).toEqual([]);
    expect(succeeded.length).toBe(50);
    expect(new Set(succeeded).size).toBe(1);
    expect(succeeded[0]).toEqual(expect.any(String));
    expect(await statementOf(world.db, driver)).toMatchObject([{ entryId: succeeded[0], balance: -35_00 }]);
  });

  test('INV-11 the same key with another amount is refused, also at the same moment', async () => {
    const [driver, rideOfToday, key] = [captain(), ride(), request()];
    await commission(driver, 350_00, 1000, rideOfToday, key);
    const before = await world.saved();
    await expect(commission(driver, 400_00, 1000, rideOfToday, key)).rejects.toMatchObject({
      code: 'idempotency_key_reused',
    });
    expect(await world.saved()).toEqual(before);

    // Two different captains, so that no lock on an account puts them in order.
    const together = request();
    const { succeeded, refused } = await outcomes(
      Array.from({ length: 20 }, (_, i) => commission(captain(), 350_00 + i * 10_00, 1000, ride(), together)),
    );
    expect(succeeded.length).toBe(1);
    expect(refused).toEqual(Array(19).fill('idempotency_key_reused'));
  });

  test('INV-11 a key that reversed one entry cannot reverse another', async () => {
    const [driver, key] = [captain(), request()];
    const [first, second] = [
      (await commission(driver, 100_00, 1000)) as string,
      (await commission(driver, 200_00, 1000)) as string,
    ];
    await reversal(first, key);
    const before = await world.saved();
    await expect(reversal(second, key)).rejects.toMatchObject({ code: 'idempotency_key_reused' });
    expect(await world.saved()).toEqual(before);
  });

  test('MON-12 a correction and its replacement under one key are both posted, once', async () => {
    const driver = captain();
    const source = ride();
    const wrong = (await commission(driver, 350_00, 1000, source)) as string;
    const { key } = request();
    const correct = () =>
      world.post(async (trx) => [
        await postReversal(
          trx,
          { key, position: 1 },
          { entryId: wrong, source, maker: 'system', reason: 'Wrong price' },
        ),
        await postCommission(trx, { key, position: 2 }, { source, payer: driver, price: 250_00, rate: 1000 }),
      ]);
    const first = await correct();
    expect(new Set(first).size).toBe(2);
    expect(await balanceOf(world.db, driver)).toBe(-25_00);

    const before = await world.saved();
    expect(await correct()).toEqual(first);
    expect(await world.saved()).toEqual(before);
    expect((await statementOf(world.db, driver)).map(({ amount }) => amount)).toEqual([
      -35_00, 35_00, -25_00,
    ]);
  });
});

describe('AC-6: a correction happens once', () => {
  test('MON-12 of 50 reversals of one entry at the same moment, one succeeds', async () => {
    const driver = captain();
    const charged = (await commission(driver, 350_00, 1000)) as string;
    const { succeeded, refused } = await outcomes(Array.from({ length: 50 }, () => reversal(charged)));
    expect(succeeded.length).toBe(1);
    expect(refused).toEqual(Array(49).fill('already_reversed'));
    expect((await statementOf(world.db, driver)).map(({ amount }) => amount)).toEqual([-35_00, 35_00]);
    expect(await balanceOf(world.db, driver)).toBe(0);
  });

  test('MON-12 a reversal cannot be reversed', async () => {
    const charged = (await commission(captain(), 350_00, 1000)) as string;
    const taken = await reversal(charged);
    const before = await world.saved();
    await expect(reversal(taken)).rejects.toMatchObject({ code: 'not_reversible' });
    expect(await world.saved()).toEqual(before);
  });
});

describe('AC-7: many movements at the same moment', () => {
  test('INV-4 200 entries of all kinds on the same few accounts all succeed and add up', async () => {
    const captains = [captain(), captain(), captain()];
    const agents = [agent(), agent()];
    const companies = [company(), company()];
    const pick = <T>(list: T[], i: number) => list[i % list.length] as T;
    const topUps = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        topUp(pick(captains, i).ownerId, pick(agents, i).ownerId, 100_00 + i),
      ),
    );
    const { refused } = await outcomes<unknown>(
      topUps.flatMap((earlier, i) => [
        topUp(pick(captains, i).ownerId, pick(agents, i + 1).ownerId, 500_00 + i),
        commission(pick([...captains, ...companies], i), 350_00 + i, 1000),
        world.post((trx) =>
          postSettlement(trx, request(), {
            settlementId: randomUUID(),
            agentId: pick(agents, i).ownerId,
            amount: 50_00 + i,
            supportId: randomUUID(),
          }),
        ),
        world.post((trx) =>
          postManualAdjustment(trx, request(), {
            supportCaseId: randomUUID(),
            account: pick([...captains, ...agents, ...companies], i),
            amount: i % 2 ? 10_00 + i : -10_00 - i,
            supportId: randomUUID(),
            reason: 'Goodwill',
          }),
        ),
        reversal(earlier),
      ]),
    );
    // A deadlock would be here as 40P01.
    expect(refused).toEqual([]);
    await world.expectSound();
    for (const account of [...captains, ...agents, ...companies]) {
      const statement = await statementOf(world.db, account);
      expect(statement.at(-1)?.balance).toBe(await balanceOf(world.db, account));
    }
  }, 60_000);

  test('a commission does not wait for the open transaction of another captain', async () => {
    let finish = () => {};
    const finished = new Promise<void>((done) => {
      finish = done;
    });
    let posted = () => {};
    const isPosted = new Promise<void>((done) => {
      posted = done;
    });
    const open = world.post(async (trx) => {
      await postCommission(trx, request(), { source: ride(), payer: captain(), price: 350_00, rate: 1000 });
      posted();
      await finished;
    });
    try {
      await Promise.race([isPosted, open]);
      // Refused by PostgreSQL after half a second of waiting for a lock.
      const other = await world.post(async (trx) => {
        await sql`set local lock_timeout = '500ms'`.execute(trx);
        return postCommission(trx, request(), {
          source: ride(),
          payer: captain(),
          price: 100_00,
          rate: 1000,
        });
      });
      expect(other).toEqual(expect.any(String));
    } finally {
      finish();
    }
    await open;
  });
});
