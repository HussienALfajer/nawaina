// pnpm check
// Everything that decides whether a change is good. GitHub runs the same command, one group per job:
// `pnpm check --only documents`, `server`, `web`, `commands` or `mobile` (.github/workflows/check.yml).
// What needs a phone is `pnpm check:phone`.
import { randomUUID } from 'node:crypto';
import { existsSync, globSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkLook } from './look.mjs';
import { waitForTurn } from './machine-queue.mjs';
import { copyMobile, dart, dartPackages, flutter, flutterIsInstalled, projectFiles } from './mobile.mjs';
import { failedParts, part } from './parts.mjs';
import { buildServer, dockerProblem, node, onlyOne, programPath, root } from './run.mjs';

const GROUPS = ['documents', 'server', 'web', 'commands', 'mobile'];
const wanted = onlyOne('pnpm check', GROUPS);

let failed = false;
let testsRan = false;
/** Something is missing without which no part can start. */
function impossible(problem) {
  failed = true;
  console.error(`✗ ${problem}`);
}

/** What needs nothing installed. It runs for every change, so that no pull request misses it. */
const documents = () =>
  Promise.all([
    part('Documents and Claude Code setup', () => node(['scripts/check.mjs'])),
    part('One look, from packages/brand', checkLook),
  ]);

/** The folders in `apps/` or `packages/`. What Git ignores can stay behind after a switch of branches. */
function folders(parent) {
  const leftovers = ['node_modules', 'dist', 'build', '.dart_tool', '.flutter-plugins-dependencies'];
  return readdirSync(resolve(root, parent), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => `${parent}/${name}`)
    .filter((folder) => {
      const content = readdirSync(resolve(root, folder));
      return content.length === 0 || content.some((name) => !leftovers.includes(name));
    });
}

const has = (folder, file) => existsSync(resolve(root, folder, file));

/** Which files each runner takes, by the configuration that a folder has. */
const RUNNERS = [
  { name: 'playwright', args: ['test'], takes: /\.spec\.ts$/ },
  { name: 'vitest', args: ['run'], takes: /\.test\.ts$/ },
];

/** How the tests of an application or a package run, and what would never run. */
function testsOf(folder) {
  if (has(folder, 'pubspec.yaml')) return dartTestsOf(folder);
  const files = globSync('**/*.{spec,test}.{ts,tsx,js,mjs}', {
    cwd: resolve(root, folder),
    exclude: (path) => /(^|[\\/])(node_modules|dist|build)$/.test(String(path)),
  }).map((file) => file.replaceAll('\\', '/'));
  const runner = RUNNERS.find(({ name }) => has(folder, `${name}.config.ts`));
  const taken = files.filter((file) => /^(acceptance|test)\//.test(file) && runner?.takes.test(file));
  return {
    run:
      taken.length > 0 && (() => node([programPath(runner.name, folder), ...runner.args], { cwd: folder })),
    never: files.filter((file) => !taken.includes(file)).map((file) => `${folder}/${file}`),
  };
}

/**
 * The tests of an app run on a phone, by `pnpm check:phone`; it takes every app there is. Those of
 * a package run here, in the mobile part.
 */
function dartTestsOf(folder) {
  const isApp = folder.startsWith('apps/');
  const place = isApp ? /^integration_test\/acceptance\// : /^(acceptance|test)\//;
  const files = projectFiles(folder)
    .filter((file) => file.endsWith('_test.dart'))
    .map((file) => file.slice(folder.length + 1));
  const taken = files.filter((file) => place.test(file));
  return {
    onPhone: isApp && taken.length > 0,
    /** In the copy of the mobile apps. A package that needs Flutter cannot be tested by Dart alone. */
    runIn: (copy) => {
      const run = /^\s+sdk: flutter$/m.test(readFileSync(resolve(root, folder, 'pubspec.yaml'), 'utf8'))
        ? (args) => flutter(['test', '--no-pub', ...args], { cwd: resolve(copy, folder) })
        : (args) => dart(['test', ...args], { cwd: resolve(copy, folder) });
      return run(taken);
    },
    has: taken.length > 0,
    never: files.filter((file) => !place.test(file)).map((file) => `${folder}/${file}`),
  };
}

const read = (folder) =>
  new Map(
    globSync(
      [
        'apps/server/src/database/schema.generated.ts',
        'apps/server/openapi.json',
        ...(wanted('web') ? ['packages/api-client/src/generated/**/*'] : []),
        ...(wanted('mobile')
          ? [
              'packages/api-client-dart/lib/src/generated/**/*',
              'packages/mobile/lib/src/generated/countries.dart',
              'packages/mobile/lib/src/l10n/*.dart',
            ]
          : []),
      ],
      { cwd: folder },
    )
      .filter((file) => statSync(resolve(folder, file)).isFile())
      .map((file) => [file, readFileSync(resolve(folder, file), 'utf8')]),
  );

/** Generates into a folder of its own, so that a check never changes the project. */
async function generatedFiles() {
  const folder = resolve(root, process.env.BUILD_FOLDER, 'generated');
  await node(['scripts/generate.mjs', folder]);
  const [committed, fresh] = [read(root), read(folder)];
  const different = [...new Set([...committed.keys(), ...fresh.keys()])].filter(
    (file) => committed.get(file) !== fresh.get(file),
  );
  if (different.length > 0) {
    throw new Error(
      'The migrations, the server or the texts changed, and the files made from them did not:\n' +
        different.map((file) => `  ${file.replaceAll('\\', '/')}\n`).join('') +
        'Run `pnpm generate`, read the difference, then commit it.',
    );
  }
}

/** One time for both sides, because both clients follow from the same contract. */
let generated;
const generatedPart = () => {
  generated ??= part('Generated files are up to date', generatedFiles);
  return generated;
};

const SERVER = 'apps/server';
/** Apart from the browser tests, because both together take longest on GitHub (D-060). */
async function server() {
  // They start the built server, which this also builds.
  if (!(await generatedPart())) return console.error('✗ The tests of the server did not run.');
  testsRan = true;
  await part(`Tests of ${SERVER}`, testsOf(SERVER).run);
}

/** @param {Promise<void> | undefined} before what the browser tests wait for */
async function web(before) {
  const apps = folders('apps');
  const all = [...apps, ...folders('packages')];
  const tests = new Map(all.map((folder) => [folder, testsOf(folder)]));
  const typed = all.filter((folder) => has(folder, 'tsconfig.json'));

  await Promise.all([
    part('Format and lint', () =>
      node([programPath('biome'), 'ci']).catch(({ message }) => {
        throw new Error(`${message}\nRun \`pnpm format\`. It repairs most of this by itself.`);
      }),
    ),
    part('Every application has tests, and every test runs', () => {
      const problems = [
        // The client as well: its test keeps installed apps working with a newer server (ADR-0005).
        ...[...apps, 'packages/api-client']
          .filter((folder) => !tests.get(folder)?.run && !tests.get(folder)?.onPhone)
          .map(
            (folder) =>
              `${folder} has no tests that run. Add them in its acceptance folder, as apps/office does, or in integration_test/acceptance for a mobile app, as apps/customer does.`,
          ),
        ...all
          .flatMap((folder) => tests.get(folder).never)
          .map(
            (file) =>
              `${file} would never run. Tests are in a folder named acceptance or test, end in .spec.ts for Playwright and in .test.ts for Vitest, and need its configuration beside them. Those of a mobile app are in integration_test/acceptance and end in _test.dart.`,
          ),
      ];
      if (problems.length > 0) throw new Error(problems.join('\n'));
    }),
    generatedPart(),
    part('Types', () =>
      Promise.all(typed.map((folder) => node([programPath('tsc'), '--noEmit'], { cwd: folder }))),
    ),
    ...apps
      .filter((folder) => has(folder, 'vite.config.ts'))
      .map((folder) =>
        part(`Build of ${folder}`, () => node([programPath('vite', folder), 'build'], { cwd: folder })),
      ),
  ]);
  if (failedParts.length > 0) {
    console.error('✗ The web tests did not run, because something before them failed.');
    return;
  }

  await before;
  testsRan = true;
  // Each part starts its own PostgreSQL and its own applications on free ports.
  await Promise.all(
    all
      .filter((folder) => folder !== SERVER && tests.get(folder).run)
      .map((folder) => part(`Tests of ${folder}`, tests.get(folder).run)),
  );
}

async function commands() {
  // Several of these tests start the server at the same time. Built before, it is not rewritten
  // by one of them while another one reads it.
  if (!(await part('Build of the server', buildServer))) return;
  const { freePort } = await import('../packages/test-environment/src/index.ts');
  // The acceptance test of S-001 knows only the applications of its time. The others need a port too.
  const env = {};
  for (const name of ['OFFICE_PORT', 'CUSTOMER_WEB_PORT', 'AGENT_PORT']) env[name] = String(await freePort());
  await part('Tests of the commands', () =>
    node(['--test', ...commandTests().filter((file) => !MOBILE.test(file))], {
      env: { ...env, NAWAINA_ONLY: 'web' },
    }),
  );
}

const commandTests = () => globSync('{acceptance,scripts}/*.test.mjs', { cwd: root });
const MOBILE = /[\\/]mobile-[^\\/]*$/;

async function mobile() {
  if (!flutterIsInstalled()) {
    return impossible('Flutter is not installed in the version of this project. Run `pnpm bootstrap`.');
  }
  const copy = resolve(root, process.env.BUILD_FOLDER, 'mobile');
  const files = projectFiles('*.dart').filter((file) => !/\/(generated|l10n)\//.test(file));
  await Promise.all([
    generatedPart(),
    part('Format of the mobile apps', () =>
      dart(['format', '--output=none', '--set-exit-if-changed', ...files]).catch(({ message }) => {
        throw new Error(`${message}\nRun \`pnpm format\`.`);
      }),
    ),
    (async () => {
      if (!(await part('A copy of the mobile apps', () => copyMobile(copy)))) return;
      await Promise.all([
        part('Analysis of the mobile apps', () => flutter(['analyze', '--no-pub'], { cwd: copy })),
        ...dartPackages()
          .filter((folder) => folder.startsWith('packages/'))
          .map((folder) => [folder, dartTestsOf(folder)])
          .filter(([, tests]) => tests.has)
          .map(([folder, tests]) => part(`Tests of ${folder}`, () => tests.runIn(copy))),
      ]);
    })(),
    part('Tests of the commands for the mobile apps', () =>
      node(['--test', ...commandTests().filter((file) => MOBILE.test(file))], {
        env: { NAWAINA_ONLY: 'mobile' },
      }),
    ),
  ]);
}

/** What this run built. Kept after a failure, because the pictures of failed tests are in it. */
function tidy() {
  for (const folder of ['.', ...folders('apps')]) {
    const builds = resolve(root, folder, 'build');
    if (!existsSync(builds)) continue;
    for (const name of readdirSync(builds).filter((name) => /^check-/.test(name))) {
      const path = resolve(builds, name);
      const own = path === resolve(root, folder, process.env.BUILD_FOLDER);
      const age = Date.now() - (statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0);
      if (own ? !failed : age > 24 * 3_600_000) {
        try {
          rmSync(path, { recursive: true, force: true, maxRetries: 5 });
        } catch {
          // Windows keeps a file that another program has open. A later check deletes it.
        }
      }
    }
  }
}

process.env.BUILD_FOLDER = `build/check-${randomUUID()}`;
// Where it is `development`, as in a cloud session on 2026-12-26, Vite builds pages twice as large as those that
// people get. The check measures the real ones on every computer.
delete process.env.NODE_ENV;

/** Everything except the documents needs Docker, because the contract comes out of the server. */
async function applications() {
  if (!['server', 'web', 'commands', 'mobile'].some(wanted)) return;
  const problem = await dockerProblem();
  if (problem) return impossible(problem);
  // Two checks at once take longer than one after the other, and the tests that measure seconds fail.
  const turn = await waitForTurn(`nawaina: pnpm check ${process.argv.slice(2).join(' ')}`.trim(), {
    onWait: ({ pid, command, started }) =>
      console.log(
        `Waiting for another check on this computer to end (${command}, process ${pid}, since ${started}), up to 30 minutes.`,
      ),
  });
  if (turn === 'late')
    console.log('Another check is still running on this computer. This one starts anyway.');
  // The tests of the server measure seconds, such as the 15 of an offer. Beside browsers, builds and Flutter they
  // fail on a computer that has too much to do, so the heavy parts wait for them (D-060).
  const serverTests = wanted('server') ? server() : undefined;
  const webTests = wanted('web') ? web(serverTests) : undefined;
  // `pnpm start` runs its database as Compose does. On Linux that changes the network of the computer,
  // and Chromium drops what it is loading, so the browser tests end first there.
  const afterThem = async () => {
    if (process.platform === 'linux') await webTests;
    await commands();
  };
  await serverTests;
  await Promise.all([webTests, wanted('commands') && afterThem(), wanted('mobile') && mobile()]);
}

await Promise.all([wanted('documents') && documents(), applications()]);
failed ||= failedParts.length > 0;
tidy();

if (failed) {
  console.error(`✗ The check failed${failedParts.length > 0 ? `: ${failedParts.join(', ')}` : ''}.`);
  if (testsRan)
    console.error(`  Pictures of failed browser tests: apps/*/${process.env.BUILD_FOLDER}/test-results`);
  process.exitCode = 1;
} else {
  const all = GROUPS.filter(wanted);
  console.log(
    all.length === GROUPS.length ? '✓ Everything passed.' : `✓ Everything in "${all.join(', ')}" passed.`,
  );
}
console.log('Not run: the mobile apps on a phone. `pnpm check:phone` does that on a running emulator.');
