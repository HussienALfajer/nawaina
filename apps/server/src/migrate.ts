// Brings the database up to date: `node dist/migrate.js`. Running it again changes nothing.
// It connects as the owner of the tables; the server never does.
import { readdir, readFile } from 'node:fs/promises';
import { findPackageJSON } from 'node:module';
import { dirname, resolve } from 'node:path';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { type Migration, Migrator } from 'kysely/migration';
import pg from 'pg';
import { requiredSetting } from './environment.ts';

// Found from the package, because the built file can lie at any depth in it.
const folder = resolve(dirname(findPackageJSON(import.meta.url) ?? ''), 'migrations');

async function migrationFiles(): Promise<Record<string, Migration>> {
  const migrations: Record<string, Migration> = {};
  for (const name of (await readdir(folder)).filter((file) => file.endsWith('.sql'))) {
    const text = await readFile(resolve(folder, name), 'utf8');
    migrations[name.replace(/\.sql$/, '')] = {
      up: async (db) => {
        await sql.raw(text).execute(db);
      },
    };
  }
  return migrations;
}

/** The migrations give rights to this role, so it exists before the first one runs. */
async function ensureServerRole(db: Kysely<unknown>): Promise<void> {
  const { username, password } = new URL(requiredSetting('DATABASE_URL'));
  if (username !== 'nawaina_server') {
    throw new Error('The server connects as nawaina_server: the migrations give their rights to that role.');
  }
  const { rows } = await sql`select from pg_roles where rolname = ${username}`.execute(db);
  const action = rows.length === 0 ? 'create' : 'alter';
  const secret = pg.escapeLiteral(decodeURIComponent(password));
  await sql.raw(`${action} role nawaina_server login password ${secret}`).execute(db);
}

const pool = new pg.Pool({ connectionString: requiredSetting('MIGRATION_DATABASE_URL'), max: 2 });
const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });
try {
  await ensureServerRole(db);
  const migrator = new Migrator({ db, provider: { getMigrations: migrationFiles } });
  const { error, results = [] } = await migrator.migrateToLatest();
  for (const { migrationName, status } of results) console.log(`${migrationName}: ${status}`);
  if (error) throw error;
} finally {
  await db.destroy();
}
