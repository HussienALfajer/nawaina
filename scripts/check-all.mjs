// pnpm check
// Everything that decides whether a change is good. GitHub runs the same command.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { node, programPath, root } from './run.mjs';

let failed = false;

async function part(name, work) {
  const started = Date.now();
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  try {
    const output = [await work()].flat().join('\n');
    const summary = /^\s*(✓ \d+ documents.*|Tests +\d.*|\d+ passed.*|ℹ pass \d+)/m.exec(
      stripColours(output),
    )?.[1];
    console.log(`✓ ${name} (${seconds()})${summary ? `: ${summary.trim()}` : ''}`);
  } catch (error) {
    failed = true;
    console.error(`✗ ${name} (${seconds()})\n${error.message}\n`);
  }
}
const stripColours = (text) => text.replaceAll(new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g'), '');

/** The content of every file that `pnpm generate` writes. */
function generated() {
  const client = 'packages/api-client/src/generated';
  const files = [
    'apps/server/src/database/schema.generated.ts',
    'apps/server/openapi.json',
    ...readdirSync(resolve(root, client), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => resolve(entry.parentPath, entry.name)),
  ];
  const hash = createHash('sha256');
  for (const file of files.sort()) hash.update(file).update(readFileSync(resolve(root, file)));
  return hash.digest('hex');
}

const typecheck = (folder) => node([programPath('tsc'), '--noEmit'], { cwd: folder });

await Promise.all([
  part('Documents and Claude Code setup', () => node(['scripts/check.mjs'])),
  part('Format and lint', () => node([programPath('biome'), 'ci'])),
  part('Generated files are up to date', async () => {
    const before = generated();
    await node(['scripts/generate.mjs']);
    if (generated() !== before) {
      throw new Error(
        'The migrations or the server changed, and the files made from them did not. ' +
          'They are regenerated now: read the difference, then commit it. (`pnpm generate`)',
      );
    }
  }),
]);
await Promise.all([
  part('Types', () =>
    Promise.all(
      ['apps/server', 'apps/admin', 'packages/test-environment', 'packages/api-client'].map(typecheck),
    ),
  ),
  part('Build of the admin panel', () => node([programPath('vite'), 'build'], { cwd: 'apps/admin' })),
]);
const testsRan = !failed;
if (testsRan) {
  // Each part starts its own PostgreSQL and its own applications on free ports.
  await Promise.all([
    part('Server tests', () => node([programPath('vitest'), 'run'], { cwd: 'apps/server' })),
    part('Admin panel in the browser', () =>
      node([programPath('playwright'), 'test'], { cwd: 'apps/admin' }),
    ),
    part('pnpm start', () => node(['--test', 'acceptance/start.test.mjs', 'scripts/start.test.mjs'])),
  ]);
}

if (failed) {
  console.error(
    `✗ The check failed.${testsRan ? '' : ' The tests did not run, because something before them failed.'}`,
  );
  process.exitCode = 1;
} else {
  console.log('✓ Everything passed.');
}
console.log('Not run: a phone or an emulator. The mobile apps come with S-003.');
