// S-004, AC-11 and AC-12: the command that recomputes every balance, and the daily check of the server.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { postCommission, postTopUp } from '../../src/ledger/ledger.ts';
import { agent, captain, request, ride, startWorld, type World } from './world.ts';

let world: World;
let driver: ReturnType<typeof captain>;
let shop: ReturnType<typeof agent>;
beforeAll(async () => {
  world = await startWorld();
  // The check of the server's first start is over before a test damages anything.
  await vi.waitFor(async () => expect((await checks()).length).toBe(1), { timeout: 20_000 });
});
beforeEach(async () => {
  [driver, shop] = [captain(), agent()];
  await topUp(driver, shop);
});
afterAll(() => world?.close());

const topUp = (to: typeof driver, at: typeof shop) =>
  world.post((trx) =>
    postTopUp(trx, request(), {
      topUpId: randomUUID(),
      captainId: to.ownerId,
      agentId: at.ownerId,
      amount: 500_00,
    }),
  );
const charge = (payer: typeof driver) =>
  world.post((trx) => postCommission(trx, request(), { source: ride(), payer, price: 350_00, rate: 1000 }));

/** `pnpm ledger:check`, started as pnpm starts it, against the database of this test. */
async function ledgerCheck() {
  const child = spawn(process.execPath, ['scripts/ledger-check.mjs'], {
    cwd: resolve(import.meta.dirname, '../../../..'),
    env: { ...process.env, DATABASE_URL: world.nawaina.serverDatabaseUrl },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (text) => {
      output += text;
    });
  }
  const code = await new Promise<number | null>((done) => child.once('close', done));
  return { code, output };
}

const checks = () =>
  world.nawaina.query<{ differences: unknown[]; entries: number }>(
    'select differences, entries::int from ledger_checks order by number',
  );
const storedBalance = (ownerId: string) =>
  world.nawaina.query<{ amount: string }>(
    `select b.amount::text from ledger_balances b join ledger_accounts a on a.id = b.account_id
     where a.owner_id = $1`,
    [ownerId],
  );
const changeStoredBalance = (ownerId: string, by: number) =>
  world.nawaina.query(
    `update ledger_balances set amount = amount + $2
     where account_id = (select id from ledger_accounts where owner_id = $1)`,
    [ownerId, by],
  );

describe('AC-11: pnpm ledger:check', () => {
  test('MON-14 a correct database ends well, with how much was looked at', async () => {
    await charge(driver);
    const [counted] = await world.nawaina.query<{ accounts: number; entries: number }>(
      `select (select count(*)::int from ledger_accounts where owner_id is not null) as accounts,
              (select count(*)::int from ledger_entries) as entries`,
    );
    const { code, output } = await ledgerCheck();
    console.log(output);
    expect(code, output).toBe(0);
    expect(output).toMatch(new RegExp(`\\b${counted?.accounts} accounts\\b`));
    expect(output).toMatch(new RegExp(`\\b${counted?.entries} entries\\b`));
  });

  test('MON-14 a changed balance is named with both amounts, and stays as it was', async () => {
    // A captain's balance is stored as a credit, below zero: one pound less for the captain.
    await changeStoredBalance(driver.ownerId, 1_00);
    const planted = await storedBalance(driver.ownerId);
    try {
      const { code, output } = await ledgerCheck();
      console.log(output);
      expect(code, output).toBe(1);
      expect(output).toContain(driver.ownerId);
      expect(output).toContain('499.00');
      expect(output).toContain('500.00');
      expect(output).not.toContain(shop.ownerId);
      expect(await storedBalance(driver.ownerId)).toEqual(planted);
    } finally {
      await changeStoredBalance(driver.ownerId, -1_00);
    }
  });

  test('MON-11 an entry that does not add up to zero is named', async () => {
    const entry = await charge(driver);
    // The line of Nawaina's own account, so that every stored balance stays right.
    const change = (by: number) =>
      world.nawaina.query(
        `update ledger_lines set amount = amount + $2 where entry_id = $1
           and account_id = (select id from ledger_accounts where kind = 'commission_earned')`,
        [entry, by],
      );
    await change(1);
    try {
      const { code, output } = await ledgerCheck();
      expect(code, output).toBe(1);
      expect(output).toContain(entry);
      expect(output).not.toContain(driver.ownerId);
    } finally {
      await change(-1);
    }
  });
});

describe('AC-12: the check of the server', () => {
  /** The last check becomes 25 hours old. */
  const letADayPass = () =>
    world.nawaina.query(
      `update ledger_checks set started_at = started_at - interval '25 hours', ended_at = ended_at - interval '25 hours'`,
    );
  const errors = () =>
    world.nawaina
      .serverOutput()
      .split('\n')
      .filter((line) => line.includes('"level":"error"') && line.includes('ledger_difference'));

  afterEach(async () => {
    await world.nawaina.stopServer();
    await world.nawaina.startServer();
  });

  test('MON-14 two servers that start after more than a day make one check, and save it', async () => {
    await world.nawaina.stopServer();
    await letADayPass();
    const before = await checks();
    await Promise.all([world.nawaina.startServer(), world.nawaina.startSecondServer()]);

    await expect.poll(async () => (await checks()).length, { timeout: 20_000 }).toBe(before.length + 1);
    // The other server had its chance as well by now.
    await new Promise((done) => setTimeout(done, 3_000));
    const after = await checks();
    expect(after.length).toBe(before.length + 1);
    const [entries] = await world.nawaina.query<{ count: number }>(
      'select count(*)::int from ledger_entries',
    );
    expect(after.at(-1)).toEqual({ differences: [], entries: entries?.count });
    expect(errors()).toEqual([]);
  });

  test('MON-14 a difference is logged as an error, saved, and not repaired', async () => {
    await world.nawaina.stopServer();
    await letADayPass();
    await changeStoredBalance(driver.ownerId, 1_00);
    const planted = await storedBalance(driver.ownerId);
    try {
      await world.nawaina.startServer();
      await expect.poll(() => errors().length, { timeout: 20_000 }).toBe(1);
      expect(errors()[0]).toContain(driver.ownerId);
      expect((await checks()).at(-1)?.differences).toHaveLength(1);
      expect(await storedBalance(driver.ownerId)).toEqual(planted);
    } finally {
      await changeStoredBalance(driver.ownerId, -1_00);
    }
  });

  test('MON-14 no difference is reported while entries are posted all the time', async () => {
    let going = true;
    let posted = 0;
    const posting = Promise.all(
      Array.from({ length: 10 }, async () => {
        while (going) {
          await topUp(driver, shop);
          await charge(driver);
          posted += 2;
        }
      }),
    );
    try {
      for (let i = 0; i < 5; i++) {
        const before = posted;
        const { code, output } = await ledgerCheck();
        expect(code, output).toBe(0);
        expect(posted).toBeGreaterThan(before);
      }
    } finally {
      going = false;
      await posting;
    }
  }, 60_000);
});
