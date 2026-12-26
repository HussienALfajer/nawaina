// What the acceptance tests of S-010 share: Azaz with its map and its ways, and an owner.
import { startTestEnvironment } from '@nawaina/test-environment';
import { openAccount } from '@nawaina/test-environment/staff';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { DB } from '../../src/database/schema.generated.ts';

export async function startWorld() {
  const nawaina = await startTestEnvironment({ city: true });
  const { routing } = nawaina;
  if (!routing) throw new Error('no routing server');
  const pool = new pg.Pool({ connectionString: nawaina.serverDatabaseUrl, max: 10 });
  pool.on('error', () => {});
  // With the rights of the server.
  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  return {
    nawaina,
    routing,
    db,
    city: { db, routingUrl: routing.url },
    owner: await openAccount(nawaina, 'owner', 'سليم المجرّب'),
    async close() {
      await db.destroy();
      await nawaina.close();
    },
  };
}
export type World = Awaited<ReturnType<typeof startWorld>>;

/** The code of a refusal, and everything it says. */
export const refusal = (work: Promise<unknown>) =>
  work.then(
    (value) => {
      throw new Error(`nothing was refused: ${JSON.stringify(value)}`);
    },
    (error: { code: string; message: string; details?: object }) => ({
      code: error.code,
      says: JSON.stringify([error.message, error.details]),
    }),
  );
