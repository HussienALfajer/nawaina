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

export const noPrice = () => new ProblemError(409, 'no_route', 'Nobody has approved prices and a border yet');

type RatesRow = {
  service_area_id: string | null;
  city_border_id: string | null;
  tariff_id: string | null;
  period_id: string | null;
  opening: string;
  km_inside: string;
  km_outside: string;
  minute: string;
  minimum: string;
};
/** The service area, the border and the period of a moment. `s` is the area, for what else is asked about it. */
const ratesAt = <More>(vehicleType: VehicleType, at: Date | undefined, more: RawBuilder<unknown>) =>
  sql<RatesRow & More>`
    with moment as (select coalesce(${at ?? null}::timestamptz, clock_timestamp()) as at),
    -- INV-8: the hour of Syria, whatever the clock of the server is set to.
    clock as (
      select at, local::date as today, extract(hour from local)::int * 60 + extract(minute from local)::int as minute
      from (select at, at at time zone 'Asia/Damascus' as local from moment) as syria
    )
    select s.id as service_area_id, area_at(${CITY}, 'cityBorder', at) as city_border_id,
      ${more}, p.*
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
    ) p on true`;

async function workOut(
  city: City,
  { from, to, vehicleType, at }: Asked,
  border?: RawBuilder<unknown>,
): Promise<Omit<Price, 'cityBorderId'> & { cityBorderId: string | null }> {
  const isInside = sql`
    st_covers(s.area::geometry, ${pointIn(from)}) and st_covers(s.area::geometry, ${pointIn(to)}) as is_inside`;
  const { rows } = await ratesAt<{ is_inside: boolean | null }>(vehicleType, at, isInside).execute(city.db);
  const [found] = rows;
  if (!found?.is_inside || !found.service_area_id) {
    throw isOutside();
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

/** In the service area of Azaz, inside «حدود حلب», or in neither. The database keeps the two apart. */
export type Side = 'azaz' | 'aleppo' | null;
/**
 * Where the two places of a ride lie now, and by which borders. A village of the
 * service area lies outside the border of the city.
 */
export async function sidesOf({ db }: City, { from, to }: { from: Point; to: Point }) {
  const { rows } = await sql<{ id: string; kind: string; has_from: boolean; has_to: boolean }>`
    select id, kind, st_covers(area::geometry, ${pointIn(from)}) as has_from,
      st_covers(area::geometry, ${pointIn(to)}) as has_to
    from city_areas
    where id in (area_at(${CITY}, 'serviceArea', clock_timestamp()), area_at(${CITY}, 'aleppo', clock_timestamp()),
      area_at(${CITY}, 'cityBorder', clock_timestamp()))
  `.execute(db);
  const sideOf = (has: 'has_from' | 'has_to'): Side => {
    const area = rows.find((row) => row[has] && row.kind !== 'cityBorder');
    return area ? (area.kind === 'aleppo' ? 'aleppo' : 'azaz') : null;
  };
  const idOf = (kind: string) => rows.find((row) => row.kind === kind)?.id;
  const city = rows.find((row) => row.kind === 'cityBorder');
  return {
    ...{ from: sideOf('has_from'), to: sideOf('has_to') },
    ...{ serviceAreaId: idOf('serviceArea'), aleppoAreaId: idOf('aleppo') },
    ...{ cityBorderId: city?.id ?? null, startsInTheCity: city?.has_from ?? false },
  };
}
export const isOutside = () =>
  new ProblemError(409, 'outside_service_area', 'One of the places is outside the service area');

export type PriceHere = Point & { price: number };
/** RIDE-37: a point at least every so many metres, for a phone that looks for the nearest one. */
const POINT_EVERY = 50;
/** On 45 km the price rises by 10 SYP every 500 m, and each corner of the road would be a point that says nothing new. */
export const FAR_APART = 200;

type Along = {
  route: Route;
  before: Way;
  whole: Way;
  cityBorderId: string | null;
  /** No two points closer than this. */
  apart?: number;
};

/**
 * What a stop costs along the way, for a phone without internet: `costs` of the driven part, never above the
 * locked price.
 */
export async function priceAlong(
  city: City,
  { costs, locked, ...along }: Along & { costs: (driven: Way) => number; locked: number },
): Promise<PriceHere[]> {
  const points = await drivenAlong(city, along);
  return points.map(({ at, driven }, index) => ({
    ...at,
    price: index === points.length - 1 ? locked : Math.min(locked, costs(driven)),
  }));
}

/** In which area each of these points lies, by the borders that a quote keeps. */
export async function sidesBy(
  { db }: City,
  { azazAreaId, aleppoAreaId }: { azazAreaId: string; aleppoAreaId: string },
  points: Point[],
): Promise<Side[]> {
  const places = JSON.stringify(points.map(({ longitude, latitude }) => [longitude, latitude]));
  const { rows } = await sql<{ kind: string | null }>`
    select (select kind from city_areas where id in (${azazAreaId}, ${aleppoAreaId}) and st_covers(
      area::geometry, st_setsrid(st_point((place ->> 0)::float8, (place ->> 1)::float8), 4326)
    ) limit 1) as kind
    from jsonb_array_elements(${places}::jsonb) with ordinality as the (place, number) order by number`.execute(
    db,
  );
  return rows.map(({ kind }) => (kind === null ? null : kind === 'aleppo' ? 'aleppo' : 'azaz'));
}

/** Points along the way and what is driven there, the end among them. Without a border everything counts as outside. */
export async function drivenAlong(
  { db }: City,
  { route, before, whole, cityBorderId, apart = 0 }: Along,
): Promise<{ at: Point; driven: Way }[]> {
  const { line, secondsBetween } = route;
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
  const secondsBy = stretch(
    whole.seconds - before.seconds,
    secondsBetween?.reduce((all, one) => all + one, 0) ?? drawn.all,
  );

  const points: { at: Point; driven: Way }[] = [];
  const driven = { ...before };
  let since = Number.POSITIVE_INFINITY;
  const add = (at: Point) => {
    points.push({
      at,
      driven: {
        metresInside: Math.round(driven.metresInside),
        metresOutside: Math.round(driven.metresOutside),
        seconds: Math.round(driven.seconds),
      },
    });
  };
  for (const [index, { metres, inside }] of rows.entries()) {
    const [from, to] = [line[index], line[index + 1]];
    if (!from || !to) break;
    const parts = Math.max(1, Math.ceil(metres / POINT_EVERY));
    for (let part = 0; part < parts; part += 1) {
      const share = (start: number, end: number) => start + ((end - start) * part) / parts;
      if (since >= apart) {
        add({ longitude: share(from.longitude, to.longitude), latitude: share(from.latitude, to.latitude) });
        since = 0;
      }
      since += metres / parts;
      driven.metresInside += (inside * insideBy) / parts;
      driven.metresOutside += ((metres - inside) * outsideBy) / parts;
      driven.seconds += ((secondsBetween?.[index] ?? metres) * secondsBy) / parts;
    }
  }
  const last = line.at(-1);
  return last ? [...points, { at: last, driven: whole }] : points;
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
