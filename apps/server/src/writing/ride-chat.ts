import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { once } from '../http/once.ts';
import { writeLog } from '../staff/audit-log.ts';
import type { Person } from '../staff/sessions.ts';
import { messagesAfter } from './chats.ts';

export const RideChatForTeam = z
  .object({
    messages: z.array(
      z
        .object({
          number: z.int(),
          by: z.enum(['customer', 'captain']),
          text: z.string(),
          sentAt: z.iso.datetime(),
        })
        .meta({ id: 'AlarmMessage' }),
    ),
  })
  .meta({ id: 'AlarmChat' });
export type RideChatForTeam = z.infer<typeof RideChatForTeam>;

/** What the two of a ride wrote to each other, for the team. Every look writes a line into the log, and says why. */
export async function readRideChat(
  db: Kysely<DB>,
  { key, person }: { key: string; person: Person },
  {
    rideId,
    captainId,
    why,
  }: {
    rideId: string;
    captainId: string;
    why: { alarm: string } | { complaint: string } | { penalty: string };
  },
): Promise<RideChatForTeam> {
  // With this captain. The ride may have had another one later.
  const conversation = await db
    .selectFrom('conversations')
    .select(['id', 'last_number'])
    .where('ride_id', '=', rideId)
    .where('captain_id', '=', captainId)
    .executeTakeFirst();
  const asked =
    'alarm' in why
      ? { alarmChat: why.alarm }
      : 'penalty' in why
        ? { penaltyChat: why.penalty }
        : { complaintChat: why.complaint };
  // A repeat of this request shows no more than the look that stands in the log.
  const { upTo } = await once(db, { key, staffId: person.id, asked }, async (trx) => {
    const by = { staffId: person.id, channel: 'panel' } as const;
    await writeLog(trx, { action: 'ride_chat_read', subject: rideId, new: why, ...by });
    return { upTo: conversation?.last_number ?? 0 };
  });
  const messages: RideChatForTeam['messages'] = [];
  for (let hasMore = conversation !== undefined, after = 0; conversation && hasMore && after < upTo; ) {
    const next = await messagesAfter(db, conversation.id, after);
    for (const { number, writer, text, made_at } of next.rows) {
      if (number > upTo) break;
      messages.push({ number, by: writer as 'customer' | 'captain', text, sentAt: made_at.toISOString() });
      after = number;
    }
    hasMore = next.hasMore;
  }
  return { messages };
}
