// What an account has seen, a page at a time, each line with the balance after it (F043).
import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { type EntryKind, isCreditAccount, toAmount } from '../ledger/ledger.ts';
import type { AgentLine, AgentStatement, Balance, BalanceLine } from './shapes.ts';

const PAGE = 30;
/** Line numbers, as they come back in `next`. */
export const BEFORE = /^\d{1,15}$/;

const KIND: Record<EntryKind, AgentLine['kind']> = {
  ...{ top_up: 'topUp', agent_share: 'topUp', settlement: 'settlement', commission: 'commission' },
  ...{ manual_adjustment: 'correction', reversal: 'correction' },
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
    now: Date;
    total: string;
  }>`
    with mine as (
      select l.number, l.amount, sum(l.amount) over (order by l.number) as balance, e.idempotency_key, e.position,
        e.kind, e.source_id, e.posted_at
      from ledger_accounts a join ledger_lines l on l.account_id = a.id join ledger_entries e on e.id = l.entry_id
      where a.kind = ${kind} and a.owner_id = ${ownerId}
    ), together as (
      select max(number) as number, sum(amount) as amount, (array_agg(balance order by number desc))[1] as balance,
        (array_agg(kind order by position))[1] as kind, source_id, min(posted_at) as at
      from mine group by idempotency_key, source_id
    )
    select coalesce(t.number, 0) as number, t.amount, t.balance, t.kind, t.at, h.amount as handed, h.share_rate,
      g.shop, k.first_name || ' ' || k.last_name as captain, s.name as by, clock_timestamp() as now,
      coalesce((select sum(amount) from mine), 0) as total
    from (select) as always
    left join (
      select * from together where ${before ?? null}::bigint is null or number < ${before ?? null}::bigint
      order by number desc limit ${PAGE + 1}
    ) t on true
    left join cash_handovers h on h.id = t.source_id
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
      ...{ shareRate: row.share_rate, shop: row.shop, captain: row.captain, by: row.by },
    })),
  };
}

export async function balanceStatement(db: Kysely<DB>, captainId: string, before?: string): Promise<Balance> {
  const account = { kind: 'captain_balance', ownerId: captainId } as const;
  const { rows, ...rest } = await linesOf(db, account, before);
  return {
    ...rest,
    lines: rows.map(
      ({ id, kind, amount, balanceAfter, at, shop }): BalanceLine => ({
        ...{ id, kind, amount, balanceAfter, at, shop },
      }),
    ),
  };
}

export async function agentStatement(
  db: Kysely<DB>,
  agentId: string,
  before?: string,
): Promise<AgentStatement> {
  const account = { kind: 'top_up_agent', ownerId: agentId } as const;
  const { rows, ...rest } = await linesOf(db, account, before);
  const lines = rows.map(({ handed, shareRate, shop: _, ...line }): AgentLine => {
    const isTopUp = line.kind === 'topUp' && handed !== null && shareRate !== null;
    return {
      ...line,
      // What was counted by hand, and not by how much the debt changed.
      amount: handed ?? line.amount,
      share: isTopUp ? (handed * shareRate) / 1_000 : null,
      shareRate: isTopUp ? shareRate : null,
      by: line.kind === 'settlement' ? line.by : null,
    };
  });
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
    .where('answered_at', '>=', dayOf(oldest))
    .where('answered_at', '<', sql<Date>`${dayOf(newest)} + interval '1 day'`)
    .groupBy(syrianDay)
    .orderBy(syrianDay, 'desc')
    .execute();
  return rows.map(({ day, took, share }) => ({ day, took: toAmount(took), share: toAmount(share) }));
}
