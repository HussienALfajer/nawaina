// What an account has seen, a page at a time, each line with the balance after it (F043).
import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { type EntryKind, isCreditAccount, toAmount } from '../ledger/ledger.ts';
import { type StandingRow, standingColumns, standingIn, standingTables } from './captain-money.ts';
import type { AgentLine, AgentStatement, Balance, BalanceLine } from './shapes.ts';
import { announcedIn, type TermsRow, termsIn } from './terms.ts';

const PAGE = 30;
/** Line numbers, as they come back in `next`. */
export const BEFORE = /^\d{1,15}$/;

const KIND: Record<EntryKind, AgentLine['kind']> = {
  ...{ top_up: 'topUp', agent_share: 'topUp', settlement: 'settlement', commission: 'commission' },
  ...{ manual_adjustment: 'correction', reversal: 'correction', payout: 'payout' },
  ...{ discount_granted: 'refund', discount_used: 'discount', discount_lapsed: 'discount' },
  penalty_moved: 'penalty',
};

/** Entries under one key are one thing for a person: a top-up and its share are one line. */
async function linesOf(
  db: Kysely<DB>,
  { kind, ownerId }: { kind: 'captain_balance' | 'top_up_agent'; ownerId: string },
  before: string | undefined,
) {
  const { rows } = await sql<{
    number: string;
    amount: string;
    balance: string;
    kind: EntryKind;
    at: Date;
    handed: string | null;
    share_rate: number | null;
    shop: string | null;
    captain: string | null;
    by: string | null;
    ride: BalanceLine['ride'];
    handover_id: string | null;
    takes_back: BalanceLine['takesBack'];
    is_taken_back: boolean;
    about: BalanceLine['about'];
    reason: string | null;
    corrected_by: string | null;
    approved_by: string | null;
    now: Date;
    total: string;
  }>`
    with mine as (
      select l.number, l.amount, sum(l.amount) over (order by l.number) as balance, e.idempotency_key, e.position,
        e.kind, e.source_id, e.posted_at
      from ledger_accounts a join ledger_lines l on l.account_id = a.id join ledger_entries e on e.id = l.entry_id
      where a.kind = ${kind} and a.owner_id = ${ownerId}
    ), together as (
      select idempotency_key, max(number) as number, sum(amount) as amount, (array_agg(balance order by number desc))[1] as balance,
        (array_agg(kind order by position))[1] as kind, source_id, min(posted_at) as at
      from mine group by idempotency_key, source_id
    )
    select coalesce(t.number, 0) as number, t.amount, t.balance, t.kind, t.at, h.amount as handed, h.share_rate,
      g.shop, rtrim(k.first_name || ' ' || k.last_name) as captain, s.name as by,
      case when t.kind = 'commission' or c.kind = 'commission' then (
        select commission_shown(m.price, m.terms_id, m.room_day, m.room_month)
          || jsonb_build_object('id', r.id, 'to', r.to_name, 'price', m.price)
        from ride_commissions m join rides r on r.id = m.ride_id where m.ride_id = coalesce(c.ride_id, t.source_id)
      ) end as ride, case when t.kind = 'discount_used' or c.complaint_id is not null then (
        select jsonb_build_object('ride', 'N-' || r.number, 'rideId', r.id, 'complaint', 'S-' || x.number, 'complaintId', x.id)
        from rides r left join complaints x on x.id = c.complaint_id where r.id = coalesce(x.ride_id, t.source_id)
      ) when t.kind = 'penalty_moved' then (
        -- Who paid it on reads the ride whose cash held it, and who got it the one on which they were let down.
        select jsonb_build_object('ride', 'N-' || r.number, 'rideId', r.id, 'complaint', null, 'complaintId', null)
        from ride_penalties p join rides r on r.id = case p.captain_id when ${ownerId}::uuid then p.ride_id else p.collected_by end
        where p.id = t.source_id
      ) end as about, h.id as handover_id,
      case when c.kind = 'commission' then 'commission' when c.kind = 'refund_back' then 'refund'
        when c.kind = 'handover' then
        case h.kind when 'top_up' then 'topUp' else h.kind end end as takes_back,
      exists (
        select from ledger_entries e join ledger_entries b on b.reverses_entry_id = e.id
        where e.idempotency_key = t.idempotency_key and e.source_id = t.source_id
      ) as is_taken_back,
      -- One from before there were corrections has its reason only in the ledger.
      coalesce(c.reason, (select e.reason from ledger_entries e
        where e.idempotency_key = t.idempotency_key and e.source_id = t.source_id and e.position = 1)) as reason,
      split_part(a.name, ' ', 1) as corrected_by, split_part(o.name, ' ', 1) as approved_by, clock_timestamp() as now,
      coalesce((select sum(amount) from mine), 0) as total
    from (select) as always
    left join (
      select * from together where ${before ?? null}::bigint is null or number < ${before ?? null}::bigint
      order by number desc limit ${PAGE + 1}
    ) t on true
    left join corrections c on c.id = t.source_id
    left join staff a on a.id = c.asked_by
    left join staff o on o.id = c.approved_by
    left join cash_handovers h on h.id = coalesce(c.handover_id, t.source_id)
    left join agents g on g.id = h.agent_id and h.kind = 'top_up'
    left join captains k on k.id = h.captain_id
    left join staff s on s.id = h.written_by
    order by t.number desc`.execute(db);
  const shown = (amount: string) => (isCreditAccount(kind) ? 0 - toAmount(amount) : toAmount(amount));
  const [first] = rows;
  if (!first) throw new Error('One row always comes back');
  const found = rows.filter(({ kind: is }) => is !== null);
  const page = found.slice(0, PAGE);
  return {
    now: first.now.toISOString(),
    balance: shown(first.total),
    next: found.length > PAGE ? (page.at(-1)?.number ?? null) : null,
    rows: page.map((row) => ({
      ...{
        id: row.number,
        kind: KIND[row.kind],
        amount: shown(row.amount),
        balanceAfter: shown(row.balance),
      },
      ...{ at: row.at.toISOString(), handed: row.handed === null ? null : toAmount(row.handed) },
      ...{ shareRate: row.share_rate, shop: row.shop, captain: row.captain, by: row.by, ride: row.ride },
      ...{ handoverId: row.handover_id, takesBack: row.takes_back, isTakenBack: row.is_taken_back },
      about: row.about,
      ...{ reason: row.reason, correctedBy: row.corrected_by, approvedBy: row.approved_by },
    })),
  };
}

export async function balanceStatement(db: Kysely<DB>, captainId: string, before?: string): Promise<Balance> {
  const account = { kind: 'captain_balance', ownerId: captainId } as const;
  const [{ rows, ...rest }, about] = await Promise.all([
    linesOf(db, account, before),
    aboutBalance(db, captainId),
  ]);
  return {
    ...rest,
    ...about,
    lines: rows.map(
      ({ handed: _, shareRate: __, captain: ___, correctedBy, by, ...line }): BalanceLine => ({
        ...line,
        // First names: a captain needs no more to ask about it.
        by: correctedBy ?? (line.kind === 'payout' ? (by?.split(' ')[0] ?? null) : null),
      }),
    ),
  };
}

/** What counts now, what comes, and how much of the caps is used. */
async function aboutBalance(
  db: Kysely<DB>,
  captainId: string,
): Promise<Required<Pick<Balance, 'standing' | 'terms' | 'announced' | 'caps' | 'free' | 'refund'>>> {
  const today = sql`(clock_timestamp() at time zone 'Asia/Damascus')::date`;
  const month = sql`date_trunc('month', ${today})::date`;
  const { rows } = await sql<
    StandingRow & {
      now_terms: TermsRow;
      announced: TermsRow[];
      today: string;
      month: string;
      free_rides: number;
      would_be: string;
      refundable: string;
    }
  >`
    select ${standingColumns}, to_jsonb(t) as now_terms, refundable(me.id)::text as refundable,
      (select coalesce(jsonb_agg(a order by a.starts_at), '[]') from announced_terms() a) as announced,
      commissions_between(me.id, ${today}, ${today}, false)::text as today,
      commissions_between(me.id, ${month}, ${today}, false)::text as month,
      commissions_between(me.id, ${month}, ${today}, true)::text as would_be,
      (select count(*)::int from ride_commissions c join commission_terms w on w.id = c.terms_id
        where c.captain_id = me.id and w.is_waived and c.amount is not null and c.day between ${month} and ${today})
        as free_rides
    from (select ${captainId}::uuid as id) as me ${standingTables}`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('One row always comes back');
  const terms = termsIn(row.now_terms);
  return {
    ...{ standing: standingIn(row), terms, announced: row.announced.map(announcedIn) },
    caps: {
      day: { taken: toAmount(row.today), cap: terms.capDay },
      month: { taken: toAmount(row.month), cap: terms.capMonth },
    },
    refund: { most: toAmount(row.refundable) },
    free: row.now_terms.is_waived ? { rides: row.free_rides, wouldBe: toAmount(row.would_be) } : null,
  };
}

export async function agentStatement(
  db: Kysely<DB>,
  agentId: string,
  before?: string,
): Promise<AgentStatement> {
  const account = { kind: 'top_up_agent', ownerId: agentId } as const;
  const { rows, ...rest } = await linesOf(db, account, before);
  const lines = rows.map(
    ({
      handed,
      shareRate,
      shop: _,
      ride: __,
      about: _____,
      correctedBy: ___,
      approvedBy: ____,
      ...line
    }): AgentLine => {
      const isTopUp = handed !== null && shareRate !== null;
      return {
        ...line,
        // What was counted by hand, and not by how much the debt changed.
        amount: line.takesBack === 'topUp' && handed !== null ? -handed : (handed ?? line.amount),
        share: isTopUp ? (handed * shareRate) / 1_000 : null,
        shareRate: isTopUp ? shareRate : null,
        by: line.kind === 'settlement' ? line.by : null,
      };
    },
  );
  return { ...rest, lines, days: await daysOf(db, agentId, lines) };
}

const syrianDay = sql<string>`to_char(answered_at at time zone 'Asia/Damascus', 'YYYY-MM-DD')`;
async function daysOf(db: Kysely<DB>, agentId: string, lines: AgentLine[]): Promise<AgentStatement['days']> {
  const [newest, oldest] = [lines[0]?.at, lines.at(-1)?.at];
  if (!newest || !oldest) return [];
  const dayOf = (at: string) => sql<Date>`date_trunc('day', ${at}::timestamptz, 'Asia/Damascus')`;
  const rows = await db
    .selectFrom('cash_handovers')
    .select(syrianDay.as('day'))
    .select([sql<string>`sum(amount)`.as('took'), sql<string>`sum(amount * share_rate / 1000)`.as('share')])
    .where('agent_id', '=', agentId)
    .where('kind', '=', 'top_up')
    .where('state', '=', 'confirmed')
    .where(sql<boolean>`not is_taken_back(id)`)
    .where('answered_at', '>=', dayOf(oldest))
    .where('answered_at', '<', sql<Date>`${dayOf(newest)} + interval '1 day'`)
    .groupBy(syrianDay)
    .orderBy(syrianDay, 'desc')
    .execute();
  return rows.map(({ day, took, share }) => ({ day, took: toAmount(took), share: toAmount(share) }));
}
