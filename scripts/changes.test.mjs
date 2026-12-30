// A pull request may run less only where that cannot hide anything (D-037).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { BEFORE_MERGE, PARTS, partsFor, problems } from './changes.mjs';
import { mobileApps } from './mobile.mjs';
import { root } from './run.mjs';

test('documents and the setup of Claude Code need the check of the documents alone', () => {
  const files = [
    'docs/roadmap.md',
    'docs/research/market-report.ar.pdf',
    'README.md',
    'packages/brand/README.md',
    '.claude/hooks/policy.mjs',
  ];
  assert.deepEqual(partsFor(files), ['documents']);
});

test('the table of colours in a spec is compared with the source, which the web part does', () => {
  assert.deepEqual(partsFor(['docs/specs/M0.3-design-system.md']), ['documents', 'web']);
});

test('a web application needs everything except the mobile apps', () => {
  assert.deepEqual(partsFor(['apps/admin/src/main.tsx', 'docs/roadmap.md']), [
    'documents',
    'server',
    'web',
    'commands',
  ]);
  assert.deepEqual(partsFor(['packages/web/vite.ts']), ['documents', 'server', 'web', 'commands']);
  for (const app of mobileApps()) assert.deepEqual(partsFor([`${app}/pubspec.yaml`]), BEFORE_MERGE);
});

test('one file that can reach a phone, or that nobody thought of, runs everything but the iPhone', () => {
  for (const file of [
    'apps/server/src/main.ts',
    'packages/mobile/lib/src/number.dart',
    'packages/test-environment/src/index.ts',
    'scripts/changes.mjs',
    '.github/workflows/check.yml',
    'pnpm-lock.yaml',
    'compose.yaml',
    'packages/something-new/index.ts',
    'apps/web-of-tomorrow/index.html',
    'my-docs/readme.txt',
    // Biome checks it in the web part.
    'docs/example.json',
  ]) {
    assert.deepEqual(partsFor([file, 'docs/roadmap.md']), BEFORE_MERGE, file);
  }
  assert.deepEqual(partsFor([]), BEFORE_MERGE);
});

test('the folders that run less exist under these names', () => {
  for (const folder of [
    ...['apps/admin', 'apps/agent', 'apps/office', 'apps/customer-web'],
    ...['packages/web', 'docs', '.claude'],
  ])
    assert.ok(existsSync(resolve(root, folder)), folder);
});

const needs = (run, results) => ({
  changes: { result: 'success', outputs: { run: JSON.stringify(run) } },
  ...Object.fromEntries(PARTS.map((part) => [part, { result: results[part] ?? 'success' }])),
});
const skipped = {
  web: 'skipped',
  commands: 'skipped',
  mobile: 'skipped',
  phone: 'skipped',
  iphone: 'skipped',
};

test('a part may be skipped only when the change did not need it', () => {
  assert.deepEqual(problems(needs(PARTS, {})), []);
  assert.deepEqual(problems(needs(['documents'], skipped)), []);
  assert.deepEqual(problems(needs(PARTS, { phone: 'skipped' })), ['phone: skipped']);
  assert.deepEqual(problems(needs(['documents'], { ...skipped, documents: 'skipped' })), [
    'documents: skipped',
  ]);
});

test('only the virtual iPhone waits for main, and there it runs and has to succeed (D-056)', () => {
  assert.deepEqual(
    PARTS.filter((part) => !BEFORE_MERGE.includes(part)),
    ['iphone'],
  );
  assert.deepEqual(problems(needs(BEFORE_MERGE, { iphone: 'skipped' })), []);
  assert.deepEqual(problems(needs(PARTS, { iphone: 'skipped' })), ['iphone: skipped']);
  assert.deepEqual(problems(needs(PARTS, { iphone: 'failure' })), ['iphone: failure']);
});

test('a part that failed or was cancelled fails the check, also one that was not needed', () => {
  for (const result of ['failure', 'cancelled']) {
    for (const part of PARTS)
      assert.deepEqual(problems(needs(['documents'], { ...skipped, [part]: result })), [
        `${part}: ${result}`,
      ]);
  }
});

test('without an answer to what changed nothing passes', () => {
  const parts = { documents: { result: 'success' }, ...skipped };
  assert.deepEqual(problems({ changes: { result: 'failure' }, ...parts }), ['changes: failure']);
  assert.deepEqual(problems({}), ['changes: missing']);
  for (const outputs of [undefined, {}, { run: '' }]) {
    const changes = { result: 'success', outputs };
    assert.deepEqual(problems({ changes, ...parts }), ['changes: did not say which parts are needed']);
  }
  const { phone: _, ...without } = needs(PARTS, {});
  assert.deepEqual(problems(without), ['phone: missing']);
});
