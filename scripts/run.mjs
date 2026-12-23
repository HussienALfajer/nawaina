// What the commands of the project share.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');

/** Programs of the packages are started by Node itself: no shell, the same on Windows and Linux. */
export const programs = {
  biome: 'node_modules/@biomejs/biome/bin/biome',
  tsc: 'node_modules/typescript/bin/tsc',
  kyselyCodegen: 'node_modules/kysely-codegen/dist/cli/bin.js',
  openapiTs: 'packages/api-client/node_modules/@hey-api/openapi-ts/bin/run.js',
  vite: 'apps/admin/node_modules/vite/bin/vite.js',
  vitest: 'apps/server/node_modules/vitest/vitest.mjs',
  playwright: 'apps/admin/node_modules/@playwright/test/cli.js',
};

/** Runs a Node program to its end and returns what it printed. Fails with that output. */
export async function node(args, { cwd = '.', env = {} } = {}) {
  const [program, ...rest] = args;
  const child = spawn(
    process.execPath,
    [program.startsWith('-') ? program : resolve(root, cwd, program), ...rest],
    {
      cwd: resolve(root, cwd),
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8').on('data', (text) => {
      output += text;
    });
  }
  const code = await new Promise((done, fail) => child.once('error', fail).once('close', done));
  if (code !== 0) throw new Error(output.trim() || `${program} ended with ${code}`);
  return output;
}

export const programPath = (name) => resolve(root, programs[name]);
