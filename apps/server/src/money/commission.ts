// What rides cost a captain (F012, F043, CAP-11 to CAP-14). The database works a deduction out and keeps it with the
// ride (migration 0015). Here it is posted, and here a captain reads what was earned.
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { postCommission, postDiscountUse, postPenaltyMove, toAmount } from '../ledger/ledger.ts';
import { LineRide, Moment, Money } from './shapes.ts';

/** What this ride takes off the discount of its customer goes to the captain, who got so much less in cash (RIDE-25). */
export async function postDiscountOf(trx: Transaction<DB>, rideId: string, occurredAt: Date): Promise<void> {
  const row = await trx
    .selectFrom('ride_discounts as d')
    .innerJoin('rides as r', 'r.id', 'd.ride_id')
    .select(['d.key', 'd.used', 'd.customer_id', 'r.captain_id'])
    .where('d.ride_id', '=', rideId)
    .executeTakeFirst();
  const amount = toAmount(row?.used ?? '0');
  if (!row || amount === 0) return;
  const people = { captainId: row.captain_id as string, customerId: row.customer_id };
  await postDiscountUse(trx, { key: row.key }, { rideId, ...people, amount, occurredAt });
}

/**
 * Each penalty that this ride has just paid goes from the captain who took the cash to the one who was let down. When
 * both are the same, the cash is theirs already. Which ones are paid was decided by the database with the last step.
 */
export async function postPenaltiesOf(trx: Transaction<DB>, rideId: string, occurredAt: Date): Promise<void> {
  const rows = await trx
    .selectFrom('ride_penalties as p')
    .innerJoin('rides as r', 'r.id', 'p.collected_by')
    .select(['p.id', 'p.amount', 'p.captain_id as to', 'r.captain_id as from'])
    .where('p.collected_by', '=', rideId)
    .where('p.state', '=', 'paid')
    .whereRef('p.captain_id', '<>', 'r.captain_id')
    .orderBy('p.made_at')
    .orderBy('p.id')
    .execute();
  for (const { id, amount, from, to } of rows) {
    const people = { fromCaptainId: from as string, toCaptainId: to };
    await postPenaltyMove(trx, { penaltyId: id, ...people, amount: toAmount(amount), occurredAt });
  }
}

/** The balances that this end changes, in the order of every other entry, before the first of them is posted. */
export const holdBalancesOf = (trx: Transaction<DB>, rideId: string) =>
  sql`select hold_the_balances_of(${rideId})`.execute(trx);

/**
 * The entry of a ride that has just been completed, in the same transaction. The ride is the key, so the ledger itself
 * takes no second one. A deferred trigger compares it with what the ride says.
 */
export async function postCommissionOf(
  trx: Transaction<DB>,
  rideId: string,
  occurredAt: Date,
): Promise<void> {
  const row = await trx
    .selectFrom('ride_commissions as c')
    .innerJoin('commission_terms as t', 't.id', 'c.terms_id')
    .select(['c.captain_id', 'c.price', 'c.room_day', 'c.room_month', 't.rate', 't.cap_ride', 't.is_waived'])
    .where('c.ride_id', '=', rideId)
    .executeTakeFirst();
  // From before the migration, or free.
  if (!row || row.is_waived) return;
  if (row.price === null) throw new Error('A completed ride has the price that its commission follows');
  await postCommission(
    trx,
    { key: rideId },
    {
      source: { type: 'ride', id: rideId },
      payer: { kind: 'captain_balance', ownerId: row.captain_id },
      ...{ price: toAmount(row.price), rate: row.rate, occurredAt },
      limits: {
        capRide: toAmount(row.cap_ride),
        roomDay: toAmount(row.room_day),
        roomMonth: toAmount(row.room_month),
      },
    },
  );
}

const Day = z.iso.date();
export const EarningsQuery = z.object({
  period: z.enum(['day', 'week', 'month']),
  at: Day.optional().describe('Any day of the period. Left out, it is the present one.'),
});
export type EarningsQuery = z.infer<typeof EarningsQuery>;
export const Earnings = z
  .object({
    now: Moment,
    period: EarningsQuery.shape.period,
    from: Day.describe('A Syrian day, like all of them here. A week begins on Saturday.'),
    to: Day.describe('The last day of it.'),
    earlier: Day.nullable().describe('For `at`: a day of the period before, down to the first ride.'),
    later: Day.nullable().describe('For `at`: a day of the period after, up to the present one.'),
    first: Day.nullable().describe('The day of the first ride of all.'),
    received: Money.describe('What the captain entered. Petrol is not counted.'),
    discount: Money.optional().describe(
      'What came to the balance for discounts of customers. It is counted in `kept`.',
    ),
    commission: Money.describe('What the ledger took, less what was given back.'),
    kept: Money,
    rides: z.int(),
    isFree: z.boolean().describe('Every ride of it was free.'),
    parts: z
      .array(
        z
          .object({
            from: Day,
            to: Day,
            rideId: z.uuid().nullable().describe('Of a day: one ride each. Otherwise null.'),
            destination: z.string().nullable(),
            at: Moment.nullable().describe('When the ride ended.'),
            received: Money,
            commission: Money,
            discount: Money.optional(),
            isFree: z.boolean(),
            rides: z.int(),
            ride: LineRide.nullish().describe('Of a day. Null for a ride from before the commission.'),
          })
          .meta({ id: 'EarningsPart' }),
      )
      .describe('Ride by ride, day by day or week by week, the newest first. Nothing without a ride.'),
  })
  .meta({ id: 'Earnings' });
export type Earnings = z.infer<typeof Earnings>;

/** The first day of the week or month around a day. A week begins on Saturday, which is two days before Monday. */
const beginOf = (period: EarningsQuery['period'], day: ReturnType<typeof sql>) =>
  ({
    day: sql`(${day})::date`,
    week: sql`(date_trunc('week', (${day})::date + 2)::date - 2)`,
    month: sql`date_trunc('month', (${day})::date)::date`,
  })[period];
const PART = { day: 'day', week: 'day', month: 'week' } as const;

/** Everything in one statement, so that the sums and the rides belong together. */
export async function earningsOf(
  db: Kysely<DB>,
  captainId: string,
  { period, at }: EarningsQuery,
): Promise<Earnings> {
  const part = PART[period];
  const length = { day: sql`1`, week: sql`7`, month: sql`interval '1 month'` };
  const { rows } = await sql<{
    now: Date;
    start: string;
    until: string;
    earlier: string | null;
    later: string | null;
    first: string | null;
    parts: (Omit<Earnings['parts'][number], 'at'> & { at: string | null })[];
  }>`
    with mine as (
      select r.id, r.to_name, r.state_since,
        -- What the captain reported counts until somebody of the team says no. What belongs to another captain is not
        -- theirs, whichever of the two it is.
        coalesce((select n.amount from non_payment_reports n where n.ride_id = r.id and n.state <> 'refused'),
          r.received) - (select coalesce(sum(p.amount), 0) from ride_penalties p
            where p.collected_by = r.id and p.captain_id <> r.captain_id) as received,
        -- A ride from before the commission belongs to the day on which it was ordered.
        coalesce(c.day, (r.created_at at time zone 'Asia/Damascus')::date) as day,
        coalesce(t.is_waived, true) as is_free,
        case when t.is_waived is distinct from false or is_commission_returned(r.id) then 0 else c.amount end
          as commission, coalesce(d.used, 0) as discount
      from rides r left join ride_discounts d on d.ride_id = r.id
        left join ride_commissions c on c.ride_id = r.id left join commission_terms t on t.id = c.terms_id
      where r.captain_id = ${captainId} and r.state = 'completed'
    ), asked as (
      select clock_timestamp() as now, (clock_timestamp() at time zone 'Asia/Damascus')::date as today,
        ${beginOf(period, sql`coalesce(${at ?? null}::date, (clock_timestamp() at time zone 'Asia/Damascus')::date)`)}
          as start
    ), span as (
      select a.*, (a.start + ${length[period]})::date - 1 as until, (select min(day) from mine) as first from asked a
    ), parts as (
      select greatest(${beginOf(part, sql`m.day`)}, s.start) as begins,
        case when ${period} = 'day' then m.id end as ride,
        max(m.to_name) as destination, max(m.state_since) as at, sum(m.received) as received,
        sum(m.commission) as commission, sum(m.discount) as discount, bool_and(m.is_free) as is_free, count(*)::int as rides,
        max(${beginOf(part, sql`m.day`)}) as whole
      from mine m join span s on m.day between s.start and s.until
      group by 1, 2
    )
    select s.now, s.start::text as start, s.until::text as until, s.first::text as first,
      case when s.first < s.start then (s.start - 1)::text end as earlier,
      case when s.until < s.today and s.first is not null then (s.until + 1)::text end as later,
      coalesce((select json_agg(json_build_object(
          'from', p.begins, 'to', case when ${part} = 'week' then least(p.whole + 6, s.until) else p.begins end,
          'rideId', p.ride, 'destination', case when p.ride is not null then p.destination end,
          'at', case when p.ride is not null then p.at end, 'received', p.received, 'commission', p.commission,
          'discount', p.discount,
          'isFree', p.is_free, 'rides', p.rides, 'ride', (
            select commission_shown(c.price, c.terms_id, c.room_day, c.room_month)
              || jsonb_build_object('id', p.ride, 'to', p.destination, 'price', c.price,
                'isReturned', is_commission_returned(p.ride))
            from ride_commissions c where c.ride_id = p.ride)
        ) order by p.begins desc, p.at desc) from parts p), '[]') as parts
    from span s`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('One row always comes back');
  const parts = row.parts.map((one) => ({ ...one, at: one.at && new Date(one.at).toISOString() }));
  const sum = (of: 'received' | 'commission' | 'discount' | 'rides') =>
    parts.reduce((all, one) => all + (one[of] ?? 0), 0);
  const [received, commission, discount] = [sum('received'), sum('commission'), sum('discount')];
  return {
    ...{ now: row.now.toISOString(), period, from: row.start, to: row.until },
    ...{ earlier: row.earlier, later: row.later, first: row.first },
    ...{ received, commission, discount, kept: received + discount - commission, rides: sum('rides') },
    isFree: parts.length > 0 && parts.every(({ isFree }) => isFree),
    parts,
  };
}
