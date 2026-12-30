// What we take from captains, and from when (F043, CAP-11 to CAP-13, D-067, D-073). The database decides what may
// begin when (migration 0015). Here a wish of the owner becomes lines of terms.
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { AnnouncedTerms, CommissionTerms, Moment } from './shapes.ts';

/** A line as `to_jsonb` writes it. Its amounts are far below what a number in JSON holds. */
export type TermsRow = {
  id: number;
  rate: number;
  cap_ride: number;
  cap_day: number;
  cap_month: number;
  margin: number;
  is_waived: boolean;
  starts_at: string;
};
export const termsIn = (row: TermsRow): CommissionTerms => ({
  ...{
    rate: row.rate,
    capRide: row.cap_ride,
    capDay: row.cap_day,
    capMonth: row.cap_month,
    margin: row.margin,
  },
});
export const announcedIn = (row: TermsRow): AnnouncedTerms => ({
  ...{ from: new Date(row.starts_at).toISOString(), isFree: row.is_waived, terms: termsIn(row) },
});

const MOST = { rate: 3_000, amount: 100_000_00 };
const Amount = z.int().min(0).max(MOST.amount);
const Seen = {
  seen: z.int().describe('As it was on the page. Refused when somebody changed something since.'),
};
export const NewTerms = z
  .strictObject({
    rate: z.int().min(0).max(MOST.rate),
    ...{ capRide: Amount, capDay: Amount, capMonth: Amount, margin: Amount },
    ...Seen,
  })
  .meta({ id: 'NewCommissionTerms' });
export type NewTerms = z.infer<typeof NewTerms>;
export const FreeUntil = z
  .strictObject({ day: z.iso.date().describe('The last free day, in Syria.'), ...Seen })
  .meta({ id: 'FreeUntil' });
export type FreeUntil = z.infer<typeof FreeUntil>;
export const SeenTerms = z.strictObject(Seen).meta({ id: 'SeenTerms' });
export type SeenTerms = z.infer<typeof SeenTerms>;

export const TermsPage = z
  .object({
    now: Moment,
    terms: CommissionTerms,
    isFree: z.boolean(),
    freeUntil: Moment.nullable().describe('The first moment after the free period, if it is set.'),
    earliestLastDay: z.iso.date().describe('The first day that may be chosen as the last free one.'),
    nextStart: Moment.describe('When terms that cost more would start, if they were announced now.'),
    announced: z.array(AnnouncedTerms).describe('The soonest first.'),
    ...Seen,
    limits: z.object({ rate: z.int(), amount: z.int() }).meta({ id: 'TermsLimits' }),
  })
  .meta({ id: 'TermsPage' });
export type TermsPage = z.infer<typeof TermsPage>;

const midnightAfter = (day: ReturnType<typeof sql>) =>
  sql`((${day}) + 1)::timestamp at time zone 'Asia/Damascus'`;
const inSyria = (moment: ReturnType<typeof sql>) => sql`((${moment}) at time zone 'Asia/Damascus')::date`;

type Line = { terms: CommissionTerms; isFree: boolean; from: Date };
type Known = {
  now: Date;
  current: Line;
  /** The soonest first. Of two with one start only the later one is here. */
  coming: Line[];
  freeUntil: Date | null;
  nextStart: Date;
  earliestLastDay: string;
  seen: number;
};
const lineIn = (row: TermsRow): Line => ({
  ...{ terms: termsIn(row), isFree: row.is_waived, from: new Date(row.starts_at) },
});

async function known(db: Kysely<DB>): Promise<Known> {
  const { rows } = await sql<{
    now: Date;
    current: TermsRow;
    coming: TermsRow[];
    free_until: Date | null;
    next_start: Date;
    earliest: string;
    seen: number;
  }>`
    with soonest as (select ${midnightAfter(inSyria(sql`clock_timestamp() + interval '7 days'`))} as start)
    select clock_timestamp() as now, to_jsonb(terms_at()) as current, free_until() as free_until,
      (select coalesce(jsonb_agg(a order by a.starts_at), '[]') from announced_terms() a) as coming,
      s.start as next_start,
      (select ${inSyria(sql`greatest(s.start, max(t.starts_at))`)} - 1 from commission_terms t where t.was_an_end)::text
        as earliest,
      (select count(*) + count(taken_back_at) from commission_terms)::int as seen
    from soonest s`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('One row always comes back');
  return {
    ...{
      now: row.now,
      current: lineIn(row.current),
      coming: row.coming.map(lineIn),
      freeUntil: row.free_until,
    },
    ...{ nextStart: row.next_start, earliestLastDay: row.earliest, seen: row.seen },
  };
}

export async function termsPage(db: Kysely<DB>): Promise<TermsPage> {
  const all = await known(db);
  return {
    ...{ now: all.now.toISOString(), terms: all.current.terms, isFree: all.current.isFree },
    ...{ freeUntil: all.freeUntil?.toISOString() ?? null },
    ...{ earliestLastDay: all.earliestLastDay, nextStart: all.nextStart.toISOString() },
    announced: all.coming.map(({ from, ...rest }) => ({ ...rest, from: from.toISOString() })),
    ...{ seen: all.seen, limits: MOST },
  };
}

const PARTS = ['rate', 'capRide', 'capDay', 'capMonth'] as const;
const isSame = (one: CommissionTerms, other: CommissionTerms) =>
  PARTS.every((part) => one[part] === other[part]) && one.margin === other.margin;
/** The same comparison as `costs_more` in the database, which has the last word. */
const costsMore = (one: CommissionTerms, than: CommissionTerms) =>
  PARTS.some((part) => one[part] > than[part]) || one.margin < than.margin;

const gone = (title: string) => new ProblemError(409, 'transition_refused', title);
/** One after the other, and only by somebody who has seen the last change. */
async function held(trx: Transaction<DB>, seen: number): Promise<Known> {
  await sql`select pg_advisory_xact_lock(hashtext('commission terms'))`.execute(trx);
  const all = await known(trx);
  if (all.seen !== seen) throw gone('Somebody else has changed the terms');
  return all;
}

/** Takes back everything that waits and `keeps` does not want, the last one first, so that nothing is left alone. */
async function takeBack(trx: Transaction<DB>, staffId: string, keeps: (line: Line) => boolean = () => false) {
  const { rows } = await sql<{ line: TermsRow }>`
    select to_jsonb(t) as line from commission_terms t
    where t.taken_back_at is null and t.starts_at > clock_timestamp() order by t.starts_at desc, t.id desc`.execute(
    trx,
  );
  for (const { line } of rows) {
    if (keeps(lineIn(line))) continue;
    await trx
      .updateTable('commission_terms')
      .set({ taken_back_at: sql<Date>`clock_timestamp()`, taken_back_by: staffId })
      .where('id', '=', String(line.id))
      .execute();
  }
}
/** Without a start it counts at once. */
const add = (
  trx: Transaction<DB>,
  staffId: string,
  { terms, isFree, from }: Omit<Line, 'from'> & { from?: Date },
  reason: string,
) =>
  trx
    .insertInto('commission_terms')
    .values({
      ...{ rate: terms.rate, cap_ride: terms.capRide, cap_day: terms.capDay, cap_month: terms.capMonth },
      ...{ margin: terms.margin, is_waived: isFree, made_by: staffId, reason },
      ...(from && { starts_at: from }),
    })
    .execute();

const WEEK = 7 * 86_400_000;
/**
 * New numbers take the place of those that wait. What costs no more counts at once, everything else from the first
 * midnight after seven days on. The end of the free period stays where captains have read it.
 */
export async function changeTerms(
  trx: Transaction<DB>,
  staffId: string,
  { seen, ...terms }: NewTerms,
): Promise<void> {
  const { now, current, coming, freeUntil, nextStart } = await held(trx, seen);
  const reason = 'New terms on the page «المال»';
  const waits = costsMore(terms, current.terms);
  // What stood last says it already.
  if (
    isSame(coming.at(-1)?.terms ?? current.terms, terms) &&
    (waits || coming.every((one) => isSame(one.terms, terms)))
  )
    return;
  // An end in less than a week cannot be announced again. It stays, and whatever changes is laid over it.
  const end = freeUntil && coming.find(({ from }) => from.getTime() === freeUntil.getTime());
  const isNear = end && end.from.getTime() < now.getTime() + WEEK;
  await takeBack(trx, staffId, ({ from }) => Boolean(isNear && from.getTime() === end.from.getTime()));
  if (!waits && !isSame(terms, current.terms)) {
    await add(trx, staffId, { terms, isFree: current.isFree }, reason);
  }
  if (isNear) {
    if (isSame(end.terms, terms)) return;
    const from = costsMore(terms, end.terms) ? nextStart : end.from;
    return void (await add(trx, staffId, { terms, isFree: false, from }, reason));
  }
  if (waits && (!end || nextStart < end.from)) {
    await add(trx, staffId, { terms, isFree: current.isFree, from: nextStart }, reason);
  }
  if (end) await add(trx, staffId, { terms, isFree: false, from: end.from }, reason);
}

/** Sets the end of the free period or moves it further away. */
export async function endTheFreePeriod(
  trx: Transaction<DB>,
  staffId: string,
  { day, seen }: FreeUntil,
): Promise<void> {
  const { current, coming, freeUntil } = await held(trx, seen);
  if (!current.isFree) throw gone('Nothing is free at the moment');
  const { rows } = await sql<{ start: Date }>`select ${midnightAfter(sql`${day}::date`)} as start`.execute(
    trx,
  );
  const from = rows[0]?.start as Date;
  if (freeUntil?.getTime() === from.getTime()) return;
  await takeBack(trx, staffId, (line) => line.isFree && line.from < from);
  const terms = coming.at(-1)?.terms ?? current.terms;
  await add(trx, staffId, { terms, isFree: false, from }, 'The end of the free period, on the page «المال»');
}

/** Everything stays as it is today. Only the end of the free period stays announced. */
export async function takeTermsBack(
  trx: Transaction<DB>,
  staffId: string,
  { seen }: SeenTerms,
): Promise<void> {
  const { now, current, coming, freeUntil } = await held(trx, seen);
  if (coming.every((one) => isSame(one.terms, current.terms))) throw gone('Nothing was announced');
  const end = freeUntil && coming.find(({ from }) => from.getTime() === freeUntil.getTime());
  if (!end) return takeBack(trx, staffId);
  const reason = 'Taken back on the page «المال»';
  const line = { terms: current.terms, isFree: false, from: end.from };
  const stays = isSame(end.terms, current.terms);
  if (stays || end.from.getTime() < now.getTime() + WEEK) {
    // Captains would read less than a week before that they pay more than what was announced.
    if (costsMore(current.terms, end.terms))
      throw new ProblemError(409, 'terms_too_early', 'The end is too near to be announced with other terms');
    await takeBack(trx, staffId, ({ from }) => from.getTime() === end.from.getTime());
    if (!stays) await add(trx, staffId, line, reason);
    return;
  }
  await takeBack(trx, staffId);
  await add(trx, staffId, line, reason);
}
