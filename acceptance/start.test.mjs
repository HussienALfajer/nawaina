// AC-9: what `pnpm start` runs is not reachable from the local network.
// Runs the real command with ports and a database volume of its own, so that a developer's
// running project is left alone.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { freePort } from '../packages/test-environment/src/index.ts';

const root = resolve(import.meta.dirname, '..');
const project = `nawaina-test-${randomUUID()}`;
const names = ['POSTGRES_PORT', 'SERVER_PORT', 'ADMIN_PORT'];
const ports = Object.fromEntries(
  await Promise.all(names.map(async (name) => [name, String(await freePort())])),
);
const env = {
  ...process.env,
  ...ports,
  COMPOSE_PROJECT_NAME: project,
  POSTGRES_OWNER_PASSWORD: 'test',
  POSTGRES_SERVER_PASSWORD: 'test',
};
let started;
let output = '';

const answers = (host, port) =>
  new Promise((done) => {
    const socket = connect({ host, port: Number(port), timeout: 2_000 });
    const end = (result) => () => done(socket.destroy() && result);
    socket.once('connect', end(true)).once('error', end(false)).once('timeout', end(false));
  });

before(
  async () => {
    started = spawn(process.execPath, ['scripts/start.mjs'], { cwd: root, env, windowsHide: true });
    for (const stream of [started.stdout, started.stderr]) stream.on('data', (data) => (output += data));
    // The last thing it prints. The address of the admin panel appears before the server answers.
    while (!output.includes('Nawaina is running')) {
      assert.equal(started.exitCode, null, `pnpm start ended:\n${output}`);
      await sleep(200);
    }
  },
  { timeout: 90_000 },
);

after(async () => {
  if (started?.exitCode === null) {
    const closed = new Promise((done) => started.once('close', done));
    // Windows has no signal that a program can answer, so the whole tree is ended there.
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(started.pid), '/T', '/F']);
    else started.kill('SIGINT');
    await closed;
  }
  spawnSync('docker', ['compose', '--project-name', project, 'down', '--volumes'], { cwd: root, env });
});

test('AC-9 the database, the server and the admin panel answer on this computer only', async () => {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter(({ internal, family }) => !internal && family === 'IPv4')
    .map(({ address }) => address);
  assert.notEqual(addresses.length, 0, 'this computer has no address in a network, so nothing was tested');

  for (const name of names) {
    assert.equal(
      await answers('127.0.0.1', ports[name]),
      true,
      `${name} does not answer locally:\n${output}`,
    );
    for (const address of addresses) {
      assert.equal(await answers(address, ports[name]), false, `${name} answers on ${address}`);
    }
  }
});
