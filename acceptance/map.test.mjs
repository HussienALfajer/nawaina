// S-010, AC-1 and AC-2: the map from one dated extract, and on a new copy in the panel by itself.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { freePort } from '../packages/test-environment/src/index.ts';

const root = resolve(import.meta.dirname, '..');

/** Every file with its content and its time. */
const contents = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
    .map((file) => [
      file,
      statSync(file).mtimeMs,
      createHash('sha256').update(readFileSync(file)).digest('hex'),
    ]);

test('AC-1 one extract gives map, ways and places with date and sizes, and again nothing changes', () => {
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-map-'));
  const update = () => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ['scripts/map-update.mjs', '--extract', 'scripts/map/azaz.osm.pbf'],
      { cwd: root, env: { ...process.env, MAP_BUILDS: folder }, encoding: 'utf8' },
    );
    assert.equal(status, 0, stdout + stderr);
    return stdout;
  };
  try {
    const first = update();
    assert.match(first, /2026-12-26/);
    for (const part of ['Map package', 'Routing data', 'Places']) {
      assert.match(first, new RegExp(`${part}:.*\\d`), first);
    }
    const files = contents(folder);
    assert.ok(files.some(([file]) => file.endsWith('map.pmtiles')));
    assert.ok(files.some(([file]) => file.endsWith('places.json')));
    const second = update();
    assert.match(second, /Nothing changed/);
    assert.deepEqual(
      contents(folder).filter(([file]) => !file.endsWith('current.json')),
      files.filter(([file]) => !file.endsWith('current.json')),
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('AC-1 an extract that is broken is named, and what was there stays', () => {
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-map-'));
  try {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ['scripts/map-update.mjs', '--extract', 'package.json'],
      { cwd: root, env: { ...process.env, MAP_BUILDS: folder }, encoding: 'utf8' },
    );
    assert.equal(status, 1);
    assert.doesNotMatch(stdout + stderr, /^\s+at /m);
    assert.deepEqual(readdirSync(folder), []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('AC-2 on a new copy `pnpm start` serves the map, knows the ways and has places to review', {
  timeout: 180_000,
}, async () => {
  const project = `nawaina-test-${randomUUID()}`;
  const names = [
    'POSTGRES_PORT',
    'SERVER_PORT',
    'ADMIN_PORT',
    'OFFICE_PORT',
    'CUSTOMER_WEB_PORT',
    'AGENT_PORT',
  ];
  const ports = Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, String(await freePort())])),
  );
  const builds = mkdtempSync(join(tmpdir(), 'nawaina-map-'));
  const env = { ...process.env, ...ports, COMPOSE_PROJECT_NAME: project, MAP_BUILDS: builds };
  const started = spawn(process.execPath, ['scripts/start.mjs'], { cwd: root, env, windowsHide: true });
  let output = '';
  for (const stream of [started.stdout, started.stderr]) stream.on('data', (data) => (output += data));
  try {
    while (!output.includes('Ctrl+C stops everything')) {
      assert.equal(started.exitCode, null, `pnpm start ended:\n${output}`);
      await sleep(200);
    }
    const map = await fetch(`http://127.0.0.1:${ports.ADMIN_PORT}/v1/map.pmtiles`, {
      headers: { Range: 'bytes=0-6' },
    });
    assert.equal(map.status, 206);
    assert.equal(await map.text(), 'PMTiles');

    const compose = (...args) =>
      spawnSync('docker', ['compose', '--project-name', project, ...args], {
        cwd: root,
        env: { ...env, POSTGRES_OWNER_PASSWORD: 'x' },
        encoding: 'utf8',
      }).stdout.trim();
    const sql = `select count(*) from landmarks where state = 'to_review'`;
    const waiting = compose(
      ...['exec', '-T', 'database', 'psql', '-U', 'nawaina_owner', '-d', 'nawaina', '-Atc', sql],
    );
    assert.ok(Number(waiting) > 50, `${waiting} places wait`);
    // INV: only this computer reaches the routing server.
    assert.match(compose('port', 'routing', '5000'), /^127\.0\.0\.1:\d+$/);
  } finally {
    if (started.exitCode === null) {
      const closed = new Promise((done) => started.once('close', done));
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(started.pid), '/T', '/F']);
      else started.kill('SIGINT');
      await closed;
    }
    spawnSync('docker', ['compose', '--project-name', project, 'down', '--volumes'], { cwd: root, env });
    rmSync(builds, { recursive: true, force: true });
  }
});
