// pnpm bootstrap
// Prepares a computer that has only what README.md names. Running it again is harmless.
import { spawn } from 'node:child_process';
import { constants, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dockerMissing, dockerProblem, node, programPath, root } from './run.mjs';

/** Ends with one sentence that says what is missing and what to do. */
function stop(problem) {
  console.error(`\n✗ ${problem}`);
  process.exit(1);
}

/** Shows what the program prints: a download takes minutes on a slow connection. */
async function show(command, args, options = {}) {
  const child = spawn(command, args, { cwd: root, stdio: 'inherit', ...options });
  return (await new Promise((done) => child.once('error', done).once('close', done))) === 0;
}

const missing = await dockerMissing();
if (missing) stop(missing);

// pnpm is a script on Windows, so a shell has to find it. The words are fixed: nothing to escape.
if (!(await show('pnpm install --frozen-lockfile', [], { shell: true }))) {
  stop(
    'The packages could not be installed; the reason is above. If it is the connection, run `pnpm bootstrap` again. If it names Node or pnpm, install the version in README.md.',
  );
}

try {
  copyFileSync(resolve(root, '.env.example'), resolve(root, '.env'), constants.COPYFILE_EXCL);
  console.log('✓ .env was made from .env.example.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('✓ .env was there already and stays as it is.');
}

// The browser that the tests use. It is kept for all projects of this user.
const playwright = programPath('playwright', 'apps/admin');
if (!(await show(process.execPath, [playwright, 'install', '--only-shell', 'chromium']))) {
  stop('The browser for the tests could not be downloaded. Run `pnpm bootstrap` again.');
}
const opens = () =>
  node(
    [
      '--input-type=module',
      '--eval',
      "await (await (await import('@playwright/test')).chromium.launch()).close()",
    ],
    {
      cwd: 'apps/admin',
    },
  ).then(
    () => true,
    () => false,
  );
if (!(await opens())) {
  // On Linux it needs libraries of the system, which only an administrator can install.
  if (process.platform === 'linux') {
    console.log('The browser for the tests needs libraries of the system. This may ask for your password.');
    await show(process.execPath, [playwright, 'install-deps', 'chromium']);
  }
  if (!(await opens())) {
    stop(
      'The browser for the tests does not open. Run `pnpm --filter @nawaina/admin exec playwright install --with-deps chromium` and read its answer.',
    );
  }
}

const problem = await dockerProblem();
if (problem) {
  console.log(`\nThe packages are installed. The database is not yet: ${problem}`);
  console.log('Then run `pnpm bootstrap` again, or `pnpm start`, which downloads it as well.');
} else {
  const env = { ...process.env, POSTGRES_PORT: '1', POSTGRES_OWNER_PASSWORD: 'unused' };
  if (!(await show('docker', ['compose', 'pull', '--policy', 'missing'], { env }))) {
    stop(
      'The database could not be downloaded. Is there an internet connection? Then run `pnpm bootstrap` again.',
    );
  }
  console.log('\n✓ Everything is installed. Next: `pnpm start`');
}
