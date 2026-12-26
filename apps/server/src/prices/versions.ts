// What tariffs and borders have in common: they start at a chosen moment and are never changed.
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { CITY } from './price.ts';

export const Start = z
  .enum(['now', 'midnight', 'sunday'])
  .describe('sunday is the next one at 06:00 in Syria');
export type Start = z.infer<typeof Start>;

export const MadeBy = z.object({ id: z.uuid(), name: z.string() });

/** One approval after the other, so that each sees what the one before it saved. */
export const lockCity = (trx: Transaction<DB>) =>
  sql`select pg_advisory_xact_lock(hashtext(${`city ${CITY}`}))`.execute(trx);

const LOCAL = sql`statement_timestamp() at time zone 'Asia/Damascus'`;
const MOMENTS = {
  now: sql<Date>`statement_timestamp()`,
  midnight: sql<Date>`(date_trunc('day', ${LOCAL}) + interval '1 day') at time zone 'Asia/Damascus'`,
  // Sunday is day 0. On a Sunday after six it is the next one.
  sunday: sql<Date>`(
    select min(day) at time zone 'Asia/Damascus'
    from generate_series(date_trunc('day', ${LOCAL}) + interval '6 hours', ${LOCAL} + interval '8 days', '1 day') day
    where extract(dow from day) = 0 and day > ${LOCAL}
  )`,
} satisfies Record<Start, unknown>;

/** By the clock of the database: when it is now, when `start` is, and which day it is in Syria. */
export async function clockOf(db: Kysely<DB>, start: Start) {
  const { rows } = await sql<{ now: Date; starts_at: Date; today: string }>`
    select statement_timestamp() as now, ${MOMENTS[start]} as starts_at, (${LOCAL})::date::text as today
  `.execute(db);
  const [row] = rows;
  if (!row) throw new Error('The database has no clock');
  return { now: row.now, startsAt: row.starts_at, today: row.today };
}

/** INV-8: a price that rises is announced before it counts. */
export const risesNow = () =>
  new ProblemError(400, 'validation_failed', 'A price that rises cannot start now', { reason: 'rises_now' });

/** For the page, which shows the moment behind each word. */
export const Starts = z
  .object({ midnight: z.iso.datetime(), sunday: z.iso.datetime() })
  .describe('When each start would be, if somebody approved now');
export async function startsOf(db: Kysely<DB>): Promise<z.infer<typeof Starts>> {
  const [midnight, sunday] = [await clockOf(db, 'midnight'), await clockOf(db, 'sunday')];
  return { midnight: midnight.startsAt.toISOString(), sunday: sunday.startsAt.toISOString() };
}

/** The next one first. */
export const byStart = (one: { startsAt: string }, other: { startsAt: string }): number =>
  one.startsAt.localeCompare(other.startsAt);
