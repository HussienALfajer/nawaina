// pnpm bootstrap
// Prepares a computer that has only what README.md names. Running it again is harmless.
// `--only web` and `--only mobile` leave out what the other side downloads, for the parts of the check.
import { spawn } from 'node:child_process';
import { constants, copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { androidSdk, flutter, flutterFolder, flutterIsInstalled, flutterVersion } from './mobile.mjs';
import { dockerMissing, dockerProblem, node, onlyOne, ownPostgres, programPath, root } from './run.mjs';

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

const wanted = onlyOne('pnpm bootstrap', ['web', 'mobile']);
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

/** The browser that the tests use. It is kept for all projects of this user. */
async function installBrowser() {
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
}

/** Flutter in the version of .fvmrc, beside any other one on this computer (scripts/mobile.mjs). */
async function installFlutter() {
  if (!flutterIsInstalled()) {
    console.log(
      `Flutter ${flutterVersion} is downloaded once, about 2 GB. It is kept for all projects of this user.`,
    );
    if (!existsSync(flutterFolder)) {
      // Under another name until it is complete: a download that broke off must not look finished.
      const unfinished = `${flutterFolder}.${process.pid}.part`;
      mkdirSync(dirname(flutterFolder), { recursive: true });
      const source = ['--branch', flutterVersion, 'https://github.com/flutter/flutter.git', unfinished];
      if (!(await show('git', ['-c', 'core.longpaths=true', 'clone', '--depth', '1', ...source]))) {
        rmSync(unfinished, { recursive: true, force: true, maxRetries: 5 });
        stop(
          'Flutter could not be downloaded; the reason is above. Is there an internet connection? Then run `pnpm bootstrap` again.',
        );
      }
      renameSync(unfinished, flutterFolder);
    }
    // Its start script gets the rest of it. On Windows only a shell runs that; the path is quoted.
    const script = join(flutterFolder, 'bin', process.platform === 'win32' ? 'flutter.bat' : 'flutter');
    const ready = await show(`"${script}" --suppress-analytics --version`, [], { shell: true });
    if (!ready || !flutterIsInstalled()) {
      stop(
        `Flutter in ${flutterFolder} does not start; the reason is above. Run \`pnpm bootstrap\` again. If it repeats, delete that folder first.`,
      );
    }
  }
  try {
    if (androidSdk()) await flutter(['precache', '--android', '--no-web', '--no-ios']);
    await flutter(['pub', 'get', '--enforce-lockfile']);
  } catch (error) {
    console.error(error.message);
    stop(
      'What the mobile apps need could not be downloaded; the reason is above. If it is the connection, run `pnpm bootstrap` again.',
    );
  }
  console.log(`✓ Flutter ${flutterVersion} and the packages of the mobile apps are installed.`);
}

if (wanted('web')) await installBrowser();
if (wanted('mobile')) await installFlutter();

const problem = await dockerProblem();
if (problem) {
  console.log(`\nThe packages are installed. The database is not yet: ${problem}`);
  console.log('Then run `pnpm bootstrap` again, or `pnpm start`, which downloads it as well.');
} else if (ownPostgres) {
  console.log(
    '\n✓ Everything is installed for the tests, which use the PostgreSQL that NAWAINA_POSTGRES names.',
  );
} else {
  const env = { ...process.env, POSTGRES_PORT: '1', POSTGRES_OWNER_PASSWORD: 'unused' };
  if (!(await show('docker', ['compose', 'pull', '--policy', 'missing'], { env }))) {
    stop(
      'The database could not be downloaded. Is there an internet connection? Then run `pnpm bootstrap` again.',
    );
  }
  console.log('\n✓ Everything is installed. Next: `pnpm start`');
}
if (wanted('mobile') && !androidSdk()) {
  console.log(
    '! The Android SDK is missing: the mobile apps cannot run on a phone, and `pnpm check` fails in its mobile part. Everything else works. To add it, install Android Studio from https://developer.android.com/studio and open it once.',
  );
}
