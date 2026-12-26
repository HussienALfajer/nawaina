// pnpm generate
// Writes everything that follows from the migrations and the server's code: the types of the
// database, the API contract and both clients. The class with the texts of the mobile apps as well, what
// they know about phone numbers, and the look of all applications from packages/brand. Run it after changing one of these.
// `pnpm generate --only look` writes the look alone. It needs no Docker.
// The check names a folder instead, and compares what is written there with what is committed.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { writeLook } from './look.mjs';
import { copyMobile, dart, flutter, flutterIsInstalled } from './mobile.mjs';
import { numbersInDart } from './numbers.mjs';
import { buildServer, dockerProblem, node, programPath, root, serverBuild } from './run.mjs';

const [folder, ...rest] = process.argv.slice(2);
if (folder?.startsWith('-')) {
  if (folder !== '--only' || rest.join() !== 'look') {
    console.error('✗ `pnpm generate` takes nothing, or `--only look`.');
    process.exit(1);
  }
  await writeLook();
  console.log('✓ The look of all applications follows from packages/brand.');
  process.exit();
}

/** One side alone, when a part of the check on GitHub has not installed the other. */
const wanted = (side) => !process.env.NAWAINA_ONLY || process.env.NAWAINA_ONLY === side;

const problem =
  (await dockerProblem()) ??
  (wanted('mobile') && !flutterIsInstalled()
    ? 'Flutter is not installed in the version of this project. Run `pnpm bootstrap`.'
    : undefined);
if (problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

// Here and not above, because the look is generated where nothing is installed.
const { startTestDatabase } = await import('../packages/test-environment/src/index.ts');

/** Where a generated file goes. */
const target = (path) => resolve(root, folder ?? '.', path);
// The check compares the look by itself (scripts/look.mjs).
if (!folder) await writeLook();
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

async function typeScriptClient() {
  await node(
    [
      programPath('openapiTs', 'packages/api-client'),
      ...['--input', target('apps/server/openapi.json')],
      ...['--output', target('packages/api-client/src/generated')],
    ],
    { cwd: 'packages/api-client' },
  );
}

async function dartFiles() {
  if (folder) await copyMobile(target('.'));
  const numbers = target('packages/mobile/lib/src/generated/countries.dart');
  await writeFile(numbers, numbersInDart());
  await dart(['format', numbers]);
  await dart(['run', 'swagger_parser'], { cwd: target('packages/api-client-dart') });
  await flutter(['gen-l10n'], { cwd: target('packages/mobile') });
}

await Promise.all([wanted('web') && typeScriptClient(), wanted('mobile') && dartFiles()]);
