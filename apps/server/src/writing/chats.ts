// What people write (F011). The order, the end and "only once" are decided under the lock of the row of the
// conversation: here by whoever writes, and in the database (0018) by the ride that ends.
import { type Kysely, type Selectable, sql } from 'kysely';
import { z } from 'zod';
import { asProblem } from '../database/refusal.ts';
import type { Conversations, DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { Trx } from '../rides/ride.ts';

const MOST = 500;
/** So many messages in one answer. A phone that wants more asks again from the last one it got. */
export const PAGE = 200;

/** Any words, also links and code, because every screen shows them as plain text. Counted as people count. */
export const MessageText = z
  .string()
  .trim()
  .min(1)
  .max(MOST * 2)
  .refine((text) => [...text].length <= MOST, `At most ${MOST} characters`)
  .refine((text) => /^(?:[^\p{Cc}\p{Cs}]|\n)*$/u.test(text), 'Only what can be read');

export const noChat = () => new ProblemError(404, 'not_found', 'There is no such ride');

export type Writer = { side: 'customer' | 'captain' | 'staff'; id: string };
type Conversation = Selectable<Conversations>;

/** Writes a message once, and gives the same one back to every repeat, also after the end of the conversation. */
export async function writeMessage(
  trx: Trx,
  conversationId: string,
  { side, id }: Writer,
  { key, text }: { key: string; text: string },
) {
  await trx.selectFrom('conversations').select('id').where('id', '=', conversationId).forUpdate().execute();
  const before = await trx
    .selectFrom('messages')
    .selectAll()
    .where('writer_id', '=', id)
    .where('key', '=', key)
    .executeTakeFirst();
  if (before) {
    if (before.conversation_id === conversationId && before.text === text) return before;
    throw new ProblemError(409, 'idempotency_key_reused', 'This key belongs to another message');
  }
  return trx
    .insertInto('messages')
    .values({ conversation_id: conversationId, writer: side, writer_id: id, key, text } as never)
    .returningAll()
    .executeTakeFirstOrThrow()
    .catch((error: unknown) => {
      throw asProblem(error);
    });
}

/** The messages after this one, the oldest first, and whether there are more. */
export async function messagesAfter(db: Kysely<DB>, conversationId: string, after: number) {
  const rows = await db
    .selectFrom('messages as m')
    .leftJoin('staff as s', (join) => join.onRef('s.id', '=', 'm.writer_id').on('m.writer', '=', 'staff'))
    .select(['m.number', 'm.writer', 'm.writer_id', 'm.text', 'm.made_at', 's.name'])
    .where('m.conversation_id', '=', conversationId)
    .where('m.number', '>', after)
    .orderBy('m.number')
    .limit(PAGE + 1)
    .execute();
  return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE };
}

/** Up to where somebody has read. It never goes back. */
export const markRead = (
  db: Kysely<DB>,
  { id }: Pick<Conversation, 'id'>,
  side: 'customer' | 'captain',
  number: number,
) =>
  db
    .updateTable('conversations')
    .set({
      [`${side}_read`]: sql`greatest(${sql.ref(`${side}_read`)}, least(${number}::int, last_number))`,
    })
    .where('id', '=', id)
    .execute();

export const firstOf = (name: string | null) => name?.trim().split(/\s+/)[0] ?? null;
