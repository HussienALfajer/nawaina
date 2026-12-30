// What the panel reads and changes about agents and money (F045, F113).
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { matching } from '../captains/captain.controller.ts';
import { captainNumber } from '../captains/shapes.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { agentNumber, lastSettlement, settleByOf, settlementIn } from './agent-home.ts';
import { Moment, Money, type PanelAgent } from './shapes.ts';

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
        where s.agent_id = g.id and s.kind = 'settlement' and s.state = 'confirmed')`.as('last_settled_at'),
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
  show: z.enum(['belowZero']).optional(),
  before: z
    .string()
    .regex(/^-?\d{1,15}_\d{1,15}$/)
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
          })
          .meta({ id: 'CaptainBalance' }),
      )
      .describe('Whoever owes most stands first.'),
    counts: z.object({ all: z.int(), belowZero: z.int() }).meta({ id: 'BalanceCounts' }),
    next: z.string().nullable().describe('For `before`, to read on. Null at the end.'),
  })
  .meta({ id: 'MoneyPage' });
export type MoneyPage = z.infer<typeof MoneyPage>;

export async function moneyPage(db: Kysely<DB>, { find, show, before }: MoneyQuery): Promise<MoneyPage> {
  const balances = db
    .selectFrom('captains as k')
    .leftJoin('ledger_accounts as a', (join) =>
      join.on('a.kind', '=', 'captain_balance').onRef('a.owner_id', '=', 'k.id'),
    )
    .leftJoin('ledger_balances as b', 'b.account_id', 'a.id');
  const balance = sql<string>`coalesce(-b.amount, 0)`;
  const [after, short] = before?.split('_') ?? [];
  const [found, sums, check, agents] = await Promise.all([
    balances
      .select(['k.id', 'k.short_number', 'k.first_name', 'k.last_name', 'k.model', 'k.plate'])
      .select([
        balance.as('balance'),
        sql<Date | null>`(select max(h.answered_at) from cash_handovers h
          where h.captain_id = k.id and h.state = 'confirmed')`.as('last_top_up_at'),
      ])
      .$if(find.trim() !== '', (query) => query.where(matching(find)))
      .$if(show === 'belowZero', (query) => query.where(balance, '<', '0'))
      .$if(after !== undefined, (query) =>
        query.where(sql<boolean>`(${balance}, k.short_number) > (${after}::bigint, ${short}::bigint)`),
      )
      .orderBy(balance)
      .orderBy('k.short_number')
      .limit(PAGE + 1)
      .execute(),
    balances
      .select([
        sql<string>`coalesce(sum(${balance}), 0)`.as('captains'),
        sql<number>`count(*)::int`.as('all'),
        sql<number>`(count(*) filter (where ${balance} < 0))::int`.as('below_zero'),
        sql<string>`(select coalesce(sum(o.amount), 0) from ledger_accounts t join ledger_balances o on o.account_id = t.id
          where t.kind = 'top_up_agent')`.as('agents'),
        earned(midnight).as('today'),
        earned(sql`${midnight} - interval '1 day'`, midnight).as('yesterday'),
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
    },
    check: check ? { at: check.ended_at.toISOString(), isRight: check.is_right } : null,
    captains: page.map((row) => ({
      ...{ id: row.id, number: captainNumber(row.short_number), name: `${row.first_name} ${row.last_name}` },
      ...{ model: row.model, plate: row.plate, balance: toAmount(row.balance) },
      lastTopUpAt: row.last_top_up_at?.toISOString() ?? null,
    })),
    counts: { all: sums.all, belowZero: sums.below_zero },
    next: found.length > PAGE && last ? `${last.balance}_${last.short_number}` : null,
  };
}
/** What our account of commissions got from one moment to another, less what was given back. */
const earned = (from: ReturnType<typeof sql>, to = sql`'infinity'::timestamptz`) => sql<string>`(
  select coalesce(-sum(l.amount), 0) from ledger_entries e join ledger_lines l on l.entry_id = e.id
    join ledger_accounts c on c.id = l.account_id
  where c.kind = 'commission_earned' and e.posted_at >= ${from} and e.posted_at < ${to})`;

export const OfficeCash = z
  .object({
    day: z.iso.date(),
    total: Money.describe('What must be in the box from this Syrian day.'),
    settlements: z.array(
      z
        .object({
          id: z.uuid(),
          agentId: z.uuid(),
          shop: z.string(),
          amount: Money,
          by: z.string(),
          at: Moment,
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
    .innerJoin('agents as g', 'g.id', 'h.agent_id')
    .innerJoin('staff as s', 's.id', 'h.written_by')
    .select(['h.id', 'h.agent_id', 'g.shop', 'h.amount', 's.name', 'h.answered_at'])
    .where('h.kind', '=', 'settlement')
    .where('h.state', '=', 'confirmed')
    .where('h.answered_at', '>=', midnight)
    .orderBy('h.answered_at', 'desc')
    .execute();
  const settlements = rows.map((row) => ({
    ...{ id: row.id, agentId: row.agent_id, shop: row.shop, amount: toAmount(row.amount), by: row.name },
    at: (row.answered_at as Date).toISOString(),
  }));
  return { day, total: settlements.reduce((sum, { amount }) => sum + amount, 0), settlements };
}
