import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import type { Secrets } from '../staff/secrets.ts';
import type { PhoneApp } from './channel.ts';

/** What is kept of the number of somebody who was suspended and left (D-079). */
export const markOf = (secrets: Secrets, number: string): Buffer => secrets.keyed('suspendedNumber', number);

/** Whether somebody with this number left while they were suspended, and may not begin anew yet (D-079). */
export async function suspendedBefore(
  db: Kysely<DB>,
  secrets: Secrets,
  number: string,
): Promise<{ app: PhoneApp; reason: string; until: Date; chain: string }[]> {
  const rows = await db
    .selectFrom('suspended_numbers')
    .select(['app', 'reason', 'until', 'chain'])
    .where('fingerprint', '=', markOf(secrets, number))
    .where('until', '>', sql<Date>`clock_timestamp()`)
    .orderBy('app')
    .execute();
  return rows.map((row) => ({ ...row, app: row.app as PhoneApp }));
}

/** The suspension comes back with its number, whether somebody signs up with it or changes to it. */
export async function suspendAsBefore(
  db: Kysely<DB>,
  secrets: Secrets,
  customer_id: string,
  number: string,
): Promise<void> {
  const before = (await suspendedBefore(db, secrets, number)).find(({ app }) => app === 'customer');
  if (!before) return;
  // Whoever suspends at this moment waits for the same lock.
  await sql`select lock_customer(${customer_id})`.execute(db);
  const { rows } = await sql<{
    is_suspended: boolean;
  }>`select is_customer_suspended(${customer_id}) as is_suspended`.execute(db);
  if (rows[0]?.is_suspended) return;
  await db
    .insertInto('customer_suspensions')
    .values({ customer_id, reason: before.reason, until: before.until, chain: before.chain })
    .execute();
}
