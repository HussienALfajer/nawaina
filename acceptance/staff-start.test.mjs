// S-008, AC-10: on a new copy `pnpm start` has an invented owner and says how to enter.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { freePort } from '../packages/test-environment/src/index.ts';

const root = resolve(import.meta.dirname, '..');

test('AC-10 what `pnpm start` prints is enough to enter the panel', { timeout: 150_000 }, async () => {
  const project = `nawaina-test-${randomUUID()}`;
  const names = [
    'POSTGRES_PORT',
    'SERVER_PORT',
    'ADMIN_PORT',
    'OFFICE_PORT',
    'CUSTOMER_WEB_PORT',
    'AGENT_PORT',
  ];
  const ports = Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, String(await freePort())])),
  );
  const env = { ...process.env, ...ports, COMPOSE_PROJECT_NAME: project };
  const started = spawn(process.execPath, ['scripts/start.mjs'], { cwd: root, env, windowsHide: true });
  let output = '';
  for (const stream of [started.stdout, started.stderr]) stream.on('data', (data) => (output += data));
  try {
    while (!output.includes('Ctrl+C stops everything')) {
      assert.equal(started.exitCode, null, `pnpm start ended:\n${output}`);
      await sleep(200);
    }
    const told = output.slice(output.indexOf('Nawaina is running'));
    const email = /\S+@example\.com/.exec(told)?.[0];
    const password = /Password:\s+(.+)/.exec(told)?.[1].trim();
    // Later the code has changed, so it names the command that prints the present one.
    assert.match(told, /pnpm staff:invented/);
    const now = spawnSync(process.execPath, ['scripts/staff-invented.mjs'], {
      cwd: root,
      env,
      encoding: 'utf8',
    });
    const code = /\b\d{6}\b/.exec(now.stdout)?.[0];
    assert.ok(email && password && code, `${told}\n${now.stdout}${now.stderr}`);

    const answer = await fetch(`http://127.0.0.1:${ports.ADMIN_PORT}/v1/staff/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ email, password, code }),
    });
    assert.equal(answer.status, 201, await answer.text());
  } finally {
    if (started.exitCode === null) {
      const closed = new Promise((done) => started.once('close', done));
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(started.pid), '/T', '/F']);
      else started.kill('SIGINT');
      await closed;
    }
    spawnSync('docker', ['compose', '--project-name', project, 'down', '--volumes'], { cwd: root, env });
  }
});
