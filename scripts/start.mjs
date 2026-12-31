// pnpm start
// Runs the database, the routing server, the relay of the calls, the server and the web applications on
// this computer until Ctrl+C. The data stays.
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { connect, createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { databaseUrl, setting } from './environment.mjs';
import { currentMap } from './map.mjs';
import { buildServer, dockerProblem, node, programPath, root, serverBuild } from './run.mjs';

const WEB_APPLICATIONS = [
  { name: 'Admin panel', folder: 'apps/admin', port: 'ADMIN_PORT' },
  { name: 'Office system', folder: 'apps/office', port: 'OFFICE_PORT' },
  { name: 'Customer web', folder: 'apps/customer-web', port: 'CUSTOMER_WEB_PORT' },
  { name: 'Page of the agents', folder: 'apps/agent', port: 'AGENT_PORT' },
];

const AGAIN = 'Run `pnpm start` again. If it repeats, copy the lines above to Claude Code.';

const running = new Set();
let databaseStarted = false;
let interrupted = false;
let ending;

/** Ends everything this command started, then the command itself. With a problem, it has failed. */
function end(problem) {
  ending ??= stopAll(problem);
  return ending;
}
async function stopAll(problem) {
  // Ctrl+C reaches our programs as well. One that ended because of it is not a problem.
  if (problem) await sleep(300);
  if (problem && !interrupted) console.error(`\n✗ ${problem}`);
  await Promise.all(
    [...running].map(async (child) => {
      const closed = new Promise((done) => child.once('close', done));
      child.kill();
      await Promise.race([closed, sleep(5_000).then(() => child.kill('SIGKILL'))]);
    }),
  );
  // Apart from this terminal, so that a second Ctrl+C does not leave the database running.
  if (databaseStarted) await compose(['stop'], { detached: true, windowsHide: true });
  process.exit(problem && !interrupted ? 1 : 0);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    interrupted = true;
    end();
  });
}

function start(command, args, options) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  running.add(child);
  child.once('close', () => running.delete(child));
  return child;
}

const compose = (args, options) => {
  const child = start('docker', ['compose', ...args], { cwd: root, env, ...options });
  return new Promise((done) => child.once('error', done).once('close', done)).then((code) => code === 0);
};

const address = (name) => `http://127.0.0.1:${setting(name)}`;
const env = {
  ...process.env,
  MIGRATION_DATABASE_URL: databaseUrl('nawaina_owner', 'POSTGRES_OWNER_PASSWORD'),
  DATABASE_URL: databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD'),
  // Only here: an invented owner may enter, and the key of .env.example is enough.
  NAWAINA_DEVELOPMENT: 'true',
  SECRETS_KEY: setting('SECRETS_KEY'),
  ADMIN_URL: address('ADMIN_PORT'),
  CUSTOMER_WEB_URL: address('CUSTOMER_WEB_PORT'),
};

function run(name, args, cwd) {
  // The server must not get the owner's password: it could then change tables after all.
  const { MIGRATION_DATABASE_URL, POSTGRES_OWNER_PASSWORD, ...own } = env;
  const child = start(process.execPath, args, { cwd: resolve(root, cwd), env: own });
  child.once('exit', () => end(`${name} ended. ${AGAIN}`));
}

/**
 * Waits long: after an installation Windows looks through thousands of new files before the server
 * runs. A program that ends is reported at once, by `run`.
 */
async function answers(name, url) {
  for (const deadline = Date.now() + 180_000; Date.now() < deadline; await sleep(200)) {
    const answer = await fetch(url, { signal: AbortSignal.timeout(5_000) }).catch(() => undefined);
    if (answer?.ok) return;
  }
  await end(`${name} did not answer on ${url} within 3 minutes. ${AGAIN}`);
}

/** Asks both ways: Windows lets two programs share a port when one of them listens on every network. */
async function isTaken(port) {
  const somebodyAnswers = await new Promise((done) => {
    const socket = connect({ port, host: '127.0.0.1', timeout: 1_000 });
    const answer = (taken) => () => done(socket.destroy() && taken);
    socket.once('connect', answer(true)).once('error', answer(false)).once('timeout', answer(false));
  });
  if (somebodyAnswers) return true;
  const probe = createServer();
  const free = await new Promise((done) => {
    probe.once('error', () => done(false)).listen(port, '127.0.0.1', () => done(true));
  });
  if (free) await new Promise((done) => probe.close(done));
  return !free;
}

const freePort = () =>
  new Promise((done, failed) => {
    const probe = createServer();
    probe.once('error', failed).listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

async function mustBeFree(name) {
  const port = Number(setting(name));
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    await end(`${name} in .env is "${setting(name)}". A port is a number from 1 to 65535.`);
  }
  if (await isTaken(port)) {
    await end(`Port ${port} is taken. Is Nawaina running already? If not, change ${name} in .env.`);
  }
}

// Before anything starts: a second `pnpm start` must not take the database from the first one.
const ports = ['SERVER_PORT', ...WEB_APPLICATIONS.map(({ port }) => port)];
for (const name of ports) await mustBeFree(name);
const all = [...ports, 'POSTGRES_PORT'];
for (const name of all) {
  const other = all.find(
    (candidate) => candidate !== name && Number(setting(candidate)) === Number(setting(name)),
  );
  if (other) {
    await end(
      `${name} and ${other} both use port ${setting(name)}. Give one of them another number in .env.`,
    );
  }
}

const problem = await dockerProblem();
if (problem) await end(problem);
// Our own database may still run, for example after the computer was restarted without Ctrl+C.
const portOf = (service, port) =>
  new Promise((done) => {
    const question = ['compose', 'port', service, port];
    execFile('docker', question, { cwd: root, env, windowsHide: true }, (_, answer) => done(answer.trim()));
  });
if ((await portOf('database', '5432')) !== `127.0.0.1:${setting('POSTGRES_PORT')}`)
  await mustBeFree('POSTGRES_PORT');

// What the last `pnpm map:update` made, or else the small extract of the repository. Compose and the
// server read the same folder, so that the map, the ways and the places are of one date.
try {
  env.MAP_FOLDER = (await currentMap()).folder;
} catch (error) {
  await end(`The map could not be made: ${error.message}\n${AGAIN}`);
}
// UDP and TCP on the same port, so Docker cannot choose it. `RELAY_PORT` and `RELAY_URL` are for an emulator,
// which finds this computer under another address, or together with `RELAY_SECRET` for a relay that runs elsewhere.
env.RELAY_PORT ||= String(await freePort());
env.RELAY_URL ||= `turn:127.0.0.1:${env.RELAY_PORT}`;
env.RELAY_SECRET ||= randomBytes(24).toString('hex');
databaseStarted = true;
if (!(await compose(['up', '--detach', '--wait']))) {
  await end(`The database, the routing server or the relay of the calls did not start. ${AGAIN}`);
}
// Docker chooses its port, because nobody opens it by hand.
env.ROUTING_URL = `http://${await portOf('routing', '5000')}`;
try {
  await buildServer();
  for (const step of ['migrate', 'places-import']) {
    process.stdout.write(await node([`${serverBuild()}/${step}.js`], { cwd: 'apps/server', env }));
  }
} catch (error) {
  console.error(error.message);
  await end(`The server could not be prepared. ${AGAIN}`);
}
if (!ending) {
  run('The server', [`${serverBuild()}/main.js`], 'apps/server');
  for (const { name, folder } of WEB_APPLICATIONS) {
    // The port decides whether a second one may run, not Vite.
    run(name, [programPath('vite', folder), '--bypass-lock'], folder);
  }
}
const patience = setTimeout(() => {
  if (!ending) console.log('Still starting. The first start after an installation can take a minute or two.');
}, 15_000);
await Promise.all([
  answers('The server', `${address('SERVER_PORT')}/health`),
  ...WEB_APPLICATIONS.map(({ name, port }) => answers(name, address(port))),
]);
clearTimeout(patience);
// Last, so that its code is still good when somebody reads it.
const entrance = await node([`${serverBuild()}/staff-invented.js`], { cwd: 'apps/server', env }).catch(
  ({ message }) => end(`The invented owner could not be prepared.\n${message}`),
);

console.log(`
✓ Nawaina is running on this computer.
${WEB_APPLICATIONS.map(({ name, port }) => `  ${`${name}:`.padEnd(14)} ${address(port)}`).join('\n')}
  Server:        ${address('SERVER_PORT')}
  Pieces:        ${address('ADMIN_PORT')}/pieces (every piece of the screens; only here, never in a build)

${entrance.trimEnd()}

  Ctrl+C stops everything. The data stays.
`);
