import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { toAmount } from '../ledger/ledger.ts';
import type { State } from './handovers.ts';
import type { CaptainMoney, Shops, Standing } from './shapes.ts';

/** How long both sides still see how a hand-over ended. */
export const TOLD_FOR = sql`interval '1 hour'`;
/** Whether anybody was ever topped up: what closed means before the first one is another sentence. */
export const hasBegun = sql<boolean>`exists (
  select from cash_handovers where kind = 'top_up' and state = 'confirmed')`;

export type StandingRow = {
  standing: Standing['state'];
  covers: number | null;
  margin: string;
  free_until: Date | null;
};
/** Of the captain whose ID is in the column `id` of the alias `me`. */
export const standingColumns = sql`s.state as standing, s.covers, t.margin::text as margin, free_until() as free_until`;
export const standingTables = sql`cross join lateral standing_of(me.id) s cross join terms_at() t`;
export const standingIn = (row: StandingRow): Standing => ({
  ...{ state: row.standing, covers: row.covers, margin: toAmount(row.margin) },
  freeUntil: row.free_until?.toISOString() ?? null,
});

/** In one statement, so that a confirmed hand-over never stands beside the balance from before it. */
export async function captainMoneyOf(db: Kysely<DB>, captainId: string): Promise<CaptainMoney> {
  const { rows } = await sql<
    StandingRow & {
      balance: string;
      is_open: boolean;
      has_begun: boolean;
      id: string | null;
      state: State;
      amount: string;
      created_at: Date;
      ends_at: Date;
      ended_at: Date | null;
      kind: string;
      shop: string;
      by: string | null;
      is_outdated: boolean;
    }
  >`
    select s.balance::text as balance, ${standingColumns},
      setting_at('topUpsOpen')::text::boolean as is_open, ${hasBegun} as has_begun, h.*
    from (select ${captainId}::uuid as id) as me ${standingTables}
    left join lateral (
      select h.id, handover_state(h.state, h.ends_at) as state, h.amount::text as amount, h.created_at, h.ends_at,
        case when h.answered_at is null and h.ends_at <= clock_timestamp() then h.ends_at else h.answered_at end
          as ended_at, h.kind, was_outdated(h) as is_outdated, split_part(s.name, ' ', 1) as by,
        -- A payout is counted out in our office, which is an agent like the shops.
        coalesce(g.shop, (select shop from agents where staff_id is not null and is_active order by short_number limit 1),
          '') as shop
      from cash_handovers h left join agents g on g.id = h.agent_id
        left join staff s on s.id = h.written_by and h.kind = 'payout'
      where h.captain_id = me.id and coalesce(h.answered_at, h.ends_at) > clock_timestamp() - ${TOLD_FOR}
      order by h.created_at desc limit 1
    ) h on true`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('One row always comes back');
  return {
    balance: toAmount(row.balance),
    topUpsOpen: row.is_open,
    hasBegun: row.has_begun,
    handover: row.id
      ? {
          ...{ id: row.id, state: row.state, amount: toAmount(row.amount), shop: row.shop },
          ...{ kind: row.kind === 'payout' ? 'payout' : 'topUp', by: row.by, isOutdated: row.is_outdated },
          createdAt: row.created_at.toISOString(),
          endsAt: row.ends_at.toISOString(),
          endedAt: row.ended_at?.toISOString() ?? null,
        }
      : null,
    standing: standingIn(row),
  };
}

/** Whoever tops up at the moment. A stopped agent is not among them. */
export async function shopsOf(db: Kysely<DB>): Promise<Shops> {
  const rows = await db
    .selectFrom('agents')
    .select(['id', 'shop', 'address', 'opens_at', 'closes_at', 'closed_day', 'number', 'staff_id'])
    .where('is_active', '=', true)
    .orderBy('shop')
    .orderBy('id')
    .execute();
  return {
    now: new Date().toISOString(),
    agents: rows.map((row) => ({
      ...{ id: row.id, shop: row.shop, address: row.address, phone: row.number },
      ...{ opensAt: row.opens_at, closesAt: row.closes_at, closedDay: row.closed_day },
      ...(row.staff_id !== null && { isOffice: true }),
    })),
  };
}
