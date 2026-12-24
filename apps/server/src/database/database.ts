import { Global, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { requiredSetting } from '../environment.ts';
import type { DB } from './schema.generated.ts';

/** Together shorter than the 15 seconds the applications wait, so that they hear the reason. */
const CONNECT_LIMIT_MS = 4_000;
const QUERY_LIMIT_MS = 6_000;

@Injectable()
export class Database extends Kysely<DB> implements OnApplicationShutdown {
  constructor() {
    const pool = new pg.Pool({
      connectionString: requiredSetting('DATABASE_URL'),
      connectionTimeoutMillis: CONNECT_LIMIT_MS,
      query_timeout: QUERY_LIMIT_MS,
      statement_timeout: QUERY_LIMIT_MS,
    });
    // An idle connection reports the loss of the database here. Without a listener that ends the
    // server; the next query opens a new connection or fails with an answer.
    pool.on('error', () => {});
    // A connection in use reports it itself, beside the query that fails and answers its request.
    pool.on('connect', (client) => client.on('error', () => {}));
    super({ dialect: new PostgresDialect({ pool }) });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.destroy();
  }
}

@Global()
@Module({ providers: [Database], exports: [Database] })
export class DatabaseModule {}
