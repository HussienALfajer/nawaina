// Posts an event and its entry, says so, and never ends its transaction. The test then kills it.
import { Kysely, PostgresDialect, sql } from 'kysely';
import pg from 'pg';
import type { DB } from '../../src/database/schema.generated.ts';
import { postCommission } from '../../src/ledger/ledger.ts';

const [rideId = '', captainId = ''] = process.argv.slice(2);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, application_name: 'post-and-hang' });
const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
await db.transaction().execute(async (trx) => {
  await sql`insert into test_rides (id) values (${rideId})`.execute(trx);
  await postCommission(
    trx,
    { key: rideId },
    {
      source: { type: 'ride', id: rideId },
      payer: { kind: 'captain_balance', ownerId: captainId },
      price: 350_00,
      rate: 1000,
    },
  );
  process.stdout.write('posted');
  await new Promise((done) => setTimeout(done, 60_000));
});
