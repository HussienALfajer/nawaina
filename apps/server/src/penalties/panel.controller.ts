// What the team does about a penalty: decides an objection, waives one in the file of a customer, lets somebody order
// once more, and cancels for a customer who called (F013, RIDE-42, D-092, D-093).
import { applyDecorators, Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { onceForOffice } from '../captains/office.ts';
import { fullName } from '../captains/shapes.ts';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { toAmount } from '../ledger/ledger.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { clockOf, later, lockRide, placeOf, refused } from '../rides/ride.ts';
import { numberOf, Paragraph, RidePlace } from '../rides/shapes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import type { Permission } from '../staff/roles.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import { RideChatForTeam, readRideChat } from '../writing/ride-chat.ts';
import { cancelRide } from './costs.ts';

const Moment = z.iso.datetime();
const Money = z.int().describe('In minor units.');
const State = z.enum(['open', 'objected', 'paid', 'waived', 'lapsed']);
const Why = z.enum(['cancelled', 'no_show']);

const ObjectionPerson = z
  .object({ id: z.uuid(), name: z.string(), firstName: z.string() })
  .meta({ id: 'ObjectionPerson' });
const ObjectionPage = z
  .object({
    now: Moment,
    id: z.uuid().describe('Of the penalty.'),
    number: z.string(),
    why: Why,
    amount: Money,
    state: State,
    ...{ madeAt: Moment, answerBy: Moment, isLate: z.boolean() },
    words: z.string().describe('What the customer wrote.'),
    ...{ customer: ObjectionPerson, captain: ObjectionPerson },
    ride: z
      .object({
        id: z.uuid(),
        number: z.string(),
        from: RidePlace,
        to: RidePlace,
        price: Money,
        acceptedAt: Moment,
        promisedAt: Moment.describe('When the captain said that the car would come.'),
        arrivedAt: Moment.nullable().describe('When we heard that the car stood there.'),
        endedAt: Moment,
      })
      .meta({ id: 'ObjectionRide' }),
    facts: z
      .object({
        metres: z
          .int()
          .nullable()
          .describe('How far the car was from the pickup point at the end. Null when nobody knows.'),
        metresBefore: z.int().nullable().describe('The same at the acceptance.'),
        car: CityPlace.nullable().describe('Where that was, while the track is kept.'),
        waitedSeconds: z.int().nullable().describe('From the arrival to the end.'),
        freeMinutes: z.int().describe('So long the captain has to wait.'),
        freeCancelMinutes: z.int().describe('So long cancelling is free.'),
        lateMinutes: z.int().describe('Later than promised by more than this costs the customer nothing.'),
        nearMetres: z.int().describe('So near the car has to stand.'),
        nearerMetres: z
          .int()
          .describe('And so much nearer it has to come before a cancellation costs anything.'),
        isPlaceFaked: z
          .boolean()
          .describe('During this ride the system of the phone said that a program made the place up.'),
        calls: z.int().describe('How often the captain called the customer in the app.'),
        answeredCalls: z.int(),
      })
      .meta({ id: 'ObjectionFacts' }),
    customerBefore: z.int().describe('How many penalties this customer objected to before.'),
    captainNoShows: z.int().describe('How often this captain found nobody before.'),
    captainRides: z.int().describe('And how many rides they completed.'),
    asked: z
      .object({
        at: Moment,
        until: Moment,
        isOver: z.boolean(),
        answer: z.string().nullable(),
        answeredAt: Moment.nullable(),
      })
      .meta({ id: 'AskedAboutPenalty' })
      .nullable(),
    decision: z.enum(['keep', 'waive']).nullable(),
    reason: z.string().nullable(),
    closedBy: z.string().nullable(),
    closedAt: Moment.nullable(),
  })
  .meta({ id: 'ObjectionPage' });
type ObjectionPage = z.infer<typeof ObjectionPage>;

const Reason = Paragraph(300);
const PenaltyDecision = z
  .object({
    decision: z.enum(['keep', 'waive']),
    reason: Reason.describe('Both sides read it as it is written.'),
  })
  .meta({ id: 'PenaltyDecision' });
type PenaltyDecision = z.infer<typeof PenaltyDecision>;
const Waiver = z
  .object({ reason: Reason.describe('Both sides read it as it is written.') })
  .meta({ id: 'PenaltyWaiver' });
type Waiver = z.infer<typeof Waiver>;
const Allowance = z
  .object({ reason: Reason.describe('For the log and the file.') })
  .meta({ id: 'OrderAllowance' });
type Allowance = z.infer<typeof Allowance>;

const MINUTES = 15;
const CancellingFor = z
  .object({
    isPossible: z.boolean().describe('Not after the start, and not after the end.'),
    costs: Money.describe('What the customer pays for the minute of the call.'),
  })
  .meta({ id: 'CancellingForCustomer' });
type CancellingFor = z.infer<typeof CancellingFor>;
const CancellationFor = z
  .object({
    minutesAgo: z.int().min(0).max(MINUTES).describe('When the customer called.'),
    shownPenalty: z.int().min(0).max(100_000_00).describe('What the page said it costs, in minor units.'),
    reason: Reason.describe('For the log.'),
  })
  .meta({ id: 'CancellationForCustomer' });
type CancellationFor = z.infer<typeof CancellationFor>;
const CostQuery = z.object({
  minutesAgo: z.coerce.number().pipe(z.int().min(0).max(MINUTES)).default(0),
  byItself: ByItself,
});
type CostQuery = z.infer<typeof CostQuery>;
const OneQuery = z.object({ byItself: ByItself });

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const Decision = (permission: Permission, operationId: string, description: string) =>
  applyDecorators(
    HttpCode(204),
    OneRide(),
    StaffOnly(permission),
    ApiOperation({ operationId, description }),
    ApiResponse({ status: 204, description: 'It is so now, and the phones know' }),
    Failure(),
  );
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;
const iso = (moment: Date | null) => moment?.toISOString() ?? null;
const noPenalty = () => new ProblemError(404, 'not_found', 'There is no such penalty');
/** An order comes before such a decision or after it, and never beside it. */
const lockCustomer = (trx: Transaction<DB>, id: string) => sql`select lock_customer(${id})`.execute(trx);

@Controller('v1/admin')
export class PanelPenaltyController {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  @Get('penalties/:id')
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'readObjection' })
  @ApiResponse({ status: 200, description: 'The objection to one penalty', standardSchema: ObjectionPage })
  @Failure()
  one(
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<ObjectionPage> {
    return objectionPage(this.#database, idIn(id));
  }

  /** A POST, because every look writes a line into the log. */
  @Post('penalties/:id/chat')
  @HttpCode(200)
  @StaffOnly('decideComplaints')
  @OneRide()
  @ApiOperation({ operationId: 'readObjectionChat', description: 'Writes a line in the log, each time.' })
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
    const { ride_id: rideId, captain_id: captainId } = await this.#objected(this.#database, id);
    return readRideChat(this.#database, { key, person }, { rideId, captainId, why: { penalty: id } });
  }

  @Post('penalties/:id/ask')
  @Decision('decideComplaints', 'askCaptainAboutPenalty', 'Once. The captain has a day to answer.')
  async ask(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<void> {
    await this.#once(key, person, { askAboutPenalty: idIn(id) }, async (trx) => {
      const { ride_id: subject } = await this.#objected(trx, id);
      const { numUpdatedRows } = await trx
        .updateTable('penalty_objections')
        .set({ asked_by: person.id })
        .where('penalty_id', '=', id)
        .where('asked_by', 'is', null)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows === 0n) throw refused('The captain was asked already');
      await writeLog(trx, { action: 'penalty_asked', subject, new: { penalty: id }, ...by(person) });
    });
  }

  @Post('penalties/:id/decision')
  @Decision(
    'decideComplaints',
    'decidePenalty',
    'Both sides read the reason. `keep`: it is owed again. `waive`: nobody pays it. `penalty_closed` with `decided`.',
  )
  async decide(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: PenaltyDecision }) { decision, reason }: PenaltyDecision,
  ): Promise<void> {
    await this.#once(key, person, { decidePenalty: idIn(id), decision, reason }, async (trx) => {
      const { ride_id: subject, customer_id } = await this.#objected(trx, id);
      await lockCustomer(trx, customer_id);
      await trx
        .updateTable('penalty_objections')
        .set({ decision, reason, decided_by: person.id })
        .where('penalty_id', '=', id)
        .execute();
      const action = decision === 'keep' ? 'penalty_kept' : 'penalty_waived';
      await writeLog(trx, { action, subject, new: { penalty: id, reason }, ...by(person) });
    });
  }

  @Post('customers/:id/penalties/:penaltyId/waive')
  @ApiParam({ name: 'penaltyId', schema: { type: 'string', format: 'uuid' } })
  @Decision(
    'suspendCustomers',
    'waivePenalty',
    'Without an objection. Both sides read the reason. `penalty_closed` with `objected`, `collecting`, `paid`, `waived` or `lapsed`.',
  )
  async waive(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Param('penaltyId') penaltyId: string,
    @Body({ schema: Waiver }) { reason }: Waiver,
  ): Promise<void> {
    await this.#once(key, person, { waive: idIn(penaltyId), of: idIn(id), reason }, async (trx) => {
      await lockCustomer(trx, id);
      const row = await trx
        .updateTable('ride_penalties')
        .set({ state: 'waived', waived_by: person.id, reason })
        .where('id', '=', penaltyId)
        .where('customer_id', '=', id)
        .returning('ride_id')
        .executeTakeFirst();
      if (!row) throw noPenalty();
      const line = {
        action: 'penalty_waived',
        subject: row.ride_id,
        new: { penalty: penaltyId, reason },
      } as const;
      await writeLog(trx, { ...line, ...by(person) });
    });
  }

  @Post('customers/:id/allowance')
  @Decision(
    'suspendCustomers',
    'allowOneOrder',
    '«اسمح برحلة واحدة»: one completed ride, which collects all that is open. It ends with a new penalty, too.',
  )
  async allow(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Allowance }) { reason }: Allowance,
  ): Promise<void> {
    await this.#once(key, person, { allow: idIn(id), reason }, async (trx) => {
      await lockCustomer(trx, id);
      const there = await trx.selectFrom('customers').select('id').where('id', '=', id).executeTakeFirst();
      if (!there) throw new ProblemError(404, 'not_found', 'There is no such customer');
      await trx
        .insertInto('order_allowances')
        .values({ customer_id: id, reason, given_by: person.id })
        .execute();
      await writeLog(trx, { action: 'order_allowed', subject: id, new: { reason }, ...by(person) });
    });
  }

  @Post('customers/:id/allowance/end')
  @Decision('suspendCustomers', 'endAllowance', '«تراجع». A ride that was ordered with it goes on.')
  async disallow(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<void> {
    await this.#once(key, person, { disallow: idIn(id) }, async (trx) => {
      await lockCustomer(trx, id);
      const { numUpdatedRows } = await trx
        .updateTable('order_allowances')
        .set({ ended_at: sql`clock_timestamp()`, ended_why: 'taken_back', ended_by: person.id })
        .where('customer_id', '=', id)
        .where('ended_at', 'is', null)
        .executeTakeFirstOrThrow();
      if (numUpdatedRows === 0n) throw refused('This customer has no such permission');
      await writeLog(trx, { action: 'order_allowance_ended', subject: id, ...by(person) });
    });
  }

  @Get('rides/:id/cancelling')
  @StaffOnly('answerPeople')
  @OneRide()
  @ApiQuery({
    name: 'minutesAgo',
    required: false,
    schema: { type: 'integer', minimum: 0, maximum: MINUTES },
  })
  @ApiOperation({ operationId: 'readCancelling', description: 'What «ألغِ عن الزبون» costs the customer.' })
  @ApiResponse({ status: 200, description: 'For the minute of the call', standardSchema: CancellingFor })
  @Failure()
  async cancelling(
    @Param('id') id: string,
    @Query({ schema: CostQuery }) { minutesAgo }: CostQuery,
  ): Promise<CancellingFor> {
    const { rows } = await sql<{ is_possible: boolean; costs: string }>`
      select r.state in ('searching', 'accepted', 'arrived') as is_possible, coalesce(c.costs, 0)::text as costs
      from rides r cross join cancelling_of(r.id, clock_timestamp() - make_interval(mins => ${minutesAgo}::int)) c
      where r.id = ${idIn(id)}`.execute(this.#database);
    const [row] = rows;
    if (!row) throw new ProblemError(404, 'not_found', 'There is no such ride');
    return { isPossible: row.is_possible, costs: toAmount(row.costs) };
  }

  @Post('rides/:id/cancel')
  @Decision(
    'answerPeople',
    'cancelForCustomer',
    '«ألغِ عن الزبون»: it costs what it cost when the customer called. `cancel_costs_more` when that is more than the page said.',
  )
  async cancel(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: CancellationFor }) { minutesAgo, shownPenalty, reason }: CancellationFor,
  ): Promise<void> {
    const asked = { cancelFor: idIn(id), minutesAgo, shownPenalty, reason };
    await this.#once(key, person, asked, async (trx) => {
      const ride = await lockRide(trx, id);
      if (!['searching', 'accepted', 'arrived'].includes(ride.state)) {
        throw refused('This ride can no longer be cancelled');
      }
      const moment = later(await clockOf(trx), -minutesAgo * 60);
      const costs = await cancelRide(trx, ride, { shown: shownPenalty, moment, byTeam: true });
      const line = { action: 'ride_cancelled', subject: id, new: { minutesAgo, costs, reason } } as const;
      await writeLog(trx, { ...line, ...by(person) });
    });
  }

  async #objected(db: Kysely<DB>, id: string) {
    const row = await db
      .selectFrom('ride_penalties as p')
      .innerJoin('penalty_objections as o', 'o.penalty_id', 'p.id')
      .select(['p.ride_id', 'p.customer_id', 'p.captain_id'])
      .where('p.id', '=', idIn(id))
      .executeTakeFirst();
    if (!row) throw noPenalty();
    return row;
  }

  /** What was written goes with the account, so the request keeps only a hash. */
  #once(key: string, person: Person, asked: object, work: (trx: Transaction<DB>) => Promise<void>) {
    return onceForOffice(this.#database, this.#secrets, { key, person }, asked, work);
  }
}

async function objectionPage(db: Kysely<DB>, id: string): Promise<ObjectionPage> {
  const row = await db
    .selectFrom('ride_penalties as p')
    .innerJoin('penalty_objections as o', 'o.penalty_id', 'p.id')
    .innerJoin('rides as r', 'r.id', 'p.ride_id')
    .innerJoin('ride_quotes as q', 'q.id', 'r.quote_id')
    .innerJoin('customers as c', 'c.id', 'p.customer_id')
    .innerJoin('captains as k', 'k.id', 'p.captain_id')
    .leftJoin('staff as s', 's.id', 'o.decided_by')
    .select(['p.why', 'p.amount', 'p.state', 'p.customer_id', 'p.captain_id', 'p.metres', 'p.arrived_at'])
    .select(['p.accepted_at', 'p.promised_at', 'p.ride_id', 'r.number as ride', 'r.state_since'])
    .select(['r.from_name', 'r.to_name', 'q.free_minutes', 's.name as closed_by'])
    .select(['o.number', 'o.words', 'o.made_at', 'o.due_at', 'o.asked_at', 'o.answer_until', 'o.answer'])
    .select(['o.answered_at', 'o.decision', 'o.reason', 'o.closed_at'])
    .select(['c.first_name as customer_first', 'c.last_name as customer_last'])
    .select(['k.first_name as captain_first', 'k.last_name as captain_last'])
    .select([
      placeOf('r.from_place').$notNull().as('from'),
      placeOf('r.to_place').$notNull().as('to'),
      sql<Date>`clock_timestamp()`.as('now'),
      sql<string>`price_of(r.id)`.as('price'),
      sql<number>`setting_at('freeCancelMinutes', q.created_at)::int`.as('free_cancel_minutes'),
      sql<number>`setting_at('captainLateMinutes', q.created_at)::int`.as('late_minutes'),
      sql<number>`setting_at('nearMetres', q.created_at)::int`.as('near_metres'),
      sql<number>`setting_at('carNearerMetres', q.created_at)::int`.as('nearer_metres'),
      // It is noted once in an hour at most.
      sql<boolean>`exists (select from signal_facts f where f.captain_id = p.captain_id and f.is_faked
        and f.at between p.accepted_at - interval '1 hour' and r.state_since)`.as('is_faked'),
      sql<boolean>`p.state = 'objected' and o.due_at <= clock_timestamp()`.as('is_late'),
      sql<boolean>`coalesce(o.answer is null and o.answer_until <= clock_timestamp(), false)`.as('is_over'),
      sql<number | null>`(select round((e.details ->> 'metres')::float8)::int from ride_events e
        where e.ride_id = r.id and e.to_state = 'accepted' and e.captain_id = p.captain_id
        order by e.id desc limit 1)`.as('metres_before'),
      sql<{ longitude: number; latitude: number } | null>`(
        select json_build_object('longitude', st_x(x.place::geometry), 'latitude', st_y(x.place::geometry)) from (
          select e.place, e.happened_at from ride_events e where e.ride_id = r.id and e.place is not null
            and e.captain_id = p.captain_id and e.to_state in ('arrived', 'no_show')
          union all select t.place, t.happened_at from ride_track t
            where t.ride_id = r.id and t.captain_id = p.captain_id and t.place is not null
        ) x order by x.happened_at desc limit 1)`.as('car'),
      sql<number | null>`extract(epoch from r.state_since - p.arrived_at)::int`.as('waited'),
      sql<number>`(select count(*)::int from calls x
        where x.ride_id = r.id and x.captain_id = p.captain_id and x.caller = 'captain')`.as('calls'),
      sql<number>`(select count(*)::int from calls x where x.ride_id = r.id and x.captain_id = p.captain_id
        and x.caller = 'captain' and x.answered_at is not null)`.as('answered_calls'),
      sql<number>`(select count(*)::int from penalty_objections b
        where b.customer_id = p.customer_id and b.number < o.number)`.as('customer_before'),
      sql<number>`(select count(*)::int from rides b
        where b.captain_id = p.captain_id and b.state = 'no_show' and b.number < r.number)`.as('no_shows'),
      sql<number>`(select count(*)::int from rides b where b.captain_id = p.captain_id and b.state = 'completed')`.as(
        'captain_rides',
      ),
    ])
    .where('p.id', '=', id)
    .executeTakeFirst();
  if (!row) throw noPenalty();
  return {
    ...{ now: row.now.toISOString(), id, number: `T-${row.number}`, why: row.why as 'cancelled' },
    ...{ amount: toAmount(row.amount), state: row.state as 'open', isLate: row.is_late },
    ...{ madeAt: row.made_at.toISOString(), answerBy: row.due_at.toISOString(), words: row.words },
    customer: {
      ...{ id: row.customer_id, firstName: row.customer_first },
      name: fullName(row.customer_first, row.customer_last),
    },
    captain: {
      ...{ id: row.captain_id, firstName: row.captain_first },
      name: fullName(row.captain_first, row.captain_last),
    },
    ride: {
      ...{ id: row.ride_id, number: numberOf(row.ride), price: toAmount(row.price) },
      ...{ from: { ...row.from, name: row.from_name }, to: { ...row.to, name: row.to_name } },
      ...{ acceptedAt: row.accepted_at.toISOString(), promisedAt: row.promised_at.toISOString() },
      ...{ arrivedAt: iso(row.arrived_at), endedAt: row.state_since.toISOString() },
    },
    facts: {
      ...{ metres: row.metres, metresBefore: row.metres_before, car: row.car, waitedSeconds: row.waited },
      ...{ freeMinutes: row.free_minutes ?? 0, freeCancelMinutes: row.free_cancel_minutes },
      ...{ lateMinutes: row.late_minutes, nearMetres: row.near_metres, nearerMetres: row.nearer_metres },
      isPlaceFaked: row.is_faked,
      ...{ calls: row.calls, answeredCalls: row.answered_calls },
    },
    ...{ customerBefore: row.customer_before, captainNoShows: row.no_shows, captainRides: row.captain_rides },
    asked:
      row.asked_at && row.answer_until
        ? {
            ...{ at: row.asked_at.toISOString(), until: row.answer_until.toISOString(), isOver: row.is_over },
            ...{ answer: row.answer, answeredAt: iso(row.answered_at) },
          }
        : null,
    ...{ decision: row.decision as 'keep' | null, reason: row.reason, closedBy: row.closed_by },
    closedAt: iso(row.closed_at),
  };
}
