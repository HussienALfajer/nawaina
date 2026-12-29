// S-003, AC-9, AC-10 and AC-12: the commands for the mobile apps on a computer where something is
// missing. Runs in the mobile part of `pnpm check`.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { androidSdk } from '../scripts/mobile.mjs';

const root = resolve(import.meta.dirname, '..');
let copy;

/** Runs a command in the copy of the project, as typed in a terminal. */
async function command(line, env = {}) {
  const child = spawn(line, {
    cwd: copy,
    shell: true,
    windowsHide: true,
    // The check in the copy never waits for another one on this computer (scripts/machine-queue.mjs).
    env: { ...process.env, HEAVY_CHECK_HELD: '1', NAWAINA_ONLY: '', ...env },
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => {
      output += text;
    });
  }
  const code = await new Promise((done) => child.once('close', done));
  return { code, output };
}
const lastLine = (output) => output.trim().split('\n').at(-1);

before(
  async () => {
    copy = mkdtempSync(join(tmpdir(), 'nawaina-mobile-'));
    const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
    });
    for (const file of listed.stdout.split('\0').filter((path) => path && existsSync(join(root, path)))) {
      cpSync(join(root, file), join(copy, file));
    }
    spawnSync('git', ['init', '--quiet'], { cwd: copy });
    mkdirSync(join(copy, 'build/empty'), { recursive: true });
  },
  { timeout: 60_000 },
);
after(() => rmSync(copy, { recursive: true, force: true, maxRetries: 5 }));

test('AC-10 without an Android SDK bootstrap succeeds, and its last line says what is missing', async () => {
  const { code, output } = await command('pnpm bootstrap --only mobile', {
    ANDROID_HOME: join(copy, 'build/empty'),
  });
  assert.equal(code, 0, output);
  assert.match(lastLine(output), /Android SDK.*cannot run on a phone/);
});

test('AC-10 bootstrap --only web does not download Flutter', async () => {
  const cache = join(copy, 'build/no-flutter');
  mkdirSync(cache);
  const { code, output } = await command('pnpm bootstrap --only web', { FVM_CACHE_PATH: cache });
  assert.equal(code, 0, output);
  assert.deepEqual(readdirSync(cache), []);
});

test('AC-9 a field renamed in the server only fails the check for the Dart client as well', async () => {
  const file = join(copy, 'apps/server/src/phone/sign-in.ts');
  const source = readFileSync(file, 'utf8');
  assert.match(source, /expiresAt/);
  writeFileSync(file, source.replaceAll('expiresAt', 'endsAt'));
  const { code, output } = await command('pnpm check --only mobile');
  writeFileSync(file, source);
  assert.notEqual(code, 0);
  assert.match(output, /✗ Generated files/);
  // A generated file of the client itself: the folder alone is also in the name of another part.
  assert.match(output, /packages\/api-client-dart\/lib\/src\/generated\/\S+\.dart/);
  assert.match(output, /pnpm generate/);
});

/** What `adb` asks instead of its own service, so that a phone connected to this computer is not seen. */
async function nobodyConnected() {
  const service = createServer((socket) => {
    const answers = { 'host:version': '0029', 'host:devices': '', 'host:devices-l': '' };
    socket.on('error', () => {});
    socket.on('data', (data) => {
      const answer = answers[data.toString().slice(4)];
      const text = answer ?? '';
      socket.end(`OKAY${text.length.toString(16).padStart(4, '0')}${text}`);
    });
  });
  await new Promise((done) => service.listen(0, '127.0.0.1', done));
  return service;
}

test('AC-12 without a connected device `pnpm phone` stops and says what to do', async () => {
  assert.ok(androidSdk(), 'this test needs the Android SDK');
  const service = await nobodyConnected();
  for (const app of ['customer', 'captain']) {
    const { code, output } = await command(`pnpm phone ${app}`, {
      ADB_SERVER_SOCKET: `tcp:127.0.0.1:${service.address().port}`,
    });
    assert.notEqual(code, 0);
    assert.match(output, /No phone is connected\. Connect one.*or start an emulator/);
    assert.doesNotMatch(output, /^\s+at /m);
  }
  service.close();
});
