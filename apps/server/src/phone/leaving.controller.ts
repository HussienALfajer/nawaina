// Whoever wants to leave deletes the account in the app (F018), and whoever agreed to an older text about their data is
// asked again. What is emptied, and in which order, is in the function `delete_account` of the database (0020).
import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { asProblem } from '../database/refusal.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { holdCaptain, withCaptain } from '../rides/hold-captain.ts';
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import { notFound } from '../rides/ride.ts';
import { Money } from '../rides/shapes.ts';
import { Secrets } from '../staff/secrets.ts';
import type { PhoneApp } from './channel.ts';
import { lockFor } from './codes.ts';
import { CONSENTS, NEWEST_CONSENT } from './consent.ts';
import { notACaptain, PhoneSessions, signedOut } from './sessions.ts';
import { markOf } from './suspended-numbers.ts';

const Moment = z.iso.datetime();
const Blocked = z
  .object({
    reason: z
      .enum(['ride', 'alarm', 'handover', 'correction', 'complaint', 'recent_ride', 'balance'])
      .describe('Treat an unknown one like `recent_ride` without a day.'),
    rideAt: Moment.nullish().describe(
      'When the last ride ended, if a customer may still complain about it. Without it something else has to end first.',
    ),
    from: Moment.nullish().describe('From when it works, as far as this is known.'),
    rideId: z.uuid().nullish(),
    ride: z.string().nullish().describe('Its number for people, such as N-1041.'),
    caseId: z.uuid().nullish().describe('The hand-over or the complaint.'),
    case: z.string().nullish().describe('The number of the complaint, such as S-1041.'),
    isMine: z.boolean().nullish().describe('Whether this person wrote the complaint.'),
    canAnswer: z.boolean().nullish().describe('Whether the complaint waits for an answer of this person.'),
    answerBy: Moment.nullish().describe('Until when our team answers the complaint.'),
  })
  .meta({ id: 'DeletionBlocked' });
const Deletion = z
  .object({
    blocked: Blocked.nullable().describe('What stands in the way, the first of it.'),
    discount: Money.describe('Of a customer: it is lost with the account.'),
    refund: Money.describe('Of a captain: what was paid in and comes back in cash first.'),
    rest: Money.describe(
      'Of a captain: what is left of the paid in cash below a whole ten. It is lost, too.',
    ),
    gifts: Money.describe('Of a captain: what is lost with the account.'),
    debt: Money.describe('Of a captain: it stays in our books, without a name.'),
    penalties: Money.optional().describe(
      'Of a captain: what customers still owe. It is lost with the account. Older servers send none.',
    ),
    isSuspended: z.boolean().describe('The number then stays suspended for a year.'),
  })
  .meta({ id: 'Deletion' });
type Deletion = z.infer<typeof Deletion>;

const Consent = z
  .object({
    agreed: z.string().describe('The newest version that this customer has agreed to.'),
    current: z.string().describe('Newer than `agreed`: ask once, and send the answer.'),
  })
  .meta({ id: 'ConsentOfMe' });
type Consent = z.infer<typeof Consent>;
const Agreeing = z
  .object({ version: z.string().refine((version) => Object.hasOwn(CONSENTS, version), 'No such version') })
  .meta({ id: 'AgreeingAgain' });
type Agreeing = z.infer<typeof Agreeing>;

/** Another request had what this one needed, or changed the number. Nothing was done, so it begins again. */
const AGAIN = new Set(['40001', '40P01']);
const TRIES = 5;

type Moments = 'from' | 'answerBy' | 'rideAt';
type Row = {
  blocked: (Omit<z.infer<typeof Blocked>, Moments> & Partial<Record<Moments, string | null>>) | null;
  discount: string;
  refund: string;
  paid_in: string;
  penalties: string;
  balance: string;
  is_suspended: boolean;
  number: string | null;
};
const iso = (at: string | null | undefined) => (at ? new Date(at).toISOString() : null);

@Controller('v1/me')
export class LeavingController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#secrets = secrets;
  }

  @Get('deletion')
  @ForPhones()
  @ApiOperation({ operationId: 'getDeletion' })
  @ApiResponse({ status: 200, description: 'What the sheet says before it', standardSchema: Deletion })
  async deletion(@Bearer() token: string | undefined): Promise<Deletion> {
    const { id, app } = await this.#person(token);
    const { rows } = await sql<Row>`select what_blocks_a_deletion(${app}, ${id}) as blocked,
      case ${app}::text when 'customer' then discount_of(${id}) else 0 end::text as discount,
      case ${app}::text when 'captain' then refundable(${id}) else 0 end::text as refund,
      case ${app}::text when 'captain' then paid_in_left(${id}) else 0 end::text as paid_in,
      case ${app}::text when 'captain' then (select coalesce(sum(amount), 0) from ride_penalties
        where captain_id = ${id} and closed_at is null) else 0 end::text as penalties,
      coalesce((select -b.amount from ledger_accounts a join ledger_balances b on b.account_id = a.id
        where a.kind = 'captain_balance' and a.owner_id = ${id}), 0)::text as balance,
      is_customer_suspended(${id})
        or exists (select from suspensions where captain_id = ${id} and ended_at is null) as is_suspended`.execute(
      this.#database,
    );
    const { blocked, is_suspended: isSuspended, ...amounts } = rows[0] as Row;
    const [refund, paidIn, balance] = [amounts.refund, amounts.paid_in, amounts.balance].map(Number) as [
      number,
      number,
      number,
    ];
    return {
      blocked: blocked && {
        ...blocked,
        ...{ from: iso(blocked.from), answerBy: iso(blocked.answerBy), rideAt: iso(blocked.rideAt) },
      },
      discount: Number(amounts.discount),
      penalties: Number(amounts.penalties),
      ...{
        refund,
        rest: paidIn - refund,
        gifts: Math.max(0, balance - paidIn),
        debt: Math.max(0, -balance),
        isSuspended,
      },
    };
  }

  /**
   * All of it or nothing. A repeat needs no key: whoever asks again from this phone reads that the account is gone, for
   * thirty days. Until then the phone does not know whether it worked, and it says so.
   */
  @Post('deletion')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({
    operationId: 'deleteMe',
    description:
      'Refused with `deletion_blocked` and one of the reasons. Afterwards every request of this phone gets `signed_out` with the reason `account_deleted`.',
  })
  @ApiResponse({ status: 200, description: 'The account is gone' })
  async delete(@IdempotencyKey() _key: string, @Bearer() token: string | undefined): Promise<object> {
    const { id, app } = await this.#person(token);
    const people = app === 'customer' ? 'customers' : 'captains';
    const attempt = () =>
      this.#database.transaction().execute(async (trx) => {
        // First the number and then the person, like everybody who signs in.
        const known = await trx.selectFrom(people).select('number').where('id', '=', id).executeTakeFirst();
        if (known?.number) await lockFor(trx, 'number', known.number);
        if (app === 'captain') {
          // All their rides before the work and the captain, because the car goes from every one of them (ride.ts).
          await trx
            .selectFrom('rides')
            .select('id')
            .where('captain_id', '=', id)
            .orderBy('id')
            .forUpdate()
            .execute();
          await holdCaptain(trx, id);
        }
        const person = await trx
          .selectFrom(people)
          .select('number')
          .where('id', '=', id)
          .where('gone_at', 'is', null)
          .executeTakeFirst();
        if (!person?.number) throw signedOut('account_deleted');
        const mark = markOf(this.#secrets, person.number);
        await sql`select delete_account(${app}, ${id}, ${person.number}, ${mark})`.execute(trx);
      });
    for (let left = TRIES; ; left -= 1) {
      try {
        await withCaptain(attempt);
        return {};
      } catch (error) {
        if (left === 1 || !AGAIN.has((error as { code?: string }).code ?? '')) throw asProblem(error);
      }
    }
  }

  @Get('consent')
  @ForPhones()
  @ApiOperation({ operationId: 'getMyConsent' })
  @ApiResponse({ status: 200, description: 'Which text this customer agreed to', standardSchema: Consent })
  async consent(@Bearer() token: string | undefined): Promise<Consent> {
    return this.#consentOf(await personIn(this.#sessions, token, 'customer'));
  }

  /** Kept beside the first one, which says what they agreed to then (INV-12). */
  @Post('consent')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'agreeAgain' })
  @ApiResponse({ status: 200, description: 'Which text this customer agreed to', standardSchema: Consent })
  async agree(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: Agreeing }) { version }: Agreeing,
  ): Promise<Consent> {
    const customer_id = await personIn(this.#sessions, token, 'customer');
    await this.#database.transaction().execute(async (trx) => {
      await trx.selectFrom('customers').select('id').where('id', '=', customer_id).forNoKeyUpdate().execute();
      const there = await trx
        .selectFrom('consents')
        .select('id')
        .where('customer_id', '=', customer_id)
        .where('version', '=', version)
        .executeTakeFirst();
      if (!there) await trx.insertInto('consents').values({ customer_id, version }).execute();
    });
    return this.#consentOf(customer_id);
  }

  async #consentOf(customerId: string): Promise<Consent> {
    const row = await this.#database
      .selectFrom('consents')
      .select((eb) => eb.fn.max('version').as('agreed'))
      .where('customer_id', '=', customerId)
      .where('which', '=', 'service')
      .executeTakeFirst();
    return { agreed: row?.agreed ?? '', current: NEWEST_CONSENT };
  }

  /** Whoever applies takes the application back instead. */
  async #person(token: string | undefined): Promise<{ id: string; app: PhoneApp }> {
    if (!token) throw signedOut();
    const { id, app } = await this.#sessions.use(token);
    if (app === 'applicant') throw notACaptain();
    if (!id) throw notFound();
    return { id, app };
  }
}
