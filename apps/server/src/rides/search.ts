// RIDE-10 to RIDE-13: looks for a captain. What to do next, and when, is in the row of the ride, so any
// server goes on where another one stopped.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { type City, type Point, waysTo } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';
import {
  clockOf,
  closeOffers,
  DRIVEN,
  later,
  lockCaptains,
  move,
  placeOf,
  pointIn,
  type Ride,
  searchNumbers,
  type Trx,
  WAY_OF_RIDE,
  wayOfRide,
} from './ride.ts';

const LOOK_EVERY_MS = 250;
/** While nobody is left to ask: how soon somebody who becomes free is noticed. */
const AGAIN_AFTER_SECONDS = 0.5;
/** Rides that one server looks at together. */
const AT_ONCE = 4;
/** The routing server answers up to 100 places at a time. */
const MOST_CARS = 90;
const TIDY_EVERY_MS = 60 * 60_000;

type Candidate = { captainId: string; metres: number; seconds: number };

@Injectable()
export class Search implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #logger = new Logger('Search');
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;
  #tidied = 0;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  onApplicationBootstrap(): void {
    this.#timer = setInterval(() => {
      // One look after the other: a slow one is not joined by a second.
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
      const due = await this.#database
        .selectFrom('rides')
        .select('id')
        .where('next_step_at', '<=', sql<Date>`clock_timestamp()`)
        .orderBy('next_step_at')
        .limit(100)
        .execute();
      const waiting = due.map(({ id }) => id);
      const work = async () => {
        for (let id = waiting.shift(); id; id = waiting.shift()) await this.#oneRide(id);
      };
      await Promise.all(Array.from({ length: AT_ONCE }, work));
      await this.#endUnanswered();
      if (Date.now() - this.#tidied > TIDY_EVERY_MS) {
        this.#tidied = Date.now();
        await this.#tidy();
      }
    } catch (error) {
      this.#complain(error);
    }
  }

  /** One ride that fails does not hold up the others. */
  async #oneRide(id: string): Promise<void> {
    try {
      const candidates = await this.#candidates(id);
      await this.#database.transaction().execute((trx) => step(trx, id, candidates));
    } catch (error) {
      this.#complain(error);
    }
  }

  #complain(error: unknown): void {
    // While the database is away every request says so already.
    if (isDatabaseUnavailable(error)) return;
    const { name, message: reason, stack } = error instanceof Error ? error : new Error(String(error));
    this.#logger.error({ code: 'search_failed', name, reason, stack });
  }

  /** Who is free and close enough, the nearest by driving time first. Nothing is locked here. */
  async #candidates(rideId: string): Promise<Candidate[]> {
    const ride = await this.#database
      .selectFrom('rides as r')
      .select(['r.customer_id', 'r.vehicle_type', WAY_OF_RIDE.as('way')])
      .select(placeOf('r.from_place').$notNull().as('pickup'))
      .where('r.id', '=', rideId)
      .where('r.state', '=', 'searching')
      .executeTakeFirst();
    if (!ride) return [];
    const { pickupMaxMetres } = await searchNumbers(this.#database, ride.way);
    const city = { db: this.#database, routingUrl: requiredSetting('ROUTING_URL') };
    const order = { ...ride, customerId: ride.customer_id, vehicleType: ride.vehicle_type, rideId };
    // While the routing server is away nobody is asked, and the search goes on. It has said so itself.
    return carsNear(city, order, pickupMaxMetres).catch((error) => {
      if (error instanceof ProblemError && error.code === 'no_route') return [];
      throw error;
    });
  }

  /** AC-7: whoever does not answer «هل ما زلت هنا؟» is off work. */
  async #endUnanswered(): Promise<void> {
    const { stillHereMinutes } = await numbersNow(this.#database, 'stillHereMinutes');
    await this.#database
      .updateTable('captain_work')
      .set({ at_work_since: null, asked_at: null, missed: 0 })
      .where('captain_id', 'in', (eb) =>
        eb
          .selectFrom('captain_work')
          .select('captain_id')
          .where('asked_at', '<=', sql<Date>`clock_timestamp() - make_interval(mins => ${stillHereMinutes})`)
          .orderBy('captain_id')
          .forUpdate()
          .skipLocked(),
      )
      .execute();
  }

  /** Quotes that nobody used, a day after their end, and requests and questions that count no more. */
  async #tidy(): Promise<void> {
    await this.#database
      .deleteFrom('ride_quotes as q')
      .where('q.ends_at', '<', sql<Date>`clock_timestamp() - interval '1 day'`)
      .where(sql<boolean>`not exists (select from rides where quote_id = q.id)`)
      .where(sql<boolean>`not exists (select from ride_prices where quote_id = q.id)`)
      .execute();
    await this.#database
      .deleteFrom('phone_requests')
      .where('saved_at', '<', sql<Date>`clock_timestamp() - interval '30 days'`)
      .execute();
    await this.#database
      .deleteFrom('near_questions')
      .where('asked_at', '<', sql<Date>`clock_timestamp() - interval '1 minute'`)
      .execute();
  }
}

/** Who is free for this customer and at most so far by road, the nearest by driving time first. Nothing is locked here. */
export async function carsNear(
  city: City,
  order: { customerId: string; vehicleType: string; pickup: Point; rideId?: string },
  mostMetres: number,
): Promise<Candidate[]> {
  const { positionFreshSeconds } = await numbersNow(city.db, 'positionFreshSeconds');
  const { customerId, vehicleType, pickup, rideId } = order;
  const cars = await city.db
    .selectFrom('captains as k')
    .innerJoin('captain_work as w', 'w.captain_id', 'k.id')
    .select(['k.id', placeOf('w.place').$notNull().as('place')])
    .where('k.vehicle_type', '=', vehicleType)
    // The same number may be a customer and a captain. Nobody drives themselves.
    .where('k.number', '<>', (eb) => eb.selectFrom('customers').select('number').where('id', '=', customerId))
    .where(isFree(positionFreshSeconds))
    // The straight line is never longer than the road, so nobody is lost here.
    .where(sql<boolean>`st_dwithin(w.place, ${pointIn(pickup)}, ${mostMetres})`)
    .$if(rideId !== undefined, (query) =>
      query.where(
        sql<boolean>`not exists (select from ride_offers o join rides r on r.id = o.ride_id
          where r.id = ${rideId} and o.captain_id = k.id and (o.search = r.search or o.withdrew))`,
      ),
    )
    .orderBy(sql`w.place <-> ${pointIn(pickup)}`)
    // Two at the very same point would otherwise change places with every write to this table.
    .orderBy('k.id', 'desc')
    .limit(MOST_CARS)
    .execute();
  const ways = await waysTo(
    city,
    cars.map(({ place }) => place),
    pickup,
  );
  return ways
    .flatMap((way, index) => (way ? [{ captainId: cars[index]?.id ?? '', ...way }] : []))
    .filter(({ metres }) => metres <= mostMetres)
    .sort((one, other) => one.seconds - other.seconds || one.metres - other.metres);
}

/** At work, heard a moment ago, without a ride, without another offer and not paused (CAP-17). Of the alias `w`. */
const isFree = (freshSeconds: number) => sql<boolean>`(
  w.at_work_since is not null
  and w.place_at > clock_timestamp() - make_interval(secs => ${freshSeconds})
  and not exists (select from rides a where a.captain_id = w.captain_id and a.state in (${sql.join([...DRIVEN])}))
  and not exists (select from ride_offers b where b.captain_id = w.captain_id and b.answer is null)
  and not is_paused(w.captain_id)
)`;

/** What this ride needs now, looked at again under its lock. */
async function step(trx: Trx, id: string, candidates: Candidate[]): Promise<void> {
  const found = await trx
    .selectFrom('rides')
    .selectAll()
    .where('id', '=', id)
    .where('state', '=', 'searching')
    .where('next_step_at', '<=', sql<Date>`clock_timestamp()`)
    .forUpdate()
    .skipLocked()
    .executeTakeFirst();
  if (!found) return;
  const ride = found as Ride;
  const settings = await numbersNow(
    trx,
    ...(['captainsPerRound', 'offerGraceSeconds', 'shortestOfferSeconds', 'positionFreshSeconds'] as const),
  );
  const { offerSeconds } = await searchNumbers(trx, await wayOfRide(trx, id));
  await closeOffers(trx, id, 'missed');
  const now = await clockOf(trx);
  const open = await trx
    .selectFrom('ride_offers')
    .select('ends_at')
    .where('ride_id', '=', id)
    .where('answer', 'is', null)
    .execute();
  // An offer whose ring is empty may still be answered for a moment, also after the end of the search.
  const answerable = open.map(({ ends_at }) => later(ends_at, settings.offerGraceSeconds));
  const ringing = open.filter(({ ends_at }) => ends_at > now).map(({ ends_at }) => ends_at);
  const left = (ride.search_ends_at.getTime() - now.getTime()) / 1_000;

  if (left <= 0 && open.length === 0) {
    return move(trx, ride, 'no_car', { kind: 'no_car', by: 'system', happenedAt: now });
  }
  const next = [...answerable, ...ringing];
  if (left > 0) next.push(ride.search_ends_at);
  let round = ride.round;
  if (left >= settings.shortestOfferSeconds && ringing.length === 0) {
    const ends = later(now, Math.min(offerSeconds, left));
    const isAsked = await ask(trx, ride, candidates, { ends, ...settings });
    if (isAsked) round += 1;
    next.push(isAsked ? ends : later(now, AGAIN_AFTER_SECONDS));
  }
  const soonest = new Date(Math.min(...next.map((moment) => moment.getTime())));
  await trx.updateTable('rides').set({ round, next_step_at: soonest }).where('id', '=', id).execute();
}

/** Asks the nearest of those who are still free, and says whether there was one. */
async function ask(
  trx: Trx,
  { id, search, round }: Ride,
  candidates: Candidate[],
  how: { ends: Date; captainsPerRound: number; positionFreshSeconds: number },
): Promise<boolean> {
  if (candidates.length === 0) return false;
  const ids = candidates.map(({ captainId }) => captainId);
  // Under the lock of the captains, or two rides would ask the same one.
  await lockCaptains(trx, ids);
  const free = await trx
    .selectFrom('captain_work as w')
    .select('w.captain_id')
    .where('w.captain_id', 'in', ids)
    .where(isFree(how.positionFreshSeconds))
    .execute();
  const isStillFree = new Set(free.map(({ captain_id }) => captain_id));
  const asked = candidates
    .filter(({ captainId }) => isStillFree.has(captainId))
    .slice(0, how.captainsPerRound);
  if (asked.length === 0) return false;
  await trx
    .insertInto('ride_offers')
    .values(
      asked.map(({ captainId, metres, seconds }) => ({
        ...{ ride_id: id, search, round: round + 1, captain_id: captainId, ends_at: how.ends },
        ...{ metres, seconds },
      })),
    )
    .execute();
  return true;
}
