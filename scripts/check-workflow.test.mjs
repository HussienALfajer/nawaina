// What GitHub runs is the whole check, and the result that main waits for looks at all of it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
