// What phones see of waiting, cancelling and penalties (S-028). The database works all of it out (0022), so that both
// phones, the receipt and the panel say the same.
import { type Kysely, type RawBuilder, sql } from 'kysely';
import { z } from 'zod';
import { at, type Side } from '../complaints/cases.ts';
import type { DB } from '../database/schema.generated.ts';

const Moment = z.iso.datetime();
const Money = z.int().describe('In minor units.');

export const Cash = z
  .object({
    price: Money.describe('Of the ride, without the waiting.'),
    waiting: Money.describe('While the captain waits: what it is at this moment.'),
    discount: Money.describe('What a discount takes off the price. Never off the rest.'),
    penalties: Money.describe('What the customer owes captains who were let down before.'),
    due: Money.describe('All of it together: what is paid in cash.'),
  })
  .meta({ id: 'RideCash' });
export type Cash = z.infer<typeof Cash>;
export const PenaltyCount = z.int().describe('How many penalties the cash holds.');

/** «متى يزيد السعر؟» */
export const RideTerms = z
  .object({
    freeMinutes: z.int().describe('So long a captain waits for nothing, and then may leave.'),
    minutePrice: Money.describe('Of each full minute after them. The sum is rounded down to whole tens.'),
    mostMinutes: z.int().describe('No more minutes than these are paid.'),
    mostWaiting: Money.describe('The highest that the waiting can become.'),
    freeCancelMinutes: z.int().describe('Cancelling is free for so long after the acceptance.'),
    lateMinutes: z.int().describe('And when the captain is later than promised by more than this.'),
    penalty: Money.describe('What a late cancellation costs, and not coming.'),
    stopRestPercent: z
      .int()
      .nullish()
      .describe(
        'Only between Azaz and Aleppo (D-098): who gets out on the road pays the driven part and so much of the rest. In the other city it is the whole price, and before the car has left the first one at least `penalty`.',
      ),
  })
  .meta({ id: 'RideTerms', description: 'Fixed with the price of the order, for the whole ride (MON-5).' });

export const Cancelling = z
  .object({
    costs: Money.describe('At this moment. The phone sends what it showed.'),
    why: z
      .enum(['just_accepted', 'late', 'not_nearer'])
      .nullable()
      .describe('Why it is free. Null when it costs something. Show an unknown one as free.'),
    penalty: Money.describe('What it costs when none of these is true.'),
    freeUntil: Moment,
    lateFrom: Moment.nullable().describe(
      'From then on it is free, when the car has not come. Null once it came.',
    ),
  })
  .meta({ id: 'RideCancelling' });

export const Waiting = z
  .object({
    since: Moment.nullable().describe(
      'When we heard that the car stood there. Null when we could not be sure: then this wait costs nothing.',
    ),
    freeUntil: Moment.nullable(),
    amount: Money.describe('At this moment, and for good after the start.'),
    most: Money,
  })
  .meta({ id: 'RideWaiting' });

export const Penalty = z
  .object({
    id: z.uuid(),
    why: z.enum(['cancelled', 'no_show']),
    amount: Money,
    state: z.enum(['open', 'objected', 'paid', 'waived', 'lapsed']),
    isCollecting: z
      .boolean()
      .describe(
        'A ride that is on collects it. Until its end nobody can object. A captain always reads false.',
      ),
    isNews: z.boolean().describe('It was decided or has ended, and was not read here since.'),
    reason: z.string().nullable().describe('Why it was waived, as the team wrote it.'),
    madeAt: Moment,
    name: z.string().describe('The first name of the other side.'),
    ride: z.object({ id: z.uuid(), number: z.string() }).meta({ id: 'PenaltyRide' }),
    objection: z
      .object({
        number: z.string().describe('For people, such as T-31.'),
        madeAt: Moment,
        answerBy: Moment,
        isLate: z.boolean().describe('That has passed, and nobody has answered.'),
        words: z.string().nullable().describe('For whoever wrote them alone.'),
        decision: z.enum(['kept', 'waived']).nullable(),
        reason: z.string().nullable().describe('Both sides read it as the team wrote it.'),
        closedAt: Moment.nullable(),
        asked: z
          .object({
            until: Moment,
            isAnswered: z.boolean(),
            isOver: z.boolean().describe('No answer came in time. It is decided without one.'),
            answer: z.string().nullable().describe('For the captain alone.'),
          })
          .meta({ id: 'AskedCaptain' })
          .nullable(),
      })
      .meta({ id: 'PenaltyObjection' })
      .nullable(),
  })
  .meta({ id: 'RidePenalty' });
export type Penalty = z.infer<typeof Penalty>;

export const Ending = z
  .object({
    why: z
      .enum(['just_accepted', 'late', 'not_nearer', 'unheard', 'place'])
      .nullable()
      .describe('Why nobody owes anything. Null with a penalty. Say nothing about an unknown one.'),
    byTeam: z.boolean().describe('Our team cancelled for the customer.'),
    calls: z.int().describe('How often this captain called the customer in the app.'),
    penalty: Penalty.nullable(),
  })
  .meta({ id: 'RideEnding' });

export const Owed = z
  .object({
    owed: Money.describe('What the next order collects, in cash.'),
    mustTalk: z
      .boolean()
      .describe('«تكلّم معنا أولًا»: too many were not paid, and an order is refused with `penalties_open`.'),
    penalties: z.array(Penalty).describe('The oldest first, with those that were waived and not read.'),
  })
  .meta({ id: 'OwedPenalties' });
export type Owed = z.infer<typeof Owed>;

type Json<Shape extends z.ZodType> = z.infer<Shape> | null;
/** Of the penalty in `x`, its ride in `y` and its objection in `o`. */
const isNews = (side: Side) => sql`coalesce(greatest(x.closed_at, o.closed_at)
  > coalesce(${sql.ref(`x.${side}_read_at`)}, '-infinity'), false)`;
const penaltyAs = (side: Side) => sql<Penalty>`json_build_object('id', x.id, 'why', x.why, 'amount', x.amount,
  'state', x.state, 'isCollecting', ${side === 'customer' ? sql`x.state = 'open' and x.collected_by is not null` : sql`false`}, 'isNews', ${isNews(side)},
  'reason', x.reason, 'madeAt', ${at(sql`x.made_at`)}, 'name', (
    ${side === 'customer' ? sql`select first_name from captains where id = x.captain_id` : sql`select first_name from customers where id = x.customer_id`}),
  'ride', json_build_object('id', y.id, 'number', 'N-' || y.number),
  'objection', case when o.penalty_id is not null then json_build_object('number', 'T-' || o.number,
    'madeAt', ${at(sql`o.made_at`)}, 'answerBy', ${at(sql`o.due_at`)},
    'isLate', o.closed_at is null and x.state = 'objected' and o.due_at <= clock_timestamp(),
    'words', ${side === 'customer' ? sql`o.words` : sql`null`},
    'decision', case o.decision when 'keep' then 'kept' when 'waive' then 'waived' end, 'reason', o.reason,
    'closedAt', ${at(sql`o.closed_at`)},
    'asked', case when o.asked_at is not null then json_build_object('until', ${at(sql`o.answer_until`)},
      'isAnswered', o.answer is not null, 'isOver', o.answer is null and o.answer_until <= clock_timestamp(),
      'answer', ${side === 'captain' ? sql`o.answer` : sql`null`}) end) end)`;
const PENALTIES = sql`ride_penalties x join rides y on y.id = x.ride_id
  left join penalty_objections o on o.penalty_id = x.id`;

/** Each of these is about the ride in `r`. */
export const cashOf = sql<Cash>`cash_now(r.id)`;
export const penaltyCountOf = sql<number>`(
  select count(*)::int from ride_penalties where collected_by = r.id)`;
export const ownPenaltiesOf = (captain: RawBuilder<unknown>) => sql<string>`(
  select coalesce(sum(amount), 0)::text from ride_penalties where collected_by = r.id and captain_id = ${captain})`;
export const termsOf = sql<Json<typeof RideTerms>>`terms_of(r.quote_id)`;
export const promisedOf = sql<Date | null>`(select promised_at from promise_of(r.id))`;
export const cancellingOf = sql<Json<typeof Cancelling>>`(
  select json_build_object('costs', c.costs, 'why', c.why, 'penalty', c.penalty,
    'freeUntil', ${at(sql`c.free_until`)}, 'lateFrom', ${at(sql`c.late_from`)})
  from cancelling_of(r.id, clock_timestamp()) c where c.penalty is not null)`;
export const waitingOf = sql<Json<typeof Waiting>>`(
  select json_build_object('since', ${at(sql`w.since`)}, 'freeUntil', ${at(sql`w.free_until`)},
    'amount', w.amount, 'most', w.most)
  from waiting_now(r.id) w where w.most is not null)`;
/** Only of a ride that a captain had accepted, and of one that the team cancelled. */
export const endingOf = (side: Side) => sql<Json<typeof Ending>>`(
  select json_build_object('why', e.details ->> 'why', 'byTeam', coalesce((e.details ->> 'byTeam')::boolean, false),
    'calls', (select count(*) from calls k
      where k.ride_id = r.id and k.captain_id = r.captain_id and k.caller = 'captain'),
    'penalty', (select ${penaltyAs(side)} from ${PENALTIES} where x.ride_id = r.id))
  from ride_events e
  where e.ride_id = r.id and e.to_state = r.state and r.state in ('cancelled', 'no_show') and e.details ? 'costs')`;

const ofPerson = (side: Side, personId: string) => sql`${sql.ref(`x.${side}_id`)} = ${personId}`;

/**
 * What still waits, and what was decided or has ended and was not read. One that the captain collected with their own
 * hand is no news, and neither is one that the customer has just paid.
 */
export async function penaltiesFor(db: Kysely<DB>, side: Side, personId: string): Promise<Penalty[]> {
  const isShown =
    side === 'customer'
      ? sql`x.state = 'waived'`
      : sql`(x.state = 'waived' or x.state = 'paid'
          and (select captain_id from rides where id = x.collected_by) <> x.captain_id)`;
  const { rows } = await sql<{ penalty: Penalty }>`
    select ${penaltyAs(side)} as penalty from ${PENALTIES}
    where ${ofPerson(side, personId)}
      and (x.state in ('open', 'objected') or ${isShown} and ${isNews(side)})
    order by x.made_at, x.id`.execute(db);
  return rows.map(({ penalty }) => penalty);
}
export async function penaltyFor(
  db: Kysely<DB>,
  id: string,
  side: Side,
  personId: string,
): Promise<Penalty | undefined> {
  const { rows } = await sql<{ penalty: Penalty }>`
    select ${penaltyAs(side)} as penalty from ${PENALTIES}
    where x.id = ${id} and ${ofPerson(side, personId)}`.execute(db);
  return rows[0]?.penalty;
}
/** Marks what this person has read. One that changes later is news again. */
export const markRead = (db: Kysely<DB>, id: string, side: Side) =>
  sql`update ride_penalties set ${sql.ref(`${side}_read_at`)} = clock_timestamp() where id = ${id}`.execute(
    db,
  );

export async function owedBy(db: Kysely<DB>, customerId: string): Promise<Owed> {
  const { rows } = await sql<{ owed: string; must_talk: boolean }>`
    select owed_penalties_of(${customerId})::text as owed, must_talk(${customerId}) as must_talk`.execute(db);
  return {
    ...{ owed: Number(rows[0]?.owed ?? 0), mustTalk: rows[0]?.must_talk ?? false },
    penalties: await penaltiesFor(db, 'customer', customerId),
  };
}
