// «الطوارئ» and «الآن» in the panel. Whoever may not follow alarms gets nothing of them, whatever their page shows.
import { createHash } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { fullName, hidden } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { Live } from '../rides/live.ts';
import { DRIVEN, placeOf, refused, STATES, type State } from '../rides/ride.ts';
import { numberOf, RidePlace, VehicleType } from '../rides/shapes.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { may } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';
import { lockAlarm, noAlarm, type PersonNow, peopleNow, tellThePanels, writeAlarmEvent } from './alarms.ts';
import { dutyWeek, hoursLeft } from './duty.ts';
import { AlarmNews, alarmNewsFor, Follower, OpenAlarm, SIDES } from './news.ts';

const Moment = z.iso.datetime();
const OneQuery = z.object({ byItself: ByItself });
const PanelState = z.enum(['open', 'silent', 'closed']);
/** As far as a known place helps somebody to say where they are (AC-13). */
const NEAR_METRES = 500;
const RECENT = 20;

const Spot = z
  .object({
    at: z.object({ longitude: z.number(), latitude: z.number() }),
    takenAt: Moment,
    accuracy: z.number().nullable(),
    near: z.string().nullable().describe('The nearest known place, within 500 metres.'),
  })
  .meta({ id: 'AlarmSpot' });
const AlarmPerson = z
  .object({
    name: z.string(),
    gender: z.enum(['man', 'woman']).nullable(),
    hiddenNumber: z.string(),
  })
  .meta({ id: 'AlarmPerson' });
const AlarmPage = z
  .object({
    id: z.uuid(),
    now: Moment,
    side: z.enum(SIDES),
    state: z.enum(['ringing', 'followed', 'closed']),
    pressedAt: Moment,
    receivedAt: Moment,
    everybodyWhy: z.enum(['nobody_on_duty', 'no_answer', 'follower_gone']).nullable(),
    follower: Follower.nullable(),
    lostFollower: z.string().nullable(),
    fineAt: Moment.nullable(),
    place: Spot.nullable(),
    noPlace: z.enum(['refused', 'unknown']).nullable(),
    ride: z
      .object({ id: z.uuid(), number: z.string(), state: z.enum(STATES), from: RidePlace, to: RidePlace })
      .meta({ id: 'AlarmRide' })
      .nullable(),
    car: z
      .object({
        vehicleType: VehicleType,
        model: z.string(),
        colour: z.string(),
        plate: z.string(),
        place: Spot.nullable().describe('While the captain of this alarm drives the ride.'),
      })
      .meta({ id: 'AlarmCar' })
      .nullable(),
    customer: AlarmPerson.nullable(),
    captain: AlarmPerson.nullable(),
    people: z
      .array(z.object({ name: z.string(), isOnDuty: z.boolean(), panel: PanelState, isMe: z.boolean() }))
      .describe('Everybody who may follow, as they are now.'),
    reason: z.string().nullable(),
    closedAt: Moment.nullable(),
    policePhone: z.string().nullable(),
  })
  .meta({ id: 'AlarmPage' });
type AlarmPage = z.infer<typeof AlarmPage>;
const Alarms = z
  .object({
    now: Moment,
    policePhone: z.string().nullable().describe('Without it nobody sees the button.'),
    open: z.array(OpenAlarm),
    onDuty: z.array(
      z
        .object({
          name: z.string(),
          isMe: z.boolean(),
          panel: PanelState,
          until: z.int().describe('The hour in Syria at which the duty ends, 24 for midnight.'),
          hoursLeft: z.int().describe('168 for somebody who is never off duty.'),
        })
        .meta({ id: 'OnDuty' }),
    ),
    recent: z.array(
      z
        .object({
          id: z.uuid(),
          pressedAt: Moment,
          side: z.enum(SIDES),
          name: z.string(),
          ride: z.string().nullable(),
          reason: z.string(),
          answeredSeconds: z.int().nullable().describe('From when it reached us until somebody followed.'),
        })
        .meta({ id: 'ClosedAlarm' }),
    ),
  })
  .meta({ id: 'Alarms' });
type Alarms = z.infer<typeof Alarms>;
const Presence = z
  .object({ panelId: z.uuid().describe('Made by the page when it opens.'), hasSound: z.boolean() })
  .meta({ id: 'Presence' });
type Presence = z.infer<typeof Presence>;
const Leaving = z.object({ panelId: z.uuid() }).meta({ id: 'LeavingPanel' });
type Leaving = z.infer<typeof Leaving>;
const Closing = z.object({ reason: z.string().trim().min(4).max(200) }).meta({ id: 'ClosingAlarm' });
type Closing = z.infer<typeof Closing>;
const AskedNumber = z
  .object({ whose: z.enum(SIDES), toCall: z.boolean().default(false) })
  .meta({ id: 'AskedAlarmNumber' });
type AskedNumber = z.infer<typeof AskedNumber>;
const AlarmNumber = z.object({ number: z.string() }).meta({ id: 'AlarmNumber' });
type AlarmNumber = z.infer<typeof AlarmNumber>;
const TriedBell = z
  .object({ names: z.array(z.string()).describe('At whom it rings.') })
  .meta({ id: 'TriedBell' });
type TriedBell = z.infer<typeof TriedBell>;
const LivePlace = {
  place: z.object({ longitude: z.number(), latitude: z.number() }).nullable(),
  placeAt: Moment.nullable(),
};
const LiveMap = z
  .object({
    now: Moment,
    rides: z.array(
      z
        .object({
          ...{ id: z.uuid(), number: z.string(), state: z.enum(STATES) },
          ...{
            customer: z.string(),
            captain: z.string(),
            plate: z.string(),
            car: z.string(),
            colour: z.string(),
          },
          ...{ from: RidePlace, to: RidePlace, ...LivePlace },
        })
        .meta({ id: 'LiveRide' }),
    ),
    captains: z
      .array(
        z
          .object({
            id: z.uuid(),
            name: z.string(),
            plate: z.string(),
            car: z.string(),
            colour: z.string(),
            ...LivePlace,
          })
          .meta({ id: 'LiveCaptain' }),
      )
      .describe('At work and without a ride. Nobody who is off work.'),
    alarms: z
      .array(OpenAlarm.extend(LivePlace).meta({ id: 'LiveAlarm' }))
      .describe('Empty for whoever may not follow alarms.'),
  })
  .meta({ id: 'LiveMap' });
type LiveMap = z.infer<typeof LiveMap>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

/** The nearest place that people know, for whoever says where somebody is. */
const nearestTo = (place: unknown) => sql<string | null>`(
  select name from landmarks where state = 'shown' and st_dwithin(place, ${place}, ${NEAR_METRES})
  order by place <-> ${place} limit 1)`;

async function alarmPage(db: Kysely<DB>, id: string, me: string): Promise<AlarmPage> {
  const row = await db
    .selectFrom('alarms as a')
    .leftJoin('customers as c', 'c.id', 'a.customer_id')
    .leftJoin('captains as k', 'k.id', 'a.captain_id')
    .leftJoin('rides as r', 'r.id', 'a.ride_id')
    .leftJoin('staff as f', 'f.id', 'a.follower_id')
    .leftJoin('staff as l', 'l.id', 'a.lost_follower_id')
    // Only while this captain drives this ride. Nobody is followed after their work.
    .leftJoin('captain_work as w', (join) =>
      join
        .onRef('w.captain_id', '=', 'a.captain_id')
        .onRef('w.captain_id', '=', 'r.captain_id')
        .on('r.state', 'in', [...DRIVEN])
        .on('a.state', '<>', 'closed'),
    )
    .selectAll('a')
    .select([
      'c.first_name as customer_first',
      'c.last_name as customer_last',
      'c.gender',
      'c.number as customer_number',
    ])
    .select(['k.first_name as captain_first', 'k.last_name as captain_last', 'k.number as captain_number'])
    .select(['r.number as ride_number', 'r.state as ride_state', 'r.from_name', 'r.to_name'])
    .select(['f.name as follower', 'l.name as lost', 'w.place_at', 'w.accuracy as car_accuracy'])
    .select([
      placeOf('r.from_place').as('from'),
      placeOf('r.to_place').as('to'),
      placeOf('w.place').as('car_place'),
      nearestTo(sql.ref('w.place')).as('car_near'),
      sql<Date>`clock_timestamp()`.as('now'),
    ])
    .where('a.id', '=', id)
    .executeTakeFirst();
  if (!row) throw noAlarm();
  const [last, people, policePhone] = await Promise.all([
    db
      .selectFrom('alarm_places as p')
      .select(['p.accuracy', 'p.happened_at'])
      .select([placeOf('p.place').$notNull().as('at'), nearestTo(sql.ref('p.place')).as('near')])
      .where('p.alarm_id', '=', id)
      // One that waited on the phone is older than the ones that came meanwhile.
      .orderBy('p.happened_at', 'desc')
      .orderBy('p.id', 'desc')
      .limit(1)
      .executeTakeFirst(),
    peopleNow(db),
    settingAt(db, 'policePhone'),
  ]);
  const isOnRide = row.ride_id !== null;
  return {
    id: row.id,
    now: row.now.toISOString(),
    side: row.side as AlarmPage['side'],
    state: row.state as AlarmPage['state'],
    pressedAt: row.pressed_at.toISOString(),
    receivedAt: row.received_at.toISOString(),
    everybodyWhy: row.state === 'ringing' ? (row.everybody_why as AlarmPage['everybodyWhy']) : null,
    follower: row.follower_id ? { name: row.follower ?? '', isMe: row.follower_id === me } : null,
    lostFollower: row.state === 'ringing' ? row.lost : null,
    fineAt: row.fine_at?.toISOString() ?? null,
    place: last
      ? { at: last.at, takenAt: last.happened_at.toISOString(), accuracy: last.accuracy, near: last.near }
      : null,
    noPlace: row.no_place as AlarmPage['noPlace'],
    ride:
      isOnRide && row.from && row.to
        ? {
            ...{
              id: row.ride_id as string,
              number: numberOf(row.ride_number ?? ''),
              state: row.ride_state as State,
            },
            ...{ from: { ...row.from, name: row.from_name }, to: { ...row.to, name: row.to_name } },
          }
        : null,
    car: isOnRide
      ? {
          vehicleType: row.car_type as z.infer<typeof VehicleType>,
          ...{ model: row.car_model ?? '', colour: row.car_colour ?? '', plate: row.car_plate ?? '' },
          place:
            row.car_place && row.place_at
              ? {
                  ...{ at: row.car_place, takenAt: row.place_at.toISOString() },
                  ...{ accuracy: row.car_accuracy, near: row.car_near },
                }
              : null,
        }
      : null,
    customer: row.customer_id
      ? {
          name: fullName(row.customer_first, row.customer_last),
          gender: row.gender as 'man' | 'woman',
          hiddenNumber: hidden(row.customer_number ?? ''),
        }
      : null,
    captain: row.captain_id
      ? {
          name: fullName(row.captain_first, row.captain_last),
          gender: null,
          hiddenNumber: hidden(row.captain_number ?? ''),
        }
      : null,
    people: people.map(({ id: personId, ...person }) => ({ ...person, isMe: personId === me })),
    reason: row.reason,
    closedAt: row.closed_at?.toISOString() ?? null,
    policePhone,
  };
}

@Controller('v1/admin')
export class AlarmPanelController {
  readonly #database: Database;
  readonly #live: Live;

  constructor(@Inject(Database) database: Database, @Inject(Live) live: Live) {
    this.#database = database;
    this.#live = live;
  }

  /** The key only for the rule: the same sign of life twice says nothing new. */
  @Post('presence')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @ApiOperation({ operationId: 'showPresence', description: 'Every 5 seconds from every open page.' })
  @ApiResponse({ status: 200, description: 'What rings here', standardSchema: AlarmNews })
  @Failure()
  async presence(
    @IdempotencyKey() _key: string,
    @Staff() person: Person,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
    @Body({ schema: Presence }) { panelId, hasSound }: Presence,
  ): Promise<AlarmNews> {
    const seen = await this.#database
      .insertInto('staff_presence')
      .values({ id: panelId, staff_id: person.id, has_sound: hasSound })
      .onConflict((conflict) =>
        conflict
          .column('id')
          .doUpdateSet({ seen_at: sql`clock_timestamp()`, has_sound: hasSound, left_at: null })
          .where('staff_presence.staff_id', '=', person.id),
      )
      .returning('id')
      .executeTakeFirst();
    if (!seen) throw new ProblemError(409, 'transition_refused', 'This panel is of somebody else');
    return alarmNewsFor(this.#database, person.id);
  }

  @Post('presence/leave')
  @HttpCode(204)
  @StaffOnly('followAlarms')
  @ApiOperation({ operationId: 'leavePanel', description: 'The page is about to close.' })
  @ApiResponse({ status: 204, description: 'It counts as closed at once' })
  @Failure()
  async leave(
    @IdempotencyKey() _key: string,
    @Staff() person: Person,
    @Body({ schema: Leaving }) { panelId }: Leaving,
  ): Promise<void> {
    await this.#database
      .updateTable('staff_presence')
      .set({ left_at: sql`clock_timestamp()` })
      .where('id', '=', panelId)
      .where('staff_id', '=', person.id)
      .execute();
  }

  /** Not in the contract, whose clients know no answer without an end. */
  @Get('alarms/live')
  @StaffOnly('followAlarms')
  @ApiExcludeEndpoint()
  live(@Req() request: Request, @Res() response: Response): void {
    this.#live.openForPanel(request, response);
  }

  @Get('alarms/news')
  @StaffOnly('followAlarms')
  @ApiOperation({
    operationId: 'readAlarmNews',
    description: 'What `GET /v1/admin/alarms/live` sends, for a page that cannot hold a connection.',
  })
  @ApiResponse({ status: 200, description: 'What rings here', standardSchema: AlarmNews })
  @Failure()
  news(
    @Staff() person: Person,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<AlarmNews> {
    return alarmNewsFor(this.#database, person.id);
  }

  @Get('alarms')
  @StaffOnly('followAlarms')
  @ApiOperation({ operationId: 'readAlarms' })
  @ApiResponse({ status: 200, description: 'The page «الطوارئ»', standardSchema: Alarms })
  @Failure()
  async list(
    @Staff() person: Person,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<Alarms> {
    const [news, people, week, policePhone, recent] = await Promise.all([
      alarmNewsFor(this.#database, person.id),
      peopleNow(this.#database),
      dutyWeek(this.#database),
      settingAt(this.#database, 'policePhone'),
      this.#database
        .selectFrom('alarms as a')
        .leftJoin('customers as c', 'c.id', 'a.customer_id')
        .leftJoin('captains as k', 'k.id', 'a.captain_id')
        .leftJoin('rides as r', 'r.id', 'a.ride_id')
        .select(['a.id', 'a.side', 'a.pressed_at', 'a.reason', 'r.number'])
        .select([
          sql<string>`case a.side when 'customer' then c.first_name else k.first_name end`.as('name'),
          // The first time somebody followed: whoever was gone again had answered too.
          sql<number | null>`(select extract(epoch from min(e.happened_at) - a.received_at)::int
            from alarm_events e where e.alarm_id = a.id and e.kind = 'followed')`.as('answered'),
        ])
        .where('a.state', '=', 'closed')
        .orderBy('a.received_at', 'desc')
        .limit(RECENT)
        .execute(),
    ]);
    const until = (one: PersonNow) => {
      const left = hoursLeft(week, one.id);
      return { hoursLeft: left, until: (week.now.hour + left) % 24 || 24 };
    };
    return {
      now: news.now,
      policePhone,
      open: news.alarms,
      onDuty: people
        .filter(({ isOnDuty }) => isOnDuty)
        .map((one) => ({ name: one.name, isMe: one.id === person.id, panel: one.panel, ...until(one) })),
      recent: recent.map((row) => ({
        ...{ id: row.id, pressedAt: row.pressed_at.toISOString(), side: row.side as 'customer' | 'captain' },
        ...{ name: row.name, ride: row.number === null ? null : numberOf(row.number) },
        ...{ reason: row.reason ?? '', answeredSeconds: row.answered },
      })),
    };
  }

  @Post('alarms/test')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @ApiOperation({
    operationId: 'tryBell',
    description: '«جرّب الجرس»: at whoever is on duty, and nobody else.',
  })
  @ApiResponse({ status: 200, description: 'It rings, or nobody hears it', standardSchema: TriedBell })
  @Failure()
  async tryBell(@IdempotencyKey() key: string, @Staff() person: Person): Promise<TriedBell> {
    return once(this.#database, { key, staffId: person.id, asked: { bell: true } }, async (trx) => {
      const { rows } = await sql<{ name: string }>`
        with rung as (
          update staff_presence set bell_at = clock_timestamp()
          where staff_id in (select who_is_on_duty()) and has_sound and left_at is null
            and seen_at > clock_timestamp() - interval '15 seconds'
          returning staff_id
        ) select name from staff where id in (select staff_id from rung) order by name`.execute(trx);
      await tellThePanels(trx);
      return { names: rows.map(({ name }) => name) };
    });
  }

  @Get('alarms/:id')
  @StaffOnly('followAlarms')
  @OneRide()
  @ApiOperation({ operationId: 'readAlarm' })
  @ApiResponse({ status: 200, description: 'Everything about one alarm', standardSchema: AlarmPage })
  @Failure()
  one(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<AlarmPage> {
    return alarmPage(this.#database, this.#idOf(id), person.id);
  }

  @Post('alarms/:id/follow')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @OneRide()
  @ApiOperation({
    operationId: 'followAlarm',
    description: '«أنا أتابعها». It stops ringing at all the others.',
  })
  @ApiResponse({ status: 200, description: 'You follow it', standardSchema: AlarmPage })
  @Failure()
  async follow(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<AlarmPage> {
    await once(this.#database, { key, staffId: person.id, asked: { followAlarm: id } }, async (trx) => {
      const alarm = await lockAlarm(trx, this.#idOf(id));
      if (alarm.state === 'closed') throw new ProblemError(409, 'alarm_closed', 'This alarm is closed');
      if (alarm.state === 'followed' && alarm.follower_id !== person.id) {
        throw new ProblemError(409, 'already_followed', 'Somebody else follows it');
      }
      if (alarm.state === 'followed') return {};
      await trx
        .updateTable('alarms')
        .set({
          ...{ state: 'followed', follower_id: person.id, lost_follower_id: null },
          followed_at: sql`clock_timestamp()`,
        })
        .where('id', '=', id)
        .execute();
      await writeAlarmEvent(trx, id, 'followed', { staffId: person.id });
      return {};
    });
    return alarmPage(this.#database, id, person.id);
  }

  @Post('alarms/:id/close')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @OneRide()
  @ApiOperation({
    operationId: 'closeAlarm',
    description: 'Only whoever follows it, and never without a word.',
  })
  @ApiResponse({ status: 200, description: 'Closed for good', standardSchema: AlarmPage })
  @Failure()
  async close(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Closing }) { reason }: Closing,
  ): Promise<AlarmPage> {
    // The words are erased with the alarm, so the request keeps only their hash.
    const words = createHash('sha256').update(reason).digest('hex');
    await once(this.#database, { key, staffId: person.id, asked: { closeAlarm: id, words } }, async (trx) => {
      const alarm = await lockAlarm(trx, this.#idOf(id));
      if (alarm.state === 'closed') throw new ProblemError(409, 'alarm_closed', 'This alarm is closed');
      if (alarm.state === 'ringing') throw refused('Follow it first');
      if (alarm.follower_id !== person.id) {
        throw new ProblemError(409, 'already_followed', 'Somebody else follows it');
      }
      await trx
        .updateTable('alarms')
        .set({ state: 'closed', closed_at: sql`clock_timestamp()`, reason })
        .where('id', '=', id)
        .execute();
      await writeAlarmEvent(trx, id, 'closed', { staffId: person.id });
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'alarm_closed', subject: id, ...by });
      return {};
    });
    return alarmPage(this.#database, id, person.id);
  }

  @Post('alarms/:id/numbers')
  @HttpCode(200)
  @StaffOnly('followAlarms')
  @OneRide()
  @ApiOperation({ operationId: 'showAlarmNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The whole number', standardSchema: AlarmNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: AskedNumber }) { whose, toCall }: AskedNumber,
  ): Promise<AlarmNumber> {
    const row = await this.#database
      .selectFrom('alarms as a')
      .leftJoin('customers as c', 'c.id', 'a.customer_id')
      .leftJoin('captains as k', 'k.id', 'a.captain_id')
      .select(['a.customer_id', 'a.captain_id', 'c.number as customer', 'k.number as captain'])
      .where('a.id', '=', this.#idOf(id))
      .executeTakeFirst();
    const number = row?.[whose];
    if (!number) throw noAlarm();
    const asked = { alarmNumber: id, whose, toCall };
    await once(this.#database, { key, staffId: person.id, asked }, async (trx) => {
      const of = String(whose === 'customer' ? row.customer_id : row.captain_id);
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'alarm_number_shown', subject: id, new: { whose, person: of }, ...by });
      if (toCall) await writeAlarmEvent(trx, id, 'called', { staffId: person.id, details: { whose } });
      return {};
    });
    return { number };
  }

  @Get('live')
  @StaffOnly('readRides')
  @ApiOperation({ operationId: 'readLiveMap' })
  @ApiResponse({ status: 200, description: 'The page «الآن»', standardSchema: LiveMap })
  @Failure()
  async map(
    @Staff() person: Person,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<LiveMap> {
    const seesAlarms = await may(this.#database, person.role, 'followAlarms');
    const [news, rides, captains, places] = await Promise.all([
      alarmNewsFor(this.#database, person.id),
      this.#database
        .selectFrom('rides as r')
        .innerJoin('customers as c', 'c.id', 'r.customer_id')
        .innerJoin('captains as k', 'k.id', 'r.captain_id')
        .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
        .select(['r.id', 'r.number', 'r.state', 'r.car_model', 'r.car_colour', 'r.car_plate', 'w.place_at'])
        .select(['r.from_name', 'r.to_name', 'c.first_name', 'c.last_name'])
        .select(['k.first_name as captain_first', 'k.last_name as captain_last'])
        .select([
          placeOf('r.from_place').$notNull().as('from'),
          placeOf('r.to_place').$notNull().as('to'),
          placeOf('w.place').as('place'),
        ])
        .where('r.state', 'in', [...DRIVEN])
        .orderBy('r.number')
        .execute(),
      this.#database
        .selectFrom('captain_work as w')
        .innerJoin('captains as k', 'k.id', 'w.captain_id')
        .select(['k.id', 'k.first_name', 'k.last_name', 'k.plate', 'k.model', 'k.colour', 'w.place_at'])
        .select(placeOf('w.place').as('place'))
        .where('w.at_work_since', 'is not', null)
        .where(({ not, exists, selectFrom }) =>
          not(
            exists(
              selectFrom('rides as r')
                .select('r.id')
                .whereRef('r.captain_id', '=', 'k.id')
                .where('r.state', 'in', [...DRIVEN]),
            ),
          ),
        )
        .orderBy('k.first_name')
        .orderBy('k.id')
        .execute(),
      this.#database
        .selectFrom('alarms as a')
        .innerJoinLateral(
          (eb) =>
            eb
              .selectFrom('alarm_places as p')
              .select(['p.place', 'p.happened_at'])
              .whereRef('p.alarm_id', '=', 'a.id')
              .orderBy('p.happened_at', 'desc')
              .orderBy('p.id', 'desc')
              .limit(1)
              .as('p'),
          (join) => join.onTrue(),
        )
        .select(['a.id', 'p.happened_at', placeOf('p.place').as('place')])
        .where('a.state', '<>', 'closed')
        .execute(),
    ]);
    return {
      now: news.now,
      rides: rides.map((row) => ({
        ...{ id: row.id, number: numberOf(row.number), state: row.state as State },
        customer: fullName(row.first_name, row.last_name),
        captain: fullName(row.captain_first, row.captain_last),
        ...{ plate: row.car_plate ?? '', car: row.car_model ?? '', colour: row.car_colour ?? '' },
        ...{ from: { ...row.from, name: row.from_name }, to: { ...row.to, name: row.to_name } },
        ...{ place: row.place, placeAt: row.place_at?.toISOString() ?? null },
      })),
      captains: captains.map((row) => ({
        ...{ id: row.id, name: fullName(row.first_name, row.last_name) },
        ...{ plate: row.plate, car: row.model, colour: row.colour },
        ...{ place: row.place, placeAt: row.place_at?.toISOString() ?? null },
      })),
      alarms: seesAlarms
        ? news.alarms.map((alarm) => {
            const last = places.find(({ id }) => id === alarm.id);
            return { ...alarm, place: last?.place ?? null, placeAt: last?.happened_at.toISOString() ?? null };
          })
        : [],
    };
  }

  #idOf(id: string): string {
    try {
      return idIn(id);
    } catch {
      throw noAlarm();
    }
  }
}
