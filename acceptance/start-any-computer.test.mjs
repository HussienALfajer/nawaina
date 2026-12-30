// S-002, AC-7 to AC-9: what `pnpm start` and `pnpm check` do on a computer where something is
// missing, and what Ctrl+C leaves behind. Runs the real commands with ports and a database volume
// of their own, so that a developer's running project is left alone.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { connect, createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { after, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { freePort } from '../packages/test-environment/src/index.ts';

const root = resolve(import.meta.dirname, '..');
const WEB = ['ADMIN_PORT', 'OFFICE_PORT', 'CUSTOMER_WEB_PORT', 'AGENT_PORT'];
const PORTS = ['POSTGRES_PORT', 'SERVER_PORT', ...WEB];
const projects = [];

async function settings() {
  const project = `nawaina-test-${randomUUID()}`;
  projects.push(project);
  const ports = await Promise.all(PORTS.map(async (name) => [name, String(await freePort())]));
  return {
    ...process.env,
    ...Object.fromEntries(ports),
    COMPOSE_PROJECT_NAME: project,
    POSTGRES_OWNER_PASSWORD: 'test',
    POSTGRES_SERVER_PASSWORD: 'test',
  };
}

function run(script, env, program = process.execPath, args = [script], options = {}) {
  const child = spawn(program, args, { cwd: root, env, windowsHide: true, ...options });
  const command = { child, output: '', closed: new Promise((done) => child.once('close', done)) };
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => {
      command.output += text;
    });
  }
  return command;
}

const answers = (host, port) =>
  new Promise((done) => {
    const socket = connect({ host, port: Number(port), timeout: 2_000 });
    const end = (result) => () => done(socket.destroy() && result);
    socket.once('connect', end(true)).once('error', end(false)).once('timeout', end(false));
  });

const containers = (project) =>
  spawnSync('docker', ['ps', '--quiet', '--filter', `label=com.docker.compose.project=${project}`], {
    encoding: 'utf8',
  }).stdout.trim();

// The keyboard sends Ctrl+C to every program of a terminal. On Linux these are a group of processes,
// on Windows those that share a console, and there it is an event of the console and not a signal.
const windows = process.platform === 'win32';
const CONSOLE = `Add-Type -Namespace Win32 -Name Console -MemberDefinition @'
  [DllImport("kernel32.dll")] public static extern bool FreeConsole();
  [DllImport("kernel32.dll")] public static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);
  [DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint type, uint group);
'@
`;
const powershell = (code) => ['-NoProfile', '-NonInteractive', '-Command', CONSOLE + code];

/** `pnpm start` in a terminal of its own. */
function runInTerminal(env) {
  if (!windows)
    return run('scripts/start.mjs', env, process.execPath, ['scripts/start.mjs'], { detached: true });
  // Whether Ctrl+C is ignored is inherited, and some programs that start this test switch it off.
  const code = `[void][Win32.Console]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $false)
    & '${process.execPath}' scripts/start.mjs`;
  return run('scripts/start.mjs', env, 'powershell', powershell(code));
}

function pressCtrlC({ pid }) {
  if (!windows) return process.kill(-pid, 'SIGINT');
  const code = `[void][Win32.Console]::FreeConsole()
    if (-not [Win32.Console]::AttachConsole(${pid})) { exit 1 }
    [void][Win32.Console]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
    if (-not [Win32.Console]::GenerateConsoleCtrlEvent(0, 0)) { exit 2 }
    Start-Sleep -Milliseconds 200`;
  const { status } = spawnSync('powershell', powershell(code), { windowsHide: true });
  assert.equal(status, 0, 'Ctrl+C could not be sent');
}

/** When something went wrong: nothing may stay behind. */
function closeTerminal({ pid }) {
  if (windows) spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });
  else process.kill(-pid, 'SIGKILL');
}

async function untilStarted(started, env) {
  const deadline = Date.now() + 90_000;
  while (![...WEB, 'SERVER_PORT'].every((name) => started.output.includes(`http://127.0.0.1:${env[name]}`))) {
    assert.equal(started.child.exitCode, null, `pnpm start ended:\n${started.output}`);
    assert.ok(Date.now() < deadline, `pnpm start was not ready:\n${started.output}`);
    await sleep(200);
  }
}

/** An answer of the server can arrive before a line that it printed earlier, because they come by different ways. */
async function untilPrinted(started, line) {
  const deadline = Date.now() + 10_000;
  while (!line.test(started.output)) {
    assert.ok(Date.now() < deadline, `pnpm start did not print ${line}:\n${started.output}`);
    await sleep(50);
  }
}

after(() => {
  for (const project of projects) {
    spawnSync('docker', ['compose', '--project-name', project, 'down', '--volumes'], {
      cwd: root,
      env: { ...process.env, POSTGRES_PORT: '1', POSTGRES_OWNER_PASSWORD: 'test' },
    });
  }
});

test('AC-9 Ctrl+C ends everything, and a record saved before is there after the next start', async () => {
  const env = await settings();
  const key = randomUUID();
  const send = async (name) => {
    const answer = await fetch(`http://127.0.0.1:${env[name]}/v1/sign-in/codes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ number: '+963944000123', app: 'customer' }),
    });
    return { status: answer.status, ...(await answer.json()) };
  };
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter(({ internal, family }) => !internal && family === 'IPv4')
    .map(({ address }) => address);
  assert.notEqual(addresses.length, 0, 'this computer has no address in a network');

  let first;
  for (const round of ['first start', 'next start']) {
    const started = runInTerminal(env);
    try {
      await untilStarted(started, env);
      if (round === 'first start') {
        first = await send('OFFICE_PORT');
        assert.equal(first.status, 201, JSON.stringify(first));
        // Whoever develops reads the code here (S-009).
        await untilPrinted(started, /\+963944000123.*\b\d{6}\b/);
        const reachable = await Promise.all(
          addresses.flatMap((address) => WEB.map((name) => answers(address, env[name]))),
        );
        assert.ok(!reachable.includes(true), 'a web application answers on the local network');
      } else {
        // The same key gives the answer of the first request, if its record is still there.
        assert.deepEqual(await send('CUSTOMER_WEB_PORT'), first);
      }
      pressCtrlC(started.child);
      const ended = await Promise.race([
        started.closed.then(() => true),
        sleep(30_000, false, { ref: false }),
      ]);
      assert.ok(ended, `pnpm start did not end:\n${started.output}`);
    } finally {
      if (started.child.exitCode === null && started.child.signalCode === null) closeTerminal(started.child);
    }
    for (const name of PORTS) {
      assert.equal(await answers('127.0.0.1', env[name]), false, `${name} still answers after Ctrl+C`);
    }
    assert.equal(containers(env.COMPOSE_PROJECT_NAME), '');
    assert.doesNotMatch(started.output, /✗/, 'Ctrl+C is not a problem');
  }
});

for (const name of PORTS) {
  test(`AC-8 a taken ${name} is named with its setting, and nothing is left half started`, async () => {
    const env = await settings();
    const other = createServer();
    await new Promise((done) => other.listen(Number(env[name]), '127.0.0.1', done));
    try {
      const started = run('scripts/start.mjs', env);
      assert.notEqual(await started.closed, 0);
      assert.match(started.output, new RegExp(`\\b${env[name]}\\b`));
      assert.match(started.output, new RegExp(`\\b${name}\\b`));
      assert.doesNotMatch(started.output, /^\s+at /m);
    } finally {
      other.close();
    }
    assert.equal(containers(env.COMPOSE_PROJECT_NAME), '');
    for (const port of PORTS) assert.equal(await answers('127.0.0.1', env[port]), false);
  });
}

for (const [how, handle] of [
  ['refuses', undefined],
  // It breaks off when the command gives up waiting.
  ['never answers', (socket) => socket.on('error', () => {})],
]) {
  for (const script of ['scripts/start.mjs', 'scripts/check-all.mjs']) {
    test(`AC-7 ${script} says so within 30 seconds when Docker ${how}`, async () => {
      const docker = createServer(handle);
      await new Promise((done) => docker.listen(0, '127.0.0.1', done));
      const { port } = docker.address();
      if (!handle) await new Promise((done) => docker.close(done));
      const began = Date.now();
      const env = { ...(await settings()), DOCKER_HOST: `tcp://127.0.0.1:${port}` };
      const command = run(script, env);
      const code = await Promise.race([command.closed, sleep(30_000, 'too late', { ref: false })]);
      if (code === 'too late') command.child.kill('SIGKILL');
      docker.close();
      assert.notEqual(code, 'too late', command.output);
      assert.ok(Date.now() - began < 30_000);
      assert.notEqual(code, 0);
      assert.match(command.output, /Docker is not running.*[Ss]tart/s);
      assert.doesNotMatch(command.output, /^\s+at /m);
    });
  }
}
