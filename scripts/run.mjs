// What the commands of the project share. Works with nothing installed.
import { execFile, spawn } from 'node:child_process';
import { resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');

/**
 * Where a run puts what it builds, inside each application: `build/check-…` for a check, so that
 * two of them and a running `pnpm start` do not disturb each other. Vite's configuration and the
 * test environment read the same variable. Without it everything goes to `dist`.
 */
export const serverBuild = () => (process.env.BUILD_FOLDER ? `${process.env.BUILD_FOLDER}/server` : 'dist');

const programs = {
  biome: '@biomejs/biome/bin/biome',
  tsc: 'typescript/bin/tsc',
  kyselyCodegen: 'kysely-codegen/dist/cli/bin.js',
  openapiTs: '@hey-api/openapi-ts/bin/run.js',
  vite: 'vite/bin/vite.js',
  vitest: 'vitest/vitest.mjs',
  playwright: '@playwright/test/cli.js',
};

/**
 * Programs of the packages are started by Node itself: no shell, the same on Windows and Linux.
 * @param {keyof programs} name
 * @param {string} [folder] the package that depends on it, when that is not the root
 */
export const programPath = (name, folder = '.') => resolve(root, folder, 'node_modules', programs[name]);

/**
 * Reads `--only <part>` and returns which parts are wanted. A command that a check starts takes the
 * part of that check from NAWAINA_ONLY, so that the web part never downloads Flutter.
 */
export function onlyOne(command, parts) {
  const [flag, name] = process.argv.slice(2);
  if (flag !== undefined && !(flag === '--only' && parts.includes(name))) {
    console.error(`✗ \`${command}\` takes nothing, or --only with one of: ${parts.join(', ')}.`);
    process.exit(1);
  }
  const only = name ?? (process.env.NAWAINA_ONLY || undefined);
  if (only) process.env.NAWAINA_ONLY = only;
  return (part) => only === undefined || only === part;
}

/**
 * Runs a program to its end, without a shell, and returns what it printed. Fails with that output.
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string, env?: Record<string, string | undefined>, encoding?: BufferEncoding,
 *   onLine?: (line: string, isError: boolean) => void, longest?: number }} [options] `onLine` hears every
 *   line at once, and whether it was written as an error; after `longest` milliseconds the program is
 *   stopped, and that is a failure
 */
export async function output(
  command,
  args,
  { cwd = '.', env = {}, encoding = 'utf8', onLine, longest } = {},
) {
  const child = spawn(command, args, {
    cwd: resolve(root, cwd),
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    const isError = stream === child.stderr;
    let begun = '';
    stream.setEncoding(encoding).on('data', (text) => {
      output += text;
      if (!onLine) return;
      const lines = (begun + text).split(/\r?\n/);
      begun = lines.pop() ?? '';
      for (const line of lines) onLine(line, isError);
    });
    stream.once('end', () => begun && onLine?.(begun, isError));
  }
  let timer;
  const code = await new Promise((done, fail) => {
    child.once('error', fail).once('close', done);
    if (!longest) return;
    timer = setTimeout(() => {
      child.kill('SIGKILL');
      // Without waiting for `close`: what the program started may hold on to its output. Whoever listens
      // hears nothing after the failure.
      for (const stream of [child.stdout, child.stderr]) stream.removeAllListeners().destroy();
      const last = output.trimEnd().split('\n').slice(-LAST_LINES).join('\n');
      const name = [command.split(/[\\/]/).at(-1), ...args].join(' ').slice(0, 200);
      fail(new Error(`Stopped after ${longest / 1000} s without an end: ${name}\nIts last lines:\n${last}`));
    }, longest);
  }).finally(() => clearTimeout(timer));
  if (code !== 0) throw new Error(output.trim() || `${args[0] ?? command} ended with ${code}`);
  return output;
}
/** Of a program that was stopped. */
const LAST_LINES = 40;

/** Runs a Node program to its end and returns what it printed. Fails with that output. */
export const node = ([program, ...rest], options = {}) =>
  output(
    process.execPath,
    [program.startsWith('-') ? program : resolve(root, options.cwd ?? '.', program), ...rest],
    options,
  );

export const buildServer = () => {
  const folder = serverBuild();
  const output = ['--outDir', folder, '--tsBuildInfoFile', `${folder}/.tsbuildinfo`];
  return node([programPath('tsc'), '-p', 'tsconfig.build.json', ...output], { cwd: 'apps/server' });
};

/** Runs Docker and returns how it failed, or nothing. A Docker that is stuck counts as failed. */
const dockerFails = (...args) =>
  new Promise((done) => {
    const options = { timeout: 10_000, killSignal: 'SIGKILL', windowsHide: true };
    execFile('docker', args, options, (error, _, stderr) => done(error && { code: error.code, stderr }));
  });

/**
 * The programs of a PostgreSQL with PostGIS, on a computer that cannot run containers: GitHub's Mac with the
 * virtual iPhone. Only tests use it (packages/test-environment).
 */
export const ownPostgres = process.env.NAWAINA_POSTGRES;

/** What is missing before anything can be installed, in words, or nothing. */
export async function dockerMissing() {
  if (ownPostgres) return;
  if ((await dockerFails('--version'))?.code === 'ENOENT') {
    return 'Docker is missing. Install it from https://docs.docker.com/get-started/get-docker/, start it, open a new terminal and try again.';
  }
  if (await dockerFails('compose', 'version')) {
    return 'Docker Compose is missing. Install it from https://docs.docker.com/compose/install/, open a new terminal and try again.';
  }
}

/** Why the database cannot run now, in words, or nothing. */
export async function dockerProblem() {
  if (ownPostgres) return;
  const missing = await dockerMissing();
  if (missing) return missing;
  const failure = await dockerFails('version', '--format', '{{.Server.Version}}');
  if (!failure) return;
  if (/permission denied/i.test(failure.stderr)) {
    return 'This user may not use Docker. Run `sudo usermod -aG docker $USER`, sign in again and try again.';
  }
  return 'Docker is not running. Start Docker Desktop (on Linux: `sudo systemctl start docker`), wait until it is ready and try again.';
}
