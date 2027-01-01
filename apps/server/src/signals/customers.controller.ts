// «ملف زبون» in the panel: finding a customer, suspending them with a reason that they read, giving the account back, and
// ending the session of a phone that was lost (F081, S-027).
import { applyDecorators, Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { onceForOffice } from '../captains/office.ts';
import { fullName } from '../captains/shapes.ts';
import { at } from '../complaints/cases.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { cleanNumber } from '../phone/number.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { markOf } from '../phone/suspended-numbers.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { holdCaptain, withCaptain } from '../rides/hold-captain.ts';
import { Paragraph } from '../rides/shapes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import { decideSignal } from './deciding.ts';

const Moment = z.iso.datetime();
const FOUND = 50;

const CustomerRow = z
  .object({ id: z.uuid(), name: z.string(), rides: z.int(), isSuspended: z.boolean() })
  .meta({ id: 'CustomerRow' });
const Customers = z
  .object({
    customers: z.array(CustomerRow).describe('Without a word to look for: those who are suspended.'),
  })
  .meta({ id: 'CustomerList' });
type Customers = z.infer<typeof Customers>;
const CustomerFile = z
  .object({
    ...{ id: z.uuid(), name: z.string(), since: Moment, now: Moment },
    isGone: z.boolean().describe('The account was deleted, and only its number of rides is left.'),
    rides: z.int().describe('That they completed.'),
    average: z.number().nullable(),
    discount: z.int().describe('For the next rides, in minor units.'),
    suspension: z
      .object({
        reason: z.string(),
        at: Moment,
        by: z.string().nullable().describe('Null when it came back with the number of an account that left.'),
        until: Moment.nullable().describe('Then it ends by itself.'),
      })
      .meta({ id: 'SuspensionOfCustomer' })
      .nullable(),
    conversationId: z.uuid().nullable(),
    owed: z.int().describe('What the next order collects for captains, in minor units.'),
    mustTalk: z.boolean().describe('Too many penalties were not paid, so an order is refused.'),
    allowance: z
      .object({ by: z.string(), at: Moment, reason: z.string() })
      .meta({ id: 'AllowedOrder' })
      .nullable()
      .describe('«اسمح برحلة واحدة»: until a ride is completed or a new penalty comes.'),
    penalties: z
      .array(
        z
          .object({
            id: z.uuid(),
            why: z.enum(['cancelled', 'no_show']),
            amount: z.int(),
            state: z.enum(['open', 'objected', 'paid', 'waived', 'lapsed']),
            isCollecting: z.boolean().describe('A ride that is on collects it, so nobody can waive it now.'),
            at: Moment,
            ride: z.object({ id: z.uuid(), number: z.string() }).meta({ id: 'PenaltyRide' }),
            captain: z.string().describe('The first name.'),
            reason: z.string().nullable().describe('Why it was waived.'),
            isDecided: z.boolean().describe('Somebody decided an objection to it.'),
          })
          .meta({ id: 'CustomerPenalty' }),
      )
      .describe('Those that wait first, and then the last ones that ended.'),
  })
  .meta({ id: 'CustomerFile' });
type CustomerFile = z.infer<typeof CustomerFile>;

const Suspending = z
  .object({
    reason: Paragraph(300).describe('The customer reads it as it is written.'),
    signalId: z.uuid().optional().describe('The signal that this decides.'),
  })
  .meta({ id: 'SuspendingCustomer' });
type Suspending = z.infer<typeof Suspending>;
const Restoring = z.object({ reason: Paragraph(300) }).meta({ id: 'RestoringCustomer' });
type Restoring = z.infer<typeof Restoring>;
const FindQuery = z.object({ find: z.string().trim().max(80).optional(), byItself: ByItself });

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const Decision = (operationId: string, description: string) =>
  applyDecorators(
    HttpCode(204),
    OneRide(),
    StaffOnly('suspendCustomers'),
    ApiOperation({ operationId, description }),
    ApiResponse({ status: 204, description: 'It is so now' }),
    Failure(),
  );
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;
const noCustomer = () => new ProblemError(404, 'not_found', 'There is no such customer');
/** Orders wait for the same lock, so that a suspension comes before or after one and never beside it. */
const lockCustomer = (trx: Transaction<DB>, id: string) => sql`select lock_customer(${id})`.execute(trx);
const RIDES = sql<number>`(select count(*)::int from rides where customer_id = c.id and state = 'completed')`;

@Controller('v1/admin')
export class CustomerFileController {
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

  /** By the whole number or by a part of the name. No answer holds a number. */
  @Get('customers')
  @StaffOnly('suspendCustomers')
  @ApiQuery({ name: 'find', required: false, schema: { type: 'string', maxLength: 80 } })
  @ApiOperation({ operationId: 'findCustomers' })
  @ApiResponse({ status: 200, description: 'At most 50', standardSchema: Customers })
  @Failure()
  async find(@Query({ schema: FindQuery }) { find }: z.infer<typeof FindQuery>): Promise<Customers> {
    const number = find ? cleanNumber(find, 'SY').number : undefined;
    const part = `%${(find ?? '').replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await this.#database
      .selectFrom('customers as c')
      .select(['c.id', 'c.first_name', 'c.last_name'])
      .select([RIDES.as('rides'), sql<boolean>`is_customer_suspended(c.id)`.as('is_suspended')])
      .where((eb) =>
        !find
          ? sql<boolean>`is_customer_suspended(c.id)`
          : number
            ? eb('c.number', '=', number)
            : sql<boolean>`c.first_name || ' ' || c.last_name ilike ${part}`,
      )
      .where('c.gone_at', 'is', null)
      .orderBy('c.first_name')
      .orderBy('c.last_name')
      .orderBy('c.id')
      .limit(FOUND)
      .execute();
    return {
      customers: rows.map((row) => ({
        ...{ id: row.id, name: fullName(row.first_name, row.last_name) },
        ...{ rides: row.rides, isSuspended: row.is_suspended },
      })),
    };
  }

  @Get('customers/:id')
  @StaffOnly('suspendCustomers')
  @OneRide()
  @ApiOperation({ operationId: 'readCustomer' })
  @ApiResponse({ status: 200, description: 'The page «ملف زبون»', standardSchema: CustomerFile })
  @Failure()
  async one(
    @Param('id') id: string,
    @Query({ schema: z.object({ byItself: ByItself }) }) _query: { byItself?: 'true' | undefined },
  ): Promise<CustomerFile> {
    const row = await this.#database
      .selectFrom('customers as c')
      .leftJoin('customer_suspensions as s', (join) =>
        join
          .onRef('s.customer_id', '=', 'c.id')
          .on('s.ended_at', 'is', null)
          .on(sql<boolean>`(s.until is null or s.until > clock_timestamp())`),
      )
      .leftJoin('staff as p', 'p.id', 's.suspended_by')
      .leftJoin('conversations as t', (join) =>
        join.onRef('t.customer_id', '=', 'c.id').on('t.ride_id', 'is', null),
      )
      .leftJoin('rating_averages as a', 'a.person_id', 'c.id')
      .select(['c.id', 'c.first_name', 'c.last_name', 'c.created_at', 'c.gone_at', 't.id as conversation'])
      .select(['s.reason', 's.suspended_at', 's.until', 'p.name as by'])
      .select([
        RIDES.as('rides'),
        sql<number | null>`a.average::float8`.as('average'),
        sql<string>`discount_of(c.id)::text`.as('discount'),
        sql<Date>`clock_timestamp()`.as('now'),
      ])
      .where('c.id', '=', idIn(id))
      .executeTakeFirst();
    if (!row) throw noCustomer();
    const { owed, mustTalk, allowance, penalties } = await penaltiesOf(this.#database, row.id);
    return {
      ...{ id: row.id, name: fullName(row.first_name, row.last_name), since: row.created_at.toISOString() },
      ...{ now: row.now.toISOString(), isGone: row.gone_at !== null, rides: row.rides, average: row.average },
      discount: toAmount(row.discount),
      suspension:
        row.reason && row.suspended_at
          ? {
              ...{ reason: row.reason, at: row.suspended_at.toISOString(), by: row.by },
              until: row.until?.toISOString() ?? null,
            }
          : null,
      conversationId: row.conversation,
      ...{ owed, mustTalk, allowance, penalties },
    };
  }

  @Post('customers/:id/suspend')
  @Decision(
    'suspendCustomer',
    'No order from now on. A ride runs to its end, and the customer reads the reason.',
  )
  async suspend(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Suspending }) { reason, signalId }: Suspending,
  ): Promise<void> {
    await this.#once(key, person, { suspend: idIn(id), reason, signalId }, async (trx) => {
      await this.#hold(trx, id);
      const { id: suspension } = await trx
        .insertInto('customer_suspensions')
        .values({ customer_id: id, reason, suspended_by: person.id })
        .returning('id')
        .executeTakeFirstOrThrow();
      if (signalId) await decideSignal(trx, signalId, 'suspended', reason, person, id);
      const line = { action: 'customer_suspended', subject: id, new: { suspension, reason } } as const;
      await writeLog(trx, { ...line, ...by(person) });
    });
  }

  @Post('customers/:id/restore')
  @Decision('restoreCustomer', 'The customer can order at once, and hears of it.')
  async restore(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Restoring }) { reason }: Restoring,
  ): Promise<void> {
    await this.#once(key, person, { restore: idIn(id), reason }, async (trx) => {
      const open = trx.selectFrom('customer_suspensions').where('ended_at', 'is', null);
      // It may have come back with another number of this customer, on an account that is open too. That one never had
      // a decision of its own, so it ends with this one. One that the team decided ends only by itself.
      const chain = open.select('chain').where('customer_id', '=', id);
      const cameBack = await open
        .select('customer_id')
        .where('chain', '=', chain)
        .where('suspended_by', 'is', null)
        .execute();
      // Always in the same order, so that two who give back at the same moment do not wait for each other.
      const all = [...new Set([id, ...cameBack.map((one) => one.customer_id)])].sort();
      for (const one of all) await this.#hold(trx, one);
      const own = await chain.executeTakeFirst();
      if (!own) throw new ProblemError(409, 'transition_refused', 'This customer is not suspended');
      const ended = await trx
        .updateTable('customer_suspensions')
        .set({ ended_by: person.id })
        .where('ended_at', 'is', null)
        .where((eb) =>
          eb.or([
            eb('customer_id', '=', id),
            eb.and([
              eb('chain', '=', own.chain),
              eb('suspended_by', 'is', null),
              eb('customer_id', 'in', all),
            ]),
          ]),
        )
        .returning(['id', 'customer_id'])
        .execute();
      // Or it would come back once more after another deletion, also with a number they had before.
      const { number } = await trx
        .selectFrom('customers')
        .select('number')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      await trx
        .deleteFrom('suspended_numbers')
        .where('app', '=', 'customer')
        .where((eb) =>
          eb.or([
            eb('chain', '=', own.chain),
            eb('fingerprint', '=', number ? markOf(this.#secrets, number) : null),
          ]),
        )
        .execute();
      for (const { id: suspension, customer_id: subject } of ended) {
        const line = { action: 'customer_restored', subject, new: { suspension, reason } } as const;
        await writeLog(trx, { ...line, ...by(person) });
      }
    });
  }

  @Post('customers/:id/lost-phone')
  @Decision('endCustomerPhone', '«ضاع هاتفه»: whoever holds it is out with the next request.')
  async lostByCustomer(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<void> {
    await this.#once(key, person, { lost: idIn(id) }, async (trx) => {
      await this.#hold(trx, id);
      await this.#sessions.lost(trx, { id, app: 'customer' });
      await writeLog(trx, { action: 'phone_lost', subject: id, ...by(person) });
    });
  }

  /** Nobody gets offers on a phone that is somewhere else. A ride that is on goes on. */
  @Post('captains/:id/lost-phone')
  @Decision('endCaptainPhone', '«ضاع هاتفه»: whoever holds it is out with the next request, and off work.')
  async lostByCaptain(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<void> {
    await withCaptain(() =>
      this.#once(key, person, { lost: idIn(id) }, async (trx) => {
        const { isOnRide } = await holdCaptain(trx, id);
        await this.#sessions.lost(trx, { id, app: 'captain' });
        if (!isOnRide) await sql`select take_off_work(${id})`.execute(trx);
        await writeLog(trx, { action: 'phone_lost', subject: id, ...by(person) });
      }),
    );
  }

  async #hold(trx: Transaction<DB>, id: string): Promise<void> {
    await lockCustomer(trx, id);
    const found = await trx.selectFrom('customers').select('id').where('id', '=', id).executeTakeFirst();
    if (!found) throw noCustomer();
  }

  async #once(
    key: string,
    person: Person,
    asked: object,
    work: (trx: Transaction<DB>) => Promise<void>,
  ): Promise<void> {
    await onceForOffice(this.#database, this.#secrets, { key, person }, asked, work);
  }
}

/** What this customer owes captains, in one picture. */
async function penaltiesOf(
  db: Kysely<DB>,
  customerId: string,
): Promise<Pick<CustomerFile, 'owed' | 'mustTalk' | 'allowance' | 'penalties'>> {
  const { rows } = await sql<{
    owed: string;
    must_talk: boolean;
    allowance: CustomerFile['allowance'];
    penalties: CustomerFile['penalties'];
  }>`select owed_penalties_of(${customerId})::text as owed, must_talk(${customerId}) as must_talk,
    (select json_build_object('by', s.name, 'at', ${at(sql`a.given_at`)}, 'reason', a.reason)
      from order_allowances a join staff s on s.id = a.given_by
      where a.customer_id = ${customerId} and a.ended_at is null) as allowance,
    (select coalesce(json_agg(json_build_object('id', p.id, 'why', p.why, 'amount', p.amount, 'state', p.state,
        'isCollecting', p.state = 'open' and p.collected_by is not null, 'at', ${at(sql`p.made_at`)},
        'ride', json_build_object('id', r.id, 'number', 'N-' || r.number), 'captain', k.first_name, 'reason', p.reason,
        'isDecided', exists (select from penalty_objections o where o.penalty_id = p.id and o.decision is not null))
        order by p.closed_at desc nulls first, p.made_at desc), '[]')
      from (select * from ride_penalties where customer_id = ${customerId}
        order by closed_at desc nulls first, made_at desc limit ${FOUND}) p
      join rides r on r.id = p.ride_id join captains k on k.id = p.captain_id) as penalties`.execute(db);
  const [row] = rows;
  if (!row) throw new Error('One row always comes back');
  const { allowance, penalties } = row;
  return { owed: toAmount(row.owed), mustTalk: row.must_talk, allowance, penalties };
}
