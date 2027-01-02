// RIDE-44: what a customer chose. A point of the map is where the car stops and what the price is measured to. A place
// of the list is measured by itself, and the car stops at one of its doors.
import { type Kysely, sql } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import type { Point } from '../routes/routes.ts';

export type AskedPlace = Point & {
  name?: string | null | undefined;
  landmarkId?: string | null | undefined;
  doorId?: string | null | undefined;
};
export type ChosenPlace = {
  /** What the price is measured to. Each door of a hospital costs the same. */
  place: Point;
  /** The door. Null where the car stops at the place itself. */
  stop: Point | null;
  name: string | null;
  landmarkId: string | null;
};
export const stopOf = ({ stop, place }: ChosenPlace): Point => stop ?? place;

/**
 * Our own record decides where a place and its doors are, because the phone may have an old list. One that is hidden
 * by now is the point that the phone knew, and a door that is hidden, or none at all, is the main entrance.
 */
export async function chosenPlace(db: Kysely<DB>, asked: AskedPlace): Promise<ChosenPlace> {
  const { longitude, latitude } = asked;
  const point = { place: { longitude, latitude }, stop: null, name: asked.name ?? null, landmarkId: null };
  if (!asked.landmarkId) return point;
  const { rows } = await sql<{ name: string; place: Point; door: (Point & { name: string }) | null }>`
    select l.name, json_build_object('longitude', st_x(l.place::geometry), 'latitude', st_y(l.place::geometry)) as place,
      (select json_build_object('name', d.name, 'longitude', st_x(d.place::geometry), 'latitude', st_y(d.place::geometry))
        from landmark_doors d where d.landmark_id = l.id and not d.is_hidden
        order by d.id = ${asked.doorId ?? null}::uuid desc nulls last, d.number limit 1) as door
    from landmarks l where l.id = ${asked.landmarkId} and l.state = 'shown'`.execute(db);
  const [found] = rows;
  if (!found) return point;
  const { name, place, door } = found;
  return {
    ...{ place, landmarkId: asked.landmarkId },
    stop: door && { longitude: door.longitude, latitude: door.latitude },
    name: door ? `${door.name}، ${name}` : name,
  };
}
