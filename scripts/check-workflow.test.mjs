// What GitHub runs is the whole check, and the result that main waits for looks at all of it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { PARTS } from './changes.mjs';
import { node, root } from './run.mjs';

const workflow = readFileSync(resolve(root, '.github/workflows/check.yml'), 'utf8').replaceAll('\r\n', '\n');
const jobs = workflow.slice(workflow.indexOf('\njobs:\n'));
const names = [...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map(([, name]) => name);
const job = (name) => new RegExp(`^ {2}${name}:\\n(?:(?: {3}.*)?\\n)*`, 'm').exec(`${jobs}\n`)?.[0] ?? '';

test('the job named check needs every other job, and runs whatever happened to them', () => {
  assert.ok(names.includes('check'));
  const needs = /^ {4}needs: \[(.+)\]$/m.exec(job('check'))?.[1].split(', ');
  assert.deepEqual(needs?.sort(), names.filter((name) => name !== 'check').sort());
  assert.match(job('check'), /^ {4}if: always\(\)$/m);
  assert.match(job('check'), /^ +run: node scripts\/changes\.mjs verdict$/m);
});

test('every part is a job, which is left out only when the change does not need it', () => {
  assert.deepEqual(names.filter((name) => !['changes', 'check'].includes(name)).sort(), [...PARTS].sort());
  assert.doesNotMatch(job('documents'), /^ {4}(if|needs):/m);
  for (const part of PARTS.filter((name) => name !== 'documents')) {
    const condition = /^ {4}if: (.+)$/m.exec(job(part))?.[1];
    assert.equal(condition, `contains(fromJSON(needs.changes.outputs.run), '${part}')`);
  }
  assert.doesNotMatch(workflow, /continue-on-error/);
});

test('every group of pnpm check runs on GitHub', async () => {
  const refusal = await node(['scripts/check-all.mjs', '--only', 'nothing']).catch(({ message }) => message);
  const groups = /one of: (.+)\./.exec(refusal)?.[1].split(', ');
  const run = [...jobs.matchAll(/check(?:-all\.mjs)? --only ([\w-]+)$/gm)].map(([, group]) => group);
  assert.deepEqual(run.sort(), groups?.sort());
});

test('every part of pnpm check:phone runs on an emulator, and the flows on a virtual iPhone, on GitHub', async () => {
  const source = readFileSync(resolve(root, 'scripts/check-phone.mjs'), 'utf8');
  assert.match(source, /const PARTS = \[\.\.\.apps\.map\(\(\{ name \}\) => name\), 'installed', 'rings'\];/);
  const { mobileApps } = await import('./mobile.mjs');
  const parts = [...mobileApps().map((path) => path.split('/')[1]), 'installed', 'rings'];
  const run = /^ +part: \[(.+)\]$/m.exec(job('phone'))?.[1].split(', ');
  assert.deepEqual(run?.sort(), parts.sort());
  assert.match(job('phone'), /^ +- run: pnpm check:phone --only \$\{\{ matrix\.part \}\}$/m);
  // `installed` and `rings` look at an app that Android has installed.
  const onIphone = /^ +app: \[(.+)\]$/m.exec(job('iphone'))?.[1].split(', ');
  assert.deepEqual(onIphone?.sort(), parts.filter((name) => !['installed', 'rings'].includes(name)).sort());
  assert.match(job('iphone'), /^ +- run: pnpm check:phone --iphone --only \$\{\{ matrix\.app \}\}$/m);
});

/** Runs what the job `phone` starts first, with a sdkmanager whose download of the image breaks off `times` times. */
function startEmulator(times) {
  const script = /<<'EOF'\n([\s\S]*?)\n +EOF\n/.exec(job('phone'))?.[1].replaceAll(/^ {10}/gm, '');
  assert.ok(script, 'the step "Start the emulator" looks different now');
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-emulator-'));
  const programs = {
    'cmdline-tools/latest/bin/sdkmanager': `echo "sdkmanager $*" >> "$RUNNER_TEMP/calls"
case "$*" in *system-images*)
  if [ "$(grep -c system-images "$RUNNER_TEMP/calls")" -le ${times} ]; then echo 'Premature EOF' >&2; exit 1; fi
esac`,
    'cmdline-tools/latest/bin/avdmanager': 'echo avdmanager >> "$RUNNER_TEMP/calls"',
    'emulator/emulator': 'echo emulator >> "$RUNNER_TEMP/started"',
    'bin/sleep': '',
  };
  try {
    for (const [name, text] of Object.entries(programs)) {
      mkdirSync(join(folder, name, '..'), { recursive: true });
      writeFileSync(join(folder, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
    }
    const { status, stdout } = spawnSync('bash', ['-c', script], {
      encoding: 'utf8',
      env: {
        PATH: `${join(folder, 'bin')}:${process.env.PATH}`,
        HOME: folder,
        ANDROID_HOME: folder,
        RUNNER_TEMP: folder,
      },
    });
    const calls = readFileSync(join(folder, 'calls'), 'utf8').trim().split('\n');
    return { status, stdout, calls: calls.filter((call) => !call.includes('--licenses')) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// The script is for GitHub's Ubuntu.
const onlyWithBash = { skip: process.platform === 'win32' && 'needs the bash of Linux or macOS' };

test('a download of the emulator that breaks off is attempted again, before the NDK', onlyWithBash, () => {
  const image = /^sdkmanager --install emulator system-images;/;
  const { status, calls } = startEmulator(2);
  assert.equal(status, 0);
  assert.equal(calls.length, 5, calls.join('\n'));
  for (const call of calls.slice(0, 3)) assert.match(call, image);
  assert.equal(calls[3], 'avdmanager');
  assert.match(calls[4], /^sdkmanager --install ndk;/);
});

test('an emulator that cannot be downloaded ends the job, and says so', onlyWithBash, () => {
  const { status, stdout, calls } = startEmulator(99);
  assert.notEqual(status, 0);
  assert.equal(calls.length, 3, calls.join('\n'));
  assert.match(stdout, /could not be downloaded from Google in 3 attempts/);
});
