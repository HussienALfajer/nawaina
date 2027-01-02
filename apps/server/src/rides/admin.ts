// What the staff see of the rides: the page «الرحلات» and one ride. Phone numbers are hidden here and not
// only in the panel, and showing one writes a line in the log.

import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { CallEnd } from '../calls/shape.ts';
import { hidden } from '../captains/shapes.ts';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem } from '../http/problem.ts';
import { Cash, cashOf } from '../penalties/shapes.ts';
import { furtherPrice } from '../prices/fare.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { idIn, OneRide } from './customer.controller.ts';
import { DRIVEN, notFound, placeOf, STATES, type State } from './ride.ts';
import { numberOf, Paragraph, RidePlace, VehicleType } from './shapes.ts';

const Moment = z.iso.datetime();
const Money = z.int().describe('In minor units.');

const Choice = z.enum(['all', 'running', 'completed', 'cancelled', 'no_car']);
const Period = z.enum(['today', 'yesterday', 'week', 'month']);
const RidesQuery = z.object({
  state: Choice.default('all'),
  period: Period.default('today'),
  before: z
    .string()
    .regex(/^\d{1,15}$/)
    .optional(),
  byItself: ByItself,
});
type RidesQuery = z.infer<typeof RidesQuery>;
const OneQuery = z.object({ byItself: ByItself });

const Stopped = z.enum(['customer_wants_out', 'car_broken']).nullable();
const AdminRideRow = z
  .object({
    id: z.uuid(),
    number: z.string(),
    order: z.string().describe('For `before`. Falls from one row to the next.'),
    createdAt: Moment,
    customer: z.string(),
    captain: z.string().nullable(),
    from: RidePlace,
    to: RidePlace,
    price: Money,
    state: z.enum(STATES),
    stopReason: Stopped,
    isMarked: z.boolean().describe('Something about it should be looked at.'),
  })
  .meta({ id: 'AdminRideRow' });
const AdminRides = z
  .object({
    rides: z.array(AdminRideRow).describe('Newest first.'),
    next: z.string().nullable().describe('For `before`, to read on. Null at the end.'),
    running: z.int().describe('How many of this period are under way now, whatever state was chosen.'),
  })
  .meta({ id: 'AdminRides' });
type AdminRides = z.infer<typeof AdminRides>;

const AdminPerson = z.object({
  name: z.string(),
  hiddenNumber: z.string().describe('Only its last three digits: «+963 ••• ••• 123».'),
});
const Way = z.object({ metres: z.int(), amount: Money });
const AdminRide = z
  .object({
    id: z.uuid(),
    number: z.string(),
    version: z.int(),
    state: z.enum(STATES),
    createdAt: Moment,
    vehicleType: VehicleType,
    from: RidePlace,
    to: RidePlace,
    note: z.string().nullable(),
    price: Money,
    discount: Money.describe('What the ride uses of a discount of its customer.'),
    cash: Cash.describe('What the customer pays, in its parts.'),
    penalty: z
      .object({
        id: z.uuid(),
        customerId: z.uuid(),
        amount: Money,
        state: z.enum(['open', 'objected', 'paid', 'waived', 'lapsed']),
        hasObjection: z.boolean(),
      })
      .meta({ id: 'AdminRidePenalty' })
      .nullable()
      .describe('What the customer owes the captain of this ride.'),
    received: Money.nullable(),
    commission: z
      .object({
        amount: Money,
        state: z
          .enum(['taken', 'waiting', 'returned'])
          .describe('`waiting`: somebody asked to give it back, and a second person has to say yes.'),
        needsSecond: z.boolean().describe('Whether this person cannot give it back alone.'),
      })
      .meta({ id: 'AdminRideCommission' })
      .nullable()
      .describe('Null while the ride is on, and when it cost its captain nothing.'),
    report: z
      .object({ state: z.enum(['sent', 'waiting', 'accepted', 'refused']), amount: Money })
      .meta({ id: 'AdminRideReport' })
      .nullable()
      .describe('That the customer paid less, as the captain says.'),
    endedBy: z.enum(['customer', 'captain', 'system']).nullable(),
    stopReason: Stopped,
    isStopDisputed: z.boolean(),
    marks: z.array(z.string()).describe('What should be looked at. More are added later.'),
    customer: AdminPerson.meta({ id: 'AdminRideCustomer' }),
    captain: AdminPerson.extend({
      id: z.uuid(),
      vehicleType: VehicleType,
      model: z.string(),
      colour: z.string(),
      plate: z.string(),
      position: CityPlace.nullable().describe('While the ride is on.'),
      positionAt: Moment.nullable(),
    })
      .meta({ id: 'AdminRideCaptain' })
      .nullable(),
    line: z.array(CityPlace).describe('The way of the last price.'),
    track: z.array(CityPlace).describe('Where the car was from the start on.'),
    tariff: z
      .object({
        opening: Money,
        inside: Way,
        outside: Way,
        minutes: z.int(),
        minutesAmount: Money,
        minimum: Money,
        price: Money.describe('Rounded to 10 SYP, and at least the minimum.'),
        startsAt: Moment.describe('Since when this tariff counts.'),
        period: z.string(),
      })
      .meta({ id: 'AdminRideTariff' })
      .nullable()
      .describe('Null for a ride between Azaz and Aleppo.'),
    aleppo: z
      .object({
        point: z.string().describe('The nearest point of the table.'),
        ...{ pointPrice: Money, furtherMetres: z.int(), furtherKm: Money, furtherPrice: Money },
        agreed: Money.nullable().describe(
          'What the ride cost before the customer took another door. It never falls (D-098).',
        ),
        price: Money,
        startsAt: Moment.describe('Since when this table counts.'),
      })
      .meta({ id: 'AdminRideAleppo' })
      .nullable()
      .describe('What the published price was made of (RIDE-43).'),
    prices: z
      .array(
        z
          .object({ why: z.enum(['order', 'destination', 'waiting', 'stopped']), price: Money, at: Moment })
          .meta({ id: 'AdminRidePrice' }),
      )
      .describe('The first is the order. The last one counts.'),
    events: z
      .array(
        z
          .object({
            id: z.string(),
            kind: z.string().describe('Show an unknown one as it is: more are added later.'),
            by: z.enum(['customer', 'captain', 'system']),
            at: Moment.describe('When it happened.'),
            receivedAt: Moment.describe('When we heard of it: later, when the phone was without internet.'),
            captain: z.string().nullable(),
            metresAway: z.int().nullable().describe('From the place where the captain had to be.'),
            reason: z.string().nullable(),
            amount: Money.nullable(),
          })
          .meta({ id: 'AdminRideEvent' }),
      )
      .describe('In the order in which we heard of them.'),
    rounds: z
      .array(
        z
          .object({
            at: Moment,
            captains: z.int(),
            acceptedAfter: z.int().nullable().describe('In seconds, when one of them accepted.'),
          })
          .meta({ id: 'AdminRideRound' }),
      )
      .describe('Each time that captains were asked.'),
    lastCall: z
      .object({
        by: z.enum(['customer', 'captain']),
        at: Moment,
        how: CallEnd.nullable().describe('Null while it runs.'),
      })
      .meta({ id: 'AdminRideCall' })
      .nullable()
      .describe('Between the customer and this captain, inside the app.'),
    passedOn: z
      .array(
        z.object({ id: z.uuid(), by: z.string(), words: z.string(), at: Moment }).meta({ id: 'PassedOn' }),
      )
      .describe('What the team told one of them from the other, the first one first.'),
  })
  .meta({ id: 'AdminRide' });
type AdminRide = z.infer<typeof AdminRide>;

const Whose = z.object({ whose: z.enum(['customer', 'captain']) }).meta({ id: 'WhoseNumber' });
type Whose = z.infer<typeof Whose>;
const NewPassedOn = z
  .object({
    words: Paragraph(300),
    captainId: z.uuid().describe('Whose words these are: of the captain of the ride when they were begun.'),
  })
  .meta({ id: 'NewPassedOn' });
type NewPassedOn = z.infer<typeof NewPassedOn>;
export const ShownNumber = z.object({ number: z.string() }).meta({ id: 'ShownNumber' });
export type ShownNumber = z.infer<typeof ShownNumber>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

const PAGE = 100;
/** «أُلغيت» is everything that ended before the start, but for the rides without a car. */
const STATES_OF: Record<Exclude<RidesQuery['state'], 'all'>, State[]> = {
  running: ['searching', ...DRIVEN],
  completed: ['completed'],
  cancelled: ['cancelled', 'no_show'],
  no_car: ['no_car'],
};
/** In Syria. The week begins on Sunday, like the prices of a week (S-010). */
const START = {
  today: sql`date_trunc('day', now() at time zone 'Asia/Damascus')`,
  yesterday: sql`date_trunc('day', now() at time zone 'Asia/Damascus') - interval '1 day'`,
  week: sql`date_trunc('week', now() at time zone 'Asia/Damascus' + interval '1 day') - interval '1 day'`,
  month: sql`date_trunc('month', now() at time zone 'Asia/Damascus')`,
};
const within = (period: RidesQuery['period']) => {
  const since = sql`r.created_at >= (${START[period]}) at time zone 'Asia/Damascus'`;
  if (period === 'yesterday') {
    return sql<boolean>`(${since} and r.created_at < (${START.today}) at time zone 'Asia/Damascus')`;
  }
  // A ride that is on belongs to today, also after midnight.
  return sql<boolean>`(${since} or r.ended_by is null)`;
};
const fullName = (first: string | null, last: string | null) => `${first ?? ''} ${last ?? ''}`.trim();

async function readRides(db: Kysely<DB>, { state, period, before }: RidesQuery): Promise<AdminRides> {
  const [rows, { running }] = await Promise.all([
    db
      .selectFrom('rides as r')
      .innerJoin('customers as c', 'c.id', 'r.customer_id')
      .leftJoin('captains as k', 'k.id', 'r.captain_id')
      .select(['r.id', 'r.number', 'r.created_at', 'r.state', 'r.stop_reason', 'r.marks'])
      .select(['r.from_name', 'r.to_name', 'c.first_name', 'c.last_name'])
      .select(['r.captain_id', 'k.first_name as captain_first', 'k.last_name as captain_last'])
      .select([
        placeOf('r.from_place').$notNull().as('from'),
        placeOf('r.to_place').$notNull().as('to'),
        sql<string>`(select price from ride_prices where ride_id = r.id order by id desc limit 1)`.as(
          'price',
        ),
      ])
      .$if(state !== 'all', (query) =>
        query.where('r.state', 'in', STATES_OF[state as keyof typeof STATES_OF]),
      )
      .where(within(period))
      .$if(before !== undefined, (query) => query.where('r.number', '<', before as string))
      .orderBy('r.number', 'desc')
      .limit(PAGE + 1)
      .execute(),
    db
      .selectFrom('rides as r')
      .select(sql<number>`count(*)::int`.as('running'))
      .where('r.state', 'in', STATES_OF.running)
      .where(within(period))
      .executeTakeFirstOrThrow(),
  ]);
  const page = rows.slice(0, PAGE);
  return {
    rides: page.map((row) => ({
      id: row.id,
      number: numberOf(row.number),
      order: row.number,
      createdAt: row.created_at.toISOString(),
      customer: fullName(row.first_name, row.last_name),
      captain: row.captain_id && fullName(row.captain_first, row.captain_last),
      from: { ...row.from, name: row.from_name },
      to: { ...row.to, name: row.to_name },
      price: Number(row.price),
      state: row.state as State,
      stopReason: row.stop_reason as AdminRide['stopReason'],
      isMarked: row.marks.length > 0,
    })),
    next: rows.length > PAGE ? (page.at(-1)?.number ?? null) : null,
    running,
  };
}

const metresTo = (place: 'r.from_place' | 'r.to_place') =>
  sql`round(st_distance(e.place, ${sql.ref(place)}))::int`;

/** One statement after the other in one picture of the database, so that they tell of the same moment. */
const readRide = (database: Kysely<DB>, id: string, person: Person): Promise<AdminRide> =>
  database
    .transaction()
    .setIsolationLevel('repeatable read')
    .setAccessMode('read only')
    .execute(async (db) => {
      const ride = await db
        .selectFrom('rides as r')
        .innerJoin('customers as c', 'c.id', 'r.customer_id')
        .leftJoin('captains as k', 'k.id', 'r.captain_id')
        .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
        .select(['r.id', 'r.number', 'r.version', 'r.state', 'r.created_at', 'r.vehicle_type', 'r.note'])
        .select(['r.from_name', 'r.to_name', 'r.received', 'r.ended_by', 'r.stop_reason'])
        .select(['r.is_stop_disputed', 'r.marks', 'r.captain_id'])
        .select(['c.first_name', 'c.last_name', 'c.number as customer_number'])
        .select(['k.first_name as captain_first', 'k.last_name as captain_last'])
        .select([
          'k.number as captain_number',
          'r.car_type as car',
          'r.car_model as model',
          'r.car_colour as colour',
          'r.car_plate as plate',
        ])
        .select([
          placeOf('r.from_place').$notNull().as('from'),
          placeOf('r.to_place').$notNull().as('to'),
          placeOf('w.place').as('position'),
          'w.place_at',
          sql<{ by: 'customer' | 'captain'; at: string; how: CallEnd | null } | null>`(
            select json_build_object('by', x.caller, 'at', x.started_at, 'how', x.how) from calls x
            where x.ride_id = r.id and x.captain_id = r.captain_id order by x.started_at desc limit 1)`.as(
            'last_call',
          ),
          sql<AdminRide['commission']>`(
            select json_build_object('amount', m.amount, 'state', case
              when is_commission_returned(r.id) then 'returned'
              when exists (select from corrections x where x.ride_id = r.id and x.state = 'waiting') then 'waiting'
              else 'taken' end,
              'needsSecond', m.amount > left_alone('captain_balance', r.captain_id, ${person.id}))
            from ride_commissions m join commission_terms t on t.id = m.terms_id
            where m.ride_id = r.id and m.amount > 0 and not t.is_waived)`.as('commission'),
          sql<string>`coalesce((select coalesce(d.used, least(d.fixed, fare_now(r.id))) from ride_discounts d
            where d.ride_id = r.id), 0)`.as('discount'),
          cashOf.as('cash'),
          sql<
            AdminRide['penalty']
          >`(select json_build_object('id', p.id, 'customerId', p.customer_id, 'amount', p.amount, 'state', p.state,
              'hasObjection', exists (select from penalty_objections o where o.penalty_id = p.id))
            from ride_penalties p where p.ride_id = r.id)`.as('penalty'),
          sql<AdminRide['report']>`(select json_build_object('state', n.state, 'amount', n.amount)
            from non_payment_reports n where n.ride_id = r.id)`.as('report'),
        ])
        .where('r.id', '=', id)
        .executeTakeFirst();
      if (!ride) throw notFound();
      const prices = await db
        .selectFrom('ride_prices')
        .select(['why', 'price', 'created_at'])
        .where('ride_id', '=', id)
        .orderBy('id')
        .execute();
      const quote = await db
        .selectFrom('ride_quotes as q')
        .innerJoin('ride_prices as p', 'p.quote_id', 'q.id')
        .leftJoin('tariffs as t', 't.id', 'q.tariff_id')
        .leftJoin('tariff_periods as d', 'd.id', 'q.period_id')
        .leftJoin('aleppo_tables as a', 'a.id', 'q.table_id')
        .leftJoin('aleppo_points as o', (join) =>
          join.onRef('o.table_id', '=', 'q.table_id').onRef('o.position', '=', 'q.point_position'),
        )
        .select(['a.starts_at as table_starts_at', 'o.name as point', 'q.point_price', 'q.further_metres'])
        .select(['q.further_km', 'q.agreed_price'])
        .select(['q.opening', 'q.km_inside', 'q.km_outside', 'q.minute', 'q.minimum', 'q.price'])
        .select(['q.metres_inside', 'q.metres_outside', 'q.seconds', 't.starts_at', 'd.name as period'])
        .select(sql<{ coordinates: [number, number][] }>`st_asgeojson(q.line)::json`.as('line'))
        .where('p.ride_id', '=', id)
        .orderBy('p.id', 'desc')
        .limit(1)
        .executeTakeFirstOrThrow();
      const events = await db
        .selectFrom('ride_events as e')
        .innerJoin('rides as r', 'r.id', 'e.ride_id')
        .leftJoin('captains as k', 'k.id', 'e.captain_id')
        .select(['e.id', 'e.kind', 'e.made_by', 'e.happened_at', 'e.received_at', 'e.details'])
        .select(['e.captain_id', 'k.first_name', 'k.last_name'])
        .select(
          sql<number | null>`case
            when e.kind = 'arrived' then ${metresTo('r.from_place')}
            when e.kind = 'finished' then ${metresTo('r.to_place')} end`.as('metres_away'),
        )
        .where('e.ride_id', '=', id)
        .orderBy('e.id')
        .execute();
      const rounds = await db
        .selectFrom('ride_offers')
        .select([
          sql<Date>`min(sent_at)`.as('at'),
          sql<number>`count(*)::int`.as('captains'),
          sql<
            number | null
          >`max(extract(epoch from answered_at - sent_at)::int) filter (where answer = 'accepted')`.as(
            'accepted_after',
          ),
        ])
        .where('ride_id', '=', id)
        .groupBy(['search', 'round'])
        .orderBy('search')
        .orderBy('round')
        .execute();
      const track = await db
        .selectFrom('ride_track as t')
        .select(placeOf('t.place').$notNull().as('place'))
        .where('t.ride_id', '=', id)
        .where('t.place', 'is not', null)
        .where(
          't.happened_at',
          '>=',
          sql<Date>`(select happened_at from ride_events where ride_id = ${id} and to_state = 'in_progress')`,
        )
        .orderBy('t.happened_at')
        .orderBy('t.id')
        .execute();
      const passedOn = await db
        .selectFrom('passed_on as o')
        .innerJoin('staff as s', 's.id', 'o.staff_id')
        .select(['o.id', 'o.words', 'o.made_at', 's.name'])
        .where('o.ride_id', '=', id)
        .orderBy('o.made_at')
        .execute();
      const isOn = (DRIVEN as string[]).includes(ride.state);
      const part = (rate: string | null, metres: number) => ({
        metres,
        amount: Math.round((Number(rate) * metres) / 1_000),
      });
      return {
        id: ride.id,
        number: numberOf(ride.number),
        version: ride.version,
        state: ride.state as State,
        createdAt: ride.created_at.toISOString(),
        vehicleType: ride.vehicle_type as AdminRide['vehicleType'],
        from: { ...ride.from, name: ride.from_name },
        to: { ...ride.to, name: ride.to_name },
        note: ride.note,
        price: Number(prices.at(-1)?.price),
        discount: Number(ride.discount),
        ...{ cash: ride.cash, penalty: ride.penalty },
        received: ride.received === null ? null : Number(ride.received),
        ...{ commission: ride.commission, report: ride.report },
        endedBy: ride.ended_by as AdminRide['endedBy'],
        stopReason: ride.stop_reason as AdminRide['stopReason'],
        isStopDisputed: ride.is_stop_disputed,
        marks: ride.marks,
        customer: {
          name: fullName(ride.first_name, ride.last_name),
          hiddenNumber: hidden(ride.customer_number ?? ''),
        },
        captain: ride.captain_id
          ? {
              id: ride.captain_id,
              name: fullName(ride.captain_first, ride.captain_last),
              hiddenNumber: hidden(ride.captain_number ?? ''),
              vehicleType: ride.car as AdminRide['vehicleType'],
              model: ride.model ?? '',
              colour: ride.colour ?? '',
              plate: ride.plate ?? '',
              position: isOn ? ride.position : null,
              positionAt: isOn ? (ride.place_at?.toISOString() ?? null) : null,
            }
          : null,
        line: quote.line.coordinates.map(([longitude, latitude]) => ({ longitude, latitude })),
        track: track.map(({ place }) => place),
        aleppo: quote.table_starts_at && {
          ...{ point: quote.point ?? '', pointPrice: Number(quote.point_price) },
          ...{ furtherMetres: quote.further_metres ?? 0, furtherKm: Number(quote.further_km) },
          furtherPrice: furtherPrice(Number(quote.further_km), quote.further_metres ?? 0),
          agreed: quote.agreed_price === null ? null : Number(quote.agreed_price),
          ...{ price: Number(quote.price), startsAt: quote.table_starts_at.toISOString() },
        },
        tariff: quote.starts_at && {
          opening: Number(quote.opening),
          inside: part(quote.km_inside, quote.metres_inside),
          outside: part(quote.km_outside, quote.metres_outside),
          minutes: Math.ceil(quote.seconds / 60),
          minutesAmount: Math.round((Number(quote.minute) * quote.seconds) / 60),
          minimum: Number(quote.minimum),
          price: Number(quote.price),
          startsAt: quote.starts_at.toISOString(),
          period: quote.period ?? '',
        },
        prices: prices.map(({ why, price, created_at }) => ({
          why: why as 'order',
          price: Number(price),
          at: created_at.toISOString(),
        })),
        events: events.map((event) => {
          const { reason, price, received, byTeam } = event.details as {
            byTeam?: boolean;
            reason?: string;
            price?: number;
            received?: number;
          };
          return {
            id: event.id,
            // For a customer who called us.
            kind: event.kind === 'cancelled' && byTeam ? 'cancelled_by_team' : event.kind,
            by: event.made_by as 'system',
            at: event.happened_at.toISOString(),
            receivedAt: event.received_at.toISOString(),
            captain: event.captain_id && fullName(event.first_name, event.last_name),
            metresAway: event.metres_away,
            reason: reason ?? null,
            amount: price ?? received ?? null,
          };
        }),
        rounds: rounds.map(({ at, captains, accepted_after }) => ({
          at: at.toISOString(),
          captains,
          acceptedAfter: accepted_after,
        })),
        lastCall: ride.last_call && { ...ride.last_call, at: new Date(ride.last_call.at).toISOString() },
        passedOn: passedOn.map(({ id, name, words, made_at }) => ({
          ...{ id, by: name, words },
          at: made_at.toISOString(),
        })),
      };
    });

@Controller('v1/admin/rides')
export class RideAdminController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('readRides')
  @ApiOperation({ operationId: 'readRides' })
  @ApiQuery({ name: 'state', required: false, enum: Choice.options })
  @ApiQuery({ name: 'period', required: false, enum: Period.options })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @ApiQuery({ name: 'byItself', required: false, enum: ['true'], description: ByItself.description ?? '' })
  @ApiResponse({ status: 200, description: 'Newest first', standardSchema: AdminRides })
  @Failure()
  list(@Query({ schema: RidesQuery }) query: RidesQuery): Promise<AdminRides> {
    return readRides(this.#database, query);
  }

  @Get(':id')
  @StaffOnly('readRides')
  @OneRide()
  @ApiOperation({ operationId: 'readRide' })
  @ApiQuery({ name: 'byItself', required: false, enum: ['true'], description: ByItself.description ?? '' })
  @ApiResponse({ status: 200, description: 'One ride with all that happened', standardSchema: AdminRide })
  @Failure()
  one(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: object,
  ): Promise<AdminRide> {
    return readRide(this.#database, idIn(id), person);
  }

  @Post(':id/numbers')
  @HttpCode(200)
  @StaffOnly('readRides')
  @OneRide()
  @ApiOperation({ operationId: 'showNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The whole number', standardSchema: ShownNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Whose }) { whose }: Whose,
  ): Promise<ShownNumber> {
    const row = await this.#database
      .selectFrom('rides as r')
      .innerJoin('customers as c', 'c.id', 'r.customer_id')
      .leftJoin('captains as k', 'k.id', 'r.captain_id')
      .select(['r.number as ride', 'c.number as customer', 'k.number as captain'])
      .select(['r.customer_id', 'r.captain_id'])
      .where('r.id', '=', idIn(id))
      .executeTakeFirst();
    const number = row?.[whose];
    if (!number) throw notFound();
    // A ride may get another captain, and a key counts for the person whose number was shown.
    const of = whose === 'customer' ? row.customer_id : (row.captain_id as string);
    // Without the number in the answer that is saved, or it would stay there for ever.
    await once(
      this.#database,
      { key, staffId: person.id, asked: { ride: id, whose, person: of } },
      async (trx) => {
        const by = { staffId: person.id, channel: 'panel' } as const;
        const shown = { ride: numberOf(row.ride), whose, person: of };
        await writeLog(trx, { action: 'number_shown', subject: id, new: shown, ...by });
        return {};
      },
    );
    return { number };
  }
  /** Also after the end, or when the captain gave it back: whoever wrote meanwhile does not lose the words. */
  @Post(':id/passed-on')
  @HttpCode(204)
  @StaffOnly('readRides')
  @OneRide()
  @ApiOperation({
    operationId: 'writePassedOn',
    description: 'What the team told one of the two from the other.',
  })
  @ApiResponse({ status: 204, description: 'It stays with the ride' })
  @Failure()
  async passedOn(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewPassedOn }) { words, captainId }: NewPassedOn,
  ): Promise<void> {
    const between = await this.#database
      .selectFrom('conversations')
      .select('captain_id')
      .where('ride_id', '=', idIn(id))
      .where('captain_id', '=', captainId)
      .executeTakeFirst();
    if (!between) throw notFound();
    // The words go with the account of either of them, so the request keeps only their hash.
    const asked = { passedOn: id, captainId, words: createHash('sha256').update(words).digest('hex') };
    await once(this.#database, { key, staffId: person.id, asked }, async (trx) => {
      await trx
        .insertInto('passed_on')
        .values({ ride_id: id, captain_id: captainId, staff_id: person.id, words })
        .execute();
      return {};
    });
  }
}
