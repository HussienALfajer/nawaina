// What `pnpm start` does when it cannot start. The normal case is acceptance/start.test.mjs.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { node } from './run.mjs';

test('a taken port is named, and nothing has been started or stopped', async () => {
  const other = createServer();
  await new Promise((done) => other.listen(0, '127.0.0.1', done));
  const { port } = other.address();
  const env = {
    SERVER_PORT: String(port),
    ADMIN_PORT: '1',
    POSTGRES_PORT: '1',
    POSTGRES_OWNER_PASSWORD: 'test',
    POSTGRES_SERVER_PASSWORD: 'test',
    COMPOSE_PROJECT_NAME: `nawaina-test-${randomUUID()}`,
  };
  try {
    await assert.rejects(node(['scripts/start.mjs'], { env }), ({ message }) => {
      assert.match(message, new RegExp(`^✗ Port ${port} is taken.*SERVER_PORT in \\.env\\.$`));
      return true;
    });
  } finally {
    other.close();
  }
});
