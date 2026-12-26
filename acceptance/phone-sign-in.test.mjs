// S-009, AC-10 and AC-11: what the repository itself has to show: both apps are tried on an
// emulator before a merge and on a virtual iPhone after it (D-056), and nothing is left of the connection check.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { partsFor } from '../scripts/changes.mjs';

const root = resolve(import.meta.dirname, '..');

test('AC-10 whatever can reach a phone runs on an emulator before the merge, and everything on a virtual iPhone after it', () => {
  for (const file of [
    'apps/customer/lib/main.dart',
    'apps/captain/ios/Runner/Info.plist',
    'packages/mobile/lib/src/app.dart',
    'packages/api-client-dart/pubspec.yaml',
    'apps/server/src/main.ts',
  ]) {
    const parts = partsFor([file]);
    assert.ok(parts.includes('phone') && !parts.includes('iphone'), `${file}: ${parts}`);
  }
  assert.ok(!partsFor(['docs/roadmap.md']).includes('phone'));
  const onMain = spawnSync(process.execPath, ['scripts/changes.mjs'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_EVENT_NAME: 'push' },
  });
  assert.deepEqual(
    JSON.parse(onMain.stdout.replace('run=', '')).filter((part) => /phone/.test(part)),
    ['phone', 'iphone'],
  );

  const workflow = readFileSync(resolve(root, '.github/workflows/check.yml'), 'utf8').replaceAll(
    '\r\n',
    '\n',
  );
  const job = /^ {2}iphone:\n(?:(?: {3}.*)?\n)*/m.exec(workflow)?.[0] ?? '';
  assert.match(job, /^ {4}runs-on: macos-/m);
  assert.match(job, /^ +app: \[captain, customer\]$/m);
  assert.match(job, /^ +- run: pnpm check:phone --iphone --only \$\{\{ matrix\.app \}\}$/m);
  assert.doesNotMatch(job, /continue-on-error/);
});

test('AC-11 nothing of the connection check is left outside the history', () => {
  const words = ['connection.?check', 'فحص الاتصال', 'جرّب الاتصال'];
  // Merged migrations stay as they are, and the new one names the table that it removes.
  const elsewhere = [':!docs', ':!apps/server/migrations', ':!acceptance/phone-sign-in.test.mjs'];
  const args = [
    'grep',
    '-I',
    '-i',
    '-l',
    '-E',
    ...words.flatMap((word) => ['-e', word]),
    '--',
    '.',
    ...elsewhere,
  ];
  const { status, stdout, stderr } = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  assert.ok(status === 0 || status === 1, stderr);
  assert.equal(stdout, '');
});
