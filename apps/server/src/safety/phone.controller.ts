// The emergency button of both apps. Whoever is on the other side of a ride finds nothing of it anywhere.
import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { notACaptain, PhoneSessions } from '../phone/sessions.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { Bearer, ForPhones } from '../rides/person.ts';
import { Alarms, noAlarm, type Side } from './alarms.ts';

const Moment = z.iso.datetime();
/** Anywhere on the earth: whoever stands behind the border needs help too. */
const Anywhere = z
  .object({ longitude: z.number().min(-180).max(180), latitude: z.number().min(-90).max(90) })
  .meta({ id: 'AnyPlace' });
const Where = {
  place: Anywhere.nullable(),
  accuracy: z.number().min(0).max(1_000_000).nullable().describe('In metres.'),
  noPlace: z.enum(['refused', 'unknown']).nullable().describe('Why there is no place.'),
};
const SENT = Moment.describe('When the phone sends this, by its own clock, which may be wrong.');
const NewAlarm = z
  .object({
    ...Where,
    rideId: z
      .uuid()
      .nullable()
      .describe('On which ride. The server looks for it itself when it is left out.'),
    plate: z
      .string()
      .max(40)
      .nullish()
      .describe('Of the car at the press. The ride may have another one when the alarm arrives late.'),
    takenAt: Moment.nullish().describe('When the phone was there. Left out: at the press.'),
    pressedAt: Moment,
    sentAt: SENT,
  })
  .meta({ id: 'NewAlarm' });
type NewAlarm = z.infer<typeof NewAlarm>;
const AlarmPlace = z.object({ ...Where, takenAt: Moment, sentAt: SENT }).meta({ id: 'AlarmPlace' });
type AlarmPlace = z.infer<typeof AlarmPlace>;

const PhoneAlarm = z
  .object({
    id: z.uuid(),
    now: Moment,
    state: z.enum(['ringing', 'followed', 'closed']),
    isAtEverybody: z.boolean().describe('It rings at the whole team.'),
    follower: z.string().nullable().describe('The first name of whoever follows.'),
    lostFollower: z.string().nullable().describe('Whose panel is gone, until somebody else follows.'),
    pressedAt: Moment,
    fineAt: Moment.nullable(),
    hasPlace: z.boolean(),
    closedAt: Moment.nullable(),
    rideId: z.uuid().nullable(),
  })
  .meta({ id: 'PhoneAlarm' });
type PhoneAlarm = z.infer<typeof PhoneAlarm>;
const CurrentAlarm = z
  .object({ alarm: PhoneAlarm.nullable().describe('The open one, or one closed in the last ten minutes.') })
  .meta({ id: 'CurrentAlarm' });
type CurrentAlarm = z.infer<typeof CurrentAlarm>;

const firstOf = (name: string | null) => name?.trim().split(/\s+/)[0] ?? null;

const select = (db: Kysely<DB>, personId: string) =>
  db
    .selectFrom('alarms as a')
    .leftJoin('staff as f', 'f.id', 'a.follower_id')
    .leftJoin('staff as l', 'l.id', 'a.lost_follower_id')
    .select(['a.id', 'a.state', 'a.everybody_at', 'a.pressed_at', 'a.fine_at', 'a.closed_at', 'a.ride_id'])
    .select([
      'f.name as follower',
      'l.name as lost',
      sql<Date>`clock_timestamp()`.as('now'),
      sql<boolean>`exists (select from alarm_places p where p.alarm_id = a.id)`.as('has_place'),
    ])
    .where('a.person_id', '=', personId);
type Row = Awaited<ReturnType<ReturnType<typeof select>['executeTakeFirstOrThrow']>>;
const shape = (row: Row): PhoneAlarm => ({
  id: row.id,
  now: row.now.toISOString(),
  state: row.state as PhoneAlarm['state'],
  isAtEverybody: row.state === 'ringing' && row.everybody_at !== null,
  follower: row.state === 'followed' ? firstOf(row.follower) : null,
  lostFollower: row.state === 'ringing' ? firstOf(row.lost) : null,
  pressedAt: row.pressed_at.toISOString(),
  fineAt: row.fine_at?.toISOString() ?? null,
  hasPlace: row.has_place,
  closedAt: row.closed_at?.toISOString() ?? null,
  rideId: row.ride_id,
});

const Shown = (status: 200 | 201 = 200) =>
  ApiResponse({ status, description: 'As it is now', standardSchema: PhoneAlarm });

@Controller('v1/alarms')
export class PhoneAlarmController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #alarms: Alarms;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Alarms) alarms: Alarms,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#alarms = alarms;
  }

  @Post()
  @ForPhones()
  @ApiOperation({
    operationId: 'pressAlarm',
    description:
      'Also for somebody who is suspended. A second press during an open alarm answers with that one. Send it again with the same key until there is an answer.',
  })
  @Shown(201)
  async press(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewAlarm }) { takenAt, ...asked }: NewAlarm,
  ): Promise<PhoneAlarm> {
    const who = await this.#who(token);
    const id = await this.#alarms.press(who, key, { ...asked, takenAt: takenAt ?? asked.pressedAt });
    return this.#show(who.personId, id);
  }

  @Get('current')
  @ForPhones()
  @ApiOperation({ operationId: 'getCurrentAlarm' })
  @ApiResponse({ status: 200, description: 'The alarm of this phone, or none', standardSchema: CurrentAlarm })
  async current(@Bearer() token: string | undefined): Promise<CurrentAlarm> {
    const { personId } = await this.#who(token);
    const row = await select(this.#database, personId)
      .where(sql<boolean>`(a.state <> 'closed' or a.closed_at > clock_timestamp() - interval '10 minutes')`)
      .orderBy('a.received_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    return { alarm: row ? shape(row) : null };
  }

  /** The key only for the rule: the same place twice says nothing new. */
  @Post(':id/places')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'sendAlarmPlace',
    description:
      'Every 5 seconds until the alarm is closed. The answer says who follows, so nothing else is asked.',
  })
  @Shown()
  async place(
    @IdempotencyKey() _key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
    @Body({ schema: AlarmPlace }) sent: AlarmPlace,
  ): Promise<PhoneAlarm> {
    const who = await this.#who(token);
    await this.#alarms.moved(who, idIn(id), sent);
    return this.#show(who.personId, id);
  }

  @Post(':id/fine')
  @HttpCode(200)
  @ForPhones()
  @OneRide()
  @ApiOperation({
    operationId: 'sayFine',
    description: '«أنا بخير». The team closes the alarm, not the phone.',
  })
  @Shown()
  async fine(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('id') id: string,
  ): Promise<PhoneAlarm> {
    const who = await this.#who(token);
    await this.#alarms.fine(who, key, idIn(id));
    return this.#show(who.personId, id);
  }

  async #who(token: string | undefined): Promise<{ personId: string; side: Side }> {
    const { id, app } = await this.#sessions.use(token);
    if (app === 'applicant') throw notACaptain('This application is not decided');
    return { personId: id, side: app };
  }

  async #show(personId: string, id: string): Promise<PhoneAlarm> {
    const row = await select(this.#database, personId).where('a.id', '=', id).executeTakeFirst();
    if (!row) throw noAlarm();
    return shape(row);
  }
}
