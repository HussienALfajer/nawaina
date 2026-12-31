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
): Promise<{ app: PhoneApp; reason: string; until: Date }[]> {
  const rows = await db
    .selectFrom('suspended_numbers')
    .select(['app', 'reason', 'until'])
    .where('fingerprint', '=', markOf(secrets, number))
    .where('until', '>', sql<Date>`clock_timestamp()`)
    .orderBy('app')
    .execute();
  return rows.map((row) => ({ ...row, app: row.app as PhoneApp }));
}
