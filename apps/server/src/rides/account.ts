// What the app of a captain says beside the rides: papers that end, a suspension, and why the work ended.
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { PaperKind } from '../captains/papers.ts';
import type { DB } from '../database/schema.generated.ts';
import { DRIVEN } from './ride.ts';

const Moment = z.iso.datetime();
/** How a newer paper stands. Nothing, once it is accepted: then it is the paper. */
export const NewerState = z.enum(['arriving', 'sent', 'sentBack']);

const Appeal = z
  .object({
    words: z.string(),
    hasPicture: z.boolean(),
    at: Moment,
    answerBy: Moment.describe('Until then somebody of the team answers, and afterwards only the owner.'),
    isWithOwner: z.boolean(),
    answer: z.string().nullable().describe('Null as long as it waits.'),
    answeredAt: Moment.nullable(),
  })
  .meta({ id: 'CaptainAppeal' });
export const Account = {
  suspension: z
    .object({
      reason: z.string().describe('As somebody wrote it. No name of a colleague comes with it.'),
      at: Moment,
      paper: PaperKind.nullable().describe('The paper that ended, when it was for one.'),
      appeal: Appeal.nullable().describe('The last one.'),
    })
    .meta({ id: 'CaptainSuspension' })
    .nullable()
    .describe('Null during a ride: the captain reads it afterwards.'),
  warnings: z
    .array(
      z
        .object({
          kind: PaperKind,
          daysLeft: z.int().describe('In Syrian days. Below zero it has ended.'),
          newer: NewerState.nullable(),
          reason: z.string().nullable().describe('Why the newer one was sent back.'),
        })
        .meta({ id: 'PaperWarning' }),
    )
    .describe('Papers that end soon or have ended, and those of which another picture is needed.'),
  news: z
    .enum(['back', 'car_busy'])
    .nullable()
    .describe(
      'Until the work begins: the suspension is lifted, or the new car is at work with somebody else.',
    ),
  account: z.int().describe('Rises with everything about papers, car and suspension. Ask for `about` again.'),
};
type Account = { [Key in keyof typeof Account]: z.infer<(typeof Account)[Key]> };

export const daysLeft = (date: unknown) =>
  sql<number>`(${date} - (clock_timestamp() at time zone 'Asia/Damascus')::date)`;

/** Everything in one statement, so that it belongs to one moment. */
export async function accountOf(db: Kysely<DB>, captainId: string): Promise<Account> {
  const { rows } = await sql<{
    version: number;
    news: Account['news'];
    suspension:
      | (Omit<NonNullable<Account['suspension']>, 'appeal'> & { appeal: z.infer<typeof Appeal> | null })
      | null;
    warnings: Account['warnings'];
  }>`
    select k.version, w.news,
      (select json_build_object('reason', s.reason, 'at', s.suspended_at, 'paper', s.paper, 'appeal', (
          select json_build_object('words', a.words, 'hasPicture', a.picture is not null, 'at', a.created_at,
            'answerBy', answer_by(a.created_at), 'answer', a.answer, 'answeredAt', a.answered_at,
            'isWithOwner', a.answered_at is null and is_with_owner(s.id))
          from appeals a where a.suspension_id = s.id order by a.created_at desc limit 1))
        from suspensions s where s.captain_id = k.id and s.ended_at is null and not exists (
          select from rides r where r.captain_id = k.id and r.state in (${sql.join([...DRIVEN])}))
      ) as suspension,
      (select coalesce(json_agg(json_build_object('kind', d.kind, 'daysLeft', ${daysLeft(sql.ref('d.printed_date'))},
          'newer', n.state, 'reason', n.reason) order by d.printed_date, d.kind), '[]')
        from documents d left join documents n on n.captain_id = k.id and n.kind = d.kind and n.state <> 'accepted'
        where d.captain_id = k.id and d.state = 'accepted' and d.printed_date is not null
          and d.kind <> 'criminalRecord'
          and (${daysLeft(sql.ref('d.printed_date'))} <= (setting_at('documentWarningDays') ->> 0)::integer
            or n.state = 'sentBack')
      ) as warnings
    from captains k left join captain_work w on w.captain_id = k.id where k.id = ${captainId}`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('This captain is gone');
  const { suspension, version: account, ...rest } = row;
  // PostgreSQL writes a time in JSON with its own zone.
  const moment = (at: string) => new Date(at).toISOString();
  const appeal = suspension?.appeal;
  return {
    ...{ ...rest, account },
    suspension: suspension && {
      ...{ ...suspension, at: moment(suspension.at) },
      appeal: appeal
        ? {
            ...{ ...appeal, at: moment(appeal.at), answerBy: moment(appeal.answerBy) },
            answeredAt: appeal.answeredAt && moment(appeal.answeredAt),
          }
        : null,
    },
  };
}
