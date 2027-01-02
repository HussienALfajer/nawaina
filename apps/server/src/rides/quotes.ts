// What a ride costs before anybody orders it, and what a new destination makes of it (RIDE-3, RIDE-5).
import { type Kysely, sql } from 'kysely';
import type { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import type { RideTerms } from '../penalties/shapes.ts';
import { type AleppoTable, aleppoTable, aleppoTableAt, priceAt, priceOfDoor } from '../prices/aleppo.ts';
import { fare, outOnTheRoad, type Rates, type RoadPart, type Way } from '../prices/fare.ts';
import {
  drivenAlong,
  FAR_APART,
  isOutside,
  measured,
  type PriceHere,
  priceAlong,
  priceBetween,
  type Side,
  sidesBy,
  sidesOf,
  type VehicleType,
} from '../prices/price.ts';
import { type City, type Point, type Route, routeBetween } from '../routes/routes.ts';
import { numbersNow } from '../settings/settings.ts';
import { type AskedPlace, type ChosenPlace, chosenPlace, stopOf } from './places.ts';
import { DRIVEN, placeOf, pointIn, priceNow, refused, type State, type WayKind, wayKindOf } from './ride.ts';

const NOTHING: Way = { metresInside: 0, metresOutside: 0, seconds: 0 };

/** What a price is made of: the tariff of Azaz, or the table of the road to Aleppo (RIDE-43). */
type MadeOf =
  | { kind: 'azaz'; rates: Rates; tariffId: string; periodId: string; cityBorderId: string }
  | {
      kind: 'aleppo';
      fromAleppo: boolean;
      areaId: string;
      /** Where Azaz ends on this road, and null for a ride that begins in a village outside of it. */
      cityBorderId: string | null;
      tableId: string;
      position: number;
      furtherMetres: number;
      out: OutRule;
    };

/** What getting out before the destination costs on this road, fixed with the order (D-098). */
type OutRule = { restPercent: number; atLeast: number };

/** Everything a row of ride_quotes holds, worked out before anything is locked. */
export type Worked = {
  vehicleType: VehicleType;
  from: ChosenPlace;
  to: ChosenPlace;
  madeOf: MadeOf;
  whole: Way;
  driven: Way;
  /** From door to door, as the car drives. */
  route: Route;
  along: PriceHere[];
  price: number;
  serviceAreaId: string;
  /** Of a ride that is there already. */
  ride?: { id: string; priceId: string; hasStarted: boolean };
};

export async function workOutQuote(
  city: City,
  asked: { from: AskedPlace; to: AskedPlace; vehicleType: VehicleType },
): Promise<Worked> {
  const { vehicleType } = asked;
  const [from, to] = await Promise.all([chosenPlace(city.db, asked.from), chosenPlace(city.db, asked.to)]);
  const sides = await sidesOf(city, { from: from.place, to: to.place });
  if (sides.from === 'aleppo' || sides.to === 'aleppo') {
    return workOutTheRoad(city, { from, to, vehicleType, sides });
  }
  const { route, rates, price, metresInside, metresOutside, seconds, serviceAreaId, ...ids } =
    await priceBetween(city, { from: from.place, to: to.place, vehicleType });
  const whole = { metresInside, metresOutside, seconds };
  const { cityBorderId } = ids;
  const drawn = from.stop || to.stop ? await routeBetween(city, stopOf(from), stopOf(to)) : route;
  const costs = (way: Way) => fare(rates, way);
  const along = await priceAlong(city, {
    ...{ route: drawn, before: NOTHING, whole, costs, locked: price, cityBorderId },
  });
  return {
    ...{ vehicleType, from, to, whole, driven: NOTHING, route: drawn, along, price, serviceAreaId },
    madeOf: { kind: 'azaz', rates, ...ids },
  };
}

/** RIDE-43: both directions, and nothing within Aleppo. Without a table nobody sells this road. */
async function workOutTheRoad(
  city: City,
  {
    from,
    to,
    vehicleType,
    sides,
  }: {
    from: ChosenPlace;
    to: ChosenPlace;
    vehicleType: VehicleType;
    sides: Awaited<ReturnType<typeof sidesOf>>;
  },
): Promise<Worked> {
  const fromAleppo = sides.from === 'aleppo';
  const { serviceAreaId, aleppoAreaId } = sides;
  // Whoever starts in a village has left nothing yet: for them the service area is where they set out from.
  const cityBorderId = fromAleppo || sides.startsInTheCity ? sides.cityBorderId : null;
  const table = await aleppoTableAt(city.db);
  if ((fromAleppo ? sides.to : sides.from) !== 'azaz' || !serviceAreaId || !aleppoAreaId || !table) {
    throw isOutside();
  }
  const { place: door, landmarkId } = fromAleppo ? from : to;
  const [{ position, furtherMetres, price }, route, { aleppoStopRestPercent: restPercent }] =
    await Promise.all([
      priceOfDoor(city, table, { door, landmarkId, vehicleType }),
      routeBetween(city, stopOf(from), stopOf(to)),
      numbersNow(city.db, 'aleppoStopRestPercent'),
    ]);
  const whole = { metresInside: 0, metresOutside: route.metres, seconds: route.seconds };
  const madeOf: OnTheRoad = {
    ...{ kind: 'aleppo', fromAleppo, areaId: aleppoAreaId, cityBorderId },
    ...{ tableId: table.id, position, furtherMetres },
    out: { restPercent, atLeast: table.penalty },
  };
  const along = await alongTheRoad(city, { route, before: NOTHING, whole, price, madeOf, serviceAreaId });
  return {
    ...{ vehicleType, from, to, whole, driven: NOTHING, route, along, price, serviceAreaId },
    madeOf,
  };
}

type OnTheRoad = Extract<MadeOf, { kind: 'aleppo' }>;
const partOf = (side: Side | undefined, fromAleppo: boolean): RoadPart =>
  !side ? 'between' : (side === 'aleppo') === fromAleppo ? 'first' : 'other';
const areasOf = ({ areaId, cityBorderId }: OnTheRoad, serviceAreaId: string) => ({
  ...{ azazAreaId: cityBorderId ?? serviceAreaId, aleppoAreaId: areaId },
});

async function alongTheRoad(
  city: City,
  {
    route,
    before,
    whole,
    price,
    madeOf,
    serviceAreaId,
  }: { route: Route; before: Way; whole: Way; price: number; madeOf: OnTheRoad; serviceAreaId: string },
): Promise<PriceHere[]> {
  const points = await drivenAlong(city, { route, before, whole, cityBorderId: null, apart: FAR_APART });
  const sides = await sidesBy(
    city,
    areasOf(madeOf, serviceAreaId),
    points.map(({ at }) => at),
  );
  // Behind the other city, on the way to a village, nothing gets cheaper again.
  let hasArrived = false;
  return points.map(({ at, driven }, index) => {
    const part = partOf(sides[index] ?? null, madeOf.fromAleppo);
    hasArrived ||= part === 'other';
    return {
      ...at,
      price: outOnTheRoad(price, {
        ...{ driven: driven.metresOutside, whole: whole.metresOutside, ...madeOf.out },
        at: hasArrived ? 'other' : part,
      }),
    };
  });
}

/** The quote that this ride goes by now: what its price was made of, and how long the whole way is. */
export async function currentQuote(db: Kysely<DB>, rideId: string) {
  const row = await db
    .selectFrom('ride_quotes as q')
    .innerJoin('ride_prices as p', 'p.quote_id', 'q.id')
    .select(['q.opening', 'q.km_inside', 'q.km_outside', 'q.minute', 'q.minimum', 'q.price_along'])
    .select(['q.stop_rest_percent'])
    .select(['q.tariff_id', 'q.period_id', 'q.city_border_id', 'q.service_area_id', 'q.kind'])
    .select(['q.from_aleppo', 'q.aleppo_area_id', 'q.table_id', 'q.point_position', 'q.further_metres'])
    .select(['q.metres_inside', 'q.metres_outside', 'q.from_name'])
    .select([
      placeOf('q.from_place').$notNull().as('from_place'),
      placeOf('q.from_stop').as('from_stop'),
      placeOf('q.to_place').$notNull().as('to_place'),
    ])
    .where('p.ride_id', '=', rideId)
    .orderBy('p.id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  return {
    madeOf: madeOf(row),
    along: row.price_along as unknown as PriceHere[],
    serviceAreaId: row.service_area_id,
    metres: row.metres_inside + row.metres_outside,
    from: { place: row.from_place, stop: row.from_stop, name: row.from_name, landmarkId: null },
  };
}

/** A row has the columns of its kind, and the database sees to it. */
function madeOf(row: {
  kind: string;
  minimum: string;
  from_aleppo: boolean;
  [column: string]: unknown;
}): MadeOf {
  const minimum = Number(row.minimum);
  if (row.kind === 'aleppo') {
    return {
      ...{ kind: 'aleppo', fromAleppo: row.from_aleppo },
      out: { restPercent: Number(row.stop_rest_percent), atLeast: minimum },
      ...{ areaId: String(row.aleppo_area_id), tableId: String(row.table_id) },
      cityBorderId: row.city_border_id as string | null,
      ...{ position: Number(row.point_position), furtherMetres: Number(row.further_metres) },
    };
  }
  return {
    kind: 'azaz',
    rates: {
      ...{ opening: Number(row.opening), kmInside: Number(row.km_inside), kmOutside: Number(row.km_outside) },
      ...{ minute: Number(row.minute), minimum },
    },
    ...{ tariffId: String(row.tariff_id), periodId: String(row.period_id) },
    cityBorderId: String(row.city_border_id),
  };
}

const ENDS_IN = { azaz: 'azaz', to_aleppo: 'aleppo', from_aleppo: 'azaz' } as const satisfies Record<
  WayKind,
  Side
>;

/**
 * RIDE-3: the tariff of the ride over the driven part and the way from here to the new place, with one
 * opening amount. The driven part is the best way from the pickup point, so a detour costs nothing. On the road to
 * Aleppo the new door has its price in the table of the order, and never less than the agreed price (D-098).
 */
export async function workOutDestination(
  city: City,
  { rideId, customerId, to: asked }: { rideId: string; customerId: string; to: AskedPlace },
): Promise<Worked | undefined> {
  const { db } = city;
  const { positionFreshSeconds } = await numbersNow(db, 'positionFreshSeconds');
  const ride = await db
    .selectFrom('rides as r')
    .leftJoin('captain_work as w', 'w.captain_id', 'r.captain_id')
    .select(['r.state', 'r.vehicle_type', 'r.stop_reason'])
    .select([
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
  const quote = await currentQuote(db, rideId);
  const to = await chosenPlace(db, asked);
  const sides = await sidesOf(city, { from: quote.from.place, to: to.place });
  if (!sides.to) throw isOutside();
  const { madeOf } = quote;
  const way = wayKindOf(madeOf.kind, madeOf.kind === 'aleppo' && madeOf.fromAleppo);
  if (sides.to !== ENDS_IN[way]) {
    throw new ProblemError(409, 'other_kind_of_ride', 'This is another ride');
  }
  if (!ride.is_heard) {
    throw new ProblemError(409, 'captain_unreachable', 'The phone of the captain is not heard');
  }
  const { id: priceId, fare: agreed } = await priceNow(db, rideId);
  const common = {
    ...{ vehicleType: ride.vehicle_type as VehicleType, from: quote.from, to },
    serviceAreaId: quote.serviceAreaId,
    ride: { id: rideId, priceId, hasStarted: ride.state === 'in_progress' },
  };
  const here = common.ride.hasStarted ? { longitude: ride.longitude, latitude: ride.latitude } : null;
  if (madeOf.kind === 'azaz') return { ...common, ...(await anotherInAzaz(city, common, madeOf, here)) };
  return {
    ...common,
    ...(await anotherOnTheRoad(
      city,
      common,
      { ...madeOf, areaId: sides.aleppoAreaId ?? madeOf.areaId },
      here,
      agreed,
    )),
  };
}

type Ends = Pick<Worked, 'from' | 'to' | 'vehicleType'>;
type Priced = Pick<Worked, 'madeOf' | 'whole' | 'driven' | 'route' | 'along' | 'price'>;
const together = (one: Way, other: Way): Way => ({
  metresInside: one.metresInside + other.metresInside,
  metresOutside: one.metresOutside + other.metresOutside,
  seconds: one.seconds + other.seconds,
});

/** `here` is where the car is, and null before the start. */
async function anotherInAzaz(
  city: City,
  { from, to }: Ends,
  madeOf: Extract<MadeOf, { kind: 'azaz' }>,
  here: Point | null,
): Promise<Priced> {
  const { rates, cityBorderId } = madeOf;
  const hasDoor = to.stop !== null || (!here && from.stop !== null);
  const [driven, rest, drawn] = await Promise.all([
    here ? routeBetween(city, from.place, here).then((way) => measured(city, way, cityBorderId)) : NOTHING,
    routeBetween(city, here ?? from.place, to.place),
    hasDoor ? routeBetween(city, here ?? stopOf(from), stopOf(to)) : undefined,
  ]);
  const whole = together(driven, await measured(city, rest, cityBorderId));
  const price = fare(rates, whole);
  const route = drawn ?? rest;
  const costs = (way: Way) => fare(rates, way);
  const along = await priceAlong(city, { route, before: driven, whole, costs, locked: price, cityBorderId });
  return { madeOf, whole, driven, route, along, price };
}

async function anotherOnTheRoad(
  city: City,
  { from, to, vehicleType, serviceAreaId }: Ends & { serviceAreaId: string },
  madeOf: OnTheRoad,
  here: Point | null,
  /** The price of now without the waiting. */
  agreed: number,
): Promise<Priced> {
  const { tableId, fromAleppo } = madeOf;
  const table: AleppoTable = await aleppoTable(city.db, tableId);
  const asDriven = ({ metres, seconds }: Route): Way => ({ metresInside: 0, metresOutside: metres, seconds });
  const [door, driven, route] = await Promise.all([
    // On the way back each door in Azaz costs what the order did.
    fromAleppo
      ? undefined
      : priceOfDoor(city, table, { door: to.place, landmarkId: to.landmarkId, vehicleType }),
    here ? routeBetween(city, stopOf(from), here).then(asDriven) : NOTHING,
    routeBetween(city, here ?? stopOf(from), stopOf(to)),
  ]);
  const { position, furtherMetres } = door ?? madeOf;
  const ofTheTable = door?.price ?? priceAt(table, { position, furtherMetres, vehicleType });
  // The captain left for what was agreed.
  const price = Math.max(ofTheTable, agreed);
  const whole = together(driven, asDriven(route));
  const along = await alongTheRoad(city, { route, before: driven, whole, price, madeOf, serviceAreaId });
  return { madeOf: { ...madeOf, position, furtherMetres }, whole, driven, route, along, price };
}

/**
 * RIDE-37: the tariff over the best way so far, at least the minimum, never above the locked price. On the road to Aleppo
 * it goes by where the car is (D-098). Without the waiting.
 */
export async function priceOfAStop(city: City, rideId: string, from: Point, here: Point): Promise<number> {
  const { madeOf, along, metres, serviceAreaId } = await currentQuote(city.db, rideId);
  const { fare: locked } = await priceNow(city.db, rideId);
  try {
    const way = await routeBetween(city, from, here);
    if (madeOf.kind === 'aleppo') {
      const sides = await sidesBy(city, areasOf(madeOf, serviceAreaId), [here, ...way.line]);
      const [part = 'between', ...before] = sides.map((side) => partOf(side, madeOf.fromAleppo));
      // Behind the other city, on the way to a village, nothing gets cheaper again.
      const at = before.includes('other') ? 'other' : part;
      return outOnTheRoad(locked, { driven: way.metres, whole: metres, at, ...madeOf.out });
    }
    return Math.min(locked, fare(madeOf.rates, await measured(city, way, madeOf.cityBorderId)));
  } catch (error) {
    // The routing server is away, or the place is far from every road. The same table that the phone has.
    if (!(error instanceof ProblemError && error.code === 'no_route')) throw error;
    if (madeOf.kind === 'azaz') return nearestPrice(along, here, locked);
    // Where the car is, and not the nearest point of the road, says in which city it is.
    const [side, ...sides] = await sidesBy(city, areasOf(madeOf, serviceAreaId), [here, ...along]);
    if (partOf(side ?? null, madeOf.fromAleppo) === 'other') return locked;
    const same = along.filter((_, index) => sides[index] === side);
    return nearestPrice(same.length > 0 ? same : along, here, locked);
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
  const { vehicleType, from, to, madeOf, whole, driven, route, along, price, ride } = worked;
  const settings = await numbersNow(db, 'quoteMinutes', 'destinationQuoteSeconds');
  // RIDE-3: such a price was worked out from where the car is, and the car drives on. If it held for as
  // long as others, a long way back would cost nothing.
  const holds = ride?.hasStarted ? settings.destinationQuoteSeconds : settings.quoteMinutes * 60;
  const coordinates = route.line.map(({ longitude, latitude }) => [longitude, latitude]);
  const { id } = await db
    .insertInto('ride_quotes')
    .values({
      ...{ customer_id: customerId, vehicle_type: vehicleType, price },
      ...{ from_place: pointIn(from.place), from_name: from.name },
      ...{ to_place: pointIn(to.place), to_name: to.name },
      ...{ from_stop: from.stop && pointIn(from.stop), to_stop: to.stop && pointIn(to.stop) },
      service_area_id: worked.serviceAreaId,
      ...columnsOf(madeOf),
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

function columnsOf(made: MadeOf) {
  if (made.kind === 'aleppo') {
    return {
      ...{ kind: made.kind, from_aleppo: made.fromAleppo, aleppo_area_id: made.areaId },
      city_border_id: made.cityBorderId,
      ...{ table_id: made.tableId, point_position: made.position, further_metres: made.furtherMetres },
      // The database writes the one of its table.
      minimum: made.out.atLeast,
    };
  }
  const { rates } = made;
  return {
    ...{ kind: made.kind, tariff_id: made.tariffId, period_id: made.periodId },
    ...{ city_border_id: made.cityBorderId, opening: rates.opening, minute: rates.minute },
    ...{ km_inside: rates.kmInside, km_outside: rates.kmOutside, minimum: rates.minimum },
  };
}

/** A quote of this customer, for an order or for a ride. Nobody hears more than that it does not exist. */
export async function readQuote(db: Kysely<DB>, id: string, customerId: string) {
  const row = await db
    .selectFrom('ride_quotes as q')
    .select(['q.id', 'q.vehicle_type', 'q.price', 'q.ends_at', 'q.from_name', 'q.to_name', 'q.ride_id'])
    .select(['q.after_price_id', 'q.after_start', 'q.declined_at', 'q.driven_inside', 'q.driven_outside'])
    .select(['q.metres_inside', 'q.metres_outside', 'q.seconds', 'q.driven_seconds', 'q.discount', 'q.owed'])
    .leftJoin('aleppo_points as t', (join) =>
      join.onRef('t.table_id', '=', 'q.table_id').onRef('t.position', '=', 'q.point_position'),
    )
    .select(['q.kind', 'q.from_aleppo', 'q.point_price', 'q.further_metres', 't.name as point'])
    .select([
      // The door, where the car stops. What was measured stays in the record.
      placeOf(sql`coalesce(q.from_stop, q.from_place)`).$notNull().as('from'),
      placeOf(sql`coalesce(q.to_stop, q.to_place)`).$notNull().as('to'),
      sql<string | null>`aleppo_price(q.point_price, q.further_metres, q.further_km) - q.point_price`.as(
        'further_price',
      ),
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
