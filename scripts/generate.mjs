// pnpm generate
// Writes everything that follows from the migrations and the server's code: the types of the
// database, the API contract and the TypeScript client. Run it after changing either of them.
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startTestDatabase } from '../packages/test-environment/src/index.ts';
import { node, programPath, root } from './run.mjs';

const database = await startTestDatabase();
try {
  const env = { MIGRATION_DATABASE_URL: database.ownerUrl, DATABASE_URL: database.serverUrl };
  // From the source, because the server cannot be built before the types fit the new tables.
  await node(['src/migrate.ts'], { cwd: 'apps/server', env });
  await node([
    programPath('kyselyCodegen'),
    ...['--dialect', 'postgres', '--url', database.ownerUrl],
    // Not what PostGIS brings along.
    ...['--include-pattern', 'public.*'],
    ...['--exclude-pattern', '(spatial_ref_sys|geometry_columns|geography_columns)'],
    ...['--out-file', resolve(root, 'apps/server/src/database/schema.generated.ts')],
  ]);
} finally {
  await database.close();
}

await rm(resolve(root, 'apps/server/dist'), { recursive: true, force: true });
await node([programPath('tsc'), '-p', 'tsconfig.build.json'], { cwd: 'apps/server' });
await node(['dist/openapi.js'], { cwd: 'apps/server' });
await node([programPath('openapiTs')], { cwd: 'packages/api-client' });
