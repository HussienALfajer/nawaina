// What the panel reads and changes about agents and money (F045, F113).
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { matching } from '../captains/captain.controller.ts';
import { captainNumber, fullName } from '../captains/shapes.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { agentNumber, lastSettlement, settleByOf, settlementIn } from './agent-home.ts';
import { Moment, Money, type PanelAgent, type Standing, StandingState } from './shapes.ts';

const midnight = sql<Date>`date_trunc('day', clock_timestamp(), 'Asia/Damascus')`;

export async function panelAgents(db: Kysely<DB>, id?: string): Promise<PanelAgent[]> {
  const rows = await db
    .selectFrom('agents as g')
    .leftJoin('staff as p', 'p.id', 'g.staff_id')
    .selectAll('g')
    .select([
      'p.name as staff_name',
      sql<Date>`clock_timestamp()`.as('now'),
      sql<number>`coalesce(g.own_share, setting_at('agentShare')::text::integer)`.as('share'),
      sql<string>`owed_by(g.id)`.as('owes'),
      sql<Date | null>`owed_since(g.id)`.as('owed_since'),
      sql<number>`setting_at('settlementDays')::text::integer`.as('settlement_days'),
      sql<Date | null>`(select max(s.answered_at) from cash_handovers s
        where s.agent_id = g.id and s.kind = 'settlement' and s.state = 'confirmed' and not is_taken_back(s.id))`.as(
        'last_settled_at',
      ),
      lastSettlement('g.id').as('settlement'),
    ])
    .$if(id !== undefined, (query) => query.where('g.id', '=', id as string))
    .orderBy('g.short_number')
    .execute();
  const agents = rows.map((row): PanelAgent => {
    const settleBy = settleByOf(row.owed_since, row.settlement_days);
    return {
      ...{ id: row.id, number: agentNumber(row.short_number), shop: row.shop, phone: row.number },
      ...{ address: row.address, opensAt: row.opens_at, closesAt: row.closes_at, closedDay: row.closed_day },
      ...{ share: row.share, ownShare: row.own_share, isActive: row.is_active, version: row.version },
      staff: row.staff_id ? { id: row.staff_id, name: row.staff_name ?? '' } : null,
      owes: toAmount(row.owes),
      settleBy: settleBy?.toISOString() ?? null,
      isLate: settleBy !== null && settleBy <= row.now,
      lastSettledAt: row.last_settled_at?.toISOString() ?? null,
      settlement: settlementIn(row.settlement),
    };
  });
  // Whoever is late stands first.
  return agents.sort((one, other) => Number(other.isLate) - Number(one.isLate));
}
export async function panelAgent(db: Kysely<DB>, id: string): Promise<PanelAgent> {
  const [agent] = await panelAgents(db, id);
  if (!agent) throw new ProblemError(404, 'not_found', 'No agent has this ID');
  return agent;
}

const PAGE = 100;
export const MoneyQuery = z.object({
  find: z.string().max(80).default(''),
  show: z.enum(['paused', 'belowZero', 'low']).optional(),
  before: z
    .string()
    .regex(/^\d_-?\d{1,15}_\d{1,15}$/)
    .optional(),
});
export type MoneyQuery = z.infer<typeof MoneyQuery>;
export const MoneyPage = z
  .object({
    sums: z
      .object({
        captains: Money.describe('What captains have with us. It is theirs.'),
        agents: Money.describe('What agents still hand over.'),
        lateAgents: z.int(),
        commissionToday: Money.describe('On the Syrian day.'),
        commissionYesterday: Money,
        wouldBeToday: Money.describe('Of the rides of today that were free, what they would have cost.'),
      })
      .meta({ id: 'MoneySums' }),
    check: z
      .object({ at: Moment, isRight: z.boolean() })
      .meta({ id: 'BooksCheck' })
      .nullable()
      .describe('The last comparison of every balance with its lines (MON-14).'),
    captains: z
      .array(
        z
          .object({
            id: z.uuid(),
            number: z.string(),
            name: z.string(),
            model: z.string(),
            plate: z.string(),
            balance: Money,
            lastTopUpAt: Moment.nullable(),
            state: StandingState,
            commissionToday: Money,
          })
          .meta({ id: 'CaptainBalance' }),
      )
      .describe('Whoever is paused stands first, then below zero, then low. Among them whoever owes most.'),
    counts: z
      .object({ all: z.int(), paused: z.int(), belowZero: z.int().describe('And not paused.'), low: z.int() })
      .meta({ id: 'BalanceCounts' }),
    terms: z
      .object({ isFree: z.boolean(), freeUntil: Moment.nullable() })
      .meta({ id: 'MoneyTerms' })
      .describe('Whether anything is taken now, and from when on if not.'),
    next: z.string().nullable().describe('For `before`, to read on. Null at the end.'),
  })
  .meta({ id: 'MoneyPage' });
export type MoneyPage = z.infer<typeof MoneyPage>;

export async function moneyPage(db: Kysely<DB>, { find, show, before }: MoneyQuery): Promise<MoneyPage> {
  // Below zero also says so while nothing is taken, because what is owed is owed.
  // Nobody waits for a captain who has left, so nothing of theirs is low or paused.
  const state = sql<
    Standing['state']
  >`case when k.gone_at is null then s.state when s.balance < 0 then 'belowZero'
    else 'enough' end`;
  const rank = sql<number>`case when ${state} = 'paused' then 0 when s.balance < 0 then 1 when ${state} = 'low' then 2
    else 3 end`;
  /** Whoever has left stays in the sums, and in the list only as long as something is on the account. */
  const isListed = sql<boolean>`(k.gone_at is null or s.balance <> 0)`;
  const standing = db
    .selectFrom('captains as k')
    .innerJoinLateral(
      sql<{ balance: string; state: Standing['state'] }>`standing_of(k.id)`.as<'s'>(sql`s`),
      (join) => join.onTrue(),
    );
  const [group, after, short] = before?.split('_') ?? [];
  const [found, sums, check, agents] = await Promise.all([
    standing
      .select(['k.id', 'k.short_number', 'k.first_name', 'k.last_name', 'k.model', 'k.plate'])
      .select(['s.balance', state.as('state'), rank.as('rank')])
      .where(isListed)
      .select([
        sql<string>`commissions_between(k.id, ${today}, ${today}, false)`.as('commission_today'),
        sql<Date | null>`(select max(h.answered_at) from cash_handovers h
          where h.captain_id = k.id and h.kind = 'top_up' and h.state = 'confirmed' and not is_taken_back(h.id))`.as(
          'last_top_up_at',
        ),
      ])
      .$if(find.trim() !== '', (query) => query.where(matching(find)))
      .$if(show !== undefined, (query) => query.where(rank, '=', RANKS[show as keyof typeof RANKS]))
      .$if(group !== undefined, (query) =>
        query.where(
          sql<boolean>`(${rank}, s.balance, k.short_number) > (${group}::int, ${after}::bigint, ${short}::bigint)`,
        ),
      )
      .orderBy(rank)
      .orderBy('s.balance')
      .orderBy('k.short_number')
      .limit(PAGE + 1)
      .execute(),
    standing
      .select([
        sql<string>`coalesce(sum(s.balance), 0)`.as('captains'),
        sql<number>`(count(*) filter (where ${isListed}))::int`.as('all'),
        sql<number>`(count(*) filter (where ${rank} = 0))::int`.as('paused'),
        sql<number>`(count(*) filter (where ${rank} = 1))::int`.as('below_zero'),
        sql<number>`(count(*) filter (where ${rank} = 2))::int`.as('low'),
        sql<string>`(select coalesce(sum(o.amount), 0) from ledger_accounts t join ledger_balances o on o.account_id = t.id
          where t.kind = 'top_up_agent')`.as('agents'),
        earnedOn(today).as('today'),
        earnedOn(sql`${today} - 1`).as('yesterday'),
        sql<string>`(select coalesce(sum(c.amount), 0) from ride_commissions c join commission_terms t on t.id = c.terms_id
          where c.day = ${today} and t.is_waived)`.as('would_be'),
        sql<boolean>`(terms_at()).is_waived`.as('is_free'),
        sql<Date | null>`free_until()`.as('free_until'),
      ])
      .executeTakeFirstOrThrow(),
    db
      .selectFrom('ledger_checks')
      .select(['ended_at', sql<boolean>`differences = '[]'`.as('is_right')])
      .orderBy('number', 'desc')
      .limit(1)
      .executeTakeFirst(),
    panelAgents(db),
  ]);
  const page = found.slice(0, PAGE);
  const last = page.at(-1);
  return {
    sums: {
      captains: toAmount(sums.captains),
      agents: toAmount(sums.agents),
      lateAgents: agents.filter(({ isLate }) => isLate).length,
      commissionToday: toAmount(sums.today),
      commissionYesterday: toAmount(sums.yesterday),
      wouldBeToday: toAmount(sums.would_be),
    },
    check: check ? { at: check.ended_at.toISOString(), isRight: check.is_right } : null,
    captains: page.map((row) => ({
      ...{
        id: row.id,
        number: captainNumber(row.short_number),
        name: fullName(row.first_name, row.last_name),
      },
      ...{ model: row.model, plate: row.plate, balance: toAmount(row.balance), state: row.state },
      commissionToday: toAmount(row.commission_today),
      lastTopUpAt: row.last_top_up_at?.toISOString() ?? null,
    })),
    counts: { all: sums.all, paused: sums.paused, belowZero: sums.below_zero, low: sums.low },
    terms: { isFree: sums.is_free, freeUntil: sums.free_until?.toISOString() ?? null },
    next: found.length > PAGE && last ? `${last.rank}_${last.balance}_${last.short_number}` : null,
  };
}
const RANKS = { paused: 0, belowZero: 1, low: 2 } as const;
const today = sql`(clock_timestamp() at time zone 'Asia/Damascus')::date`;
/**
 * What our account of commissions got for the rides of a day, less what was given back. A ride counts on the day of its
 * offer, like everywhere, so nothing of a day was posted before it.
 */
const earnedOn = (day: ReturnType<typeof sql>) => sql<string>`(
  select coalesce(-sum(l.amount), 0) from ledger_entries e join ledger_lines l on l.entry_id = e.id
    join ledger_accounts a on a.id = l.account_id
    left join ledger_entries o on o.id = e.reverses_entry_id
    left join ride_commissions c on c.ride_id = coalesce(o.source_id, e.source_id)
  where a.kind = 'commission_earned' and e.posted_at >= (${day})::timestamp at time zone 'Asia/Damascus'
    and coalesce(c.day, (coalesce(o.posted_at, e.posted_at) at time zone 'Asia/Damascus')::date) = ${day})`;

export const OfficeCash = z
  .object({
    day: z.iso.date(),
    total: Money.describe(
      'What must be in the box from this Syrian day. Below zero more went out than came in.',
    ),
    settlements: z.array(
      z
        .object({
          id: z.uuid(),
          kind: z.enum(['settlement', 'payout']),
          agentId: z.uuid().nullable(),
          shop: z.string().describe('Who brought it. Empty with a payout.'),
          captain: z.string().nullable().describe('Who took it home, with a payout.'),
          amount: Money.describe('Below zero it left the box.'),
          by: z.string(),
          at: Moment,
          isTakenBack: z.boolean().describe('It was written wrongly, and is not in the sum.'),
        })
        .meta({ id: 'CashFromAgent' }),
    ),
  })
  .meta({ id: 'OfficeCash' });
export type OfficeCash = z.infer<typeof OfficeCash>;

export async function officeCash(db: Kysely<DB>): Promise<OfficeCash> {
  const { rows: days } = await sql<{ day: string }>`
    select to_char(clock_timestamp() at time zone 'Asia/Damascus', 'YYYY-MM-DD') as day`.execute(db);
  const day = days[0]?.day ?? '';
  const rows = await db
    .selectFrom('cash_handovers as h')
    .leftJoin('agents as g', 'g.id', 'h.agent_id')
    .leftJoin('captains as k', 'k.id', 'h.captain_id')
    .innerJoin('staff as s', 's.id', 'h.written_by')
    .select(['h.id', 'h.kind', 'h.agent_id', 'g.shop', 'h.amount', 's.name', 'h.answered_at'])
    .select(['k.first_name', 'k.last_name', sql<boolean>`is_taken_back(h.id)`.as('is_taken_back')])
    .where('h.kind', 'in', ['settlement', 'payout'])
    .where('h.state', '=', 'confirmed')
    .where('h.answered_at', '>=', midnight)
    .orderBy('h.answered_at', 'desc')
    .execute();
  const settlements = rows.map((row) => ({
    ...{ id: row.id, kind: row.kind as 'settlement', agentId: row.agent_id, shop: row.shop ?? '' },
    captain: row.kind === 'payout' ? fullName(row.first_name, row.last_name) : null,
    amount: row.kind === 'payout' ? -toAmount(row.amount) : toAmount(row.amount),
    ...{ by: row.name, isTakenBack: row.is_taken_back },
    at: (row.answered_at as Date).toISOString(),
  }));
  const counted = settlements.filter(({ isTakenBack }) => !isTakenBack);
  return { day, total: counted.reduce((sum, { amount }) => sum + amount, 0), settlements };
}
