// S-002, AC-5 to AC-7, AC-12 and AC-14: the project on a computer that has never seen it. Works in
// a copy without anything Git ignores, outside this folder, so that nothing is found by accident.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
// The check inside the copy must never start this file again.
const nested = process.env.NAWAINA_FRESH_COPY !== undefined;
const options = { skip: nested && 'this is the copy', timeout: 300_000 };
let copy;

/** As typed in a terminal: pnpm is a script on Windows, so a shell has to find it. */
async function command(line, env = {}) {
  const child = spawn(line, {
    cwd: copy,
    shell: true,
    windowsHide: true,
    // The check in the copy never waits for another one on this computer (scripts/machine-queue.mjs).
    env: { ...process.env, HEAVY_CHECK_HELD: '1', NAWAINA_FRESH_COPY: '1', ...env },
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

before(async () => {
  if (nested) return;
  copy = mkdtempSync(join(tmpdir(), 'nawaina-fresh-'));
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  });
  for (const file of listed.stdout.split('\0').filter((path) => path && existsSync(join(root, path)))) {
    cpSync(join(root, file), join(copy, file));
  }
  spawnSync('git', ['init', '--quiet'], { cwd: copy });
});
after(() => copy && rmSync(copy, { recursive: true, force: true, maxRetries: 5 }));

test(
  'AC-5 AC-6 bootstrap prepares a fresh copy, and a second run keeps an .env changed by hand',
  options,
  async () => {
    const first = await command('pnpm bootstrap');
    assert.equal(first.code, 0, first.output);
    const env = join(copy, '.env');
    assert.equal(readFileSync(env, 'utf8'), readFileSync(join(copy, '.env.example'), 'utf8'));

    appendFileSync(env, '\n# changed by hand\nSERVER_PORT=4999\n');
    const changed = readFileSync(env, 'utf8');
    const second = await command('pnpm bootstrap');
    assert.equal(second.code, 0, second.output);
    assert.equal(readFileSync(env, 'utf8'), changed);
  },
);

test('AC-7 without Docker bootstrap fails and says so', options, async () => {
  const empty = join(copy, 'build/empty');
  mkdirSync(empty, { recursive: true });
  // Windows calls it Path, and two spellings at once would confuse the program.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH'),
  );
  const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/bootstrap.mjs'], {
    cwd: copy,
    encoding: 'utf8',
    env: { ...env, PATH: empty },
  });
  assert.notEqual(status, 0);
  assert.match(stdout + stderr, /Docker is missing.*[Ii]nstall/s);
  assert.doesNotMatch(stdout + stderr, /^\s+at /m);
});

test('AC-14 a folder in apps/ without tests fails the check and is named', options, async () => {
  const folder = join(copy, 'apps/without-tests');
  mkdirSync(folder);
  writeFileSync(join(folder, 'index.html'), '<!doctype html>\n<title>x</title>\n');
  const { code, output } = await command('pnpm check');
  rmSync(folder, { recursive: true });
  assert.notEqual(code, 0);
  assert.match(output, /apps\/without-tests.*tests/);
});

test(
  'AC-12 a field renamed in the server only fails the check, which says how to regenerate',
  options,
  async () => {
    const file = join(copy, 'apps/server/src/phone/sign-in.ts');
    const source = readFileSync(file, 'utf8');
    assert.match(source, /expiresAt/);
    writeFileSync(file, source.replaceAll('expiresAt', 'endsAt'));
    const { code, output } = await command('pnpm check');
    writeFileSync(file, source);
    assert.notEqual(code, 0);
    assert.match(output, /✗ Generated files/);
    assert.match(output, /pnpm generate/);
  },
);
