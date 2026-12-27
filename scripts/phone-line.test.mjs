// The line between an app and the server of a test: when the tests of `pnpm check:phone` begin.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { startPhoneLine } from '../packages/test-environment/src/phone-line.ts';

test('the tests begin when the server answers quickly, and wait for that only once', async (t) => {
  let asked = 0;
  // As on GitHub's Mac right after the start of an app: slow, then without its database, then quick.
  const server = createServer(async (_, response) => {
    asked += 1;
    if (asked === 1) await sleep(1_200);
    response.writeHead(asked === 2 ? 503 : 201).end('{}');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const line = await startPhoneLine(
    { apiUrl: `http://127.0.0.1:${server.address().port}` },
    { connect: async () => {}, disconnect: async () => {} },
  );
  t.after(async () => {
    await line.close();
    server.closeAllConnections();
    server.close();
  });
  const reset = () => fetch(`http://127.0.0.1:${line.controlPort}/reset`, { method: 'POST' });

  assert.equal((await reset()).status, 200);
  assert.equal(asked, 3);
  assert.equal(line.requests.length, 3);
  assert.equal((await reset()).status, 200);
  assert.equal(asked, 3);
});
