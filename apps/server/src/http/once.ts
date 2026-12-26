import { type Kysely, sql, type Transaction } from 'kysely';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from './problem.ts';

/**
 * INV-11: does the work of one request of the panel once, in one transaction, and gives every repeat
 * the same answer. A refusal leaves nothing behind, so it is looked at again.
 */
export async function once<Answer extends object>(
  db: Kysely<DB>,
  { key, staffId, asked }: { key: string; staffId: string; asked: object },
  work: (trx: Transaction<DB>) => Promise<Answer>,
): Promise<Answer> {
  try {
    return await db.transaction().execute(async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(trx);
      const same = sql<boolean>`asked = ${JSON.stringify(asked)}::jsonb and staff_id = ${staffId}`;
      const before = await trx
        .selectFrom('admin_requests')
        .select(['answer', same.as('is_same')])
        .where('key', '=', key)
        .executeTakeFirst();
      if (before && !before.is_same) {
        throw new ProblemError(409, 'idempotency_key_reused', 'This key belongs to another request');
      }
      if (before) return before.answer as Answer;
      const answer = await work(trx);
      await trx
        .insertInto('admin_requests')
        .values({ key, staff_id: staffId, asked: JSON.stringify(asked), answer: JSON.stringify(answer) })
        .execute();
      return answer;
    });
  } catch (error) {
    throw asProblem(error);
  }
}
