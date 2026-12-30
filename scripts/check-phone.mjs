// pnpm check:phone
// Uses both mobile apps on a running emulator, with a database and a server of their own. GitHub
// runs the same command, one part per job (.github/workflows/check.yml):
//   --only captain, --only customer   the flow of that app
//   --only installed                  both apps as they are installed
//   --only rings                      an order that rings on the installed captain app
// With --iphone, on a Mac with Xcode, the flow of the apps runs on a virtual iPhone instead.
import { createHash, randomUUID } from 'node:crypto';
import { globSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { androidPhone } from './android-phone.mjs';
import { chooseIphone, flutterOnIphone, virtualIphone } from './iphone.mjs';
import { takeTurn } from './machine-queue.mjs';
import {
  androidSdk,
  buildApp,
  copyMobile,
  devices,
  flutter,
  flutterIsInstalled,
  mobileApps,
  platformOf,
  SDK_MISSING,
} from './mobile.mjs';
import { failedParts, part } from './parts.mjs';
import { buildServer, dockerProblem, node, output, root } from './run.mjs';

function stop(problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

const apps = mobileApps().map((path) => ({
  path,
  name: path.split('/')[1],
  id: `com.nawaina.${path.split('/')[1]}`,
}));
const PARTS = [...apps.map(({ name }) => name), 'installed', 'rings'];
/** The test files of the parts that install an app. A new one belongs to `installed` until it is named here. */
const RINGS = 'acceptance/phone/captain-rings.test.mjs';

const { device: wanted, only, iphone } = options();
function options() {
  const usage = `\`pnpm check:phone\` takes --device with the name that \`adb devices\` shows, and --only with one of: ${PARTS.join(', ')}. With --iphone it uses a virtual iPhone, which has no part "installed".`;
  try {
    const { values } = parseArgs({
      options: {
        device: { type: 'string' },
        only: { type: 'string' },
        iphone: { type: 'boolean', default: false },
      },
    });
    const parts = values.iphone ? PARTS.filter((name) => !['installed', 'rings'].includes(name)) : PARTS;
    if (values.only === undefined || parts.includes(values.only)) return values;
  } catch {}
  return stop(usage);
}
const runs = (part) => only === undefined || only === part;

if (!flutterIsInstalled())
  stop('Flutter is not installed in the version of this project. Run `pnpm bootstrap`.');
if (!iphone && !androidSdk()) stop(SDK_MISSING);

/** An emulator, unless a phone was named: this changes the text size and the time zone, and removes the apps. */
async function choose() {
  const ready = (await devices()).filter(({ state }) => state === 'device');
  if (wanted) {
    return ready.find(({ serial }) => serial === wanted) ?? stop(`${wanted} is not connected and ready.`);
  }
  const emulators = ready.filter(({ emulator }) => emulator);
  if (emulators.length === 1) return emulators[0];
  if (emulators.length > 1) {
    const names = emulators.map(({ serial }) => serial).join(', ');
    stop(
      `Several emulators are running (${names}). Name one: \`pnpm check:phone --device ${emulators[0].serial}\`.`,
    );
  }
  stop(
    'No emulator is running. Start one from Device Manager in Android Studio, wait until it shows its home screen and try again.' +
      (ready.length > 0
        ? ` A connected phone is left alone, because this check changes its text size and time zone for some minutes and removes the two apps. To use it all the same: \`pnpm check:phone --device ${ready[0].serial}\`.`
        : ''),
  );
}

process.env.BUILD_FOLDER = `build/check-${randomUUID().slice(0, 8)}`;
const folder = resolve(root, process.env.BUILD_FOLDER);
const pictures = join(folder, 'screenshots');
const copy = join(folder, 'mobile');
let releasePort;

const prepare = () =>
  part('Preparing the server and a copy of the apps', async () => {
    mkdirSync(pictures, { recursive: true });
    const { freePort } = await import('../packages/test-environment/src/index.ts');
    releasePort = await freePort();
    await Promise.all([buildServer(), copyMobile(copy)]);
  });

/** The two builds of an app that the last part installs. */
const addressOfBuild = () => `http://127.0.0.1:${releasePort}`;
const buildDevelopment = (app, platform) =>
  part(`${app.name}: a development build`, async () => {
    app.development ??= await buildApp(platform, join(copy, app.path), 'debug', addressOfBuild());
  });
const buildBoth = (app, platform) =>
  part(`${app.name}: a development and a release build`, async () => {
    const address = addressOfBuild();
    const cwd = join(copy, app.path);
    app.development ??= await buildApp(platform, cwd, 'debug', address);
    app.release = await buildApp(platform, cwd, 'release', address);
    const about = await output(aapt(), ['dump', 'badging', app.release]);
    app.label = /^application-label:'(.*)'$/m.exec(about)?.[1];
  });

// Docker first: without it nothing below makes sense.
const problem = await dockerProblem();
if (problem) stop(problem);
await takeTurn(`pnpm check:phone ${process.argv.slice(2).join(' ')}`);
const { serial } = iphone ? await chooseIphone(wanted).catch(({ message }) => stop(message)) : await choose();

const testInstalled = (files) =>
  node(['--test', '--test-concurrency=1', ...files], {
    env: { PHONE_SERIAL: serial, APP_PORT: String(releasePort), APPS: JSON.stringify(apps) },
  });

/** Where only one process can listen. A Mac has no such names, so there a port stands for the name. */
function placeOf(name) {
  if (process.platform === 'win32') return `\\\\.\\pipe\\${name}`;
  if (process.platform === 'linux') return `\0${name}`;
  const port = 20_000 + (createHash('sha256').update(name).digest().readUInt16BE() % 10_000);
  return { host: '127.0.0.1', port };
}

/**
 * One check for each phone: a second one would replace the apps of the first and change its screen.
 * The system gives the name back when this process ends, also when it was killed.
 */
await new Promise((done) => {
  const name = `nawaina-check-phone-${serial}`;
  createServer()
    .once('error', () =>
      stop(`Another \`pnpm check:phone\` is using ${serial}. Wait until it ends, or start a second one.`),
    )
    .listen(placeOf(name), done);
});
const {
  phone,
  faults,
  prepare: preparePhone,
  restore,
} = iphone ? await virtualIphone(serial, pictures) : await androidPhone(serial, pictures);

let environment;
let line;
async function closeEnvironment() {
  const [oldLine, oldEnvironment] = [line, environment];
  line = undefined;
  environment = undefined;
  await oldLine?.close();
  await oldEnvironment?.close();
}

/** Puts the phone back as it was, also after Ctrl+C. */
let tidied;
function tidy() {
  tidied ??= (async () => {
    const problems = [];
    const attempt = (work) => work().catch((error) => problems.push(error.message));
    for (const work of restore) await attempt(work);
    await attempt(closeEnvironment);
    if (problems.length > 0) console.error(`✗ Not everything could be put back:\n${problems.join('\n')}`);
  })();
  return tidied;
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(signal, () => tidy().then(() => process.exit(1)));

function aapt() {
  const tools = join(androidSdk(), 'build-tools');
  const newest = readdirSync(tools)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .at(-1);
  return join(tools, newest, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2');
}

try {
  await preparePhone();
  const { startTestEnvironment } = await import('../packages/test-environment/src/index.ts');
  const { startPhoneLine } = await import('../packages/test-environment/src/phone-line.ts');

  if (await prepare()) {
    for (const app of apps.filter(({ name }) => runs(name))) {
      const passed = await part(`${app.name}: the flow on the phone`, async () => {
        // One for each app: a test database ends by itself after half an hour, and the first builds
        // on a computer can take that long together.
        environment = await startTestEnvironment({ development: true, city: true });
        line = await startPhoneLine(environment, phone);
        const args = [
          ...['test', 'integration_test', '--device-id', serial, '--reporter', 'expanded'],
          `--dart-define=API_URL=http://127.0.0.1:${line.appPort}`,
          `--dart-define=CONTROL_URL=http://127.0.0.1:${line.controlPort}`,
        ];
        const cwd = join(copy, app.path);
        return iphone
          ? flutterOnIphone(args, { cwd, log: join(pictures, `flutter-${app.name}.log`) })
          : flutter(args, { cwd });
      });
      if (!passed && line) {
        console.error(
          `The requests of the app, from when the line was opened:\n${line.requests.join('\n')}\n`,
        );
      }
      await closeEnvironment();
    }
    if (!iphone && runs('installed')) {
      const platform = await platformOf(serial);
      let built = true;
      for (const app of apps) built = (await buildBoth(app, platform)) && built;
      if (built) {
        const files = globSync('acceptance/phone/*.test.mjs', { cwd: root });
        await part('The installed apps', () =>
          testInstalled(files.filter((file) => file.replaceAll('\\', '/') !== RINGS)),
        );
      }
    }
    if (!iphone && runs('rings')) {
      const captain = apps.find(({ name }) => name === 'captain');
      if (await buildDevelopment(captain, await platformOf(serial)))
        await part('An order rings on the installed captain app', () => testInstalled([RINGS]));
    }
    // Android shows no window about it during this check, so a test could pass over one.
    if (faults) {
      await part('No app of ours crashed or stopped answering', async () => {
        const found = await faults();
        if (found.length > 0) throw new Error(found.join('\n'));
      });
    }
  }
} finally {
  await tidy();
}

if (failedParts.length > 0) {
  console.error(`✗ The check on the phone failed: ${failedParts.join(', ')}.`);
  console.error(`  Pictures of the states it reached: ${process.env.BUILD_FOLDER}/screenshots`);
  process.exitCode = 1;
} else {
  console.log(
    only
      ? `✓ The part "${only}" passed on ${serial}. The other parts did not run.`
      : `✓ Both mobile apps work on ${serial}.`,
  );
  if (process.env.KEEP_PICTURES) console.log(`  Pictures: ${process.env.BUILD_FOLDER}/screenshots`);
  const built = resolve(root, 'apps/server', process.env.BUILD_FOLDER);
  const names = readdirSync(folder).filter((name) => !(name === 'screenshots' && process.env.KEEP_PICTURES));
  for (const path of [built, ...names.map((name) => join(folder, name))]) {
    // Windows keeps a file that another program has open. The next check deletes it.
    try {
      rmSync(path, { recursive: true, force: true, maxRetries: 5 });
    } catch {}
  }
}
// Gradle and adb stay in the background and would keep this command waiting.
process.exit();
