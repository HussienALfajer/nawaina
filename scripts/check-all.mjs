// pnpm check
// Everything that decides whether a change is good. GitHub runs the same command, one group per job:
// `pnpm check --only documents` and `pnpm check --only web` (.github/workflows/check.yml).
import { randomUUID } from 'node:crypto';
import { existsSync, globSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { dockerProblem, node, programPath, root } from './run.mjs';

const GROUPS = ['documents', 'web'];

const [flag, only] = process.argv.slice(2);
if (flag !== undefined && !(flag === '--only' && GROUPS.includes(only))) {
  console.error(`✗ \`pnpm check\` takes nothing, or --only with one of: ${GROUPS.join(', ')}.`);
  process.exit(1);
}
const wanted = (group) => only === undefined || only === group;

let failed = false;
const failedParts = [];
let testsRan = false;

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
    failedParts.push(name);
    console.error(`✗ ${name} (${seconds()})\n${error.message}\n`);
  }
}
const stripColours = (text) => text.replaceAll(new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g'), '');

const documents = () => part('Documents and Claude Code setup', () => node(['scripts/check.mjs']));

/** The folders in `apps/` or `packages/`. What Git ignores can stay behind after a switch of branches. */
function folders(parent) {
  const leftovers = ['node_modules', 'dist', 'build'];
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

const read = (folder) =>
  new Map(
    globSync(
      [
        'apps/server/src/database/schema.generated.ts',
        'apps/server/openapi.json',
        'packages/api-client/src/generated/**/*',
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
      'The migrations or the server changed, and the files made from them did not:\n' +
        different.map((file) => `  ${file.replaceAll('\\', '/')}\n`).join('') +
        'Run `pnpm generate`, read the difference, then commit it.',
    );
  }
}

async function web() {
  const problem = await dockerProblem();
  if (problem) {
    failed = true;
    console.error(`✗ ${problem}`);
    return;
  }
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
          .filter((folder) => !tests.get(folder)?.run)
          .map(
            (folder) =>
              `${folder} has no tests that run. Add them in its acceptance folder, as apps/office does.`,
          ),
        ...all
          .flatMap((folder) => tests.get(folder).never)
          .map(
            (file) =>
              `${file} would never run. Tests are in a folder named acceptance or test, end in .spec.ts for Playwright and in .test.ts for Vitest, and need its configuration beside them.`,
          ),
      ];
      if (problems.length > 0) throw new Error(problems.join('\n'));
    }),
    part('Generated files are up to date', generatedFiles),
    part('Types', () =>
      Promise.all(typed.map((folder) => node([programPath('tsc'), '--noEmit'], { cwd: folder }))),
    ),
    ...apps
      .filter((folder) => has(folder, 'vite.config.ts'))
      .map((folder) =>
        part(`Build of ${folder}`, () => node([programPath('vite', folder), 'build'], { cwd: folder })),
      ),
  ]);
  if (failed) {
    console.error('✗ The tests did not run, because something before them failed.');
    return;
  }

  testsRan = true;
  const { freePort } = await import('../packages/test-environment/src/index.ts');
  // The acceptance test of S-001 knows only the applications of its time. The others need a port too.
  const env = { OFFICE_PORT: String(await freePort()), CUSTOMER_WEB_PORT: String(await freePort()) };
  // Each part starts its own PostgreSQL and its own applications on free ports.
  await Promise.all([
    ...all
      .filter((folder) => tests.get(folder).run)
      .map((folder) => part(`Tests of ${folder}`, tests.get(folder).run)),
    part('Tests of the commands', () =>
      node(['--test', ...globSync('{acceptance,scripts}/*.test.mjs', { cwd: root })], { env }),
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
await Promise.all([wanted('documents') && documents(), wanted('web') && web()]);
tidy();

if (failed) {
  console.error(`✗ The check failed${failedParts.length > 0 ? `: ${failedParts.join(', ')}` : ''}.`);
  if (testsRan)
    console.error(`  Pictures of failed browser tests: apps/*/${process.env.BUILD_FOLDER}/test-results`);
  process.exitCode = 1;
} else {
  console.log(only ? `✓ Everything in "${only}" passed.` : '✓ Everything passed.');
}
console.log('Not run: a phone or an emulator. The mobile apps come with S-003.');
