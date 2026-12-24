// pnpm ledger:check
// Recomputes every balance of the ledger and says whether all of them are right (MON-14). Looks at the
// database of `pnpm start`, or at the one that DATABASE_URL names. Changes nothing.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { databaseUrl } from './environment.mjs';
import { buildServer, root, serverBuild } from './run.mjs';

process.env.DATABASE_URL ||= databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD');
await buildServer();
const { status } = spawnSync(process.execPath, [`${serverBuild()}/ledger-check.js`], {
  cwd: resolve(root, 'apps/server'),
  stdio: 'inherit',
  windowsHide: true,
});
process.exitCode = status ?? 1;
