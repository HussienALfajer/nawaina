import { type Kysely, sql, type Transaction } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { Secrets } from '../staff/secrets.ts';
import { type DocumentKind, PICTURE_BYTES, PORTRAIT_BYTES, picturesOf } from './papers.ts';
import { cleanPicture } from './picture.ts';

const now = sql<Date>`clock_timestamp()`;

/** Looked at before anything is locked: whatever is no picture never waits. */
export function cleanPart(kind: DocumentKind, part: number, picture: Buffer): Buffer {
  if (part > picturesOf(kind)) throw new ProblemError(400, 'validation_failed', `part: ${kind} has fewer`);
  return cleanPicture(picture, kind === 'portrait' ? PORTRAIT_BYTES : PICTURE_BYTES);
}

/** Whether a car like this needs this paper (CAP-1, CAP-4, CAP-7). */
export async function isNeeded(
  trx: Kysely<DB>,
  kind: string,
  car: { vehicle_type: string | null; is_own_car: boolean | null },
): Promise<boolean> {
  if (!car.vehicle_type) return false;
  const { rows } = await sql<{ needed: boolean }>`
    select ${kind} = any (papers_needed(${car.vehicle_type}, ${car.is_own_car})) as needed`.execute(trx);
  return rows[0]?.needed === true;
}

/** Whether a picture of the criminal record may be kept: a consent, and nobody has taken it back since (LAW-7). */
export const hasRecordConsent = (application: string) =>
  sql<boolean>`has_record_consent(${application}::uuid)`;

export async function mayKeepRecord(trx: Kysely<DB>, application: string): Promise<boolean> {
  const { rows } = await sql<{ has: boolean }>`select ${hasRecordConsent(application)} as has`.execute(trx);
  return rows[0]?.has === true;
}

/** Whose paper it is: of an application, of a captain who works, or of another car of theirs. */
export type Holder = { application_id: string } | { captain_id: string } | { car_change_id: string };

/** The one that is on its way. Of a captain that is never the one which counts already. */
export const paperIn = (trx: Kysely<DB>, holder: Holder, kind: DocumentKind) =>
  trx
    .selectFrom('documents')
    .select(['id', 'state', 'version'])
    .where((where) => where.and(holder))
    .where('kind', '=', kind)
    .$if('captain_id' in holder, (query) => query.where('state', '!=', 'accepted'))
    .executeTakeFirst();

/**
 * Puts one side of a paper into its place, encrypted and bound to its row. With `begins` the sides that were
 * there go first. Whoever calls holds the holder. Returns the paper, and whether every side is there.
 */
export async function storePart(
  trx: Transaction<DB>,
  secrets: Secrets,
  holder: Holder,
  { kind, part, clean, by }: { kind: DocumentKind; part: number; clean: Buffer; by: string | null },
  document: Awaited<ReturnType<typeof paperIn>>,
  begins: boolean,
): Promise<{ id: string; isWhole: boolean }> {
  const fresh = {
    ...{ state: 'arriving', reason: null, printed_date: null, is_returned: false },
    ...{ photographed_by: by, decided_by: null, decided_at: null },
  };
  const { id } = document
    ? await trx
        .updateTable('documents')
        .set({ ...(begins && fresh), version: document.version + 1, changed_at: now })
        .where('id', '=', document.id)
        .returning('id')
        .executeTakeFirstOrThrow()
    : await trx
        .insertInto('documents')
        .values({ ...fresh, ...holder, kind })
        .returning('id')
        .executeTakeFirstOrThrow();
  if (begins) await trx.deleteFrom('document_pictures').where('document_id', '=', id).execute();
  const picture = secrets.encrypt(clean, `${id} ${part}`, 'document');
  await trx
    .insertInto('document_pictures')
    .values({ document_id: id, part, picture })
    .onConflict((conflict) => conflict.columns(['document_id', 'part']).doUpdateSet({ picture }))
    .execute();
  const { count } = await trx
    .selectFrom('document_pictures')
    .select(({ fn }) => fn.countAll<string>().as('count'))
    .where('document_id', '=', id)
    .executeTakeFirstOrThrow();
  return { id, isWhole: Number(count) === picturesOf(kind) };
}

/** What a decision about a paper says of its date (CAP-1). */
export async function needsDate(trx: Kysely<DB>, kind: string, date: string): Promise<void> {
  const { rows } = await sql<{
    good: boolean;
  }>`select is_paper_valid(${kind}, ${date}::date) as good`.execute(trx);
  if (!rows[0]?.good) throw dateNotValid('This date is not good any more, or not yet');
}
export const dateNotValid = (title: string) => new ProblemError(409, 'date_not_valid', title);
