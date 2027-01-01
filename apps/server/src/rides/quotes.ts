// What a ride costs before anybody orders it, and what a new destination makes of it (RIDE-3, RIDE-5).
import { type Kysely, sql } from 'kysely';
import type { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { RideTerms } from '../penalties/shapes.ts';
import { fare, type Rates, type Way } from '../prices/fare.ts';
import {
  measured,
  type PriceHere,
  priceAlong,
  priceBetween,
  refuseOutside,
  type VehicleType,
} from '../prices/price.ts';
import { type City, type Point, type Route, routeBetween } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';
import { DRIVEN, placeOf, pointIn, priceNow, refused, type State } from './ride.ts';

export type NamedPlace = Point & { name?: string | null | undefined };
const NOTHING: Way = { metresInside: 0, metresOutside: 0, seconds: 0 };

/** Everything a row of ride_quotes holds, worked out before anything is locked. */
export type Worked = {
  vehicleType: VehicleType;
  from: NamedPlace;
  to: NamedPlace;
  rates: Rates;
  whole: Way;
  driven: Way;
  route: Route;
  along: PriceHere[];
  price: number;
  tariffId: string;
  periodId: string;
  cityBorderId: string;
  serviceAreaId: string;
  /** Of a ride that is there already. */
  ride?: { id: string; priceId: string; hasStarted: boolean };
};

export async function workOutQuote(
  city: City,
  { from, to, vehicleType }: { from: NamedPlace; to: NamedPlace; vehicleType: VehicleType },
): Promise<Worked> {
  const { route, rates, price, metresInside, metresOutside, seconds, ...ids } = await priceBetween(city, {
    ...{ from, to, vehicleType },
  });
  const whole = { metresInside, metresOutside, seconds };
  const { cityBorderId } = ids;
  const asked = { route, before: NOTHING, whole, rates, locked: price, cityBorderId };
  const along = await priceAlong(city, asked);
  return { vehicleType, from, to, rates, whole, driven: NOTHING, route, along, price, ...ids };
}

/** The quote that this ride goes by now, and where the car is. */
export async function currentQuote(db: Kysely<DB>, rideId: string) {
  const row = await db
    .selectFrom('ride_quotes as q')
    .innerJoin('ride_prices as p', 'p.quote_id', 'q.id')
    .select(['q.opening', 'q.km_inside', 'q.km_outside', 'q.minute', 'q.minimum', 'q.price_along'])
    .select(['q.tariff_id', 'q.period_id', 'q.city_border_id', 'q.service_area_id'])
    .where('p.ride_id', '=', rideId)
    .orderBy('p.id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  const rates: Rates = {
    ...{ opening: Number(row.opening), kmInside: Number(row.km_inside), kmOutside: Number(row.km_outside) },
    ...{ minute: Number(row.minute), minimum: Number(row.minimum) },
  };
  return {
    rates,
    along: row.price_along as unknown as PriceHere[],
    ids: {
      ...{ tariffId: row.tariff_id, periodId: row.period_id },
      ...{ cityBorderId: row.city_border_id, serviceAreaId: row.service_area_id },
    },
  };
}

/**
 * RIDE-3: the tariff of the ride over the driven part and the way from here to the new place, with one
 * opening amount. The driven part is the best way from the pickup point, so a detour costs nothing.
 */
export async function workOutDestination(
  city: City,
  { rideId, customerId, to }: { rideId: string; customerId: string; to: NamedPlace },
): Promise<Worked | undefined> {
  const { db } = city;
  const { positionFreshSeconds } = await numbersNow(db, 'positionFreshSeconds');
  const ride = await db
    .selectFrom('rides as r')
    .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
    .select(['r.state', 'r.vehicle_type', 'r.from_name', 'r.stop_reason'])
    .select([
      sql<number>`st_x(r.from_place::geometry)`.as('from_longitude'),
      sql<number>`st_y(r.from_place::geometry)`.as('from_latitude'),
      sql<number>`st_x(w.place::geometry)`.as('longitude'),
      sql<number>`st_y(w.place::geometry)`.as('latitude'),
      sql<boolean>`coalesce(w.place_at > clock_timestamp() - make_interval(secs => ${positionFreshSeconds}), false)`.as(
        'is_heard',
      ),
    ])
    .where('r.id', '=', rideId)
    .where('r.customer_id', '=', customerId)
    .executeTakeFirst();
  if (!ride) return undefined;
  if (!(DRIVEN as State[]).includes(ride.state as State) || ride.stop_reason) {
    throw refused('This ride takes no new destination');
  }
  await refuseOutside(city, to);
  if (!ride.is_heard) {
    throw new ProblemError(409, 'captain_unreachable', 'The phone of the captain is not heard');
  }
  const { id: priceId } = await priceNow(db, rideId);
  const { rates, ids } = await currentQuote(db, rideId);
  const from = { longitude: ride.from_longitude, latitude: ride.from_latitude, name: ride.from_name };
  const hasStarted = ride.state === 'in_progress';
  const here = { longitude: ride.longitude, latitude: ride.latitude };
  const { cityBorderId } = ids;
  const [driven, route] = await Promise.all([
    hasStarted ? routeBetween(city, from, here).then((way) => measured(city, way, cityBorderId)) : NOTHING,
    routeBetween(city, hasStarted ? here : from, to),
  ]);
  const rest = await measured(city, route, cityBorderId);
  const whole = {
    metresInside: driven.metresInside + rest.metresInside,
    metresOutside: driven.metresOutside + rest.metresOutside,
    seconds: driven.seconds + rest.seconds,
  };
  const price = fare(rates, whole);
  const along = await priceAlong(city, { route, before: driven, whole, rates, locked: price, cityBorderId });
  return {
    ...{ vehicleType: ride.vehicle_type as VehicleType, from, to, rates, whole, driven, route, along, price },
    ...ids,
    ride: { id: rideId, priceId, hasStarted },
  };
}

/** RIDE-37: the tariff over the best way so far, at least the minimum, never above the locked price. Without the waiting. */
export async function priceOfAStop(city: City, rideId: string, from: Point, here: Point): Promise<number> {
  const { rates, ids, along } = await currentQuote(city.db, rideId);
  const { fare: locked } = await priceNow(city.db, rideId);
  try {
    const driven = await measured(city, await routeBetween(city, from, here), ids.cityBorderId);
    return Math.min(locked, fare(rates, driven));
  } catch (error) {
    // The routing server is away, or the place is far from every road. The same table that the phone has.
    if (error instanceof ProblemError && error.code === 'no_route') return nearestPrice(along, here, locked);
    throw error;
  }
}

export function nearestPrice(along: PriceHere[], here: Point, locked: number): number {
  // In degrees of the same length, which is exact enough to choose between points 50 m apart.
  const squeeze = Math.cos((here.latitude * Math.PI) / 180);
  let [best, price] = [Number.POSITIVE_INFINITY, locked];
  for (const point of along) {
    const [x, y] = [(point.longitude - here.longitude) * squeeze, point.latitude - here.latitude];
    const away = x * x + y * y;
    if (away < best) [best, price] = [away, point.price];
  }
  return Math.min(locked, price);
}

export async function saveQuote(db: Kysely<DB>, customerId: string, worked: Worked): Promise<string> {
  const { vehicleType, from, to, rates, whole, driven, route, along, price, ride } = worked;
  const settings = await numbersNow(db, 'quoteMinutes', 'destinationQuoteSeconds');
  // RIDE-3: such a price was worked out from where the car is, and the car drives on. If it held for as
  // long as others, a long way back would cost nothing.
  const holds = ride?.hasStarted ? settings.destinationQuoteSeconds : settings.quoteMinutes * 60;
  const coordinates = route.line.map(({ longitude, latitude }) => [longitude, latitude]);
  const { id } = await db
    .insertInto('ride_quotes')
    .values({
      ...{ customer_id: customerId, vehicle_type: vehicleType, price },
      ...{ from_place: pointIn(from), from_name: from.name ?? null },
      ...{ to_place: pointIn(to), to_name: to.name ?? null },
      ...{ tariff_id: worked.tariffId, period_id: worked.periodId },
      ...{ city_border_id: worked.cityBorderId, service_area_id: worked.serviceAreaId },
      ...{ opening: rates.opening, km_inside: rates.kmInside, km_outside: rates.kmOutside },
      ...{ minute: rates.minute, minimum: rates.minimum },
      ...{ metres_inside: whole.metresInside, metres_outside: whole.metresOutside, seconds: whole.seconds },
      ...{ driven_inside: driven.metresInside, driven_outside: driven.metresOutside },
      driven_seconds: driven.seconds,
      line: sql`st_setsrid(st_geomfromgeojson(${JSON.stringify({ type: 'LineString', coordinates })}), 4326)::geography`,
      ...{ turns: JSON.stringify(route.turns), price_along: JSON.stringify(along) },
      ...(ride && { ride_id: ride.id, after_price_id: ride.priceId, after_start: ride.hasStarted }),
      // An order that would get less than this is refused by the database. On a running ride it is fixed already.
      discount: ride ? null : sql`least(discount_of(${customerId}), ${price}::bigint)`,
      ends_at: sql`clock_timestamp() + make_interval(secs => ${holds})`,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** A quote of this customer, for an order or for a ride. Nobody hears more than that it does not exist. */
export async function readQuote(db: Kysely<DB>, id: string, customerId: string) {
  const row = await db
    .selectFrom('ride_quotes as q')
    .select(['q.id', 'q.vehicle_type', 'q.price', 'q.ends_at', 'q.from_name', 'q.to_name', 'q.ride_id'])
    .select(['q.after_price_id', 'q.after_start', 'q.declined_at', 'q.driven_inside', 'q.driven_outside'])
    .select(['q.metres_inside', 'q.metres_outside', 'q.seconds', 'q.driven_seconds', 'q.discount', 'q.owed'])
    .select([
      placeOf('q.from_place').$notNull().as('from'),
      placeOf('q.to_place').$notNull().as('to'),
      sql<{ coordinates: [number, number][] }>`st_asgeojson(q.line)::json`.as('line'),
      sql<boolean>`q.ends_at > clock_timestamp()`.as('is_open'),
      sql<z.infer<typeof RideTerms> | null>`terms_of(q.id)`.as('terms'),
    ])
    .where('q.id', '=', id)
    .where('q.customer_id', '=', customerId)
    .executeTakeFirst();
  if (!row) throw new ProblemError(404, 'not_found', 'There is no such quote');
  return row;
}
export type QuoteRow = Awaited<ReturnType<typeof readQuote>>;
