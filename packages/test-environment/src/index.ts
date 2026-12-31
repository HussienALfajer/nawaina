// A complete Nawaina for one test run: its own PostgreSQL, server and web application, on free
// ports. It never touches what a developer has running.
import { type ChildProcess, execFile, spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { startStraightStreets } from './straight-streets.ts';

const root = resolve(import.meta.dirname, '../../..');
/** Each run of the check has a build of its own (scripts/run.mjs). */
const serverBuild = process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist';
const docker = async (...args: string[]) => (await promisify(execFile)('docker', args)).stdout.trim();

const LABEL = 'nawaina.test';
/** A run that was killed cannot clean up, so its database ends by itself after this many seconds. */
const LONGEST_RUN = 1800;
/** Of each address, for the next question. */
const KEPT_CONNECTIONS = 8;

/** Below the ports that Linux, Windows and macOS give to any program that asks for one. */
const PORTS = { first: 20_000, count: 12_000 };
/** One file for each port that a test has taken. All tests of this computer look here. */
const TAKEN = join(tmpdir(), 'nawaina-test-ports');

/** True for one asker only, however many ask at the same moment. */
function take(port: number): boolean {
  const file = join(TAKEN, String(port));
  const age = Date.now() - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
  // Nobody gives a port back, because a test may use it until its process ends.
  if (age > 2 * LONGEST_RUN * 1000) rmSync(file, { force: true });
  try {
    writeFileSync(file, '', { flag: 'wx' });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

/**
 * A port that no other test gets, also when its program starts much later. Two tests with one port
 * is worse than an error: one of them talks to the server and the database of the other.
 */
export async function freePort(): Promise<number> {
  mkdirSync(TAKEN, { recursive: true });
  for (let attempt = 0; attempt < 1_000; attempt += 1) {
    const port = PORTS.first + randomInt(PORTS.count);
    if (!take(port)) continue;
    const server = createServer();
    const free = await new Promise<boolean>((done) =>
      server.once('error', () => done(false)).listen(port, '127.0.0.1', () => done(true)),
    );
    if (!free) continue;
    await new Promise((done) => server.close(done));
    return port;
  }
  throw new Error(`no free port; ${TAKEN} says which ones the tests of the last hour took`);
}

async function until(what: string, ready: () => Promise<boolean>, ended = () => false): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (true) {
    const answered = await ready().catch(() => false);
    // Asked first: when it has ended, whatever answered was another program.
    if (ended()) throw new Error(`${what} ended instead of starting`);
    if (answered) return;
    if (Date.now() > deadline) throw new Error(`${what} was not ready after 60 seconds`);
    await sleep(100);
  }
}

/** A program that is started without a shell, so that stopping it leaves nothing behind. */
class Program {
  #name: string;
  #args: string[];
  #cwd: string;
  #env: Record<string, string>;
  #child: ChildProcess | undefined;
  output = '';

  constructor(name: string, args: string[], cwd: string, env: Record<string, string>) {
    this.#name = name;
    this.#args = args;
    this.#cwd = resolve(root, cwd);
    this.#env = env;
  }

  /** From the next start on. */
  setEnvironment(env: Record<string, string>): void {
    this.#env = { ...this.#env, ...env };
  }

  start(): ChildProcess {
    const child = spawn(process.execPath, this.#args, {
      cwd: this.#cwd,
      env: { ...process.env, ...this.#env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (data) => {
        this.output += data;
      });
    }
    this.#child = child;
    return child;
  }

  async finish(): Promise<void> {
    const code = await new Promise((done) => this.start().once('close', done));
    if (code !== 0) throw new Error(`${this.#name} ended with ${code}\n${this.output}`);
  }

  async startAndAnswer(url: string): Promise<void> {
    const child = this.start();
    const answers = async () => (await fetch(url, { signal: AbortSignal.timeout(2_000) })).status > 0;
    await until(this.#name, answers, () => child.exitCode !== null).catch((error) => {
      throw new Error(`${error.message}\n${this.output}`);
    });
  }

  async stop(): Promise<void> {
    const child = this.#child;
    this.#child = undefined;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const closed = new Promise((done) => child.once('close', done));
    child.kill('SIGKILL');
    await closed;
  }

  kill(): void {
    this.#child?.kill('SIGKILL');
  }
}

/** The name of its folder in `apps/`. */
export type WebApplication = 'admin' | 'agent' | 'office' | 'customer-web';

export type TestEnvironment = {
  apiUrl: string;
  /** Where the web application answers that was asked for. */
  webUrl: string;
  /** What the server itself uses to connect. */
  serverDatabaseUrl: string;
  /** What a command of package.json needs to work with this database and this panel (S-008). */
  commandEnvironment: Record<string, string>;
  /** Reads the database as the owner of the tables, past the server. */
  query<Row extends pg.QueryResultRow>(sql: string, values?: unknown[]): Promise<Row[]>;
  stopDatabase(): Promise<void>;
  startDatabase(): Promise<void>;
  /** The database keeps its connections and answers nothing, like a machine that is stuck. */
  freezeDatabase(): Promise<void>;
  thawDatabase(): Promise<void>;
  stopServer(): Promise<void>;
  /**
   * `development: false` starts it as people use it, on the same database (S-008). Codes for a phone
   * then go nowhere, unless `codes` says where (S-009).
   */
  startServer(options?: { development: boolean; codes?: 'terminal' | 'off' }): Promise<void>;
  /** Another one on the same database, as in production. `stopServer` stops it too. */
  startSecondServer(): Promise<void>;
  /** With `city` only: the routing server, from the small extract of Azaz (S-010). */
  routing?: Routing;
  /** With `calls` only: the relay of the voices (S-025). */
  relay?: Relay;
  /** What all servers printed. */
  serverOutput(): string;
  close(): Promise<void>;
};

export type Relay = {
  /** As a phone finds it. */
  url: string;
  port: number;
  /** What the server makes the passwords from. No phone ever sees it. */
  secret: string;
  close(): Promise<void>;
};

export type Routing = {
  url: string;
  /** What `pnpm map:update` made: the map package, the routing data and the list of places. */
  mapFolder: string;
  stop(): Promise<void>;
  start(): Promise<void>;
  /** It keeps its connections and answers nothing. */
  freeze(): Promise<void>;
  thaw(): Promise<void>;
  close(): Promise<void>;
};

export type TestDatabase = {
  /** The migrations have run already. */
  isReady?: boolean;
  /** Connects as the owner of the tables. */
  ownerUrl: string;
  /** Connects as the role of the server, which exists once the migrations ran. */
  serverUrl: string;
  query: TestEnvironment['query'];
  stop(): Promise<void>;
  start(): Promise<void>;
  freeze(): Promise<void>;
  thaw(): Promise<void>;
  close(): Promise<void>;
};

/** What earlier runs left behind when they were killed. Only containers with our label. */
async function removeLeftovers(): Promise<void> {
  const filters = ['--filter', `label=${LABEL}`, '--filter', 'until=1h'];
  await docker('container', 'prune', '--force', ...filters).catch((error: Error) => {
    // Docker allows one at a time. Environments start side by side, so another one is doing it.
    if (!error.message.includes('a prune operation is already running')) throw error;
  });
}

/** Whether Docker keeps containers away from the network of this computer. */
async function isApart(): Promise<boolean> {
  if (process.platform !== 'linux') return true;
  const about = await docker('info', '--format', '{{.OperatingSystem}} {{.SecurityOptions}}');
  return /Docker Desktop|rootless/.test(about);
}

/**
 * How a test reaches its database. On Linux every container with a network of its own adds an
 * interface to the computer, and Chromium then drops what it is loading (ERR_NETWORK_CHANGED), in
 * every test beside it. There the database uses the network of the computer, which stays as it is.
 * Docker Desktop and a Docker without root keep containers away from that network, and their
 * interfaces away from the browser.
 */
async function network(port: number): Promise<{ options: string[]; settings: string[] }> {
  if (await isApart()) {
    return { options: ['--publish', `127.0.0.1:${port}:5432`], settings: [] };
  }
  return {
    // PGPORT also tells the programs that prepare the database. Without the second setting
    // PostgreSQL would believe every program of this computer, whatever password it sends.
    options: [
      ...['--network', 'host', '--env', `PGPORT=${port}`],
      ...['--env', 'POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256'],
    ],
    settings: ['-c', 'listen_addresses=127.0.0.1'],
  };
}

/**
 * A computer that cannot run containers, such as GitHub's Mac with the virtual iPhone, names here the
 * folder with the programs of a PostgreSQL that has PostGIS.
 */
const OWN_POSTGRES = process.env.NAWAINA_POSTGRES;

/** The same, from the programs of this computer. It can only be used and thrown away. */
async function startOwnDatabase(programs: string): Promise<TestDatabase> {
  const port = await freePort();
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-test-database-'));
  const data = join(folder, 'data');
  const password = join(folder, 'password');
  writeFileSync(password, 'test', { mode: 0o600 });
  const ownerUrl = `postgres://nawaina_owner:test@127.0.0.1:${port}/nawaina`;
  await promisify(execFile)(join(programs, 'initdb'), [
    ...['--pgdata', data, '--username', 'nawaina_owner', '--pwfile', password],
    ...['--auth', 'scram-sha-256', '--encoding', 'UTF8', '--locale', 'C', '--no-sync'],
  ]);
  const settings = [
    'fsync=off',
    'listen_addresses=127.0.0.1',
    `unix_socket_directories=${folder}`,
    'timezone=UTC',
  ];
  const child = spawn(
    join(programs, 'postgres'),
    ['-D', data, '-p', String(port), ...settings.flatMap((setting) => ['-c', setting])],
    // macOS lets PostgreSQL start threads of its own when the language of the computer is not set.
    { stdio: 'ignore', env: { ...process.env, LC_ALL: 'C' } },
  );
  const killNow = () => child.kill('SIGQUIT');
  process.once('exit', killNow);
  // GitHub's Mac has been seen to need more than 2 seconds for a connection while an app was starting on
  // its virtual iPhone. Nothing stops or freezes this database, so there is nothing to notice sooner.
  const query = askAt(ownerUrl, 30_000);
  const create = askAt(ownerUrl.replace(/nawaina$/, 'postgres'));
  const close = async () => {
    const closed = new Promise((done) => child.once('close', done));
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGQUIT');
      await closed;
    }
    process.removeListener('exit', killNow);
    rmSync(folder, { recursive: true, force: true });
  };
  try {
    const answers = async () => (await create('select 1')).length === 1;
    await until('PostgreSQL', answers, () => child.exitCode !== null);
    await create('create database nawaina');
  } catch (error) {
    await close();
    throw error;
  }
  const impossible = async () => {
    throw new Error('A test that disturbs its database needs Docker.');
  };
  return {
    ownerUrl,
    serverUrl: ownerUrl.replace('nawaina_owner', 'nawaina_server'),
    query,
    stop: impossible,
    start: impossible,
    freeze: impossible,
    thaw: impossible,
    close,
  };
}

/** What `pg` has and its types leave out. */
type Client = pg.Client & { ref(): void; unref(): void };
/**
 * Every question has a connection to itself, as if it were new. A few are used again, because Windows gives
 * a port back only after minutes, and a thousand sequences of rides used them all up.
 */
const askAt = (connectionString: string, connectionTimeoutMillis = 2_000): TestDatabase['query'] => {
  const idle: Client[] = [];
  const connect = async () => {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis }) as Client;
    client.on('error', () => {});
    await client.connect();
    return client;
  };
  /** Nothing that the last question set is left. A test may have stopped the database in between. */
  const take = async () => {
    for (let client = idle.pop(); client; client = idle.pop()) {
      const used = client;
      used.ref();
      const isFresh = await Promise.race([
        used.query('discard all').then(
          () => true,
          () => false,
        ),
        sleep(connectionTimeoutMillis, false, { ref: false }),
      ]);
      if (isFresh) return used;
      void used.end().catch(() => {});
    }
    return connect();
  };
  return async (sql, values) => {
    const client = await take();
    try {
      const { rows } = await client.query(sql, values);
      if (idle.length < KEPT_CONNECTIONS) {
        // They keep no test from ending.
        client.unref();
        idle.push(client);
      } else {
        await client.end();
      }
      return rows;
    } catch (error) {
      await client.end().catch(() => {});
      throw error;
    }
  };
};

/** What all test files of one run use together: `shareServers` writes it, and their processes read it. */
type Shared = { ownerUrl: string; routing: { url: string; mapFolder: string } };
const shared = (): Shared | undefined => {
  const { NAWAINA_SHARED, NAWAINA_ALONE } = process.env;
  return NAWAINA_SHARED && !NAWAINA_ALONE ? JSON.parse(NAWAINA_SHARED) : undefined;
};
const disturbsOthers = async () => {
  throw new Error(
    'This would disturb the tests beside this one. apps/server/test/alone.ts says who gets a server alone.',
  );
};
const undisturbed = {
  stop: disturbsOthers,
  start: disturbsOthers,
  freeze: disturbsOthers,
  thaw: disturbsOthers,
};

/**
 * One PostgreSQL and one routing server for a whole run of tests. Starting them for each of forty files, all at the
 * same moment, took longer than the tests themselves and ran out of time on a busy computer (D-060).
 * @returns how to end them
 */
export async function shareServers(): Promise<() => Promise<void>> {
  if (OWN_POSTGRES) return async () => {};
  const started = await Promise.allSettled([
    startTestDatabase(['-c', 'max_connections=1000']),
    startRouting(),
  ]);
  const close = async () => {
    await Promise.all(started.map((one) => (one.status === 'fulfilled' ? one.value.close() : undefined)));
  };
  try {
    const [database, routing] = started;
    if (database.status === 'rejected') throw database.reason;
    if (routing.status === 'rejected') throw routing.reason;
    const { ownerUrl, serverUrl } = database.value;
    await migrationsOf(ownerUrl, serverUrl).finish();
    // PostgreSQL copies a database only while nobody is connected to it.
    const ask = askAt(ownerUrl.replace(/nawaina$/, 'postgres'));
    await ask('alter database nawaina allow_connections false');
    await ask(`select pg_terminate_backend(pid) from pg_stat_activity where datname = 'nawaina'`);
    const { url, mapFolder } = routing.value;
    process.env.NAWAINA_SHARED = JSON.stringify({ ownerUrl, routing: { url, mapFolder } } satisfies Shared);
  } catch (error) {
    await close();
    throw error;
  }
  return close;
}

/** A database of its own in the PostgreSQL that the run shares, as the migrations leave it. */
async function copyDatabase(sharedUrl: string): Promise<TestDatabase> {
  const name = `nawaina_${randomUUID().replaceAll('-', '')}`;
  const ask = askAt(sharedUrl.replace(/nawaina$/, 'postgres'), 30_000);
  await ask(`create database ${name} template nawaina`);
  const ownerUrl = sharedUrl.replace(/nawaina$/, name);
  return {
    isReady: true,
    ownerUrl,
    serverUrl: ownerUrl.replace('nawaina_owner', 'nawaina_server'),
    query: askAt(ownerUrl),
    ...undisturbed,
    close: async () => void (await ask(`drop database ${name} with (force)`)),
  };
}

const migrationsOf = (ownerUrl: string, serverUrl: string) =>
  new Program('the migrations', [`${serverBuild}/migrate.js`], 'apps/server', {
    MIGRATION_DATABASE_URL: ownerUrl,
    DATABASE_URL: serverUrl,
  });

/** An empty PostgreSQL that is thrown away afterwards. */
export async function startTestDatabase(more: string[] = []): Promise<TestDatabase> {
  if (OWN_POSTGRES) return startOwnDatabase(OWN_POSTGRES);
  const image = /^\s*image: (postgis\/\S+)$/m.exec(readFileSync(resolve(root, 'compose.yaml'), 'utf8'))?.[1];
  if (!image) throw new Error('compose.yaml names no PostGIS image');
  // The port is chosen here, because Docker would choose another one after a restart.
  const port = await freePort();
  const container = `nawaina-test-${randomUUID()}`;
  const ownerUrl = `postgres://nawaina_owner:test@127.0.0.1:${port}/nawaina`;

  const query = askAt(ownerUrl);
  const answers = () => until('PostgreSQL', async () => (await query('select 1')).length === 1);
  const removeNow = () => {
    spawnSync('docker', ['rm', '--force', '--volumes', container], { windowsHide: true });
  };
  const close = async () => {
    await docker('rm', '--force', '--volumes', container);
    process.removeListener('exit', removeNow);
  };

  const { options, settings } = await network(port);
  await removeLeftovers();
  process.once('exit', removeNow);
  try {
    await docker(
      ...['run', '--detach', '--name', container, '--label', LABEL],
      ...options,
      ...['--env', 'POSTGRES_DB=nawaina', '--env', 'POSTGRES_USER=nawaina_owner'],
      ...['--env', 'POSTGRES_PASSWORD=test', '--entrypoint', 'timeout', image],
      // A test database may lose its data in a power cut, and is faster for it.
      ...[String(LONGEST_RUN), 'docker-entrypoint.sh', 'postgres', '-c', 'fsync=off', ...settings, ...more],
    );
    await answers();
  } catch (error) {
    await close();
    throw error;
  }

  return {
    ownerUrl,
    serverUrl: ownerUrl.replace('nawaina_owner', 'nawaina_server'),
    query,
    stop: async () => void (await docker('stop', container)),
    start: async () => {
      await docker('start', container);
      await answers();
    },
    freeze: async () => void (await docker('pause', container)),
    thaw: async () => void (await docker('unpause', container)),
    close,
  };
}

/** For whoever has no containers. It can only be asked, and there is no map. */
async function startOwnRouting(): Promise<Routing> {
  const impossible = async () => {
    throw new Error('A test that disturbs the routing server needs Docker.');
  };
  const mapFolder = join(tmpdir(), 'nawaina-test-without-a-map');
  const disturb = { stop: impossible, start: impossible, freeze: impossible, thaw: impossible };
  return { ...(await startStraightStreets()), mapFolder, ...disturb };
}

/** The ways of Azaz, thrown away afterwards. The data is made once and shared by all tests. */
async function startRouting(): Promise<Routing> {
  const image = /^\s*image: (ghcr\.io\/project-osrm\/\S+)$/m.exec(
    readFileSync(resolve(root, 'compose.yaml'), 'utf8'),
  )?.[1];
  if (!image) throw new Error('compose.yaml names no routing server');
  const { stdout } = await promisify(execFile)(process.execPath, [resolve(root, 'scripts/map.mjs')]);
  const { folder } = JSON.parse(stdout) as { folder: string };
  const port = await freePort();
  const container = `nawaina-test-${randomUUID()}`;
  const url = `http://127.0.0.1:${port}`;
  const answers = () => until('OSRM', async () => (await fetch(url)).status > 0);
  const removeNow = () => {
    spawnSync('docker', ['rm', '--force', container], { windowsHide: true });
  };
  const close = async () => {
    await docker('rm', '--force', container);
    process.removeListener('exit', removeNow);
  };
  const apart = await isApart();
  process.once('exit', removeNow);
  try {
    await docker(
      ...['run', '--detach', '--name', container, '--label', LABEL],
      ...['--volume', `${join(folder, 'routes')}:/data:ro`],
      ...(apart ? ['--publish', `127.0.0.1:${port}:${port}`] : ['--network', 'host']),
      ...['--entrypoint', 'timeout', image, String(LONGEST_RUN), 'osrm-routed', '--algorithm', 'mld'],
      ...['--ip', apart ? '0.0.0.0' : '127.0.0.1', '--port', String(port), '/data/extract.osrm'],
    );
    await answers();
  } catch (error) {
    await close();
    throw error;
  }
  return {
    url,
    mapFolder: folder,
    stop: async () => void (await docker('stop', '--time', '0', container)),
    start: async () => {
      await docker('start', container);
      await answers();
    },
    freeze: async () => void (await docker('pause', container)),
    thaw: async () => void (await docker('unpause', container)),
    close,
  };
}

/** The relay of the voices, thrown away afterwards, with what `pnpm start` tells it (compose.yaml). */
async function startRelay(): Promise<Relay> {
  const compose = readFileSync(resolve(root, 'compose.yaml'), 'utf8');
  const image = /^\s*image: (coturn\/\S+)$/m.exec(compose)?.[1];
  const command = /^\s*- (exec turnserver .+)$/m.exec(compose)?.[1];
  if (!image || !command) throw new Error('compose.yaml names no relay');
  const port = await freePort();
  const secret = randomBytes(24).toString('hex');
  const container = `nawaina-test-${randomUUID()}`;
  const removeNow = () => {
    spawnSync('docker', ['rm', '--force', container], { windowsHide: true });
  };
  const close = async () => {
    await docker('rm', '--force', container);
    process.removeListener('exit', removeNow);
  };
  process.once('exit', removeNow);
  try {
    await docker(
      ...['run', '--detach', '--name', container, '--label', LABEL, '--env', `RELAY_SECRET=${secret}`],
      ...['--publish', `127.0.0.1:${port}:3478/udp`, '--publish', `127.0.0.1:${port}:3478/tcp`],
      ...['--user', '0', '--entrypoint', 'timeout', image, String(LONGEST_RUN)],
      ...['sh', '-c', command.replaceAll('$$', '$')],
    );
    // Docker answers on the port before the program behind it does, so it is asked from inside.
    const asks = ['exec', container, 'sh', '-c', 'nc -z -w 1 $(hostname -i) 3478'];
    await until('the relay', () => docker(...asks).then(() => true));
  } catch (error) {
    await close();
    throw error;
  }
  return { url: `turn:127.0.0.1:${port}`, port, secret, close };
}

const routingFor = (city: true | 'straight streets') =>
  OWN_POSTGRES || city === 'straight streets' ? startOwnRouting() : (sharedRouting() ?? startRouting());

function sharedRouting(): Routing | undefined {
  const routing = shared()?.routing;
  return routing && { ...routing, ...undisturbed, close: async () => {} };
}

/** Needs the built server and, when one is asked for, the built web application. */
export async function startTestEnvironment({
  admin = false,
  web = admin ? 'admin' : undefined,
  development = false,
  city = false,
  calls = false,
}: {
  admin?: boolean;
  web?: WebApplication;
  /** As `pnpm start` runs the server: it knows the invented owner (S-008). */
  development?: boolean;
  /**
   * With the map and the routing server of Azaz (S-010). Without it, nobody answers there. Where no container can
   * run, straight lines take their place, and a test may ask for them.
   */
  city?: boolean | 'straight streets';
  /** With a relay, through which two phones can talk (S-025). Without one nobody is offered a call. */
  calls?: boolean;
} = {}): Promise<TestEnvironment> {
  const sharedUrl = shared()?.ownerUrl;
  const [database, routing, relay] = await Promise.all([
    sharedUrl ? copyDatabase(sharedUrl) : startTestDatabase(),
    city ? routingFor(city) : undefined,
    calls ? startRelay() : undefined,
  ]);
  const [serverPort, secondPort, webPort] = await Promise.all([freePort(), freePort(), freePort()]);
  const apiUrl = `http://127.0.0.1:${serverPort}`;
  const webUrl = `http://127.0.0.1:${webPort}`;

  const inDevelopment = (yes: boolean, codes = yes ? 'terminal' : 'off') => ({
    NAWAINA_DEVELOPMENT: yes ? 'true' : '',
    SIGN_IN_CODES: codes,
  });
  const commandEnvironment = {
    DATABASE_URL: database.serverUrl,
    SECRETS_KEY: randomBytes(32).toString('base64url'),
    ADMIN_URL: webUrl,
    CUSTOMER_WEB_URL: webUrl,
    MAP_FOLDER: routing?.mapFolder ?? join(tmpdir(), 'nawaina-test-without-a-map'),
    // Port 9 answers nobody.
    ROUTING_URL: routing?.url ?? 'http://127.0.0.1:9',
    ...{ RELAY_URL: relay?.url ?? '', RELAY_SECRET: relay?.secret ?? '' },
    ...inDevelopment(development),
  };
  const serverOn = (port: number) =>
    new Program('the server', [`${serverBuild}/main.js`], 'apps/server', {
      ...commandEnvironment,
      SERVER_PORT: String(port),
    });
  const server = serverOn(serverPort);
  const secondServer = serverOn(secondPort);
  // Vite allows one process per project unless told otherwise, and each test worker needs its own.
  const preview = ['node_modules/vite/bin/vite.js', 'preview', '--bypass-lock'];
  const page = web
    ? new Program(`the preview of ${web}`, preview, `apps/${web}`, {
        [`${web.toUpperCase().replace('-', '_')}_PORT`]: String(webPort),
        SERVER_PORT: String(serverPort),
      })
    : undefined;
  const startServer: TestEnvironment['startServer'] = (options) => {
    if (options) server.setEnvironment(inDevelopment(options.development, options.codes));
    return server.startAndAnswer(apiUrl);
  };
  const stopServer = async () => void (await Promise.all([server.stop(), secondServer.stop()]));

  const killNow = () => {
    server.kill();
    secondServer.kill();
    page?.kill();
  };
  process.once('exit', killNow);
  const close = async () => {
    await Promise.all([stopServer(), page?.stop()]);
    await Promise.all([database.close(), routing?.close(), relay?.close()]);
    process.removeListener('exit', killNow);
  };

  try {
    if (!database.isReady) await migrationsOf(database.ownerUrl, database.serverUrl).finish();
    await Promise.all([startServer(), page?.startAndAnswer(webUrl)]);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    apiUrl,
    webUrl,
    serverDatabaseUrl: database.serverUrl,
    commandEnvironment,
    ...(routing && { routing }),
    ...(relay && { relay }),
    query: database.query,
    stopDatabase: database.stop,
    startDatabase: database.start,
    freezeDatabase: database.freeze,
    thawDatabase: database.thaw,
    stopServer,
    startServer,
    startSecondServer: () => secondServer.startAndAnswer(`http://127.0.0.1:${secondPort}`),
    serverOutput: () => server.output + secondServer.output,
    close,
  };
}
