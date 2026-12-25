// Two tests with the same port talk to one server, and one of them then fails without a reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { node } from './run.mjs';

test('tests that ask for ports at the same moment, in several processes, never share one', async () => {
  const ask = () =>
    node([
      '--input-type=module',
      '--eval',
      `import { freePort } from './packages/test-environment/src/index.ts';
       console.log((await Promise.all(Array.from({ length: 25 }, () => freePort()))).join());`,
    ]);
  const ports = (await Promise.all([ask(), ask(), ask(), ask()])).flatMap((line) => line.trim().split(','));
  assert.equal(ports.length, 100);
  assert.equal(new Set(ports).size, 100);
});
