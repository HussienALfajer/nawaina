// pnpm generate
// Writes everything that follows from the migrations and the server's code: the types of the
// database, the API contract and the TypeScript client. Run it after changing either of them.
// The check names a folder instead, and compares what is written there with what is committed.
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startTestDatabase } from '../packages/test-environment/src/index.ts';
import { buildServer, dockerProblem, node, programPath, root, serverBuild } from './run.mjs';

const problem = await dockerProblem();
if (problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

const [folder] = process.argv.slice(2);
/** Where a generated file goes. */
const target = (path) => resolve(root, folder ?? '.', path);
await mkdir(target('apps/server/src/database'), { recursive: true });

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
    ...['--out-file', target('apps/server/src/database/schema.generated.ts')],
  ]);
} finally {
  await database.close();
}

const own = process.env.BUILD_FOLDER ? undefined : `build/generate-${process.pid}`;
if (own) process.env.BUILD_FOLDER = own;
try {
  await buildServer();
  await node([`${serverBuild()}/openapi.js`, target('apps/server/openapi.json')], { cwd: 'apps/server' });
} finally {
  if (own) await rm(resolve(root, 'apps/server', own), { recursive: true, force: true });
}
await node(
  [
    programPath('openapiTs', 'packages/api-client'),
    ...['--input', target('apps/server/openapi.json')],
    ...['--output', target('packages/api-client/src/generated')],
  ],
  { cwd: 'packages/api-client' },
);
