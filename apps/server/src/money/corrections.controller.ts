import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { idIn } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { ShownNumber } from '../rides/admin.ts';
import { numberOf } from '../rides/shapes.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { may } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';
import { Cash, Page } from './agent.controller.ts';
import { lastPayout, payoutIn } from './agent-home.ts';
import {
  ask,
  Closed,
  Correction,
  Decided,
  Decision,
  Decisions,
  decide,
  decideReport,
  decisions,
  NewCorrection,
  waitingCorrections,
  withdraw,
} from './corrections.ts';
import { cancel, writePayout } from './handovers.ts';
import { Balance, BalanceLine, Money, Payout } from './shapes.ts';
import { balanceStatement } from './statement.ts';

export const Alone = {
  alone: Money.describe('What this person may still move on this account today without somebody else.'),
  limit: Money.describe('The same at the start of a Syrian day.'),
  waiting: z.array(Correction).describe('What waits for the second person.'),
};
/** What `Alone` says about one account. */
export async function aloneOn(
  db: Kysely<DB>,
  person: Person,
  account: { captainId: string; withoutAgents?: boolean } | { agentId: string },
): Promise<{ alone: number; limit: number; waiting: Correction[] }> {
  const [kind, owner] =
    'captainId' in account ? ['captain_balance', account.captainId] : ['top_up_agent', account.agentId];
  const [{ rows }, limit, waiting] = await Promise.all([
    sql<{ alone: string }>`select left_alone(${kind}, ${owner}, ${person.id}) as alone`.execute(db),
    settingAt(db, 'manualEntryLimit'),
    waitingCorrections(db, account),
  ]);
  return { alone: toAmount(rows[0]?.alone ?? '0'), limit, waiting };
}

const AccountLine = BalanceLine.extend({
  isMarked: z.boolean().describe('Its ride carries a mark, so the commission can be given back from there.'),
  needsSecond: z
    .enum(['limit', 'captain', 'agent', 'share'])
    .nullable()
    .describe(
      'Why this person cannot take this hand-over back alone: it is above the limit, they have moved too much today for this captain or this agent, or the share of the agent brings it above the limit.',
    ),
}).meta({ id: 'AccountLine' });
type AccountLine = z.infer<typeof AccountLine>;
const CaptainAccount = z
  .object({
    ...Balance.shape,
    payout: Payout.nullable().describe('The last one, as long as it waits and for an hour after its end.'),
    lines: z.array(AccountLine).describe('The newest first.'),
    ...Alone,
  })
  .meta({ id: 'CaptainAccount' });
type CaptainAccount = z.infer<typeof CaptainAccount>;
const NewPayout = z.strictObject({ amount: Cash }).meta({ id: 'NewPayout' });
type NewPayout = z.infer<typeof NewPayout>;
const OnePayout = z.object({ payout: Payout.nullable() }).meta({ id: 'OnePayout' });
type OnePayout = z.infer<typeof OnePayout>;
const PolledPage = Page.extend({ byItself: ByItself });
type PolledPage = z.infer<typeof PolledPage>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
const Poll = () =>
  ApiQuery({ name: 'byItself', required: false, enum: ['true'], description: ByItself.description ?? '' });
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;

/** What the team puts right, and the cash that a captain gets back (S-022). */
@Controller('v1/admin')
export class CorrectionsController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  /** Beside `captains/:id/balance`, which stays with `readMoney`: support puts mistakes right here. */
  @Get('corrections/captains/:id/balance')
  @StaffOnly('correctBalances', 'readMoney')
  @OneId()
  @ApiOperation({ operationId: 'readCaptainAccount' })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @Poll()
  @ApiResponse({
    status: 200,
    description: 'The balance, and what may be done with it',
    standardSchema: CaptainAccount,
  })
  @Failure()
  async account(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: PolledPage }) { before }: PolledPage,
  ): Promise<CaptainAccount> {
    const captain = await this.#database
      .selectFrom('captains as k')
      .select(lastPayout('k.id').as('payout'))
      .where('k.id', '=', idIn(id))
      .executeTakeFirst();
    if (!captain) throw new ProblemError(404, 'not_found', 'No captain has this ID');
    const seesAgents = await may(this.#database, person.role, 'readMoney');
    const [statement, alone] = await Promise.all([
      balanceStatement(this.#database, id, before),
      aloneOn(this.#database, person, { captainId: id, withoutAgents: !seesAgents }),
    ]);
    const lines = await linesFor(this.#database, person, statement.lines, alone);
    return { ...statement, lines, payout: payoutIn(captain.payout), ...alone };
  }

  @Get('decisions')
  @StaffOnly('correctBalances', 'changeMoney')
  @ApiOperation({ operationId: 'readDecisions' })
  @Poll()
  @ApiResponse({
    status: 200,
    description: 'What waits for somebody of the team',
    standardSchema: Decisions,
  })
  @Failure()
  decisions(
    @Staff() person: Person,
    @Query({ schema: z.object({ byItself: ByItself }) }) _query: object,
  ): Promise<Decisions> {
    return decisions(this.#database, person);
  }

  @Post('corrections')
  @StaffOnly('correctBalances')
  @ApiOperation({ operationId: 'correct' })
  @ApiResponse({
    status: 201,
    description: 'Posted, or waiting for a second person',
    standardSchema: Closed,
  })
  @Failure()
  correct(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewCorrection }) asked: NewCorrection,
  ): Promise<Closed> {
    return this.#once(key, person, { correct: asked }, (trx) => ask(trx, asked, person));
  }

  @Post('corrections/:id/approve')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'approveCorrection' })
  @ApiResponse({ status: 200, description: 'Posted', standardSchema: Closed })
  @Failure()
  approve(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<Closed> {
    return this.#once(key, person, { approve: id }, (trx) => decide(trx, idIn(id), 'approve', person));
  }

  @Post('corrections/:id/refuse')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'refuseCorrection' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: Closed })
  @Failure()
  refuse(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<Closed> {
    return this.#once(key, person, { refuse: id }, (trx) => decide(trx, idIn(id), 'refuse', person));
  }

  @Post('corrections/:id/withdraw')
  @HttpCode(200)
  @StaffOnly('correctBalances')
  @OneId()
  @ApiOperation({ operationId: 'withdrawCorrection' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: Closed })
  @Failure()
  withdraw(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<Closed> {
    return this.#once(key, person, { withdraw: id }, (trx) => withdraw(trx, idIn(id), person));
  }

  @Post('non-payments/:id')
  @HttpCode(200)
  @StaffOnly('correctBalances')
  @OneId()
  @ApiOperation({ operationId: 'decideNonPayment' })
  @ApiResponse({ status: 200, description: 'The captain reads the answer', standardSchema: Decided })
  @Failure()
  decideReport(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Decision }) decision: Decision,
  ): Promise<Decided> {
    const asked = { nonPayment: id, decision };
    return this.#once(key, person, asked, (trx) => decideReport(trx, idIn(id), decision, person));
  }

  @Post('non-payments/:id/number')
  @HttpCode(200)
  @StaffOnly('correctBalances')
  @OneId()
  @ApiOperation({ operationId: 'showReportedNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The number of the customer', standardSchema: ShownNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<ShownNumber> {
    const row = await this.#database
      .selectFrom('non_payment_reports as n')
      .innerJoin('rides as r', 'r.id', 'n.ride_id')
      .innerJoin('customers as c', 'c.id', 'r.customer_id')
      .select(['r.id', 'r.number as ride', 'c.id as customer', 'c.number'])
      .where('n.id', '=', idIn(id))
      // Whoever has no ride to look at needs the number only as long as the question is open.
      .where('n.state', '=', 'sent')
      .executeTakeFirst();
    const number = row?.number;
    if (!row || !number) throw new ProblemError(404, 'not_found', 'No report waits here');
    // Without the number in the answer that is saved, or it would stay there for ever.
    await this.#once(key, person, { numberOfReport: id }, async (trx) => {
      const shown = { ride: numberOf(row.ride), whose: 'customer', person: row.customer };
      await writeLog(trx, { action: 'number_shown', subject: row.id, new: shown, ...by(person) });
      return {};
    });
    return { number };
  }

  @Post('captains/:id/payouts')
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'writePayout' })
  @ApiResponse({ status: 201, description: 'It waits for the captain', standardSchema: OnePayout })
  @Failure()
  payOut(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewPayout }) { amount }: NewPayout,
  ): Promise<OnePayout> {
    return this.#once(key, person, { payOut: id, amount }, async (trx) => {
      const handover = await writePayout(trx, { captainId: idIn(id), amount, staffId: person.id });
      const written = { action: 'payout_written', subject: id, new: { handover, amount } } as const;
      await writeLog(trx, { ...written, ...by(person) });
      return payoutOf(trx, id);
    });
  }

  @Post('payouts/:id/cancel')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'cancelPayout' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: OnePayout })
  @Failure()
  cancelPayout(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<OnePayout> {
    return this.#once(key, person, { cancelPayout: id }, async (trx) => {
      const row = await cancel(trx, idIn(id), { staffId: person.id, kind: 'payout' });
      const subject = row.captain_id as string;
      const written = {
        action: 'payout_cancelled',
        subject,
        new: { handover: id, amount: row.amount },
      } as const;
      await writeLog(trx, { ...written, ...by(person) });
      return payoutOf(trx, subject);
    });
  }

  #once<Answer extends object>(
    key: string,
    person: Person,
    asked: object,
    work: (trx: Transaction<DB>) => Promise<Answer>,
  ): Promise<Answer> {
    return once(this.#database, { key, staffId: person.id, asked }, work);
  }
}

/** The lines, with what whoever stands in the office has to know about each. */
async function linesFor(
  db: Kysely<DB>,
  person: Person,
  lines: BalanceLine[],
  { alone, limit }: { alone: number; limit: number },
): Promise<AccountLine[]> {
  const rides = lines.flatMap(({ ride }) => ride?.id ?? []);
  const handed = lines.flatMap(({ handoverId, takesBack }) => (takesBack ? [] : (handoverId ?? [])));
  const marked = rides.length
    ? await db
        .selectFrom('rides')
        .select('id')
        .where('id', 'in', rides)
        .where(sql<boolean>`cardinality(marks) > 0`)
        .execute()
    : [];
  // Taking a top-up back moves the amount on both accounts, and the share on the one of the agent besides.
  const moved = handed.length
    ? await db
        .selectFrom('cash_handovers')
        .select(['id', 'amount'])
        .select([
          sql<string>`amount + coalesce(amount * share_rate / 1000, 0)`.as('with_share'),
          sql<
            string | null
          >`case when kind = 'top_up' then left_alone('top_up_agent', agent_id, ${person.id}) end`.as(
            'alone_on_agent',
          ),
        ])
        .where('id', 'in', handed)
        .execute()
    : [];
  const secondFor = (row: (typeof moved)[number]): AccountLine['needsSecond'] => {
    const of = toAmount(row.amount);
    if (of > limit) return 'limit';
    if (of > alone) return 'captain';
    if (row.alone_on_agent === null || toAmount(row.with_share) <= toAmount(row.alone_on_agent)) return null;
    return toAmount(row.with_share) > limit ? 'share' : 'agent';
  };
  return lines.map((line) => {
    const row = line.takesBack ? undefined : moved.find(({ id }) => id === line.handoverId);
    return {
      ...line,
      isMarked: marked.some(({ id }) => id === line.ride?.id),
      needsSecond: row ? secondFor(row) : null,
    };
  });
}

async function payoutOf(db: Kysely<DB>, captainId: string): Promise<OnePayout> {
  const { payout } = await db
    .selectFrom('captains as k')
    .select(lastPayout('k.id').as('payout'))
    .where('k.id', '=', captainId)
    .executeTakeFirstOrThrow();
  return { payout: payoutIn(payout) };
}
