// «الشكاوى» in the panel: what people wrote, what happened on the ride, and the decision that both sides read (F079).
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { fullName, hidden } from '../captains/shapes.ts';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { CorrectionState, refund } from '../money/corrections.ts';
import { ShownNumber } from '../rides/admin.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { placeOf, STATES, type State } from '../rides/ride.ts';
import { lineIn, numberOf, Paragraph, RidePlace } from '../rides/shapes.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { may } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';
import { firstOf } from '../writing/chats.ts';
import { RideChatForTeam, readRideChat } from '../writing/ride-chat.ts';
import { ComplaintKind, LostItem, lostState } from './cases.ts';

const Moment = z.iso.datetime();
const Money = z.int().describe('In minor units.');
const Side = z.enum(['customer', 'captain']);
const RECENT = 50;

const Row = z
  .object({
    id: z.uuid(),
    number: z.string(),
    side: Side.describe('Who complains.'),
    kind: ComplaintKind,
    name: z.string().describe('The first name of whoever complains.'),
    ride: z.string(),
    state: z
      .enum(['open', 'waiting', 'closed'])
      .describe('`waiting`: a refund above the limit of one person waits for a second one.'),
    madeAt: Moment,
    answerBy: Moment,
    isLate: z.boolean(),
    closedAt: Moment.nullable(),
  })
  .meta({ id: 'ComplaintRow' });
const LostRow = z
  .object({
    id: z.uuid(),
    words: z.string(),
    state: LostItem.shape.state,
    customer: z.string(),
    captain: z.string(),
    ride: z.string(),
    askedAt: Moment,
    callAt: Moment,
  })
  .meta({ id: 'LostItemRow' });
const ObjectionRow = z
  .object({
    id: z.uuid().describe('Of the penalty.'),
    number: z.string().describe('Such as T-31.'),
    amount: Money,
    name: z.string().describe('The first name of the customer.'),
    ride: z.string(),
    state: z.enum(['open', 'closed']),
    madeAt: Moment,
    answerBy: Moment,
    isLate: z.boolean(),
    closedAt: Moment.nullable(),
  })
  .meta({ id: 'ObjectionRow' });
const Complaints = z
  .object({
    now: Moment,
    waiting: z
      .int()
      .describe(
        'Complaints and objections without an answer, and forgotten things that the team has to look at.',
      ),
    complaints: z.array(Row).describe('Without an answer first, the ones that are due soonest on top.'),
    lostItems: z.array(LostRow).describe('Without an end first, those to call about on top.'),
    objections: z.array(ObjectionRow).describe('To a penalty, in the order of the complaints.'),
  })
  .meta({ id: 'Complaints' });
type Complaints = z.infer<typeof Complaints>;

const CasePerson = z.object({ name: z.string(), firstName: z.string() }).meta({ id: 'CasePerson' });
const ComplaintPage = z
  .object({
    now: Moment,
    ...Row.omit({ name: true, ride: true }).shape,
    words: z.string().nullable(),
    paid: Money.nullable().describe('What the customer says to have paid.'),
    ride: z
      .object({
        id: z.uuid(),
        number: z.string(),
        state: z.enum(STATES),
        from: RidePlace,
        to: RidePlace,
        startedAt: Moment.nullable(),
        endedAt: Moment.nullable(),
        price: Money,
        waiting: Money.describe('What of the price is for waiting.'),
        penalties: Money.describe('What the cash held for captains who were let down before.'),
        cashDue: Money.describe(
          'The price less the discount, with the penalties. Nothing for a ride that was not completed.',
        ),
        discount: Money.describe('What the ride used of a discount.'),
        received: Money.nullable().describe('What the captain entered.'),
        line: z.array(CityPlace),
      })
      .meta({ id: 'ComplaintRide' }),
    ...{ customer: CasePerson, captain: CasePerson },
    customerId: z.uuid(),
    before: z.int().describe('Earlier complaints about the same person.'),
    own: z
      .object({
        complaints: z.int(),
        refunds: z.int().describe('How many of them gave money back, which nobody took back since.'),
      })
      .meta({ id: 'EarlierComplaints' })
      .describe('What whoever complains wrote before, about anybody.'),
    asked: z
      .object({
        at: Moment,
        until: Moment,
        isOver: z.boolean(),
        answer: z.string().nullable(),
        answeredAt: Moment.nullable(),
      })
      .meta({ id: 'AskedAboutComplaint' })
      .nullable(),
    refund: z
      .object({
        id: z.uuid().describe('Of the correction.'),
        state: CorrectionState,
        confirmed: Money,
        amount: Money,
        reason: z.string(),
        by: z.object({ name: z.string(), isMe: z.boolean() }).meta({ id: 'RefundBy' }),
        second: z.string().nullable().describe('Who said yes or no after them.'),
      })
      .meta({ id: 'ComplaintRefund' })
      .nullable()
      .describe('The last one. One that was refused or withdrawn left the complaint open.'),
    takenBack: z
      .object({ state: z.enum(['waiting', 'posted']), reason: z.string(), by: z.string() })
      .meta({ id: 'RefundTakenBack' })
      .nullable(),
    reason: z.string().nullable(),
    closedBy: z.string().nullable(),
    warnings: z
      .array(
        z
          .object({ words: z.string(), by: z.string(), at: Moment, readAt: Moment.nullable() })
          .meta({ id: 'SentWarning' }),
      )
      .describe('The oldest first.'),
    alone: Money.describe('What this person may still move alone today on the account of this captain.'),
    limit: Money.describe('The same at the start of a Syrian day.'),
    mayApprove: z.boolean(),
  })
  .meta({ id: 'ComplaintPage' });
type ComplaintPage = z.infer<typeof ComplaintPage>;

const LostItemPerson = CasePerson.extend({ hiddenNumber: z.string() }).meta({ id: 'LostItemPerson' });
const LostItemPage = z
  .object({
    now: Moment,
    ...LostRow.omit({ customer: true, captain: true, ride: true }).shape,
    ride: z
      .object({ id: z.uuid(), number: z.string(), endedAt: Moment.nullable() })
      .meta({ id: 'LostItemRide' }),
    ...{ customer: LostItemPerson, captain: LostItemPerson },
    answeredAt: Moment.nullable(),
    answeredBy: z.string().nullable().describe('Who wrote down what the captain said on the phone.'),
    returnedAt: Moment.nullable(),
    returnedBy: z.string().nullable(),
  })
  .meta({ id: 'LostItemPage' });
type LostItemPage = z.infer<typeof LostItemPage>;

const Reason = Paragraph(300).describe('Both sides read it as it is written.');
const NewRefund = z
  .object({ paid: z.int().min(1).max(100_000_00).describe('What was really paid.'), reason: Reason })
  .meta({ id: 'NewRefund' });
type NewRefund = z.infer<typeof NewRefund>;
const RefundResult = z
  .object({ state: z.enum(['posted', 'waiting']), correctionId: z.uuid() })
  .meta({ id: 'RefundResult' });
type RefundResult = z.infer<typeof RefundResult>;
const ClosedComplaint = z.object({ reason: Reason }).meta({ id: 'ClosedComplaint' });
type ClosedComplaint = z.infer<typeof ClosedComplaint>;
const NewWarning = z
  .object({ words: Paragraph(500).describe('The captain reads them as they are.') })
  .meta({ id: 'NewWarning' });
type NewWarning = z.infer<typeof NewWarning>;
const WrittenFound = z.object({ found: z.boolean() }).meta({ id: 'WrittenFound' });
type WrittenFound = z.infer<typeof WrittenFound>;
const Whose = z.object({ whose: Side }).meta({ id: 'WhoseNumber' });
type Whose = z.infer<typeof Whose>;

const OneQuery = z.object({ byItself: ByItself });
const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const Done = () => ApiResponse({ status: 204, description: 'Done, and the phones know' });
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;
const iso = (moment: Date | null) => moment?.toISOString() ?? null;
const noCase = () => new ProblemError(404, 'not_found', 'There is no such case');

@Controller('v1/admin')
export class PanelCaseController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get('complaints')
  @StaffOnly('decideComplaints')
  @ApiOperation({ operationId: 'readComplaints' })
  @ApiResponse({ status: 200, description: 'The page «الشكاوى»', standardSchema: Complaints })
  @Failure()
  async list(@Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>): Promise<Complaints> {
    return listCases(this.#database);
  }

  @Get('complaints/:id')
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'readComplaintPage' })
  @ApiResponse({ status: 200, description: 'One complaint', standardSchema: ComplaintPage })
  @Failure()
  one(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<ComplaintPage> {
    return complaintPage(this.#database, idIn(id), person);
  }

  /** A POST, because every look writes a line into the log (AC-8). */
  @Post('complaints/:id/chat')
  @HttpCode(200)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'readComplaintChat', description: 'Writes a line in the log, each time.' })
  @ApiResponse({
    status: 200,
    description: 'What the two wrote to each other',
    standardSchema: RideChatForTeam,
  })
  @Failure()
  async chat(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<RideChatForTeam> {
    const { ride_id: rideId, captain_id: captainId } = await this.#complaint(id);
    return readRideChat(this.#database, { key, person }, { rideId, captainId, why: { complaint: id } });
  }

  @Post('complaints/:id/ask')
  @HttpCode(204)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'askOtherSide', description: 'Once. The other side has a day to answer.' })
  @Done()
  @Failure()
  async ask(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<void> {
    const { ride_id: subject } = await this.#complaint(id);
    await this.#once(key, person, { askAbout: id }, async (trx) => {
      const { numUpdatedRows } = await trx
        .updateTable('complaints')
        .set({ asked_by: person.id })
        .where('id', '=', id)
        .where('asked_by', 'is', null)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows === 0n) {
        throw new ProblemError(409, 'transition_refused', 'The other side was asked already');
      }
      await writeLog(trx, { action: 'complaint_asked', subject, new: { complaint: id }, ...by(person) });
    });
  }

  @Post('complaints/:id/refund')
  @HttpCode(200)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({
    operationId: 'refundComplaint',
    description:
      'From the balance of the captain to the discount of the customer, and closes the complaint. `amount_not_allowed` with `more_than_said`, `not_above_due` or `whole_tens`.',
  })
  @ApiResponse({
    status: 200,
    description: 'Posted, or waiting for a second person',
    standardSchema: RefundResult,
  })
  @Failure()
  async refund(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewRefund }) { paid, reason }: NewRefund,
  ): Promise<RefundResult> {
    await this.#complaint(id);
    return this.#once(key, person, { refund: id, paid, reason }, async (trx) => {
      const closed = await refund(trx, { complaintId: id, paid, reason }, person);
      return { state: closed.state as RefundResult['state'], correctionId: closed.id };
    });
  }

  @Post('complaints/:id/close')
  @HttpCode(204)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({
    operationId: 'closeComplaint',
    description: 'Without any money. Both sides read the reason.',
  })
  @Done()
  @Failure()
  async close(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: ClosedComplaint }) { reason }: ClosedComplaint,
  ): Promise<void> {
    const { ride_id: subject } = await this.#complaint(id);
    await this.#once(key, person, { closeComplaint: id, reason }, async (trx) => {
      const { numUpdatedRows } = await trx
        .updateTable('complaints')
        .set({ decision: 'closed', reason, decided_by: person.id })
        .where('id', '=', id)
        // Whoever comes second with the same words changes nothing, and has to hear it.
        .where('closed_at', 'is', null)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows === 0n) {
        throw new ProblemError(409, 'complaint_closed', 'This complaint was decided', { reason: 'decided' });
      }
      await writeLog(trx, { action: 'complaint_closed', subject, new: { complaint: id }, ...by(person) });
    });
  }

  @Post('complaints/:id/warning')
  @HttpCode(204)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({
    operationId: 'warnCaptain',
    description: 'To the captain about whom a customer complained. It stops nothing and closes nothing.',
  })
  @Done()
  @Failure()
  async warn(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewWarning }) { words }: NewWarning,
  ): Promise<void> {
    const { ride_id: subject, captain_id } = await this.#complaint(id);
    await this.#once(key, person, { warnAbout: id, words }, async (trx) => {
      await trx
        .insertInto('warnings')
        .values({ complaint_id: id, captain_id, words, sent_by: person.id })
        .execute();
      await writeLog(trx, { action: 'captain_warned', subject, new: { complaint: id }, ...by(person) });
    });
  }

  @Get('lost-items/:id')
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'readLostItem' })
  @ApiResponse({ status: 200, description: 'One forgotten thing', standardSchema: LostItemPage })
  @Failure()
  lost(
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<LostItemPage> {
    return lostItemPage(this.#database, idIn(id));
  }

  @Post('lost-items/:id/answer')
  @HttpCode(204)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'writeLostItemAnswer', description: 'What the captain said on the phone.' })
  @Done()
  @Failure()
  async found(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: WrittenFound }) { found }: WrittenFound,
  ): Promise<void> {
    await this.#item(id, key, person, { found }, { is_found: found, answered_by: person.id });
  }

  @Post('lost-items/:id/return')
  @HttpCode(204)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'writeLostItemReturn' })
  @Done()
  @Failure()
  async returned(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<void> {
    await this.#item(id, key, person, { returned: true }, { returned_by: person.id });
  }

  @Post('lost-items/:id/numbers')
  @HttpCode(200)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'showLostItemNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The whole number', standardSchema: ShownNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Whose }) { whose }: Whose,
  ): Promise<ShownNumber> {
    const row = await this.#database
      .selectFrom('lost_items as x')
      .innerJoin('rides as r', 'r.id', 'x.ride_id')
      .innerJoin('customers as c', 'c.id', 'x.customer_id')
      .innerJoin('captains as k', 'k.id', 'x.captain_id')
      .select(['x.ride_id', 'r.number as ride', 'x.customer_id', 'x.captain_id'])
      .select(['c.number as customer', 'k.number as captain'])
      .where('x.id', '=', idIn(id))
      .executeTakeFirst();
    const number = row?.[whose];
    if (!row || !number) throw noCase();
    // Without the number in the answer that is saved, or it would stay there for ever.
    await this.#once(key, person, { numberOfLostItem: id, whose }, async (trx) => {
      const shown = { ride: numberOf(row.ride), whose, person: row[`${whose}_id`] };
      await writeLog(trx, { action: 'number_shown', subject: row.ride_id, new: shown, ...by(person) });
    });
    return { number };
  }

  async #complaint(id: string) {
    const row = await this.#database
      .selectFrom('complaints')
      .select(['ride_id', 'captain_id'])
      .where('id', '=', idIn(id))
      .executeTakeFirst();
    if (!row) throw noCase();
    return row;
  }

  async #item(
    id: string,
    key: string,
    person: Person,
    asked: object,
    set: { is_found: boolean; answered_by: string } | { returned_by: string },
  ): Promise<void> {
    await this.#once(key, person, { lostItem: idIn(id), ...asked }, async (trx) => {
      const row = await trx
        .updateTable('lost_items')
        .set(set)
        .where('id', '=', id)
        .returning('ride_id')
        .executeTakeFirst();
      if (!row) throw noCase();
      const action = 'returned_by' in set ? 'lost_item_returned' : 'lost_item_answered';
      await writeLog(trx, { action, subject: row.ride_id, new: { item: id }, ...by(person) });
    });
  }

  async #once<Answer extends object>(
    key: string,
    person: Person,
    asked: object,
    work: (trx: Transaction<DB>) => Promise<Answer | undefined>,
  ): Promise<Answer> {
    const request = { key, staffId: person.id, asked };
    return once(this.#database, request, async (trx) => (await work(trx)) ?? ({} as Answer));
  }
}

const waitsForSecond = sql<boolean>`exists (select from corrections c
  where c.complaint_id = x.id and c.kind = 'refund' and c.state = 'waiting')`;
const stateOf = sql<'open' | 'waiting' | 'closed'>`case when x.closed_at is not null then 'closed'
  when ${waitsForSecond} then 'waiting' else 'open' end`;
const isLate = sql<boolean>`x.closed_at is null and x.due_at <= clock_timestamp()`;

async function listCases(db: Kysely<DB>): Promise<Complaints> {
  const complaints = db
    .selectFrom('complaints as x')
    .innerJoin('rides as r', 'r.id', 'x.ride_id')
    .innerJoin('customers as c', 'c.id', 'x.customer_id')
    .innerJoin('captains as k', 'k.id', 'x.captain_id')
    .select([
      'x.id',
      'x.number',
      'x.side',
      'x.kind',
      'x.made_at',
      'x.due_at',
      'x.closed_at',
      'r.number as ride',
    ])
    .select(['c.first_name as customer', 'k.first_name as captain'])
    .select([stateOf.as('state'), isLate.as('is_late')]);
  const items = db
    .selectFrom('lost_items as x')
    .innerJoin('rides as r', 'r.id', 'x.ride_id')
    .innerJoin('customers as c', 'c.id', 'x.customer_id')
    .innerJoin('captains as k', 'k.id', 'x.captain_id')
    .select(['x.id', 'x.words', 'x.asked_at', 'x.call_at', 'r.number as ride', lostState.as('state')])
    .select(['c.first_name as customer', 'k.first_name as captain']);
  const objections = db
    .selectFrom('penalty_objections as x')
    .innerJoin('ride_penalties as p', 'p.id', 'x.penalty_id')
    .innerJoin('rides as r', 'r.id', 'p.ride_id')
    .innerJoin('customers as c', 'c.id', 'x.customer_id')
    .select(['p.id', 'x.number', 'p.amount', 'c.first_name', 'r.number as ride', 'x.made_at', 'x.due_at'])
    .select([
      // One that lapsed with an account has no decision.
      sql<Date | null>`coalesce(x.closed_at, p.closed_at)`.as('closed_at'),
      sql<boolean>`p.state = 'objected' and x.due_at <= clock_timestamp()`.as('is_late'),
    ]);
  const hasEnded = sql<boolean>`(x.returned_at is not null or not coalesce(x.is_found, true))`;
  const [open, closed, waiting, ended, looked, decided, { rows }] = await Promise.all([
    complaints.where('x.closed_at', 'is', null).orderBy('x.due_at').execute(),
    complaints.where('x.closed_at', 'is not', null).orderBy('x.closed_at', 'desc').limit(RECENT).execute(),
    items.where(sql<boolean>`not ${hasEnded}`).orderBy('x.call_at').execute(),
    items.where(hasEnded).orderBy('x.asked_at', 'desc').limit(RECENT).execute(),
    objections.where('p.state', '=', 'objected').orderBy('x.due_at').execute(),
    objections.where('p.state', '<>', 'objected').orderBy('x.made_at', 'desc').limit(RECENT).execute(),
    sql<{ now: Date }>`select clock_timestamp() as now`.execute(db),
  ]);
  // Somebody may have closed one between the two questions.
  const all = [...open, ...closed.filter(({ id }) => !open.some((row) => row.id === id))];
  const said = [...looked, ...decided.filter(({ id }) => !looked.some((row) => row.id === id))];
  const things = [...waiting, ...ended.filter(({ id }) => !waiting.some((row) => row.id === id))];
  return {
    now: (rows[0]?.now ?? new Date()).toISOString(),
    waiting: open.length + looked.length + waiting.filter(({ state }) => state !== 'asked').length,
    complaints: all.map((row) => ({
      ...{ id: row.id, number: `S-${row.number}`, side: row.side as 'customer', kind: row.kind as 'other' },
      ...{ name: row[row.side as 'customer'], ride: numberOf(row.ride), state: row.state },
      ...{ madeAt: row.made_at.toISOString(), answerBy: row.due_at.toISOString() },
      ...{ isLate: row.is_late, closedAt: iso(row.closed_at) },
    })),
    objections: said.map((row) => ({
      ...{ id: row.id, number: `T-${row.number}`, amount: toAmount(row.amount), name: row.first_name },
      ...{ ride: numberOf(row.ride), state: row.closed_at ? ('closed' as const) : ('open' as const) },
      ...{ madeAt: row.made_at.toISOString(), answerBy: row.due_at.toISOString(), isLate: row.is_late },
      closedAt: iso(row.closed_at),
    })),
    lostItems: things.map((row) => ({
      ...{ id: row.id, words: row.words, state: row.state, customer: row.customer, captain: row.captain },
      ...{ ride: numberOf(row.ride), askedAt: row.asked_at.toISOString(), callAt: row.call_at.toISOString() },
    })),
  };
}

async function complaintPage(db: Kysely<DB>, id: string, person: Person): Promise<ComplaintPage> {
  const [row, refunds, warnings, limit, mayApprove] = await Promise.all([
    db
      .selectFrom('complaints as x')
      .innerJoin('rides as r', 'r.id', 'x.ride_id')
      .innerJoin('customers as c', 'c.id', 'x.customer_id')
      .innerJoin('captains as k', 'k.id', 'x.captain_id')
      .leftJoin('staff as s', 's.id', 'x.decided_by')
      .selectAll('x')
      .select(['r.number as ride', 'r.state as ride_state', 'r.from_name', 'r.to_name', 'r.received'])
      .select(['r.state_since', 'r.ended_by', 's.name as closed_by'])
      .select(['c.first_name as customer_first', 'c.last_name as customer_last'])
      .select(['k.first_name as captain_first', 'k.last_name as captain_last'])
      .select([
        placeOf('r.from_place').$notNull().as('from'),
        placeOf('r.to_place').$notNull().as('to'),
        sql<Date>`clock_timestamp()`.as('now'),
        sql<Date | null>`(select max(happened_at) from ride_events
          where ride_id = r.id and to_state = 'in_progress')`.as('started_at'),
        sql<string>`price_of(r.id)`.as('price'),
        sql<string>`price_of(r.id) - fare_now(r.id)`.as('waiting'),
        sql<string>`case when r.state = 'completed' then penalties_on(r.id) else 0 end`.as('penalties'),
        sql<string>`cash_due(r.id)`.as('due'),
        sql<string>`coalesce((select used from ride_discounts where ride_id = r.id), 0)`.as('discount'),
        sql<{ coordinates: [number, number][] }>`(select st_asgeojson(q.line)::json from ride_prices p
          join ride_quotes q on q.id = p.quote_id where p.ride_id = r.id order by p.id desc limit 1)`.as(
          'line',
        ),
        sql<number>`(select count(*)::int from complaints b where b.side = x.side and b.number < x.number
          and case x.side when 'customer' then b.captain_id = x.captain_id else b.customer_id = x.customer_id end)`.as(
          'before',
        ),
        sql<{ complaints: number; refunds: number }>`(select json_build_object('complaints', count(*),
            'refunds', count(*) filter (where b.decision = 'refund' and not exists (select from corrections c
              where c.complaint_id = b.id and c.kind = 'refund_back' and c.state = 'posted')))
          from complaints b where b.side = x.side and b.number < x.number
          and case x.side when 'customer' then b.customer_id = x.customer_id else b.captain_id = x.captain_id end)`.as(
          'own',
        ),
        sql<string>`left_alone('captain_balance', x.captain_id, ${person.id})`.as('alone'),
        ...([stateOf.as('shown'), isLate.as('is_late')] as const),
        sql<boolean>`coalesce(x.answer is null and x.answer_until <= clock_timestamp(), false)`.as('is_over'),
      ])
      .where('x.id', '=', id)
      .executeTakeFirst(),
    db
      .selectFrom('corrections as c')
      .innerJoin('staff as s', 's.id', 'c.asked_by')
      .leftJoin('staff as o', 'o.id', 'c.closed_by')
      .select([
        'c.id',
        'c.kind',
        'c.state',
        'c.confirmed',
        'c.amount',
        'c.reason',
        'c.asked_by',
        'c.closed_by',
      ])
      .select(['s.name as by', 'o.name as second'])
      .where('c.complaint_id', '=', id)
      .orderBy('c.asked_at', 'desc')
      .execute(),
    db
      .selectFrom('warnings as w')
      .innerJoin('staff as s', 's.id', 'w.sent_by')
      .select(['w.words', 'w.sent_at', 'w.read_at', 's.name'])
      .where('w.complaint_id', '=', id)
      .orderBy('w.sent_at')
      .execute(),
    settingAt(db, 'manualEntryLimit'),
    may(db, person.role, 'changeMoney'),
  ]);
  if (!row) throw noCase();
  const last = refunds.find(({ kind }) => kind === 'refund');
  const back = refunds.find(
    ({ kind, state }) => kind === 'refund_back' && (state === 'waiting' || state === 'posted'),
  );
  return {
    ...{ now: row.now.toISOString(), id, number: `S-${row.number}`, side: row.side as 'customer' },
    ...{ kind: row.kind as 'other', words: row.words, state: row.shown, isLate: row.is_late },
    ...{
      madeAt: row.made_at.toISOString(),
      answerBy: row.due_at.toISOString(),
      closedAt: iso(row.closed_at),
    },
    paid: row.said === null ? null : toAmount(row.said),
    ride: {
      ...{ id: row.ride_id, number: numberOf(row.ride), state: row.ride_state as State },
      ...{ from: { ...row.from, name: row.from_name }, to: { ...row.to, name: row.to_name } },
      ...{ startedAt: iso(row.started_at), endedAt: row.ended_by && row.state_since.toISOString() },
      ...{ waiting: toAmount(row.waiting), penalties: toAmount(row.penalties) },
      ...{ price: toAmount(row.price), cashDue: toAmount(row.due), discount: toAmount(row.discount) },
      ...{ received: row.received === null ? null : toAmount(row.received), line: lineIn(row.line) },
    },
    customer: { name: fullName(row.customer_first, row.customer_last), firstName: row.customer_first },
    customerId: row.customer_id,
    captain: { name: fullName(row.captain_first, row.captain_last), firstName: row.captain_first },
    ...{ before: row.before, own: row.own },
    asked:
      row.asked_at && row.answer_until
        ? {
            ...{ at: row.asked_at.toISOString(), until: row.answer_until.toISOString(), isOver: row.is_over },
            ...{ answer: row.answer, answeredAt: iso(row.answered_at) },
          }
        : null,
    refund: last
      ? {
          ...{ id: last.id, state: last.state as z.infer<typeof CorrectionState>, reason: last.reason },
          ...{ confirmed: toAmount(last.confirmed ?? '0'), amount: -toAmount(last.amount) },
          by: { name: last.by, isMe: last.asked_by === person.id },
          second: last.closed_by === last.asked_by ? null : last.second,
        }
      : null,
    takenBack: back ? { state: back.state as 'posted', reason: back.reason, by: back.by } : null,
    ...{ reason: row.reason, closedBy: row.closed_by },
    warnings: warnings.map((one) => ({
      ...{ words: one.words, by: one.name, at: one.sent_at.toISOString(), readAt: iso(one.read_at) },
    })),
    ...{ alone: toAmount(row.alone), limit, mayApprove },
  };
}

async function lostItemPage(db: Kysely<DB>, id: string): Promise<LostItemPage> {
  const row = await db
    .selectFrom('lost_items as x')
    .innerJoin('rides as r', 'r.id', 'x.ride_id')
    .innerJoin('customers as c', 'c.id', 'x.customer_id')
    .innerJoin('captains as k', 'k.id', 'x.captain_id')
    .leftJoin('staff as a', 'a.id', 'x.answered_by')
    .leftJoin('staff as b', 'b.id', 'x.returned_by')
    .selectAll('x')
    .select(['r.number as ride', 'r.state_since', 'a.name as answered', 'b.name as returned'])
    .select(['c.first_name as customer_first', 'c.last_name as customer_last', 'c.number as customer'])
    .select(['k.first_name as captain_first', 'k.last_name as captain_last', 'k.number as captain'])
    .select([lostState.as('state'), sql<Date>`clock_timestamp()`.as('now')])
    .where('x.id', '=', id)
    .executeTakeFirst();
  if (!row) throw noCase();
  return {
    ...{ now: row.now.toISOString(), id, words: row.words, state: row.state },
    ...{ askedAt: row.asked_at.toISOString(), callAt: row.call_at.toISOString() },
    ride: { id: row.ride_id, number: numberOf(row.ride), endedAt: row.state_since.toISOString() },
    customer: {
      ...{ name: fullName(row.customer_first, row.customer_last), firstName: row.customer_first },
      hiddenNumber: hidden(row.customer ?? ''),
    },
    captain: {
      ...{ name: fullName(row.captain_first, row.captain_last), firstName: row.captain_first },
      hiddenNumber: hidden(row.captain ?? ''),
    },
    ...{ answeredAt: iso(row.answered_at), answeredBy: firstOf(row.answered) },
    ...{ returnedAt: iso(row.returned_at), returnedBy: firstOf(row.returned) },
  };
}
