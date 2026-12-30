// An alarm from the press to its end (F010, F046). Where it rings is decided here and nowhere else: in the transaction
// of the press, and then by whichever server looks. All of it is in the row, so a restart forgets nothing (INV-9).
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { onceForPhone } from '../rides/once.ts';
import { clockOf, DRIVEN, pointIn, type Trx } from '../rides/ride.ts';
import type { Point } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';

const LOOK_EVERY_MS = 1_000;
const TIDY_EVERY_MS = 60 * 60_000;
/** After so long without a sign of life the follower is gone, and it rings at everybody (AC-6). */
const FOLLOWER_AWAY_SECONDS = 60;
/** This server, or its database, was away when nothing was looked at for so long, and no panel could report. */
const AWAY_AFTER_MS = 8_000;
/** So long afterwards no follower counts as gone: a panel says every few seconds that it is there. */
const PANELS_COME_BACK_MS = 15_000;
/** A phone that was without internet may tell later. What it says about older things is not believed. */
const OLDEST_SECONDS = 30 * 86_400;

export type Side = 'customer' | 'captain';
type Who = { personId: string; side: Side };
export type SentPlace = {
  place: Point | null;
  accuracy: number | null;
  noPlace: 'refused' | 'unknown' | null;
  /** By the clock of the phone, like `sentAt`. */
  takenAt: string;
  sentAt: string;
};
export type Press = SentPlace & {
  rideId: string | null;
  pressedAt: string;
  plate?: string | null | undefined;
};

export const noAlarm = () => new ProblemError(404, 'not_found', 'There is no such alarm');

/** When something was, by our clock: only the distance between two times of the phone is believed. */
const byOurClock = (now: Date, moment: string, sentAt: string): Date => {
  const ago = Math.max(0, new Date(sentAt).getTime() - new Date(moment).getTime());
  return new Date(now.getTime() - Math.min(ago, OLDEST_SECONDS * 1_000));
};

export const tellThePanels = (db: Kysely<DB>) => sql`select pg_notify('live', 'alarms')`.execute(db);

export const writeAlarmEvent = (
  trx: Trx,
  alarmId: string,
  kind: 'pressed' | 'rang' | 'followed' | 'given_up' | 'fine' | 'called' | 'closed',
  { staffId = null, details = {} }: { staffId?: string | null; details?: Record<string, unknown> } = {},
) =>
  trx
    .insertInto('alarm_events')
    .values({ alarm_id: alarmId, kind, staff_id: staffId, details: JSON.stringify(details) })
    .execute();

export async function lockAlarm(trx: Trx, id: string) {
  const alarm = await trx
    .selectFrom('alarms')
    .selectAll()
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();
  if (!alarm) throw noAlarm();
  return alarm;
}
type Alarm = Awaited<ReturnType<typeof lockAlarm>>;

@Injectable()
export class Alarms implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #logger = new Logger('Alarms');
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;
  #tidied = 0;
  #lookedAt = 0;
  #judgesFollowersFrom = 0;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  onApplicationBootstrap(): void {
    this.#timer = setInterval(() => {
      this.#running ??= this.#look().finally(() => {
        this.#running = undefined;
      });
    }, LOOK_EVERY_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.#timer);
    await this.#running;
  }

  async #look(): Promise<void> {
    try {
      const open = await this.#database
        .selectFrom('alarms')
        .select(['id', 'state'])
        .where('state', '<>', 'closed')
        // Nothing is left to decide for one that rings at everybody.
        .where((eb) => eb.or([eb('state', '=', 'followed'), eb('everybody_at', 'is', null)]))
        .execute();
      if (Date.now() - this.#lookedAt > AWAY_AFTER_MS) {
        this.#judgesFollowersFrom = Date.now() + PANELS_COME_BACK_MS;
      }
      this.#lookedAt = Date.now();
      for (const { id, state } of open) {
        if (state === 'followed' && Date.now() < this.#judgesFollowersFrom) continue;
        // One that fails does not hold up the others.
        await this.#database
          .transaction()
          .execute(async (trx) => {
            const alarm = await trx
              .selectFrom('alarms')
              .selectAll()
              .where('id', '=', id)
              .forUpdate()
              .skipLocked()
              .executeTakeFirst();
            if (alarm) await decideWhereItRings(trx, alarm);
          })
          .catch((error: unknown) => this.#complain(error));
      }
      if (Date.now() - this.#tidied > TIDY_EVERY_MS) {
        this.#tidied = Date.now();
        await this.#tidy();
      }
    } catch (error) {
      this.#complain(error);
    }
  }

  /** INV-12: alarms and driven routes after their days, links and panels when nobody can use them any more. */
  async #tidy(): Promise<void> {
    const { rows } = await sql<{ alarms: number; tracks: number }>`
      select erase_old_alarms() as alarms, erase_old_tracks() as tracks`.execute(this.#database);
    if (rows[0] && rows[0].alarms + rows[0].tracks > 0) {
      this.#logger.log({ message: 'Alarms and routes were erased by time', ...rows[0] });
    }
    await sql`delete from staff_presence where seen_at < clock_timestamp() - interval '1 day'`.execute(
      this.#database,
    );
    await sql`delete from share_links l using rides r where r.id = l.ride_id and (
        l.stopped_at < clock_timestamp() - interval '2 days'
        or (r.ended_by is not null and r.state_since < clock_timestamp() - interval '2 days'))`.execute(
      this.#database,
    );
  }

  #complain(error: unknown): void {
    if (isDatabaseUnavailable(error)) return;
    const { name, message: reason, stack } = error instanceof Error ? error : new Error(String(error));
    this.#logger.error({ code: 'alarms_failed', name, reason, stack });
  }

  // The phone ----------------------------------------------------------------------------------------------

  /** Never refused for anything that we could tell the person later: a suspension, no number of the police. */
  async press({ personId, side }: Who, key: string, asked: Press): Promise<string> {
    // The phone sends the same press with another `sentAt`, so that is no part of what was asked.
    const request = { key, personId, asked: ['alarm'] };
    const { alarmId } = await onceForPhone(this.#database, request, async (trx) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`alarm ${personId}`}, 0))`.execute(trx);
      const now = await clockOf(trx);
      const open = await trx
        .selectFrom('alarms')
        .select('id')
        .where('person_id', '=', personId)
        .where('state', '<>', 'closed')
        .forUpdate()
        .executeTakeFirst();
      if (open) {
        // Whoever presses again is not fine any more. Who follows stays.
        await trx.updateTable('alarms').set({ fine_at: null }).where('id', '=', open.id).execute();
        await writeAlarmEvent(trx, open.id, 'pressed', { details: { again: true } });
        await savePlace(trx, open.id, now, asked);
        return { alarmId: open.id };
      }
      const ride = await rideAtThePress(trx, { personId, side }, asked);
      const alarm = await trx
        .insertInto('alarms')
        .values({
          side,
          customer_id: ride?.customer_id ?? (side === 'customer' ? personId : null),
          captain_id: ride?.captain_id ?? (side === 'captain' ? personId : null),
          ...(ride && {
            ride_id: ride.id,
            ...{ car_type: ride.car_type, car_model: ride.car_model },
            ...{ car_colour: ride.car_colour, car_plate: ride.car_plate },
          }),
          pressed_at: byOurClock(now, asked.pressedAt, asked.sentAt),
          no_place: asked.place ? null : (asked.noPlace ?? 'unknown'),
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      await writeAlarmEvent(trx, alarm.id, 'pressed');
      await savePlace(trx, alarm.id, now, asked);
      // From the first second, not from the first look.
      const isDecided = await decideWhereItRings(trx, alarm);
      if (!isDecided)
        await writeAlarmEvent(trx, alarm.id, 'rang', {
          details: { at: 'duty', people: await peopleNow(trx) },
        });
      return { alarmId: alarm.id };
    });
    return alarmId as string;
  }

  /** Where the person is now. After the end nobody hears it any more, and nothing is saved. */
  async moved({ personId }: Who, id: string, sent: SentPlace): Promise<void> {
    await this.#database.transaction().execute(async (trx) => {
      const alarm = await trx
        .selectFrom('alarms')
        .select(['state', 'no_place'])
        .where('id', '=', id)
        .where('person_id', '=', personId)
        .forUpdate()
        .executeTakeFirst();
      if (!alarm) throw noAlarm();
      if (alarm.state === 'closed') return;
      await savePlace(trx, id, await clockOf(trx), sent);
      const noPlace = sent.place ? null : (sent.noPlace ?? 'unknown');
      if (noPlace !== alarm.no_place) {
        await trx.updateTable('alarms').set({ no_place: noPlace }).where('id', '=', id).execute();
      }
    });
  }

  /** «أنا بخير». It tells the team and closes nothing: somebody else may have written it. */
  async fine({ personId }: Who, key: string, id: string): Promise<void> {
    await onceForPhone(this.#database, { key, personId, asked: ['fine', id] }, async (trx) => {
      const alarm = await trx
        .selectFrom('alarms')
        .select(['state', 'fine_at'])
        .where('id', '=', id)
        .where('person_id', '=', personId)
        .forUpdate()
        .executeTakeFirst();
      if (!alarm) throw noAlarm();
      if (alarm.state !== 'closed' && !alarm.fine_at) {
        await trx
          .updateTable('alarms')
          .set({ fine_at: sql`clock_timestamp()` })
          .where('id', '=', id)
          .execute();
        await writeAlarmEvent(trx, id, 'fine');
      }
      return { alarmId: id };
    });
  }
}

/** The ride that the phone named when it is theirs, or else the one that they are on. Without a captain it is none. */
async function rideAtThePress(
  trx: Trx,
  { personId, side }: Who,
  { rideId, plate }: Pick<Press, 'rideId' | 'plate'>,
) {
  const mine = trx
    .selectFrom('rides')
    .select(['id', 'customer_id', 'captain_id', 'car_type', 'car_model', 'car_colour', 'car_plate'])
    .where(side === 'customer' ? 'customer_id' : 'captain_id', '=', personId);
  const named = rideId ? await mine.where('id', '=', rideId).executeTakeFirst() : undefined;
  if (named && plate && named.car_plate !== plate) {
    // The press waited on the phone, and meanwhile this captain left and the ride may have another one.
    const then = await trx
      .selectFrom('ride_events as e')
      .innerJoin('captains as k', 'k.id', 'e.captain_id')
      .select(['k.id as captain_id', 'k.vehicle_type as car_type', 'k.model as car_model'])
      .select(['k.colour as car_colour', 'k.plate as car_plate'])
      .where('e.ride_id', '=', named.id)
      .where('e.kind', '=', 'accepted')
      .where('k.plate', '=', plate)
      .orderBy('e.id', 'desc')
      .executeTakeFirst();
    if (then) return { ...named, ...then };
  }
  if (named?.captain_id) return named;
  return mine
    .where('captain_id', 'is not', null)
    .where('state', 'in', [...DRIVEN])
    .executeTakeFirst();
}

async function savePlace(trx: Trx, alarmId: string, now: Date, sent: SentPlace): Promise<void> {
  if (!sent.place) return;
  await trx
    .insertInto('alarm_places')
    .values({
      ...{ alarm_id: alarmId, place: pointIn(sent.place), accuracy: sent.accuracy },
      happened_at: byOurClock(now, sent.takenAt, sent.sentAt),
    })
    .execute();
}

export type Panel = 'open' | 'silent' | 'closed';
export type PersonNow = { id: string; name: string; isOnDuty: boolean; panel: Panel };
/** Everybody who may follow, whether they are on duty, and whether their panel would ring. */
export async function peopleNow(db: Kysely<DB>): Promise<PersonNow[]> {
  const { rows } = await sql<PersonNow>`
    select s.id, s.name, s.id in (select who_is_on_duty()) as "isOnDuty",
      case when is_panel_open(s.id, true) then 'open' when is_panel_open(s.id, false) then 'silent'
        else 'closed' end as panel
    from staff s where s.id in (select who_follows_alarms())
    order by 3 desc, s.name, s.id`.execute(db);
  return rows;
}

/** Whether it rings at everybody from now on. The row is locked, or new. */
async function decideWhereItRings(trx: Trx, alarm: Alarm): Promise<boolean> {
  if (alarm.state === 'followed') {
    const { rows } = await sql<{ is_gone: boolean }>`
      select not (${alarm.follower_id}::uuid in (select who_follows_alarms()))
        or greatest(a.followed_at, (select max(seen_at) from staff_presence where staff_id = a.follower_id))
          < clock_timestamp() - make_interval(secs => ${FOLLOWER_AWAY_SECONDS}) as is_gone
      from alarms a where a.id = ${alarm.id}`.execute(trx);
    if (!rows[0]?.is_gone) return false;
    await writeAlarmEvent(trx, alarm.id, 'given_up', { staffId: alarm.follower_id });
    await atEverybody(trx, alarm, 'follower_gone');
    return true;
  }
  if (alarm.state !== 'ringing' || alarm.everybody_at) return false;
  const { alarmEscalateSeconds } = await numbersNow(trx, 'alarmEscalateSeconds');
  const { rows } = await sql<{ is_heard: boolean; is_late: boolean }>`
    select exists (select from who_is_on_duty() as d where is_panel_open(d, true)) as is_heard,
      ${alarm.received_at}::timestamptz <= clock_timestamp() - make_interval(secs => ${alarmEscalateSeconds}) as is_late`.execute(
    trx,
  );
  const { is_heard: isHeard, is_late: isLate } = rows[0] as (typeof rows)[number];
  if (isHeard && !isLate) return false;
  await atEverybody(trx, alarm, isLate ? 'no_answer' : 'nobody_on_duty');
  return true;
}

async function atEverybody(
  trx: Trx,
  alarm: Alarm,
  why: 'nobody_on_duty' | 'no_answer' | 'follower_gone',
): Promise<void> {
  await trx
    .updateTable('alarms')
    .set({
      ...{ state: 'ringing', everybody_at: sql`clock_timestamp()`, everybody_why: why },
      ...(why === 'follower_gone' && {
        ...{ follower_id: null, followed_at: null, lost_follower_id: alarm.follower_id },
      }),
    })
    .where('id', '=', alarm.id)
    .execute();
  await writeAlarmEvent(trx, alarm.id, 'rang', {
    details: { at: 'everybody', why, people: await peopleNow(trx) },
  });
}
