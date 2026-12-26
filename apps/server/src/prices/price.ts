import { type RawBuilder, sql } from 'kysely';
import { ProblemError } from '../http/problem.ts';
import { type City, type Point, type Route, routeBetween } from '../routes/routes.ts';
import { fare, type Rates } from './fare.ts';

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

const pointIn = ({ longitude, latitude }: Point) =>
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
  const metresInside = await metresIn(
    city,
    route,
    border ?? sql`(select area::geometry from city_areas where id = ${cityBorderId})`,
  );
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
    tariffId,
    periodId,
    cityBorderId,
    serviceAreaId: found.service_area_id,
  };
}

/** The share of the line inside the border, of the metres that the routing server measured. */
async function metresIn({ db }: City, { line, metres }: Route, border: RawBuilder<unknown>): Promise<number> {
  const way = {
    type: 'LineString',
    coordinates: line.map(({ longitude, latitude }) => [longitude, latitude]),
  };
  const { rows } = await sql<{ metres: number }>`
    select round(${metres}::int * least(1, coalesce(
      -- Piece by piece: cut as a whole, a road that is driven there and back would count once.
      (select sum(st_length(st_intersection(piece.geom, border)::geography)) from st_dumpsegments(way) piece)
        / nullif(st_length(way::geography), 0),
      -- A way of no length is where it is.
      st_intersects(way, border)::int
    )))::int as metres
    from (select st_setsrid(st_geomfromgeojson(${JSON.stringify(way)}), 4326) as way, ${border} as border) as measured
  `.execute(db);
  return rows[0]?.metres ?? 0;
}
