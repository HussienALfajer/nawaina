// `node dist/places-import.js`: takes over the list of places that `pnpm map:update` made. `pnpm start`
// runs it every time. It only adds: what the owner said about a place is never touched (AC-6).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sql } from 'kysely';
import { z } from 'zod';
import { CityPlace } from './city/place.ts';
import { Database } from './database/database.ts';
import { requiredSetting } from './environment.ts';
import { CITY } from './prices/price.ts';

const Places = z.array(
  z.object({
    ...{ osmId: z.string(), name: z.string(), type: z.string() },
    // A list from before S-029 holds Azaz alone.
    city: z.enum([CITY, 'aleppo']).default(CITY),
    ...CityPlace.shape,
  }),
);
const places = Places.parse(
  JSON.parse(await readFile(resolve(requiredSetting('MAP_FOLDER'), 'places.json'), 'utf8')),
);
const database = new Database();
try {
  const known = new Set(
    (await database.selectFrom('landmarks').select('osm_id').execute()).map(({ osm_id }) => osm_id),
  );
  const unknown = places.filter(({ osmId }) => !known.has(osmId));
  if (unknown.length > 0) {
    await database
      .insertInto('landmarks')
      .values(
        unknown.map(({ osmId, city, name, type, longitude, latitude }) => ({
          ...{ city, osm_id: osmId, name, type, state: 'to_review' },
          place: sql<string>`st_setsrid(st_makepoint(${longitude}, ${latitude}), 4326)::geography`,
        })),
      )
      // Another `pnpm start` may be faster.
      .onConflict((conflict) => conflict.column('osm_id').doNothing())
      .execute();
  }
  const { count } = await database
    .selectFrom('landmarks')
    .select(sql<number>`count(*)::int`.as('count'))
    .where('state', '=', 'to_review')
    .executeTakeFirstOrThrow();
  console.log(
    count === 0 ? '✓ Every place has an answer.' : `✓ ${count} places wait for an answer in the panel.`,
  );
} finally {
  await database.destroy();
}
