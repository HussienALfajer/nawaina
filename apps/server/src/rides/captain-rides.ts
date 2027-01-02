// What a captain does: the work, the offers, and every step from the acceptance to the cash.
import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { holdBalancesOf, postCommissionOf, postDiscountOf, postPenaltiesOf } from '../money/commission.ts';
import { leaveWithoutThem } from '../penalties/costs.ts';
import { type City, type Point, type Route, routeBetween } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';
import { Secrets } from '../staff/secrets.ts';
import { type Outcome, onceForPhone } from './once.ts';
import { currentQuote, nearestPrice, priceOfAStop } from './quotes.ts';
import {
  change,
  clockOf,
  closeOffers,
  DRIVEN,
  hasEnded,
  later,
  lockCaptains,
  lockRide,
  type Moment,
  move,
  notFound,
  placeOf,
  pointIn,
  priceNow,
  type Ride,
  refused,
  type State,
  searchNumbers,
  type Trx,
  UNCONFIRMED,
  waitingSince,
  wayOfRide,
  withMark,
  writeEvent,
} from './ride.ts';

type Request = { captainId: string; key: string };
export type Sent = { place: Point | null; accuracy: number | null; happenedAt: string; sentAt: string };
/** «لماذا لا تستطيع الوصول؟» (F046). */
export const WHY_LEFT = ['unsafe_area', 'car_broken', 'road_closed', 'emergency'] as const;
export type WhyLeft = (typeof WHY_LEFT)[number];
export type Action =
  | { do: 'arrive' }
  | { do: 'start'; code: string }
  | { do: 'no-show' }
  | { do: 'stop'; reason: 'customer_wants_out' | 'car_broken'; shownPrice?: number | null | undefined }
  | { do: 'finish'; received: number };
/** What the server makes of the times of a phone, and whether the phone was without internet. */
type When = Required<Moment> & { isLate: boolean };

/**
 * A phone that was heard this soon after a moment was not without internet, and a slower request is only a
 * slow one.
 */
const CONTACT_SECONDS = 10;
/** What was heard longer before that moment proves nothing: the connection may just have gone. */
const HEARD_BEFORE_SECONDS = 2;
/** So long may a phone that is back take to send what waited: one try that fails, and the next. */
const CATCHING_UP_SECONDS = 30;
/** So that many tries at once cost one code and not ten. */
const CODE_WAITS_SECONDS = 5;
/** How often the way of a car to its customer is worked out again. */
const ARRIVAL_EVERY_SECONDS = 15;
/** Without a place a phone is written down at most this often. */
const HEARD_EVERY_SECONDS = 3;

/** 10 SYP in minor units (RIDE-5). */
const WHOLE_TENS = 1_000;

const secondsBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 1_000;
/** AC-16: by our clock. Only the difference counts, so it does not matter how wrong the phone's clock is. */
const ourTime = (now: Date, happenedAt: string, sentAt: string) =>
  later(now, -Math.max(0, (Date.parse(sentAt) - Date.parse(happenedAt)) / 1_000));

@Injectable()
export class CaptainRides {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  get #city(): City {
    return { db: this.#database, routingUrl: requiredSetting('ROUTING_URL') };
  }

  /** «ابدأ العمل», «أوقف العمل» and «نعم، أنا هنا». */
  async setAtWork({ captainId, key }: Request, atWork: boolean): Promise<void> {
    const request = { key, personId: captainId, asked: ['work', atWork] };
    await onceForPhone(this.#database, request, async (trx) => {
      if (!atWork) {
        const open = await trx
          .selectFrom('ride_offers')
          .select('ride_id')
          .where('captain_id', '=', captainId)
          .where('answer', 'is', null)
          .executeTakeFirst();
        if (open) await this.#refuseOffer(trx, open.ride_id, captainId);
        if (await activeRideOf(trx, captainId)) throw refused('A captain on a ride is at work');
      }
      await this.#hear(trx, captainId);
      await trx
        .updateTable('captain_work')
        .set({
          at_work_since: atWork ? sql`coalesce(at_work_since, clock_timestamp())` : null,
          ...{ missed: 0, asked_at: null },
        })
        .where('captain_id', '=', captainId)
        .execute();
      return {};
    });
  }

  /** Where the car is. Outside the work nobody is followed, so that is thrown away. */
  async position(
    captainId: string,
    sent: Sent & { place: Point; isFaked?: boolean | undefined },
  ): Promise<void> {
    const { place, accuracy, isFaked } = sent;
    const asksArrival = await this.#database.transaction().execute(async (trx) => {
      const found = await activeRideOf(trx, captainId);
      const ride = found && (await lockRide(trx, found));
      const now = await clockOf(trx);
      const takenAt = ourTime(now, sent.happenedAt, sent.sentAt);
      await this.#hear(trx, captainId);
      if (isFaked) await sql`select note_a_faked_place(${captainId})`.execute(trx);
      const saved = await trx
        .updateTable('captain_work')
        .set({ place: pointIn(place), accuracy, place_at: takenAt })
        .where('captain_id', '=', captainId)
        .where('at_work_since', 'is not', null)
        .where((eb) => eb.or([eb('place_at', 'is', null), eb('place_at', '<=', takenAt)]))
        .returning('captain_id')
        .executeTakeFirst();
      if (!ride || ride.captain_id !== captainId || !isDriven(ride)) return undefined;
      await trackOf(trx, ride.id, captainId, { happenedAt: takenAt, place, accuracy });
      if (!saved) return undefined;
      const isDue =
        ride.state !== 'arrived' &&
        (!ride.arrival_asked_at || secondsBetween(ride.arrival_asked_at, now) >= ARRIVAL_EVERY_SECONDS);
      await change(trx, ride.id, isDue ? { arrival_asked_at: now } : {});
      return isDue ? ride : undefined;
    });
    if (asksArrival) await this.#arrival(asksArrival, place);
  }

  /** From here to the customer, or to the destination once the captain stands there. Nothing of it is saved. */
  async wayFrom(captainId: string, rideId: string, place: Point, heading: number | null): Promise<Route> {
    const ride = await this.#database
      .selectFrom('rides')
      .select(['state', placeOf('from_place').as('from'), placeOf('to_place').as('to')])
      .where('id', '=', rideId)
      .where('captain_id', '=', captainId)
      .executeTakeFirst();
    if (!ride?.from || !ride.to) throw notFound();
    if (!(DRIVEN as readonly string[]).includes(ride.state)) throw refused('This ride is over');
    const to = ride.state === 'accepted' ? ride.from : ride.to;
    return routeBetween(this.#city, place, to, { isFromCar: true, heading });
  }

  /** A phone that asks was heard, too: whoever asks is not without internet. */
  async heard(captainId: string): Promise<void> {
    const recent = sql<boolean>`heard_at > clock_timestamp() - make_interval(secs => ${HEARD_EVERY_SECONDS})`;
    const work = await this.#database
      .selectFrom('captain_work')
      .select(recent.as('is_recent'))
      .where('captain_id', '=', captainId)
      .executeTakeFirst();
    if (work?.is_recent) return;
    await this.#database.transaction().execute(async (trx) => {
      const found = await activeRideOf(trx, captainId);
      const ride = found && (await lockRide(trx, found));
      if (ride && ride.captain_id === captainId && isDriven(ride)) {
        await trackOf(trx, ride.id, captainId, { happenedAt: await clockOf(trx) });
      }
      await this.#hear(trx, captainId);
    });
  }

  async accept({ captainId, key }: Request, offerId: string): Promise<string> {
    const request = { key, personId: captainId, asked: ['accept', offerId] };
    const { rideId } = await onceForPhone(this.#database, request, async (trx) => {
      const { ride, offer } = await lockOffer(trx, offerId, captainId);
      if (offer.answer === 'accepted' && ride.captain_id === captainId) return { rideId: ride.id };
      const reason = { taken: 'taken', cancelled: 'cancelled' }[offer.answer ?? ''] ?? 'expired';
      const gone = () => new ProblemError(409, 'offer_gone', 'This offer is over', { reason });
      if (offer.answer) throw gone();
      const { offerGraceSeconds } = await numbersNow(trx, 'offerGraceSeconds');
      const now = await clockOf(trx);
      if (now > later(offer.ends_at, offerGraceSeconds) || ride.state !== 'searching') throw gone();
      await trx
        .updateTable('ride_offers')
        .set({ answer: 'accepted', answered_at: now })
        .where('id', '=', offerId)
        .execute();
      await closeOffers(trx, ride.id, 'taken', [captainId]);
      // Under the lock of the captain. The database would refuse a second ride as well.
      if (await activeRideOf(trx, captainId)) throw refused('This captain has a ride already');
      await this.#hear(trx, captainId);
      await trx
        .updateTable('captain_work')
        .set({ at_work_since: sql`coalesce(at_work_since, ${now})`, missed: 0, asked_at: null })
        .where('captain_id', '=', captainId)
        .execute();
      await move(trx, ride, 'accepted', {
        ...{ kind: 'accepted', by: 'captain', captainId, happenedAt: now },
        // How near the car must come before a cancellation costs something (D-096).
        details: { metres: await metresToPickup(trx, ride.id, captainId) },
        set: {
          captain_id: captainId,
          ...{ start_code: this.#newCode(ride), code_tries: 0, code_waits_until: null },
          // The next position brings the way.
          ...{ arrival_seconds: offer.seconds, arrival_asked_at: null, arrival_line: null },
        },
      });
      return { rideId: ride.id };
    });
    return rideId as string;
  }

  async refuse({ captainId, key }: Request, offerId: string): Promise<void> {
    const request = { key, personId: captainId, asked: ['refuse', offerId] };
    await onceForPhone(this.#database, request, async (trx) => {
      const { ride, offer } = await lockOffer(trx, offerId, captainId);
      if (offer.answer) return {};
      await this.#refuseOffer(trx, ride.id, captainId);
      return {};
    });
  }

  /** RIDE-23: the search starts again at the same price, and never comes back to this captain. */
  async withdraw({ captainId, key }: Request, rideId: string, reason?: WhyLeft): Promise<void> {
    const request = { key, personId: captainId, asked: ['withdraw', rideId, ...(reason ? [reason] : [])] };
    await onceForPhone(this.#database, request, async (trx) => {
      const ride = await lockRide(trx, rideId, { captain: captainId });
      if (ride.state !== 'accepted' && ride.state !== 'arrived') throw refused('This ride has started');
      await trx
        .updateTable('ride_offers')
        .set({ withdrew: true })
        .where('ride_id', '=', rideId)
        .where('captain_id', '=', captainId)
        .where('answer', '=', 'accepted')
        .execute();
      const { searchSeconds } = await searchNumbers(trx, await wayOfRide(trx, rideId));
      await this.#hear(trx, captainId);
      const now = await clockOf(trx);
      await move(trx, ride, 'searching', {
        ...{ kind: 'withdrew', by: 'captain', happenedAt: now },
        // For the team alone (F046). It counts nowhere.
        details: reason ? { reason } : {},
        set: {
          captain_id: null,
          ...{ search: ride.search + 1, round: 0, search_ends_at: later(now, searchSeconds) },
          ...{ next_step_at: now, arrival_seconds: null, arrival_asked_at: null },
          ...{ code_tries: 0, code_waits_until: null },
        },
      });
      return { rideId };
    });
  }

  /** Everything that a phone keeps while it is without internet, and sends in one go afterwards. */
  async act({ captainId, key }: Request, rideId: string, action: Action, sent: Sent): Promise<void> {
    // Without `sentAt`: a phone that sends the same again says the new time.
    const { place, accuracy, happenedAt } = sent;
    const request = { key, personId: captainId, asked: [rideId, action, place, accuracy, happenedAt] };
    await onceForPhone(
      this.#database,
      request,
      async (trx, stopPrice) => {
        const ride = await lockRide(trx, rideId, { captain: captainId });
        const when = await this.#when(trx, ride, captainId, sent);
        const outcome = hasEnded(ride.state)
          ? await writeBeside(trx, ride, action, when)
          : await this.#step(trx, ride, action, when, stopPrice);
        await this.#hear(trx, captainId);
        return outcome;
      },
      () => this.#stopPrice(rideId, captainId, action, sent),
    );
  }

  async #step(
    trx: Trx,
    ride: Ride,
    action: Action,
    when: When,
    stopPrice: number | undefined,
  ): Promise<Outcome> {
    const line = { by: 'captain' as const, ...when };
    const needs = (state: State) => {
      if (ride.state !== state) throw refused(`This ride is ${ride.state}`);
    };
    switch (action.do) {
      case 'arrive': {
        needs('accepted');
        const { marks, isSure } = await closeEnough(trx, ride, 'from_place', when);
        const set = { start_code: ride.start_code, marks, arrival_seconds: null };
        const isTimeBelieved = when.isLate || (await wasSilentSince(trx, ride, when.happenedAt));
        // Only such an arrival starts the charge, and only the time at which we heard of it.
        const details = { isTimeBelieved, isSure };
        await move(trx, ride, 'arrived', { ...line, kind: 'arrived', details, set });
        break;
      }
      case 'start':
        needs('arrived');
        return this.#start(trx, ride, action.code, when);
      case 'no-show': {
        needs('arrived');
        const noShowMinutes = await freeMinutesOf(trx, ride);
        const isEarly =
          secondsBetween(await waitingSince(trx, ride.id), when.happenedAt) < noShowMinutes * 60;
        if (isEarly && !when.isLate) throw refused('It is too early to say that nobody came');
        await leaveWithoutThem(trx, ride, when, isEarly ? withMark(ride, 'late_too_early') : ride.marks);
        break;
      }
      case 'stop':
        needs('in_progress');
        await stop(trx, ride, action, when, stopPrice);
        break;
      case 'finish': {
        needs('in_progress');
        // Whoever stopped on the way takes the money where the car stands.
        const marks = ride.stop_reason ? ride.marks : (await closeEnough(trx, ride, 'to_place', when)).marks;
        const { received } = action;
        // A customer who was not asked in time may still say that they were not in the car.
        const set = { received, marks, arrival_seconds: null, question: ride.question };
        await move(trx, ride, 'completed', { ...line, kind: 'finished', details: { received }, set });
        // RIDE-25: with all of it or not at all.
        await holdBalancesOf(trx, ride.id);
        await postCommissionOf(trx, ride.id, when.happenedAt);
        await postDiscountOf(trx, ride.id, when.happenedAt);
        await postPenaltiesOf(trx, ride.id, when.happenedAt);
      }
    }
    return { rideId: ride.id };
  }

  /** RIDE-20. The code itself is never written into a line, a log or an answer to a captain. */
  async #start(trx: Trx, ride: Ride, typed: string, when: When): Promise<Outcome> {
    const line = { by: 'captain' as const, ...when };
    const begin = async (marks: string[], question: 'in_his_car' | null) => {
      await chargeTheWaiting(trx, ride.id, when.happenedAt);
      const { seconds, driven_seconds } = await trx
        .selectFrom('ride_quotes as q')
        .innerJoin('ride_prices as p', 'p.quote_id', 'q.id')
        .select(['q.seconds', 'q.driven_seconds'])
        .where('p.ride_id', '=', ride.id)
        .orderBy('p.id', 'desc')
        .limit(1)
        .executeTakeFirstOrThrow();
      const set = { marks, question, arrival_seconds: seconds - driven_seconds, arrival_asked_at: null };
      await move(trx, ride, 'in_progress', { ...line, kind: 'started', set });
    };
    const isRight =
      this.#secrets.decrypt(ride.start_code as Buffer, ride.id, 'startCode').toString() === typed;
    if (when.isLate) {
      // D-045: the captain drives already, so the customer says whether it is so.
      if (!isRight) {
        await writeEvent(trx, ride.id, { ...line, kind: 'code_wrong_offline', captainId: ride.captain_id });
      }
      await begin(isRight ? ride.marks : withMark(ride, 'code_wrong_offline'), isRight ? null : 'in_his_car');
      return { rideId: ride.id };
    }
    const now = await clockOf(trx);
    const tooMany = (until: Date) =>
      new ProblemError(429, 'too_many_tries', 'The customer has a new code', {
        waitsUntil: until.toISOString(),
      });
    if (ride.code_waits_until && now < ride.code_waits_until) throw tooMany(ride.code_waits_until);
    if (isRight) {
      await begin(ride.marks, null);
      return { rideId: ride.id };
    }
    const { startCodeTries } = await numbersNow(trx, 'startCodeTries');
    const tries = ride.code_tries + 1;
    await writeEvent(trx, ride.id, { ...line, kind: 'code_wrong', captainId: ride.captain_id });
    if (tries < startCodeTries) {
      await trx.updateTable('rides').set({ code_tries: tries }).where('id', '=', ride.id).execute();
      const details = { triesLeft: startCodeTries - tries };
      const title = 'This is not the code of the customer';
      return { rideId: ride.id, refused: { status: 401, code: 'code_wrong', title, details } };
    }
    const until = later(now, CODE_WAITS_SECONDS);
    await change(trx, ride.id, {
      ...{ start_code: this.#newCode(ride, typed), code_tries: 0, code_waits_until: until },
    });
    const { status, code, message, details } = tooMany(until);
    return {
      rideId: ride.id,
      refused: { status, code: code as 'too_many_tries', title: message, details },
    };
  }

  /** Never the one before, and never the one that was typed last. */
  #newCode({ id, start_code: old }: Ride, typed?: string): Buffer {
    const before = old && this.#secrets.decrypt(old, id, 'startCode').toString();
    let code: string;
    do code = String(randomInt(10_000)).padStart(4, '0');
    while (code === before || code === typed);
    return this.#secrets.encrypt(Buffer.from(code), id, 'startCode');
  }

  /**
   * When it happened, by our clock and never before the step that it follows. It counts as late only when
   * nothing was heard from this phone around it: without internet a captain may do more, so nobody
   * may simply say so (sentence 17 of the spec). The time itself is kept as it was said, because what
   * waited behind it happened after it. The minutes until «لم يأتِ» do not trust it (`wasSilentSince`).
   */
  async #when(trx: Trx, ride: Ride, captainId: string, sent: Sent): Promise<When> {
    const now = await clockOf(trx);
    const said = ourTime(now, sent.happenedAt, sent.sentAt);
    const happenedAt = !hasEnded(ride.state) && said < ride.state_since ? ride.state_since : said;
    const { place, accuracy } = sent;
    const when = { happenedAt, place, accuracy };
    if (secondsBetween(happenedAt, now) <= CONTACT_SECONDS) return { ...when, isLate: false };
    const [from, until] = [later(happenedAt, -HEARD_BEFORE_SECONDS), later(happenedAt, CONTACT_SECONDS)];
    const { rows } = await sql<{ was_heard: boolean }>`select
      exists (select from ride_track where ride_id = ${ride.id} and captain_id = ${captainId}
        and received_at between ${from} and ${until})
      or exists (select from ride_events where ride_id = ${ride.id} and captain_id = ${captainId}
        and made_by = 'captain' and received_at between ${from} and ${until})
      or exists (select from captain_work where captain_id = ${captainId}
        and heard_at between ${from} and ${until}) as was_heard`.execute(trx);
    return { ...when, isLate: !rows[0]?.was_heard };
  }

  /** Worked out before the ride is locked. Whether it is needed at all is decided under the lock. */
  async #stopPrice(rideId: string, captainId: string, action: Action, sent: Sent) {
    if (action.do !== 'stop' || action.reason !== 'customer_wants_out') return undefined;
    const ride = await this.#database
      .selectFrom('rides as r')
      .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
      .select([
        sql<number>`st_x(r.from_place::geometry)`.as('from_longitude'),
        sql<number>`st_y(r.from_place::geometry)`.as('from_latitude'),
        sql<number | null>`st_x(w.place::geometry)`.as('longitude'),
        sql<number | null>`st_y(w.place::geometry)`.as('latitude'),
      ])
      .where('r.id', '=', rideId)
      .where('r.captain_id', '=', captainId)
      .where('r.state', '=', 'in_progress')
      .executeTakeFirst();
    if (!ride) return undefined;
    const from = { longitude: ride.from_longitude, latitude: ride.from_latitude };
    const last =
      ride.longitude !== null && ride.latitude !== null
        ? { longitude: ride.longitude, latitude: ride.latitude }
        : from;
    return priceOfAStop(this.#city, rideId, from, sent.place ?? last);
  }

  async #arrival(ride: Ride, place: Point): Promise<void> {
    const target = ride.state === 'accepted' ? 'from_place' : 'to_place';
    const to = await this.#database
      .selectFrom('rides')
      .select([
        sql<number>`st_x(${sql.ref(target)}::geometry)`.as('longitude'),
        sql<number>`st_y(${sql.ref(target)}::geometry)`.as('latitude'),
      ])
      .where('id', '=', ride.id)
      .executeTakeFirstOrThrow();
    // Without an answer the customer keeps the minutes of a moment ago. The next position asks again.
    const way = await routeBetween(this.#city, place, to, { isFromCar: true }).catch(() => undefined);
    if (!way) return;
    const coordinates = way.line.map(({ longitude, latitude }) => [longitude, latitude]);
    const line = sql<string>`st_setsrid(st_geomfromgeojson(${JSON.stringify({ type: 'LineString', coordinates })}), 4326)::geography`;
    await this.#database
      .updateTable('rides')
      .set({
        arrival_seconds: way.seconds,
        // During the ride the customer sees the way of the price, which the ride has already.
        ...(ride.state === 'accepted' && { arrival_line: line }),
        version: sql`version + 1`,
      })
      .where('id', '=', ride.id)
      .where('state', '=', ride.state)
      .where('captain_id', '=', ride.captain_id)
      .execute();
  }

  async #hear(trx: Trx, captainId: string): Promise<void> {
    await trx
      .insertInto('captain_work')
      .values({ captain_id: captainId })
      .onConflict((conflict) =>
        conflict.column('captain_id').doUpdateSet({ heard_at: sql`clock_timestamp()` }),
      )
      .execute();
  }

  async #refuseOffer(trx: Trx, rideId: string, captainId: string): Promise<void> {
    const ride = await lockRide(trx, rideId);
    await trx
      .updateTable('ride_offers')
      .set({ answer: 'refused', answered_at: sql`clock_timestamp()` })
      .where('ride_id', '=', rideId)
      .where('captain_id', '=', captainId)
      .where('answer', 'is', null)
      .execute();
    // As soon as everybody refused, the next ones are asked.
    if (ride.state === 'searching') {
      await trx
        .updateTable('rides')
        .set({ next_step_at: sql`clock_timestamp()` })
        .where('id', '=', rideId)
        .execute();
    }
    await lockCaptains(trx, [captainId]);
    await trx
      .updateTable('captain_work')
      .set({ missed: 0, asked_at: null })
      .where('captain_id', '=', captainId)
      .execute();
  }
}

const isDriven = (ride: Ride) => (DRIVEN as State[]).includes(ride.state);

const activeRideOf = async (trx: Trx, captainId: string) =>
  (
    await trx
      .selectFrom('rides')
      .select('id')
      .where('captain_id', '=', captainId)
      .where('state', 'in', DRIVEN)
      .executeTakeFirst()
  )?.id;

const trackOf = (trx: Trx, rideId: string, captainId: string, { happenedAt, place, accuracy }: Moment) =>
  trx
    .insertInto('ride_track')
    .values({
      ...{ ride_id: rideId, captain_id: captainId, happened_at: happenedAt, accuracy: accuracy ?? null },
      place: place ? pointIn(place) : null,
    })
    .execute();

/** The ride first and then the offer, like everybody who changes either of them. */
async function lockOffer(trx: Trx, offerId: string, captainId: string) {
  const theirs = trx
    .selectFrom('ride_offers')
    .selectAll()
    .where('id', '=', offerId)
    .where('captain_id', '=', captainId);
  const found = await theirs.executeTakeFirst();
  if (!found) throw new ProblemError(404, 'not_found', 'There is no such offer');
  const ride = await lockRide(trx, found.ride_id);
  return { ride, offer: await theirs.executeTakeFirstOrThrow() };
}

/**
 * Whether the time of an arrival is believed although the phone was heard around it, for the wait that
 * begins with it (RIDE-22). Heard since then too, it would have told us, so the wait counts from when it
 * did. Just after the arrival the connection may have been about to go, and just before now it has come back.
 */
async function wasSilentSince(trx: Trx, ride: Ride, arrivedAt: Date): Promise<boolean> {
  const [from, until] = [later(arrivedAt, CONTACT_SECONDS), later(await clockOf(trx), -CATCHING_UP_SECONDS)];
  // Too short ago for its silence to say anything.
  if (until <= from) return false;
  const { rows } = await sql<{ was_heard: boolean }>`select
    exists (select from ride_track where ride_id = ${ride.id} and captain_id = ${ride.captain_id}
      and received_at > ${from} and received_at < ${until})
    or exists (select from captain_work where captain_id = ${ride.captain_id}
      and heard_at > ${from} and heard_at < ${until}) as was_heard`.execute(trx);
  return !rows[0]?.was_heard;
}

/** In a straight line, from where the captain is when they accept. */
async function metresToPickup(trx: Trx, rideId: string, captainId: string): Promise<number | null> {
  const { rows } = await sql<{ metres: number | null }>`
    select st_distance(w.place, r.from_place)::float8 as metres
    from rides r left join captain_work w on w.captain_id = ${captainId} where r.id = ${rideId}`.execute(trx);
  return rows[0]?.metres ?? null;
}

/** What the price of the order promised. One from before S-028 promised nothing, and the setting of now counts. */
async function freeMinutesOf(trx: Trx, ride: Ride): Promise<number> {
  const { noShowMinutes } = await numbersNow(trx, 'noShowMinutes');
  const quote = await trx
    .selectFrom('ride_quotes')
    .select('free_minutes')
    .where('id', '=', ride.quote_id)
    .executeTakeFirstOrThrow();
  return quote.free_minutes ?? noShowMinutes;
}

/** RIDE-22: with the start the wait is over, and what it cost becomes a part of the price. */
async function chargeTheWaiting(trx: Trx, rideId: string, startedAt: Date): Promise<void> {
  const { rows } = await sql<{ seconds: number | null; amount: string }>`
    select * from waiting_at(${rideId}, ${startedAt})`.execute(trx);
  const [seconds, waiting] = [rows[0]?.seconds ?? null, Number(rows[0]?.amount ?? 0)];
  if (waiting === 0) return;
  const price = (await priceNow(trx, rideId)).price + waiting;
  await trx
    .insertInto('ride_prices')
    .values({ ride_id: rideId, why: 'waiting', price, waiting, seconds })
    .execute();
}

/** 150 m. A phone that does not know its own place well enough is believed, and the ride is marked. */
async function closeEnough(trx: Trx, ride: Ride, to: 'from_place' | 'to_place', when: When) {
  const { nearMetres } = await numbersNow(trx, 'nearMetres');
  const { place, accuracy, isLate } = when;
  if (!place || accuracy === null || accuracy > nearMetres) {
    return { marks: withMark(ride, 'place_unsure'), isSure: false };
  }
  const { is_near: isNear } = await trx
    .selectFrom('rides')
    .select(sql<boolean>`st_dwithin(${sql.ref(to)}, ${pointIn(place)}, ${nearMetres})`.as('is_near'))
    .where('id', '=', ride.id)
    .executeTakeFirstOrThrow();
  if (isNear) return { marks: ride.marks, isSure: true };
  if (!isLate) throw new ProblemError(409, 'too_far', 'The car is not at this place');
  return { marks: withMark(ride, 'late_too_far'), isSure: false };
}

async function stop(
  trx: Trx,
  ride: Ride,
  { reason, shownPrice }: Extract<Action, { do: 'stop' }>,
  when: When,
  worked: number | undefined,
): Promise<void> {
  const line = { by: 'captain' as const, ...when, details: { reason } };
  const isBroken = reason === 'car_broken';
  // The car may still break down while the customer gets out. The other way around makes no sense.
  if (ride.stop_reason && !isBroken) throw refused('This ride was stopped already');
  // The waiting stays, whatever the way costs.
  const { fare: locked, waiting } = await priceNow(trx, ride.id);
  if (isBroken) {
    await trx.insertInto('ride_prices').values({ ride_id: ride.id, why: 'stopped', price: 0 }).execute();
    const marks = ride.marks.filter((mark) => mark !== UNCONFIRMED);
    const set = { stop_reason: reason, marks, arrival_seconds: null };
    await move(trx, ride, 'cancelled', { ...line, kind: 'car_broken', set });
    return;
  }
  const { along, madeOf } = await currentQuote(trx, ride.id);
  let fare = Math.min(locked, worked ?? (when.place ? nearestPrice(along, when.place, locked) : locked));
  let { marks } = ride;
  // Without internet the customer paid what the phone showed. INV-2: never more than the locked price, and never less
  // than the least that the phone was given to show.
  if (when.isLate && typeof shownPrice === 'number') {
    // A price is whole tens of pounds, also when the phone says something else.
    const least = Math.min(locked, ...along.map((point) => point.price));
    const shown = shownPrice - waiting;
    fare = Math.min(locked, Math.max(least, Math.floor(shown / WHOLE_TENS) * WHOLE_TENS));
    if (!along.some((point) => point.price === shown)) marks = withMark(ride, 'shown_price_unknown');
  }
  // The captain earns more by it than by the kilometres, so the customer is asked (D-098).
  if (madeOf.kind === 'aleppo') {
    marks = withMark({ ...ride, marks }, UNCONFIRMED);
    // At a border some metres change the price by much, so the team hears that the place was a guess.
    const { nearMetres } = await numbersNow(trx, 'nearMetres');
    if (!when.place || when.accuracy === null || when.accuracy > nearMetres) {
      marks = withMark({ ...ride, marks }, 'place_unsure');
    }
  }
  const price = fare + waiting;
  await trx.insertInto('ride_prices').values({ ride_id: ride.id, why: 'stopped', price, waiting }).execute();
  await change(trx, ride.id, { stop_reason: reason, marks, arrival_seconds: null });
  await writeEvent(trx, ride.id, {
    ...{ ...line, kind: 'stopped', captainId: ride.captain_id },
    details: { reason, price },
  });
}

/** AC-16: a ride that has ended stays as it ended. What the phone still had is written beside it. */
async function writeBeside(trx: Trx, ride: Ride, action: Action, when: When): Promise<Outcome> {
  // What follows a late step was done without internet too, also when the last of it is only seconds old.
  if (!when.isLate && !ride.marks.includes('late_after_end')) throw refused(`This ride is ${ride.state}`);
  await writeEvent(trx, ride.id, {
    ...{ kind: `late_${action.do.replace('-', '_')}`, by: 'captain', captainId: ride.captain_id, ...when },
    details: {
      ...(action.do === 'finish' && { received: action.received }),
      ...(action.do === 'stop' && { reason: action.reason, shownPrice: action.shownPrice ?? null }),
    },
  });
  await change(trx, ride.id, { marks: withMark(ride, 'late_after_end') });
  return { rideId: ride.id };
}
