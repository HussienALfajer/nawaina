// What a customer does with a ride: a price, an order, another destination, a word about it, and giving up.
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import type { VehicleType } from '../prices/price.ts';
import type { City } from '../routes/routes.ts';
import { numbersNow, settingAt } from '../settings/settings.ts';
import { lockKey, type Outcome, onceForPhone, save } from './once.ts';
import { type NamedPlace, readQuote, saveQuote, workOutDestination, workOutQuote } from './quotes.ts';
import {
  change,
  clockOf,
  closeOffers,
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
  type Trx,
  withMark,
  writeEvent,
} from './ride.ts';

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
    asked: { from: NamedPlace; to: NamedPlace; vehicleType: VehicleType },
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
      async (trx) => {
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
        const { searchSeconds } = await numbersNow(trx, 'searchSeconds');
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
    );
    return rideId as string;
  }

  async cancel({ customerId, key }: Request, rideId: string): Promise<void> {
    const request = { key, personId: customerId, asked: ['cancel', rideId] };
    await onceForPhone(this.#database, request, async (trx) => {
      const ride = await lockRide(trx, rideId, { customer: customerId });
      if (!CANCELLED_BY_CUSTOMER.includes(ride.state)) throw refused('This ride can no longer be cancelled');
      await cancelRide(trx, ride);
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
        if (CANCELLED_BY_CUSTOMER.includes(ride.state)) await cancelRide(trx, ride);
        return { rideId };
      },
    );
    return rideId;
  }

  /** RIDE-3: only a proposal. Nothing changes before the customer agrees to its price. */
  async destination({ customerId, key }: Request, rideId: string, to: NamedPlace): Promise<string> {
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
    await onceForPhone(
      this.#database,
      { key, personId: customerId, asked },
      async (trx, priceFromHere) => {
        const ride = await lockRide(trx, rideId, { customer: customerId });
        if (question === 'new_destination') {
          await takeDestination(trx, ride, { customerId, quoteId: quoteId ?? '', isYes, priceFromHere });
        } else if (question === 'in_his_car') await isInHisCar(trx, ride, isYes);
        else await disputeStop(trx, ride, isYes);
        return { rideId };
      },
      async () =>
        question === 'new_destination' && isYes ? this.#priceNow(rideId, customerId, quoteId) : undefined,
    );
  }

  /** What the destination of this quote costs from where the car is now. Nothing when nobody can say. */
  async #priceNow(rideId: string, customerId: string, quoteId = ''): Promise<number | undefined> {
    const { to } = await readQuote(this.#database, quoteId, customerId);
    // Every refusal is decided under the lock, where the ride stands still.
    const worked = await workOutDestination(this.#city, { rideId, customerId, to }).catch((error) => {
      if (error instanceof ProblemError) return undefined;
      throw error;
    });
    return worked?.price;
  }
}

async function cancelRide(trx: Trx, ride: Ride): Promise<void> {
  await closeOffers(trx, ride.id, 'cancelled');
  await move(trx, ride, 'cancelled', {
    ...{ kind: 'cancelled', by: 'customer', happenedAt: await clockOf(trx) },
  });
}

type Agreed = { customerId: string; quoteId: string; isYes: boolean; priceFromHere: number | undefined };

async function takeDestination(
  trx: Trx,
  ride: Ride,
  { customerId, quoteId, isYes, priceFromHere }: Agreed,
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
  const { id: priceId } = await priceNow(trx, ride.id);
  const isStillRight =
    quote.is_open &&
    !quote.declined_at &&
    quote.after_price_id === priceId &&
    quote.after_start === (ride.state === 'in_progress');
  if (!isStillRight) throw quoteExpired();
  const price = Number(quote.price);
  const car = await whereIsTheCar(trx, ride, quoteId);
  // RIDE-3: a captain who cannot hear of it would drive to the old place and ask for the old price.
  if (!car.isHeard) {
    throw new ProblemError(409, 'captain_unreachable', 'The phone of the captain is not heard');
  }
  // The driven part goes up to where the car is now. A price from further back counts only when the way
  // since then did not make the whole dearer.
  const isFurther = ride.state === 'in_progress' && !car.isWhereItWas;
  if (isFurther && (priceFromHere === undefined || priceFromHere > price)) throw quoteExpired();
  await trx
    .insertInto('ride_prices')
    .values({ ride_id: ride.id, why: 'destination', price, quote_id: quoteId })
    .execute();
  await change(trx, ride.id, {
    ...{ to_place: pointIn(quote.to), to_name: quote.to_name },
    // Before the start the minutes are those to the pickup point.
    ...(ride.state === 'in_progress' && { arrival_seconds: quote.seconds - quote.driven_seconds }),
  });
  await writeEvent(trx, ride.id, { kind: 'destination_changed', by: 'customer', details: { price } });
}

async function whereIsTheCar(trx: Trx, ride: Ride, quoteId: string) {
  const { positionFreshSeconds, nearMetres } = await numbersNow(trx, 'positionFreshSeconds', 'nearMetres');
  const row = await trx
    .selectFrom('captain_work as w')
    .innerJoin('ride_quotes as q', (join) => join.on('q.id', '=', quoteId))
    .select([
      sql<boolean>`coalesce(w.place_at > clock_timestamp() - make_interval(secs => ${positionFreshSeconds}), false)`.as(
        'isHeard',
      ),
      // The way of such a quote begins at the car.
      sql<boolean>`coalesce(st_dwithin(w.place, st_startpoint(q.line::geometry)::geography, ${nearMetres}), false)`.as(
        'isWhereItWas',
      ),
    ])
    .where('w.captain_id', '=', ride.captain_id)
    .executeTakeFirst();
  return row ?? { isHeard: false, isWhereItWas: false };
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

/** «هذا غير صحيح», also after the end. It holds nothing up; the staff see it. */
async function disputeStop(trx: Trx, ride: Ride, isRight: boolean): Promise<void> {
  if (!ride.stop_reason) throw refused('This ride was not stopped');
  if (isRight || ride.is_stop_disputed) return;
  await change(trx, ride.id, { is_stop_disputed: true, marks: withMark(ride, 'reason_disputed') });
  await writeEvent(trx, ride.id, { kind: 'reason_disputed', by: 'customer' });
}
