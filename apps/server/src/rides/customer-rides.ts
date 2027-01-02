// What a customer does with a ride: a price, an order, another destination, a word about it, and giving up.
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { cancelRide, costOfCancelling } from '../penalties/costs.ts';
import type { VehicleType } from '../prices/price.ts';
import type { City } from '../routes/routes.ts';
import { numbersNow, settingAt } from '../settings/settings.ts';
import { lockKey, type Outcome, onceForPhone, save } from './once.ts';
import type { AskedPlace } from './places.ts';
import { readQuote, saveQuote, workOutDestination, workOutQuote } from './quotes.ts';
import {
  change,
  clockOf,
  DRIVEN,
  hasEnded,
  later,
  lockRide,
  move,
  notFound,
  pointIn,
  priceNow,
  type Ride,
  refused,
  type State,
  searchNumbers,
  type Trx,
  UNCONFIRMED,
  wayKindOf,
  withMark,
  writeEvent,
} from './ride.ts';
import { carsNear } from './search.ts';

type Request = { customerId: string; key: string };
export type Answered = {
  question: 'new_destination' | 'in_his_car' | 'stop_reason';
  answer: 'yes' | 'no';
  quoteId?: string | undefined;
};

/** Orders of one customer wait for each other, so that the second one finds the ride of the first. */
const lockCustomer = (trx: Trx, id: string) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${`customer ${id}`}, 0))`.execute(trx);
const quoteExpired = () => new ProblemError(409, 'quote_expired', 'This price holds no longer');
const CANCELLED_BY_CUSTOMER = ['searching', 'accepted', 'arrived'] as State[];

@Injectable()
export class CustomerRides {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  get #city(): City {
    return { db: this.#database, routingUrl: requiredSetting('ROUTING_URL') };
  }

  async quote(
    { customerId, key }: Request,
    asked: { from: AskedPlace; to: AskedPlace; vehicleType: VehicleType },
  ): Promise<string> {
    const { quoteId } = await onceForPhone(
      this.#database,
      { key, personId: customerId, asked: ['quote', asked] },
      async (trx, worked) => ({ quoteId: await saveQuote(trx, customerId, worked) }),
      () => workOutQuote(this.#city, asked),
    );
    return quoteId as string;
  }

  async order(
    { customerId, key }: Request,
    { quoteId, note }: { quoteId: string; note?: string | null | undefined },
  ): Promise<string> {
    const asked = ['order', quoteId, note ?? null];
    const { rideId } = await onceForPhone(
      this.#database,
      { key, personId: customerId, asked },
      async (trx, nobodyNear) => {
        await lockCustomer(trx, customerId);
        const active = await trx
          .selectFrom('rides')
          .select('id')
          .where('customer_id', '=', customerId)
          .where('state', 'in', ['searching', ...DRIVEN])
          .executeTakeFirst();
        if (active) {
          const details = { rideId: active.id };
          throw new ProblemError(409, 'ride_active', 'This customer has a ride already', details);
        }
        const quote = await readQuote(trx, quoteId, customerId);
        const used = await trx
          .selectFrom('rides')
          .select('id')
          .where('quote_id', '=', quoteId)
          .executeTakeFirst();
        if (used || quote.ride_id || !quote.is_open) throw quoteExpired();
        const paused = await settingAt(trx, 'ordersPaused');
        if (paused) {
          throw new ProblemError(409, 'orders_paused', 'No new orders at the moment', {
            reason: paused.reason,
          });
        }
        if (nobodyNear) throw nobodyNear;
        const way = wayKindOf(quote.kind, quote.from_aleppo);
        const { searchSeconds } = await searchNumbers(trx, way);
        const now = await clockOf(trx);
        const { id } = await trx
          .insertInto('rides')
          .values({
            ...{ customer_id: customerId, quote_id: quoteId, vehicle_type: quote.vehicle_type },
            ...{ from_place: pointIn(quote.from), from_name: quote.from_name },
            ...{ to_place: pointIn(quote.to), to_name: quote.to_name, note: note ?? null },
            ...{ search_ends_at: later(now, searchSeconds), next_step_at: now },
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('ride_prices')
          .values({ ride_id: id, why: 'order', price: quote.price, quote_id: quoteId })
          .execute();
        await writeEvent(trx, id, { kind: 'ordered', by: 'customer', to: 'searching' });
        return { rideId: id };
      },
      () => this.#refusalFromAleppo(customerId, quoteId),
    );
    return rideId as string;
  }

  /**
   * RIDE-43: whether a captain with this type of car is near in Aleppo. Yes or no and nothing else, and only so many
   * times a minute and a day, because otherwise somebody would find the captains by asking from many places.
   */
  async isCaptainNear(customerId: string, quoteId: string, isOrder = false): Promise<boolean> {
    const quote = await readQuote(this.#database, quoteId, customerId);
    if (wayKindOf(quote.kind, quote.from_aleppo) !== 'from_aleppo') {
      throw refused('Only on the way from Aleppo somebody has to be near');
    }
    if (!quote.is_open) throw quoteExpired();
    const { rows } = await sql<{ waits_until: Date | null }>`
      select count_a_near_question(${customerId}, ${isOrder}) as waits_until`.execute(this.#database);
    const waitsUntil = rows[0]?.waits_until;
    if (waitsUntil) {
      throw new ProblemError(429, 'too_many_tries', 'Too many questions', {
        waitsUntil: waitsUntil.toISOString(),
      });
    }
    const { pickupMaxMetres } = await searchNumbers(this.#database, 'from_aleppo');
    const order = { customerId, vehicleType: quote.vehicle_type, pickup: quote.from };
    return (await carsNear(this.#city, order, pickupMaxMetres)).length > 0;
  }

  /**
   * An order from there is looked at once more, and counts like a question. What speaks against it is thrown under
   * the lock, after everything that counts for other orders too: a ride that is on is told first.
   */
  async #refusalFromAleppo(customerId: string, quoteId: string): Promise<ProblemError | undefined> {
    const quote = await readQuote(this.#database, quoteId, customerId);
    if (!quote.from_aleppo || !quote.is_open) return undefined;
    try {
      if (await this.isCaptainNear(customerId, quoteId, true)) return undefined;
      return new ProblemError(409, 'no_captain_near', 'No captain is near in Aleppo');
    } catch (error) {
      if (error instanceof ProblemError) return error;
      throw error;
    }
  }

  /** `shown` is what the page said it costs. A higher amount ends nothing: the customer reads it first. */
  async cancel({ customerId, key }: Request, rideId: string, shown = 0): Promise<void> {
    const request = { key, personId: customerId, asked: ['cancel', rideId, ...(shown ? [shown] : [])] };
    await onceForPhone(this.#database, request, async (trx) => {
      const ride = await lockRide(trx, rideId, { customer: customerId });
      if (!CANCELLED_BY_CUSTOMER.includes(ride.state)) throw refused('This ride can no longer be cancelled');
      await cancelRide(trx, ride, { shown });
      return { rideId };
    });
  }

  /**
   * The only wish that a phone keeps for later: the order with this key is not wanted any more. When it
   * arrived, its ride ends as far as it still can. When it did not, it is refused as soon as it comes.
   */
  async giveUp({ customerId, key }: Request, orderKey: string): Promise<string | undefined> {
    const asked = ['give up', orderKey];
    const { rideId } = await onceForPhone(
      this.#database,
      { key, personId: customerId, asked },
      async (trx) => {
        await lockKey(trx, orderKey);
        const order = await trx
          .selectFrom('phone_requests')
          .select(['person_id', 'outcome'])
          .where('key', '=', orderKey)
          .executeTakeFirst();
        if (!order) {
          await save(trx, { key: orderKey, personId: customerId, asked: null }, { givenUp: true });
          return {};
        }
        const { rideId, givenUp } = order.outcome as Outcome;
        if (order.person_id !== customerId || !(rideId || givenUp)) throw notFound();
        if (!rideId) return {};
        const ride = await lockRide(trx, rideId, { customer: customerId });
        // With a cost it stays, and the app shows the ride: this customer has read no amount yet.
        const isFree = (await costOfCancelling(trx, rideId, await clockOf(trx))) === 0;
        if (CANCELLED_BY_CUSTOMER.includes(ride.state) && isFree) await cancelRide(trx, ride, { shown: 0 });
        return { rideId };
      },
    );
    return rideId;
  }

  /** RIDE-3: only a proposal. Nothing changes before the customer agrees to its price. */
  async destination({ customerId, key }: Request, rideId: string, to: AskedPlace): Promise<string> {
    const { quoteId } = await onceForPhone(
      this.#database,
      { key, personId: customerId, asked: ['destination', rideId, to] },
      async (trx, worked) => {
        if (!worked) throw notFound();
        return { quoteId: await saveQuote(trx, customerId, worked) };
      },
      () => workOutDestination(this.#city, { rideId, customerId, to }),
    );
    return quoteId as string;
  }

  async answer({ customerId, key }: Request, rideId: string, answered: Answered): Promise<void> {
    const { question, answer, quoteId } = answered;
    const asked = ['answer', rideId, question, answer, quoteId ?? null];
    const isYes = answer === 'yes';
    await onceForPhone(this.#database, { key, personId: customerId, asked }, async (trx) => {
      const ride = await lockRide(trx, rideId, { customer: customerId });
      if (question === 'new_destination') await takeDestination(trx, ride, customerId, quoteId ?? '', isYes);
      else if (question === 'in_his_car') await isInHisCar(trx, ride, isYes);
      else await disputeStop(trx, ride, isYes);
      return { rideId };
    });
  }
}

async function takeDestination(
  trx: Trx,
  ride: Ride,
  customerId: string,
  quoteId: string,
  isYes: boolean,
): Promise<void> {
  const quote = await readQuote(trx, quoteId, customerId);
  if (quote.ride_id !== ride.id) throw new ProblemError(404, 'not_found', 'There is no such quote');
  if (!isYes) {
    if (quote.declined_at) return;
    await trx
      .updateTable('ride_quotes')
      .set({ declined_at: sql`clock_timestamp()` })
      .where('id', '=', quoteId)
      .execute();
    return;
  }
  if (hasEnded(ride.state) || ride.state === 'searching' || ride.stop_reason) {
    throw refused('This ride takes no new destination');
  }
  // Another price in between, or the ride has started: the way it was made of is not the one of now.
  const { id: priceId, waiting } = await priceNow(trx, ride.id);
  const isStillRight =
    quote.is_open &&
    !quote.declined_at &&
    quote.after_price_id === priceId &&
    quote.after_start === (ride.state === 'in_progress');
  if (!isStillRight) throw quoteExpired();
  const price = Number(quote.price) + waiting;
  // RIDE-3: a captain who cannot hear of it would drive to the old place and ask for the old price.
  if (!(await isCaptainHeard(trx, ride))) {
    throw new ProblemError(409, 'captain_unreachable', 'The phone of the captain is not heard');
  }
  await trx
    .insertInto('ride_prices')
    .values({ ride_id: ride.id, why: 'destination', price, waiting, quote_id: quoteId })
    .execute();
  await change(trx, ride.id, {
    ...{ to_place: pointIn(quote.to), to_name: quote.to_name },
    // Before the start the minutes are those to the pickup point.
    ...(ride.state === 'in_progress' && { arrival_seconds: quote.seconds - quote.driven_seconds }),
  });
  await writeEvent(trx, ride.id, { kind: 'destination_changed', by: 'customer', details: { price } });
}

async function isCaptainHeard(trx: Trx, ride: Ride): Promise<boolean> {
  const { positionFreshSeconds } = await numbersNow(trx, 'positionFreshSeconds');
  const work = await trx
    .selectFrom('captain_work')
    .select(
      sql<boolean>`coalesce(place_at > clock_timestamp() - make_interval(secs => ${positionFreshSeconds}), false)`.as(
        'is_heard',
      ),
    )
    .where('captain_id', '=', ride.captain_id)
    .executeTakeFirst();
  return work?.is_heard ?? false;
}

/**
 * AC-11. The question came with a wrong code that was typed without internet. When the ride has ended
 * before the answer, it stays as it ended, and the staff see what the customer said.
 */
async function isInHisCar(trx: Trx, ride: Ride, isYes: boolean): Promise<void> {
  if (ride.question !== 'in_his_car') throw refused('Nobody asks this at the moment');
  if (hasEnded(ride.state) && !isYes) {
    await change(trx, ride.id, { question: null, marks: withMark(ride, 'not_in_his_car') });
    await writeEvent(trx, ride.id, { kind: 'not_in_his_car', by: 'customer', captainId: ride.captain_id });
    return;
  }
  if (isYes) {
    await change(trx, ride.id, { question: null });
    await writeEvent(trx, ride.id, { kind: 'in_his_car', by: 'customer', captainId: ride.captain_id });
    return;
  }
  await trx.insertInto('ride_prices').values({ ride_id: ride.id, why: 'stopped', price: 0 }).execute();
  await move(trx, ride, 'cancelled', {
    ...{ kind: 'not_in_his_car', by: 'customer', happenedAt: await clockOf(trx) },
  });
}

/** «هذا غير صحيح», also after the end. It holds nothing up; the staff see it, and also that nobody has answered. */
async function disputeStop(trx: Trx, ride: Ride, isRight: boolean): Promise<void> {
  if (!ride.stop_reason) throw refused('This ride was not stopped');
  if (ride.is_stop_disputed) return;
  const marks = ride.marks.filter((mark) => mark !== UNCONFIRMED);
  if (isRight) {
    if (marks.length === ride.marks.length) return;
    await change(trx, ride.id, { marks });
    await writeEvent(trx, ride.id, { kind: 'stop_confirmed', by: 'customer' });
    return;
  }
  await change(trx, ride.id, {
    is_stop_disputed: true,
    marks: withMark({ ...ride, marks }, 'reason_disputed'),
  });
  await writeEvent(trx, ride.id, { kind: 'reason_disputed', by: 'customer' });
}
