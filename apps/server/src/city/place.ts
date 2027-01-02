import { z } from 'zod';

/** A point of the map. Wide enough for Syria and its borders, so that a typing error is noticed. */
export const CityPlace = z
  .object({ longitude: z.number().min(35).max(43), latitude: z.number().min(32).max(38) })
  .meta({ id: 'CityPlace' });

/** So little is the same place: seven decimals are about a centimetre. */
const SAME = 0.000_001;
type Point = z.infer<typeof CityPlace>;
export const isMoved = (one: Point, other: Point): boolean =>
  Math.abs(one.longitude - other.longitude) > SAME || Math.abs(one.latitude - other.latitude) > SAME;
