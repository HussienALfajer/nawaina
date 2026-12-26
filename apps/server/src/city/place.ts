import { z } from 'zod';

/** A point of the map. Wide enough for Syria and its borders, so that a typing error is noticed. */
export const CityPlace = z
  .object({ longitude: z.number().min(35).max(43), latitude: z.number().min(32).max(38) })
  .meta({ id: 'CityPlace' });
