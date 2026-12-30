import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { toAmount } from '../ledger/ledger.ts';
import type { State } from './handovers.ts';
import type { CaptainMoney, Shops } from './shapes.ts';

/** How long both sides still see how a hand-over ended. */
export const TOLD_FOR = sql`interval '1 hour'`;
/** Whether anybody was ever topped up: what closed means before the first one is another sentence. */
export const hasBegun = sql<boolean>`exists (
  select from cash_handovers where kind = 'top_up' and state = 'confirmed')`;

/** In one statement, so that a confirmed hand-over never stands beside the balance from before it. */
export async function captainMoneyOf(db: Kysely<DB>, captainId: string): Promise<CaptainMoney> {
  const { rows } = await sql<{
    balance: string;
    is_open: boolean;
    has_begun: boolean;
    id: string | null;
    state: State;
    amount: string;
    created_at: Date;
    ends_at: Date;
    ended_at: Date | null;
    shop: string;
  }>`
    select coalesce((
        select -b.amount from ledger_accounts a join ledger_balances b on b.account_id = a.id
        where a.kind = 'captain_balance' and a.owner_id = me.id
      ), 0)::text as balance,
      setting_at('topUpsOpen')::text::boolean as is_open, ${hasBegun} as has_begun, h.*
    from (select ${captainId}::uuid as id) as me
    left join lateral (
      select h.id, handover_state(h.state, h.ends_at) as state, h.amount::text as amount, h.created_at, h.ends_at,
        case when h.answered_at is null and h.ends_at <= clock_timestamp() then h.ends_at else h.answered_at end
          as ended_at, g.shop
      from cash_handovers h join agents g on g.id = h.agent_id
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
          createdAt: row.created_at.toISOString(),
          endsAt: row.ends_at.toISOString(),
          endedAt: row.ended_at?.toISOString() ?? null,
        }
      : null,
  };
}

/** Whoever tops up at the moment. A stopped agent is not among them. */
export async function shopsOf(db: Kysely<DB>): Promise<Shops> {
  const rows = await db
    .selectFrom('agents')
    .select(['id', 'shop', 'address', 'opens_at', 'closes_at', 'closed_day', 'number'])
    .where('is_active', '=', true)
    .orderBy('shop')
    .orderBy('id')
    .execute();
  return {
    now: new Date().toISOString(),
    agents: rows.map((row) => ({
      ...{ id: row.id, shop: row.shop, address: row.address, phone: row.number },
      ...{ opensAt: row.opens_at, closesAt: row.closes_at, closedDay: row.closed_day },
    })),
  };
}
