// What every open page of the panel knows of alarms: which are open, and whether they ring here.
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { numberOf } from '../rides/shapes.ts';

const Moment = z.iso.datetime();
export const SIDES = ['customer', 'captain'] as const;
export const Follower = z.object({ name: z.string(), isMe: z.boolean() }).meta({ id: 'AlarmFollower' });

export const OpenAlarm = z
  .object({
    id: z.uuid(),
    side: z.enum(SIDES).describe('Who pressed.'),
    name: z.string().describe('The first name of whoever pressed.'),
    gender: z.enum(['man', 'woman']).nullable().describe('Of a customer. We do not know it of a captain.'),
    ride: z.string().nullable().describe('N-1048, or null outside a ride.'),
    pressedAt: Moment,
    receivedAt: Moment,
    state: z.enum(['ringing', 'followed']),
    rings: z.boolean().describe('Here and now, for whoever asks.'),
    follower: Follower.nullable(),
  })
  .meta({ id: 'OpenAlarm' });
export const AlarmNews = z
  .object({
    now: Moment,
    alarms: z.array(OpenAlarm).describe('The oldest first.'),
    bellAt: Moment.nullable().describe('«جرّب الجرس»: ring once for each new time.'),
  })
  .meta({ id: 'AlarmNews' });
export type AlarmNews = z.infer<typeof AlarmNews>;

/** A bell that was tried longer ago is old news for a page that opens now. */
const BELL_SECONDS = 20;

export async function alarmNewsFor(db: Kysely<DB>, staffId: string): Promise<AlarmNews> {
  const { rows } = await sql<{ now: Date; bell_at: Date | null; is_on_duty: boolean }>`
    select clock_timestamp() as now,
      (select max(bell_at) from staff_presence where staff_id = ${staffId}
        and bell_at > clock_timestamp() - make_interval(secs => ${BELL_SECONDS})) as bell_at,
      exists (select from who_is_on_duty() as d where d = ${staffId}) as is_on_duty`.execute(db);
  const { now, bell_at: bellAt, is_on_duty: isOnDuty } = rows[0] as (typeof rows)[number];
  const open = await db
    .selectFrom('alarms as a')
    .leftJoin('customers as c', 'c.id', 'a.customer_id')
    .leftJoin('captains as k', 'k.id', 'a.captain_id')
    .leftJoin('rides as r', 'r.id', 'a.ride_id')
    .leftJoin('staff as f', 'f.id', 'a.follower_id')
    .select(['a.id', 'a.side', 'a.pressed_at', 'a.received_at', 'a.state', 'a.everybody_at', 'a.follower_id'])
    .select([
      'c.first_name as customer',
      'k.first_name as captain',
      'c.gender',
      'r.number',
      'f.name as follower',
    ])
    .where('a.state', '<>', 'closed')
    .orderBy('a.received_at')
    .execute();
  return {
    now: now.toISOString(),
    alarms: open.map((row) => ({
      id: row.id,
      side: row.side as 'customer' | 'captain',
      name: (row.side === 'customer' ? row.customer : row.captain) ?? '',
      gender: row.side === 'customer' ? (row.gender as 'man' | 'woman') : null,
      ride: row.number === null ? null : numberOf(row.number),
      pressedAt: row.pressed_at.toISOString(),
      receivedAt: row.received_at.toISOString(),
      state: row.state as 'ringing' | 'followed',
      rings: row.state === 'ringing' && (row.everybody_at !== null || isOnDuty),
      follower:
        row.follower_id && row.follower ? { name: row.follower, isMe: row.follower_id === staffId } : null,
    })),
    bellAt: bellAt?.toISOString() ?? null,
  };
}
