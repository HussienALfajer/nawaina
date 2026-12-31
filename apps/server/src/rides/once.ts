import { createHash } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { type ProblemDetails, ProblemError, type RefusalCode } from '../http/problem.ts';

/**
 * What a request of a phone did. Small on purpose: the answer to a repeat is the ride as it is now, so no
 * start code and no place is kept a second time.
 */
export type Outcome = {
  rideId?: string;
  quoteId?: string;
  /** S-020: which cash it was about, and whom an agent found, or null for nobody. */
  handoverId?: string;
  captainId?: string | null;
  /** S-023: which alarm. */
  alarmId?: string;
  /** S-026: which complaint or forgotten thing. */
  caseId?: string;
  /** S-025: which call. */
  callId?: string;
  /** A refusal that has cost something, such as a wrong try. All others are looked at again. */
  refused?: { status: number; code: RefusalCode; title: string; details: ProblemDetails };
  /** An order that the customer gave up before it arrived. */
  givenUp?: true;
};
type Asked = { key: string; personId: string; asked: unknown };

const hashOf = (asked: unknown) => createHash('sha256').update(JSON.stringify(asked)).digest();
export const lockKey = (db: Kysely<DB>, key: string) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(db);

/** What this request did when it arrived before. */
async function before(db: Kysely<DB>, { key, personId, asked }: Asked): Promise<Outcome | undefined> {
  const found = await db
    .selectFrom('phone_requests')
    .select(['person_id', 'asked_hash', 'outcome'])
    .where('key', '=', key)
    .executeTakeFirst();
  if (!found) return undefined;
  const outcome = found.outcome as Outcome;
  if (found.person_id === personId && outcome.givenUp) {
    throw new ProblemError(409, 'transition_refused', 'This order was given up');
  }
  if (found.person_id !== personId || !found.asked_hash?.equals(hashOf(asked))) {
    throw new ProblemError(409, 'idempotency_key_reused', 'This key belongs to another request');
  }
  return outcome;
}

export const save = (db: Kysely<DB>, { key, personId, asked }: Asked, outcome: Outcome) =>
  db
    .insertInto('phone_requests')
    .values({
      ...{ key, person_id: personId, outcome: JSON.stringify(outcome) },
      asked_hash: outcome.givenUp ? null : hashOf(asked),
    })
    .execute();

/**
 * INV-11: does the work of one request of a phone once, in one transaction. `prepare` runs before it,
 * for the questions to the routing server, which nobody asks while something is locked. What it found out
 * is looked at again under the lock.
 */
export async function onceForPhone<Prepared = undefined>(
  db: Kysely<DB>,
  request: Asked,
  work: (trx: Transaction<DB>, prepared: Prepared) => Promise<Outcome>,
  prepare?: () => Promise<Prepared>,
): Promise<Outcome> {
  let outcome = await before(db, request);
  if (!outcome) {
    const prepared = (await prepare?.()) as Prepared;
    try {
      outcome = await db.transaction().execute(async (trx) => {
        await lockKey(trx, request.key);
        const there = await before(trx, request);
        if (there) return there;
        const done = await work(trx, prepared);
        await save(trx, request, done);
        return done;
      });
    } catch (error) {
      throw asProblem(error);
    }
  }
  if (outcome.refused) {
    const { status, code, title, details } = outcome.refused;
    throw new ProblemError(status, code, title, details);
  }
  return outcome;
}
