// pnpm start
// Runs the database, the server and the admin panel on this computer until Ctrl+C. The data stays.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { node, programPath, root } from './run.mjs';

const running = new Map();
let databaseStarted = false;
let ending = false;

if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'));
const setting = (name) => {
  const value = process.env[name];
  if (!value) end(`${name} is not set. Copy .env.example to .env, then run \`pnpm start\` again.`);
  return value;
};

const databaseUrl = (role, password) =>
  `postgres://${role}:${encodeURIComponent(setting(password))}@127.0.0.1:${setting('POSTGRES_PORT')}/nawaina`;
const env = {
  ...process.env,
  MIGRATION_DATABASE_URL: databaseUrl('nawaina_owner', 'POSTGRES_OWNER_PASSWORD'),
  DATABASE_URL: databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD'),
};
const serverUrl = `http://127.0.0.1:${setting('SERVER_PORT')}`;
const adminUrl = `http://127.0.0.1:${setting('ADMIN_PORT')}`;

const compose = (...args) =>
  spawnSync('docker', ['compose', ...args], { cwd: root, env, stdio: 'inherit', windowsHide: true })
    .status === 0;

/** Ends everything this command started. With a problem, the command has failed. */
function end(problem) {
  if (ending) return;
  ending = true;
  if (problem) console.error(`\n✗ ${problem}`);
  for (const child of running.values()) child.kill();
  if (databaseStarted) compose('stop');
  process.exit(problem ? 1 : 0);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => end());

function run(name, args, cwd) {
  // The server must not get the owner's password: it could then change tables after all.
  const { MIGRATION_DATABASE_URL, POSTGRES_OWNER_PASSWORD, ...own } = env;
  const child = spawn(process.execPath, args, { cwd: resolve(root, cwd), env: own, stdio: 'inherit' });
  running.set(name, child);
  child.once('exit', () => end(`${name} ended. The reason is above.`));
}

async function answers(name, url) {
  for (const deadline = Date.now() + 30_000; Date.now() < deadline; await sleep(200)) {
    const answer = await fetch(url, { signal: AbortSignal.timeout(5_000) }).catch(() => undefined);
    if (answer?.ok) return;
  }
  end(`${name} did not answer on ${url} within 30 seconds.`);
}

// Before anything starts: a second `pnpm start` must not take the database from the first one.
for (const name of ['SERVER_PORT', 'ADMIN_PORT']) {
  const probe = createServer();
  const free = await new Promise((done) => {
    probe.once('error', () => done(false)).listen(Number(setting(name)), '127.0.0.1', () => done(true));
  });
  if (!free) {
    end(`Port ${setting(name)} is taken. Is Nawaina running already? If not, change ${name} in .env.`);
  }
  await new Promise((done) => probe.close(done));
}

databaseStarted = true;
if (!compose('up', '--detach', '--wait')) {
  end('The database did not start. Is Docker running, and is POSTGRES_PORT in .env free?');
}
try {
  await node([programPath('tsc'), '-p', 'tsconfig.build.json'], { cwd: 'apps/server' });
  process.stdout.write(await node(['dist/migrate.js'], { cwd: 'apps/server', env }));
} catch (error) {
  end(error.message);
}
run('The server', ['dist/main.js'], 'apps/server');
// The port decides whether a second one may run, not Vite.
run('The admin panel', [programPath('vite'), '--bypass-lock'], 'apps/admin');
await Promise.all([answers('The server', `${serverUrl}/health`), answers('The admin panel', adminUrl)]);

console.log(`
✓ Nawaina is running on this computer.
  Admin panel: ${adminUrl}
  Server:      ${serverUrl}
  Ctrl+C stops everything. The data stays.
`);
