import { type RawBuilder, sql } from 'kysely';
import { ProblemError } from '../http/problem.ts';
import { type City, type Point, type Route, routeBetween } from '../routes/routes.ts';
import { fare, type Rates, type Way } from './fare.ts';

export const CITY = 'azaz';
export const VEHICLE_TYPES = ['taxi', 'private'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** The price of one way at one moment, with everything it was made of (MON-5). */
export type Price = {
  route: Route;
  metresInside: number;
  metresOutside: number;
  seconds: number;
  /** In minor units. */
  price: number;
  /** Of the period, for this type of vehicle. */
  rates: Rates;
  tariffId: string;
  periodId: string;
  cityBorderId: string;
  serviceAreaId: string;
};

type Asked = {
  from: Point;
  to: Point;
  vehicleType: VehicleType;
  /** Now, by the clock of the database, when it is left out. */
  at?: Date;
};

export const pointIn = ({ longitude, latitude }: Point) =>
  sql`st_setsrid(st_makepoint(${longitude}, ${latitude}), 4326)`;

/**
 * RIDE-5. Refuses with `outside_service_area` or `no_route`, never with an estimate: without a service
 * area nobody is inside it, and without a border, a tariff or a way there is no price.
 */
export async function priceBetween(city: City, asked: Asked): Promise<Price> {
  const { cityBorderId, ...price } = await workOut(city, asked);
  if (!cityBorderId) throw noPrice();
  return { ...price, cityBorderId };
}

/** The same with a border that nobody has approved yet, to show what it would change. */
export const priceWithBorder = async (
  city: City,
  asked: Asked,
  border: RawBuilder<unknown>,
): Promise<number> => (await workOut(city, asked, border)).price;

const noPrice = () => new ProblemError(409, 'no_route', 'Nobody has approved prices and a border yet');

async function workOut(
  city: City,
  { from, to, vehicleType, at }: Asked,
  border?: RawBuilder<unknown>,
): Promise<Omit<Price, 'cityBorderId'> & { cityBorderId: string | null }> {
  const { rows } = await sql<{
    is_inside: boolean | null;
    service_area_id: string | null;
    city_border_id: string | null;
    tariff_id: string | null;
    period_id: string | null;
    opening: string;
    km_inside: string;
    km_outside: string;
    minute: string;
    minimum: string;
  }>`
    with moment as (select coalesce(${at ?? null}::timestamptz, clock_timestamp()) as at),
    -- INV-8: the hour of Syria, whatever the clock of the server is set to.
    clock as (
      select at, local::date as today, extract(hour from local)::int * 60 + extract(minute from local)::int as minute
      from (select at, at at time zone 'Asia/Damascus' as local from moment) as syria
    )
    select s.id as service_area_id, area_at(${CITY}, 'cityBorder', at) as city_border_id,
      st_covers(s.area::geometry, ${pointIn(from)}) and st_covers(s.area::geometry, ${pointIn(to)}) as is_inside,
      p.*
    from clock
    left join city_areas s on s.id = area_at(${CITY}, 'serviceArea', at)
    left join lateral (
      select p.tariff_id, p.id as period_id, r.opening, r.km_inside, r.km_outside, r.minute, r.minimum
      from tariff_periods p join tariff_rates r on r.period_id = p.id and r.vehicle_type = ${vehicleType}
      where p.tariff_id = tariff_at(${CITY}, at)
        and (p.on_date is null or p.on_date = today)
        and case when p.from_minute < p.to_minute then clock.minute >= p.from_minute and clock.minute < p.to_minute
          else clock.minute >= p.from_minute or clock.minute < p.to_minute end
      -- The period of this one date wins over the daily one.
      order by p.on_date nulls last limit 1
    ) p on true`.execute(city.db);
  const [found] = rows;
  if (!found?.is_inside || !found.service_area_id) {
    throw new ProblemError(409, 'outside_service_area', 'One of the places is outside the service area');
  }
  const { tariff_id: tariffId, period_id: periodId, city_border_id: cityBorderId } = found;
  if (!tariffId || !periodId || !(cityBorderId || border)) throw noPrice();

  const route = await routeBetween(city, from, to);
  const metresInside = await metresIn(city, route, border ?? borderOf(cityBorderId));
  const rates: Rates = {
    opening: Number(found.opening),
    kmInside: Number(found.km_inside),
    kmOutside: Number(found.km_outside),
    minute: Number(found.minute),
    minimum: Number(found.minimum),
  };
  // AC-12: the rest, and not a second measurement, so that both always add up to the whole way.
  const way = { metresInside, metresOutside: route.metres - metresInside, seconds: route.seconds };
  return {
    route,
    ...way,
    price: fare(rates, way),
    rates,
    tariffId,
    periodId,
    cityBorderId,
    serviceAreaId: found.service_area_id,
  };
}

const borderOf = (id: string | null) => sql`(select area::geometry from city_areas where id = ${id})`;

/** RIDE-3, RIDE-37: a part of a ride under way. It keeps the border and the rates of its quote. */
export async function measured(city: City, route: Route, cityBorderId: string): Promise<Way> {
  const metresInside = await metresIn(city, route, borderOf(cityBorderId));
  return { metresInside, metresOutside: route.metres - metresInside, seconds: route.seconds };
}

/** The present service area. The places of a ride lie inside it, also a destination that is chosen later. */
export async function refuseOutside({ db }: City, place: Point): Promise<void> {
  const { rows } = await sql<{ is_inside: boolean }>`
    select st_covers(area::geometry, ${pointIn(place)}) as is_inside from city_areas
    where id = area_at(${CITY}, 'serviceArea', clock_timestamp())`.execute(db);
  if (!rows[0]?.is_inside) {
    throw new ProblemError(409, 'outside_service_area', 'This place is outside the service area');
  }
}

export type PriceHere = Point & { price: number };
/** RIDE-37: a point at least every so many metres, for a phone that looks for the nearest one. */
const POINT_EVERY = 50;

/**
 * What a stop costs along the way, for a phone without internet: the tariff over the driven part, at
 * least the minimum, never above the locked price. `before` was driven before this line begins.
 */
export async function priceAlong(
  { db }: City,
  {
    route,
    before,
    whole,
    rates,
    locked,
    cityBorderId,
  }: {
    route: Route;
    before: Way;
    whole: Way;
    rates: Rates;
    locked: number;
    cityBorderId: string;
  },
): Promise<PriceHere[]> {
  const { line, secondsBetween, seconds } = route;
  const { rows } = await sql<{ metres: number; inside: number }>`
    select st_length(piece.geom::geography) as metres,
      coalesce(st_length(st_intersection(piece.geom, ${borderOf(cityBorderId)})::geography), 0) as inside
    from st_dumpsegments(${lineOf(line)}) piece order by piece.path`.execute(db);
  const sum = (of: (row: { metres: number; inside: number }) => number) =>
    rows.reduce((all, row) => all + of(row), 0);
  // Our own measure of the line, stretched to the metres that the price was made of.
  const drawn = { inside: sum(({ inside }) => inside), all: sum(({ metres }) => metres) };
  const stretch = (wanted: number, is: number) => (is > 0 ? wanted / is : 0);
  const insideBy = stretch(whole.metresInside - before.metresInside, drawn.inside);
  const outsideBy = stretch(whole.metresOutside - before.metresOutside, drawn.all - drawn.inside);
  const secondsBy = stretch(seconds, secondsBetween?.reduce((all, one) => all + one, 0) ?? drawn.all);

  const points: PriceHere[] = [];
  const driven = { ...before };
  const add = (at: Point) => {
    const way = {
      metresInside: Math.round(driven.metresInside),
      metresOutside: Math.round(driven.metresOutside),
      seconds: Math.round(driven.seconds),
    };
    points.push({ ...at, price: Math.min(locked, fare(rates, way)) });
  };
  for (const [index, { metres, inside }] of rows.entries()) {
    const [from, to] = [line[index], line[index + 1]];
    if (!from || !to) break;
    const parts = Math.max(1, Math.ceil(metres / POINT_EVERY));
    for (let part = 0; part < parts; part += 1) {
      const share = (start: number, end: number) => start + ((end - start) * part) / parts;
      add({ longitude: share(from.longitude, to.longitude), latitude: share(from.latitude, to.latitude) });
      driven.metresInside += (inside * insideBy) / parts;
      driven.metresOutside += ((metres - inside) * outsideBy) / parts;
      driven.seconds += ((secondsBetween?.[index] ?? metres) * secondsBy) / parts;
    }
  }
  const last = line.at(-1);
  return last ? [...points, { ...last, price: locked }] : points;
}

const lineOf = (line: Point[]) => {
  const coordinates = line.map(({ longitude, latitude }) => [longitude, latitude]);
  return sql`st_setsrid(st_geomfromgeojson(${JSON.stringify({ type: 'LineString', coordinates })}), 4326)`;
};

/** The share of the line inside the border, of the metres that the routing server measured. */
async function metresIn({ db }: City, { line, metres }: Route, border: RawBuilder<unknown>): Promise<number> {
  const { rows } = await sql<{ metres: number }>`
    select round(${metres}::int * least(1, coalesce(
      -- Piece by piece: cut as a whole, a road that is driven there and back would count once.
      (select sum(st_length(st_intersection(piece.geom, border)::geography)) from st_dumpsegments(way) piece)
        / nullif(st_length(way::geography), 0),
      -- A way of no length is where it is.
      st_intersects(way, border)::int
    )))::int as metres
    from (select ${lineOf(line)} as way, ${border} as border) as measured
  `.execute(db);
  return rows[0]?.metres ?? 0;
}
