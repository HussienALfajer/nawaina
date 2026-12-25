// A complete Nawaina for one test run: its own PostgreSQL, server and web application, on free
// ports. It never touches what a developer has running.
import { type ChildProcess, execFile, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';

const root = resolve(import.meta.dirname, '../../..');
/** Each run of the check has a build of its own (scripts/run.mjs). */
const serverBuild = process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist';
const docker = async (...args: string[]) => (await promisify(execFile)('docker', args)).stdout.trim();

const LABEL = 'nawaina.test';
/** A run that was killed cannot clean up, so its database ends by itself after this many seconds. */
const LONGEST_RUN = 1800;

export async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  const address = server.address();
  await new Promise((done) => server.close(done));
  if (address === null || typeof address === 'string') throw new Error('no free port');
  return address.port;
}

async function until(what: string, ready: () => Promise<boolean>, ended = () => false): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (!(await ready().catch(() => false))) {
    if (ended()) throw new Error(`${what} ended instead of starting`);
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

export type ConnectionCheckRow = { id: string; number: number; app: string; received_at: Date };

/** The name of its folder in `apps/`. */
export type WebApplication = 'admin' | 'office' | 'customer-web';

export type TestEnvironment = {
  apiUrl: string;
  /** Where the web application answers that was asked for. */
  webUrl: string;
  /** The same under the name that the acceptance tests of S-001 use. */
  adminUrl: string;
  /** What the server itself uses to connect. */
  serverDatabaseUrl: string;
  /** Reads the database as the owner of the tables, past the server. */
  query<Row extends pg.QueryResultRow>(sql: string, values?: unknown[]): Promise<Row[]>;
  connectionChecks(): Promise<ConnectionCheckRow[]>;
  stopDatabase(): Promise<void>;
  startDatabase(): Promise<void>;
  /** The database keeps its connections and answers nothing, like a machine that is stuck. */
  freezeDatabase(): Promise<void>;
  thawDatabase(): Promise<void>;
  stopServer(): Promise<void>;
  startServer(): Promise<void>;
  /** Another one on the same database, as in production. `stopServer` stops it too. */
  startSecondServer(): Promise<void>;
  /** What all servers printed. */
  serverOutput(): string;
  close(): Promise<void>;
};

export type TestDatabase = {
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

/**
 * How a test reaches its database. On Linux every container with a network of its own adds an
 * interface to the computer, and Chromium then drops what it is loading (ERR_NETWORK_CHANGED), in
 * every test beside it. There the database uses the network of the computer, which stays as it is.
 * Docker Desktop and a Docker without root keep containers away from that network, and their
 * interfaces away from the browser.
 */
async function network(port: number): Promise<{ options: string[]; settings: string[] }> {
  const about =
    process.platform === 'linux'
      ? await docker('info', '--format', '{{.OperatingSystem}} {{.SecurityOptions}}')
      : 'Docker Desktop';
  if (/Docker Desktop|rootless/.test(about)) {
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

/** An empty PostgreSQL that is thrown away afterwards. */
export async function startTestDatabase(): Promise<TestDatabase> {
  const image = /^\s*image: (postgis\/\S+)$/m.exec(readFileSync(resolve(root, 'compose.yaml'), 'utf8'))?.[1];
  if (!image) throw new Error('compose.yaml names no PostGIS image');
  // The port is chosen here, because Docker would choose another one after a restart.
  const port = await freePort();
  const container = `nawaina-test-${randomUUID()}`;
  const ownerUrl = `postgres://nawaina_owner:test@127.0.0.1:${port}/nawaina`;

  const query: TestDatabase['query'] = async (sql, values) => {
    const client = new pg.Client({ connectionString: ownerUrl, connectionTimeoutMillis: 2_000 });
    client.on('error', () => {});
    await client.connect();
    try {
      return (await client.query(sql, values)).rows;
    } finally {
      await client.end();
    }
  };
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
      ...[String(LONGEST_RUN), 'docker-entrypoint.sh', 'postgres', '-c', 'fsync=off', ...settings],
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

/** Needs the built server and, when one is asked for, the built web application. */
export async function startTestEnvironment({
  admin = false,
  web = admin ? 'admin' : undefined,
}: {
  admin?: boolean;
  web?: WebApplication;
} = {}): Promise<TestEnvironment> {
  const database = await startTestDatabase();
  const [serverPort, secondPort, webPort] = await Promise.all([freePort(), freePort(), freePort()]);
  const apiUrl = `http://127.0.0.1:${serverPort}`;
  const webUrl = `http://127.0.0.1:${webPort}`;

  const serverOn = (port: number) =>
    new Program('the server', [`${serverBuild}/main.js`], 'apps/server', {
      SERVER_PORT: String(port),
      DATABASE_URL: database.serverUrl,
    });
  const server = serverOn(serverPort);
  const secondServer = serverOn(secondPort);
  const migrations = new Program('the migrations', [`${serverBuild}/migrate.js`], 'apps/server', {
    MIGRATION_DATABASE_URL: database.ownerUrl,
    DATABASE_URL: database.serverUrl,
  });
  // Vite allows one process per project unless told otherwise, and each test worker needs its own.
  const preview = ['node_modules/vite/bin/vite.js', 'preview', '--bypass-lock'];
  const page = web
    ? new Program(`the preview of ${web}`, preview, `apps/${web}`, {
        [`${web.toUpperCase().replace('-', '_')}_PORT`]: String(webPort),
        SERVER_PORT: String(serverPort),
      })
    : undefined;
  const startServer = () => server.startAndAnswer(apiUrl);
  const stopServer = async () => void (await Promise.all([server.stop(), secondServer.stop()]));

  const killNow = () => {
    server.kill();
    secondServer.kill();
    page?.kill();
  };
  process.once('exit', killNow);
  const close = async () => {
    await Promise.all([stopServer(), page?.stop()]);
    await database.close();
    process.removeListener('exit', killNow);
  };

  try {
    await migrations.finish();
    await Promise.all([startServer(), page?.startAndAnswer(webUrl)]);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    apiUrl,
    webUrl,
    adminUrl: webUrl,
    serverDatabaseUrl: database.serverUrl,
    query: database.query,
    connectionChecks: () =>
      database.query('select id, number, app, received_at from connection_checks order by number'),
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
