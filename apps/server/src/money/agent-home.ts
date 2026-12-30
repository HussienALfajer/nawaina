import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import { toAmount } from '../ledger/ledger.ts';
import { hasBegun, TOLD_FOR } from './captain-money.ts';
import type { State } from './handovers.ts';
import type { AgentHome, Payout, Settlement } from './shapes.ts';

export const agentNumber = (short: string | number) => `A-${String(short).padStart(2, '0')}`;

/** A time that PostgreSQL wrote into JSON, which carries a zone of its own. */
const moment = (at: string) => new Date(at).toISOString();
type InJson = { state: State; amount: number; createdAt: string; endsAt: string; endedAt: string | null };
const times = <Row extends InJson>(row: Row): Row => ({
  ...row,
  createdAt: moment(row.createdAt),
  endsAt: moment(row.endsAt),
  endedAt: row.endedAt && moment(row.endedAt),
});
const parts = sql`'id', h.id, 'state', handover_state(h.state, h.ends_at), 'amount', h.amount,
  'createdAt', h.created_at, 'endsAt', h.ends_at, 'endedAt',
  case when h.answered_at is null and h.ends_at <= clock_timestamp() then h.ends_at else h.answered_at end,
  'isOutdated', was_outdated(h)`;
/** Nothing any more once somebody has taken the last one back: «وصل تأكيده» would then be wrong. */
const told = sql`case when not is_taken_back(h.id) then json_build_object(${parts}, 'by', s.name) end`;
const isTold = sql`coalesce(h.answered_at, h.ends_at) > clock_timestamp() - ${TOLD_FOR}`;

/** The last settlement of the agent in this row, for the page of the agent and for the panel. */
export const lastSettlement = (agentId: string) => sql<InJson | null>`(
  select ${told}
  from cash_handovers h join staff s on s.id = h.written_by
  where h.agent_id = ${sql.ref(agentId)} and h.kind = 'settlement' and ${isTold}
  order by h.created_at desc limit 1)`;
export const settlementIn = (value: unknown): Settlement | null =>
  value ? times(value as Settlement & InJson) : null;
/** The same of the captain in this row, for the panel. */
export const lastPayout = (captainId: string) => sql<InJson | null>`(
  select ${told}
  from cash_handovers h join staff s on s.id = h.written_by
  where h.captain_id = ${sql.ref(captainId)} and h.kind = 'payout' and ${isTold}
  order by h.created_at desc limit 1)`;
export const payoutIn = (value: unknown): Payout | null => (value ? times(value as Payout & InJson) : null);

/** Everything in one statement, so that what is owed and what was confirmed belong to one moment. */
export async function agentHomeOf(db: Kysely<DB>, agentId: string): Promise<AgentHome> {
  const row = await db
    .selectFrom('agents as g')
    .select(['g.id', 'g.short_number', 'g.shop', 'g.address', 'g.number', 'g.is_active'])
    .select(['g.opens_at', 'g.closes_at', 'g.closed_day'])
    .select([
      sql<Date>`clock_timestamp()`.as('now'),
      sql<number>`coalesce(g.own_share, setting_at('agentShare')::text::integer)`.as('share'),
      sql<string>`owed_by(g.id)`.as('owes'),
      sql<Date | null>`owed_since(g.id)`.as('owed_since'),
      sql<number>`setting_at('settlementDays')::text::integer`.as('settlement_days'),
      sql<number>`setting_at('topUpMax')::text::integer`.as('top_up_max'),
      sql<number>`setting_at('handoverMinutes')::text::integer`.as('handover_minutes'),
      sql<boolean>`setting_at('topUpsOpen')::text::boolean`.as('is_open'),
      sql<string | null>`setting_at('supportPhone') #>> '{}'`.as('support_phone'),
      hasBegun.as('has_begun'),
      sql<Date | null>`last.at`.as('last_settled_at'),
      sql<string>`(select coalesce(sum(t.amount), 0) from cash_handovers t where t.agent_id = g.id
        and t.kind = 'top_up' and t.state = 'confirmed' and not is_taken_back(t.id)
          and t.answered_at > coalesce(last.at, '-infinity'))`.as('took'),
      sql<string>`(select coalesce(sum(t.amount * t.share_rate / 1000), 0) from cash_handovers t
        where t.agent_id = g.id and t.kind = 'top_up' and t.state = 'confirmed' and not is_taken_back(t.id)
          and t.answered_at > coalesce(last.at, '-infinity'))`.as('kept'),
      sql<(AgentHome['topUps'][number] & InJson)[]>`(
        select coalesce(json_agg(json_build_object(${parts}, 'share', h.amount * h.share_rate / 1000,
            'shareRate', h.share_rate, 'captain', json_build_object('id', k.id, 'firstName', k.first_name,
              'lastName', k.last_name, 'vehicleType', k.vehicle_type, 'model', k.model, 'colour', k.colour,
              'plate', k.plate)) order by h.created_at desc), '[]')
        from cash_handovers h join captains k on k.id = h.captain_id
        where h.agent_id = g.id and h.kind = 'top_up' and ${isTold})`.as('top_ups'),
      lastSettlement('g.id').as('settlement'),
    ])
    .innerJoinLateral(
      sql<{ at: Date | null }>`(select max(s.answered_at) as at from cash_handovers s
        where s.agent_id = g.id and s.kind = 'settlement' and s.state = 'confirmed'
          and not is_taken_back(s.id))`.as('last'),
      (join) => join.onTrue(),
    )
    .where('g.id', '=', agentId)
    .executeTakeFirstOrThrow();
  const [owes, took, share] = [toAmount(row.owes), toAmount(row.took), toAmount(row.kept)];
  const settleBy = settleByOf(row.owed_since, row.settlement_days);
  return {
    now: row.now.toISOString(),
    agent: {
      ...{ id: row.id, number: agentNumber(row.short_number), shop: row.shop, address: row.address },
      ...{ phone: row.number, opensAt: row.opens_at, closesAt: row.closes_at, closedDay: row.closed_day },
      ...{ share: row.share, isActive: row.is_active },
    },
    owes,
    since: { before: owes - (took - share), took, share },
    settleBy: settleBy?.toISOString() ?? null,
    isLate: settleBy !== null && settleBy <= row.now,
    settlementDays: row.settlement_days,
    lastSettledAt: row.last_settled_at?.toISOString() ?? null,
    topUpMax: row.top_up_max,
    topUpsOpen: row.is_open,
    hasBegun: row.has_begun,
    handoverMinutes: row.handover_minutes,
    supportPhone: row.support_phone,
    topUps: row.top_ups.map(times),
    settlement: settlementIn(row.settlement),
  };
}

/** Until when the oldest cash that the agent still has belongs in our office (D-032). */
export const settleByOf = (owedSince: Date | null, days: number): Date | null =>
  owedSince && new Date(owedSince.getTime() + days * 24 * 60 * 60_000);
