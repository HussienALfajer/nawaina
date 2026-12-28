import type { Kysely } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { numbersNow } from '../settings/settings.ts';
import { VehicleType } from './shapes.ts';

/** What the app of a captain keeps, so that it can go on without internet. */
export const AboutCaptain = z
  .object({
    car: z
      .object({ vehicleType: VehicleType, model: z.string(), colour: z.string(), plate: z.string() })
      .meta({ id: 'CaptainCar' }),
    nearMetres: z.int().describe('How near a car has to be before the captain can say that it is there.'),
    noShowMinutes: z.int().describe('How long a captain waits before «لم يأتِ».'),
  })
  .meta({ id: 'AboutCaptain' });
export type AboutCaptain = z.infer<typeof AboutCaptain>;

export async function aboutCaptain(db: Kysely<DB>, id: string): Promise<AboutCaptain> {
  const [numbers, { vehicle_type, ...car }] = await Promise.all([
    numbersNow(db, 'nearMetres', 'noShowMinutes'),
    db
      .selectFrom('captains')
      .select(['vehicle_type', 'model', 'colour', 'plate'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow(),
  ]);
  return { car: { vehicleType: vehicle_type as AboutCaptain['car']['vehicleType'], ...car }, ...numbers };
}
