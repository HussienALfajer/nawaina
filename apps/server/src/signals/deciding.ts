// What the team makes of a signal. Kept apart, because the suspension of a captain decides one too.
import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { Person } from '../staff/sessions.ts';

export type Decision = 'warned' | 'suspended' | 'nothing';

/** Of two decisions at the same moment one counts. `about`: whom it suspends, who has to be part of the signal. */
export async function decideSignal(
  db: Kysely<DB>,
  id: string,
  state: Decision,
  reason: string,
  { id: decided_by }: Person,
  about?: string,
): Promise<{ person: string }> {
  const signal = await db
    .selectFrom('signals')
    .select(['person_id', 'state'])
    .select(
      sql<boolean>`${about ?? null}::uuid is null or person_id = ${about ?? null}::uuid
        or pattern = 'phone' and evidence @> jsonb_build_array(jsonb_build_object('personId', ${about ?? null}::uuid))`.as(
        'is_theirs',
      ),
    )
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();
  if (!signal?.is_theirs) throw new ProblemError(404, 'not_found', 'There is no such signal');
  if (signal.state !== 'new' && signal.state !== 'asked') {
    throw new ProblemError(409, 'signal_closed', 'Somebody has decided this signal already');
  }
  await db.updateTable('signals').set({ state, reason, decided_by }).where('id', '=', id).execute();
  return { person: signal.person_id as string };
}
