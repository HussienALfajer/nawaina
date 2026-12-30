// Commands that work on the database with the code of the server: `pnpm staff:add` and its neighbours.
// They look at the database of `pnpm start`, or at the one that DATABASE_URL names.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { databaseUrl, setting } from './environment.mjs';
import { buildServer, root, serverBuild } from './run.mjs';

/** @param {string} name the file in apps/server/src, without its ending */
export async function serverCommand(name) {
  // The database of this computer is the one for development, unless somebody says otherwise.
  if (!process.env.DATABASE_URL) process.env.NAWAINA_DEVELOPMENT ??= 'true';
  process.env.DATABASE_URL ||= databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD');
  process.env.ADMIN_URL ||= `http://127.0.0.1:${setting('ADMIN_PORT')}`;
  process.env.CUSTOMER_WEB_URL ||= `http://127.0.0.1:${setting('CUSTOMER_WEB_PORT')}`;
  // A check has built the server already, and its tests start many of these commands side by side.
  if (!process.env.BUILD_FOLDER) await buildServer();
  const { status } = spawnSync(process.execPath, [`${serverBuild()}/${name}.js`, ...process.argv.slice(2)], {
    cwd: resolve(root, 'apps/server'),
    stdio: 'inherit',
    windowsHide: true,
  });
  process.exitCode = status ?? 1;
}
