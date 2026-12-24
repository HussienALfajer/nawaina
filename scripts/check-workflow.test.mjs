// What GitHub runs is the whole check, and the result that main waits for looks at all of it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { node, root } from './run.mjs';

const workflow = readFileSync(resolve(root, '.github/workflows/check.yml'), 'utf8').replaceAll('\r\n', '\n');
const jobs = workflow.slice(workflow.indexOf('\njobs:\n'));
const names = [...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map(([, name]) => name);

test('the job named check needs every other job, and runs whatever happened to them', () => {
  assert.ok(names.includes('check'));
  const check = jobs.slice(jobs.indexOf('\n  check:\n'));
  const needs = /^ {4}needs: \[(.+)\]$/m.exec(check)?.[1].split(', ');
  assert.deepEqual(needs?.sort(), names.filter((name) => name !== 'check').sort());
  assert.match(check, /^ {4}if: always\(\)$/m);
});

test('every group of pnpm check runs on GitHub', async () => {
  const refusal = await node(['scripts/check-all.mjs', '--only', 'nothing']).catch(({ message }) => message);
  const groups = /one of: (.+)\./.exec(refusal)?.[1].split(', ');
  const run = [...jobs.matchAll(/check(?:-all\.mjs)? --only ([\w-]+)$/gm)].map(([, group]) => group);
  assert.deepEqual(run.sort(), groups?.sort());
});

test('the mobile apps run on an emulator on GitHub', () => {
  assert.match(jobs, /^ +script: pnpm check:phone$/m);
});
