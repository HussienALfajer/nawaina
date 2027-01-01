// What phones see of complaints, forgotten things, warnings and discounts (S-026). Neither side ever reads who the other
// one is in a complaint, nor what exactly they wrote.
import { type Kysely, type RawBuilder, sql } from 'kysely';
import { z } from 'zod';
import { CityPlace } from '../city/place.ts';
import type { DB } from '../database/schema.generated.ts';

const Moment = z.iso.datetime();
const Money = z.int().describe('In minor units.');
export type Side = 'customer' | 'captain';

/** The database has the same lists. */
export const CUSTOMER_KINDS = ['paid_more', 'captain_rude', 'driving', 'other'] as const;
export const CAPTAIN_KINDS = ['customer_behaviour', 'car_damage', 'other'] as const;
export const ComplaintKind = z
  .enum([...new Set([...CUSTOMER_KINDS, ...CAPTAIN_KINDS])])
  .meta({ id: 'ComplaintKind' });

const Place = CityPlace.extend({ name: z.string().nullable() }).meta({ id: 'CasePlace' });
const CaseRide = z
  .object({
    id: z.uuid(),
    number: z.string(),
    from: Place,
    to: Place,
    startedAt: Moment.nullable(),
    endedAt: Moment.nullable(),
    price: Money,
    waiting: Money.optional().describe('What of the price is for waiting.'),
    cashDue: Money.describe(
      'The price less the discount, with the penalties that were collected. Nothing, when the ride ended in another way than completed.',
    ),
  })
  .meta({ id: 'CaseRide' });
export const Complaint = z
  .object({
    id: z.uuid(),
    number: z.string().describe('For people, such as S-207.'),
    isMine: z
      .boolean()
      .describe('Whether whoever asks wrote it. The other side reads neither words nor a name.'),
    kind: ComplaintKind,
    paid: Money.nullable().describe('What the customer says to have paid.'),
    words: z.string().nullable(),
    state: z.enum(['open', 'closed']),
    madeAt: Moment,
    answerBy: Moment.describe('Until then we answer.'),
    isLate: z.boolean().describe('That has passed, and nobody has answered.'),
    asked: z
      .object({
        at: Moment,
        until: Moment,
        isAnswered: z.boolean(),
        isOver: z.boolean().describe('No answer came in time. It is decided without one.'),
        answer: z.string().nullable().describe('For whoever wrote it alone.'),
      })
      .meta({ id: 'AskedSide' })
      .nullable()
      .describe('The other side, once it was asked.'),
    closedAt: Moment.nullable(),
    reason: z
      .string()
      .nullable()
      .describe('As somebody of the team wrote it. The answer to a captain is for the captain alone.'),
    refund: Money.nullable().describe('What became a discount of the customer.'),
    confirmed: Money.nullable().describe('What the team confirms as paid.'),
    takenBack: z.string().nullable().describe('Why this refund was taken back afterwards, if it was.'),
    ride: CaseRide,
  })
  .meta({ id: 'Complaint' });
export type Complaint = z.infer<typeof Complaint>;

export const LostItem = z
  .object({
    id: z.uuid(),
    words: z.string(),
    state: z
      .enum(['asked', 'late', 'found', 'not_found', 'returned'])
      .describe('`late`: no answer in time, so the team calls the captain.'),
    askedAt: Moment,
    callAt: Moment.describe('Without an answer the team calls the captain from then on.'),
    answeredAt: Moment.nullable(),
    returnedAt: Moment.nullable(),
    name: z.string().describe('The first name of the other side.'),
    ride: CaseRide,
  })
  .meta({ id: 'LostItem' });
export type LostItem = z.infer<typeof LostItem>;

export const Cases = z
  .object({
    asked: z.array(Complaint).describe('What this person is asked about a ride.'),
    closed: z.array(Complaint).describe('Decided, or its refund taken back, and not read here since.'),
    warning: z
      .object({
        id: z.uuid(),
        words: z.string(),
        by: z.string().describe('The first name of whoever sent it.'),
        at: Moment,
        ride: z
          .string()
          .nullable()
          .describe('The number of the ride, such as N-1041. Null when no complaint led to it.'),
      })
      .meta({ id: 'TeamWarning' })
      .nullable()
      .describe('For a captain: the oldest one that was not read.'),
    lostItems: z
      .array(LostItem)
      .describe('Those that wait for an answer or for their owner, and what ended within a day.'),
  })
  .meta({ id: 'Cases' });
export type Cases = z.infer<typeof Cases>;

/** What the cash of a ride with a discount is. Null, wherever it stands, for a ride without one. */
export const Discount = z
  .object({
    used: Money.describe('What it takes off the price.'),
    cash: Money.describe('What the captain gets in cash.'),
    left: Money.optional().describe('For the customer alone: what stays for the ride after it.'),
    fixed: Money.optional().describe(
      'For the captain alone, for a price that falls without internet: `used` is never more than this.',
    ),
  })
  .meta({ id: 'RideDiscount' });
export type Discount = z.infer<typeof Discount>;

type Ref = RawBuilder<unknown>;
/** One moment as every other answer writes it. */
export const at = (moment: Ref) =>
  sql`to_char(${moment} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const placeIn = (place: Ref, name: Ref) => sql`json_build_object(
  'longitude', st_x(${place}::geometry), 'latitude', st_y(${place}::geometry), 'name', ${name})`;

const rideIn = (r: Ref) => sql`json_build_object('id', ${r}.id, 'number', 'N-' || ${r}.number,
  'from', ${placeIn(sql`${r}.from_place`, sql`${r}.from_name`)}, 'to', ${placeIn(sql`${r}.to_place`, sql`${r}.to_name`)},
  'startedAt', (select ${at(sql`max(e.happened_at)`)} from ride_events e
    where e.ride_id = ${r}.id and e.to_state = 'in_progress'),
  'endedAt', case when ${r}.ended_by is not null then ${at(sql`${r}.state_since`)} end,
  'price', price_of(${r}.id), 'waiting', price_of(${r}.id) - fare_now(${r}.id), 'cashDue', cash_due(${r}.id))`;

/** The answer to a captain is written to them alone: the customer hears nothing of it. */
const isTold = (side: Side) => sql`(x.side = ${side} or x.side = 'customer')`;
/** Of the complaint in `x` and its ride in `y`. The amount and its way back stand with the correction. */
const complaintAs = (side: Side) => {
  const isMine = sql`(x.side = ${side})`;
  return sql`json_build_object('id', x.id, 'number', 'S-' || x.number, 'isMine', ${isMine}, 'kind', x.kind,
    'paid', x.said, 'words', case when ${isMine} then x.words end,
    'state', case when x.closed_at is null then 'open' else 'closed' end, 'madeAt', ${at(sql`x.made_at`)},
    'answerBy', ${at(sql`x.due_at`)}, 'isLate', x.closed_at is null and x.due_at <= clock_timestamp(),
    'asked', case when x.asked_at is not null then json_build_object('at', ${at(sql`x.asked_at`)},
      'until', ${at(sql`x.answer_until`)}, 'isAnswered', x.answer is not null,
      'isOver', x.answer is null and x.answer_until <= clock_timestamp(),
      'answer', case when not ${isMine} then x.answer end) end,
    'closedAt', ${at(sql`x.closed_at`)}, 'reason', case when ${isTold(side)} then x.reason end, 'confirmed', x.confirmed,
    'refund', x.confirmed - cash_due(x.ride_id),
    'takenBack', (select b.reason from corrections b
      where b.complaint_id = x.id and b.kind = 'refund_back' and b.state = 'posted'),
    'ride', ${rideIn(sql`y`)})`;
};
const lostAs = (side: Side) => sql`json_build_object('id', x.id, 'words', x.words, 'state', ${lostState},
  'askedAt', ${at(sql`x.asked_at`)}, 'callAt', ${at(sql`x.call_at`)}, 'answeredAt', ${at(sql`x.answered_at`)},
  'returnedAt', ${at(sql`x.returned_at`)}, 'name', (
    ${side === 'customer' ? sql`select first_name from captains where id = x.captain_id` : sql`select first_name from customers where id = x.customer_id`}),
  'ride', ${rideIn(sql`y`)})`;
/** Of the forgotten thing in `x`. */
export const lostState = sql<LostItem['state']>`case when x.returned_at is not null then 'returned'
  when x.is_found then 'found' when not x.is_found then 'not_found'
  when x.call_at <= clock_timestamp() then 'late' else 'asked' end`;

/** Of the ride in `r`, for the list of one side: the own complaint, and the last thing that was asked for. */
export const complaintBy = (side: Side) => sql<Complaint | null>`(
  select ${complaintAs(side)} from complaints x join rides y on y.id = x.ride_id
  where x.ride_id = r.id and x.side = ${side})`;
export const lostItemFor = (side: Side) => sql<LostItem | null>`(
  select ${lostAs(side)} from lost_items x join rides y on y.id = x.ride_id
  where x.ride_id = r.id order by x.asked_at desc limit 1)`;
export const helpUntil = sql<Date | null>`(
  select u.until from (select can_be_helped_until(r.id) as until) u where u.until > clock_timestamp())`;

/**
 * Of the ride in `r`. What is left for the customer is as it was with this ride, also when more came or went since.
 * A ride that did not end completed used nothing.
 */
export const discountOf = (side: Side) => sql<Discount | null>`(
  select json_build_object('used', d.now, 'cash', (cash_now(r.id) ->> 'due')::bigint, ${
    side === 'customer'
      ? sql`'left', case when d.used is null then discount_of(r.customer_id) - d.now else (
          select coalesce(-sum(l.amount), 0) from ledger_accounts a join ledger_lines l on l.account_id = a.id
          where a.kind = 'customer_discount' and a.owner_id = r.customer_id and l.number <= (
            select max(m.number) from ledger_entries e join ledger_lines m on m.entry_id = e.id
            where e.source_id = r.id and e.kind = 'discount_used')) end`
      : sql`'fixed', d.fixed`
  })
  from (select t.fixed, t.used, coalesce(t.used, least(t.fixed, p.price)) as now
    from ride_discounts t cross join (select fare_now(r.id) as price) p where t.ride_id = r.id) d
  where d.now > 0)`;

/** What a ride for this price takes of the discount: what was told with it, or on a running ride what was fixed with its order. */
export async function discountOn(
  db: Kysely<DB>,
  {
    customerId,
    rideId,
    price,
    told,
  }: { customerId: string; rideId: string | null; price: number; told: number | null },
): Promise<Discount | null> {
  const { rows } = await sql<{ all: string; most: string }>`
    select discount_of(${customerId})::text as all, (case when ${rideId}::uuid is null then discount_of(${customerId})
      else coalesce((select fixed from ride_discounts where ride_id = ${rideId}), 0) end)::text as most`.execute(
    db,
  );
  const [{ all, most }] = rows as [{ all: string; most: string }];
  const used = told ?? Math.min(Number(most), price);
  return used > 0 ? { used, cash: price - used, left: Math.max(0, Number(all) - used) } : null;
}

const ofPerson = (side: Side, personId: string) => sql`${sql.ref(`x.${side}_id`)} = ${personId}`;

/** Everything about this person that waits, in one statement. */
export async function casesFor(db: Kysely<DB>, side: Side, personId: string): Promise<Cases> {
  const { rows } = await sql<Cases>`
    select coalesce((select json_agg(${complaintAs(side)} order by x.answer_until)
        from complaints x join rides y on y.id = x.ride_id
        where ${ofPerson(side, personId)} and x.side <> ${side} and x.closed_at is null and x.answer is null
          and x.answer_until > clock_timestamp()), '[]') as asked,
      coalesce((select json_agg(${complaintAs(side)} order by x.closed_at desc)
        from complaints x join rides y on y.id = x.ride_id
        where ${ofPerson(side, personId)} and x.closed_at is not null
          and ${isTold(side)} and has_news(x.id, ${sql.ref(`x.${side}_read_at`)})), '[]') as closed,
      ${
        side === 'captain'
          ? sql`(select json_build_object('id', w.id, 'words', w.words, 'by', split_part(s.name, ' ', 1),
              'at', ${at(sql`w.sent_at`)}, 'ride', 'N-' || y.number)
            from warnings w join staff s on s.id = w.sent_by left join complaints c on c.id = w.complaint_id
              left join rides y on y.id = c.ride_id
            where w.captain_id = ${personId} and w.read_at is null order by w.sent_at limit 1)`
          : sql`null::json`
      } as warning,
      coalesce((select json_agg(${lostAs(side)} order by x.asked_at desc)
        from lost_items x join rides y on y.id = x.ride_id
        where ${ofPerson(side, personId)} and (x.is_found is null or x.is_found and x.returned_at is null
          or coalesce(x.returned_at, x.answered_at) > clock_timestamp() - interval '1 day')), '[]')
        as "lostItems"`.execute(db);
  return rows[0] as Cases;
}

/** For whoever wrote it, always. For the other side once it was asked or decided. */
export async function complaintFor(
  db: Kysely<DB>,
  id: string,
  side: Side,
  personId: string,
): Promise<Complaint | undefined> {
  const { rows } = await sql<{ complaint: Complaint }>`
    select ${complaintAs(side)} as complaint from complaints x join rides y on y.id = x.ride_id
    where x.id = ${id} and ${ofPerson(side, personId)}
      and (x.side = ${side} or x.asked_at is not null or x.closed_at is not null and ${isTold(side)})`.execute(
    db,
  );
  return rows[0]?.complaint;
}
export async function lostItemOf(
  db: Kysely<DB>,
  id: string,
  side: Side,
  personId: string,
): Promise<LostItem | undefined> {
  const { rows } = await sql<{ item: LostItem }>`
    select ${lostAs(side)} as item from lost_items x join rides y on y.id = x.ride_id
    where x.id = ${id} and ${ofPerson(side, personId)}`.execute(db);
  return rows[0]?.item;
}
