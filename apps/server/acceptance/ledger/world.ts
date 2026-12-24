// What the acceptance tests of S-004 share: a Nawaina of their own and invented people.
import { randomUUID } from 'node:crypto';
import { startTestEnvironment } from '@nawaina/test-environment';
import { Kysely, PostgresDialect, type Transaction } from 'kysely';
import pg from 'pg';
import { expect } from 'vitest';
import type { DB } from '../../src/database/schema.generated.ts';
import type { Account, OwnedAccount } from '../../src/ledger/ledger.ts';

/** Every amount is in minor units: 500_00 is 500 SYP (MON-2). */
export const captain = (ownerId: string = randomUUID()) =>
  ({ kind: 'captain_balance', ownerId }) satisfies OwnedAccount;
export const agent = (ownerId: string = randomUUID()) =>
  ({ kind: 'top_up_agent', ownerId }) satisfies OwnedAccount;
export const company = (ownerId: string = randomUUID()) =>
  ({ kind: 'company_receivable', ownerId }) satisfies OwnedAccount;
export const COMMISSION_EARNED = { kind: 'commission_earned' } satisfies Account;
export const CASH_RECEIVED = { kind: 'cash_received' } satisfies Account;
export const SUPPORT_COST = { kind: 'support_cost' } satisfies Account;

export const request = (position?: number) => ({ key: randomUUID(), position });
export const ride = (id: string = randomUUID()) => ({ type: 'ride', id }) as const;
export const supportCase = (id: string = randomUUID()) => ({ type: 'support_case', id }) as const;

export async function startWorld() {
  const nawaina = await startTestEnvironment();
  // With the rights of the server, and enough connections for requests that are really simultaneous.
  const pool = new pg.Pool({ connectionString: nawaina.serverDatabaseUrl, max: 50 });
  pool.on('error', () => {});
  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  const post = <T>(work: (trx: Transaction<DB>) => Promise<T>) => db.transaction().execute(work);

  return {
    nawaina,
    db,
    /** One transaction, as a feature opens it. */
    post,
    /** How much is saved: a refused or repeated request must leave it as it was. */
    async saved() {
      const [row] = await nawaina.query(`select
        (select count(*) from ledger_entries)::int as entries,
        (select count(*) from ledger_lines)::int as lines,
        (select coalesce(sum(amount), 0) from ledger_balances)::text as balances`);
      return row;
    },
    /** Every entry adds up to zero, and every stored balance equals its lines, counted past our code. */
    async expectSound() {
      const wrong = await nawaina.query(`
        select 'entry' as what, entry_id::text as id from ledger_lines group by entry_id
          having sum(amount) <> 0 or count(*) < 2
        union all
        select 'balance', b.account_id::text from ledger_balances b
          left join ledger_lines l on l.account_id = b.account_id
          group by b.account_id, b.amount having b.amount <> coalesce(sum(l.amount), 0)`);
      expect(wrong).toEqual([]);
    },
    async close() {
      await db.destroy();
      await nawaina.close();
    },
  };
}
export type World = Awaited<ReturnType<typeof startWorld>>;

/** PostgreSQL's code for a right that is missing: insufficient_privilege. */
export const NO_RIGHT = '42501';

/** How each of many simultaneous requests ended: what it returned, or the code of its refusal. */
export async function outcomes<T>(requests: Promise<T>[]) {
  const settled = await Promise.allSettled(requests);
  return {
    succeeded: settled.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : [])),
    refused: settled.flatMap((one) => (one.status === 'rejected' ? [one.reason?.code ?? one.reason] : [])),
  };
}
