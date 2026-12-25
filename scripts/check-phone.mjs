// pnpm check:phone
// Uses both mobile apps on a running emulator, with a database and a server of their own. GitHub
// runs the same command, one part per job (.github/workflows/check.yml):
//   --only captain, --only customer   the flow of that app
//   --only installed                  both apps as they are installed
//   --wait                            the emulator is still starting: build in the meantime
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, globSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import {
  adb,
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
const PARTS = [...apps.map(({ name }) => name), 'installed'];

const { device: wanted, only, wait } = options();
function options() {
  const usage = `\`pnpm check:phone\` takes --device with the name that \`adb devices\` shows, --only with one of: ${PARTS.join(', ')}, and --wait for an emulator that is still starting.`;
  try {
    const { values } = parseArgs({
      options: { device: { type: 'string' }, only: { type: 'string' }, wait: { type: 'boolean' } },
    });
    if (values.only === undefined || PARTS.includes(values.only)) return values;
  } catch {}
  return stop(usage);
}
const runs = (part) => only === undefined || only === part;

if (!flutterIsInstalled())
  stop('Flutter is not installed in the version of this project. Run `pnpm bootstrap`.');
if (!androidSdk()) stop(SDK_MISSING);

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

/** Until the emulator shows its home screen. */
async function started() {
  const minutes = 5;
  for (const deadline = Date.now() + minutes * 60_000; Date.now() < deadline; await sleep(500)) {
    const ready = (await devices()).filter(({ state }) => state === 'device');
    for (const { serial, emulator } of ready) {
      if (wanted ? serial !== wanted : !emulator) continue;
      const booted = await adb(serial, ['shell', 'getprop', 'sys.boot_completed']).catch(() => '');
      if (booted.trim() === '1') return;
    }
  }
  stop(`No emulator was ready after ${minutes} minutes. What it printed says why.`);
}

process.env.BUILD_FOLDER = `build/check-${randomUUID().slice(0, 8)}`;
const folder = resolve(root, process.env.BUILD_FOLDER);
const pictures = join(folder, 'screenshots');
const copy = join(folder, 'mobile');
/** The emulator of a computer has the processor of that computer. */
const PLATFORM = process.arch === 'arm64' ? 'android-arm64' : 'android-x64';
let releasePort;

const prepare = () =>
  part('Preparing the server and a copy of the apps', async () => {
    mkdirSync(pictures, { recursive: true });
    const { freePort } = await import('../packages/test-environment/src/index.ts');
    releasePort = await freePort();
    await Promise.all([buildServer(), copyMobile(copy)]);
  });

/** The two builds of an app that the last part installs. */
const buildBoth = (app, platform) =>
  part(`${app.name}: a development and a release build`, async () => {
    const address = `http://127.0.0.1:${releasePort}`;
    const cwd = join(copy, app.path);
    app.development = await buildApp(platform, cwd, 'debug', address);
    app.release = await buildApp(platform, cwd, 'release', address);
    const about = await output(aapt(), ['dump', 'badging', app.release]);
    app.label = /^application-label:'(.*)'$/m.exec(about)?.[1];
  });

/**
 * What can be built before there is a phone. The flow builds its app again, but only what differs.
 * One app after the other: two builds at once share the Android SDK and what Flutter adds to Gradle,
 * and one of them broke.
 */
async function ahead() {
  let built = await prepare();
  for (const app of apps) {
    if (built && runs(app.name)) {
      const first = () => buildApp(PLATFORM, join(copy, app.path), 'debug', '');
      built = await part(`${app.name}: a first build`, first);
    }
    if (built && only === 'installed') built = await buildBoth(app, PLATFORM);
  }
  return built;
}

// Docker first: without it nothing below makes sense.
const problem = await dockerProblem();
if (problem) stop(problem);
const early = wait ? ahead() : undefined;
if (wait) await started();
const { serial } = await choose();

/**
 * One check for each phone: a second one would replace the apps of the first and change its screen.
 * The system gives the name back when this process ends, also when it was killed.
 */
await new Promise((done) => {
  const name = `nawaina-check-phone-${serial}`;
  createServer()
    .once('error', () =>
      stop(
        `Another \`pnpm check:phone\` is using ${serial}. Wait until it ends, or start a second emulator.`,
      ),
    )
    .listen(process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : `\0${name}`, done);
});
const shell = async (...args) => (await adb(serial, ['shell', ...args])).trim();
const before = {
  zone: await shell('getprop', 'persist.sys.timezone'),
  textSize: await shell('settings', 'get', 'system', 'font_scale'),
};
/** Without animations, whatever this phone does otherwise. */
const ANIMATIONS = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];
for (const name of ANIMATIONS) before[name] = await shell('settings', 'get', 'global', name);
const setAnimation = (name, value) =>
  value === 'null'
    ? shell('settings', 'delete', 'global', name)
    : shell('settings', 'put', 'global', name, value);
const setZone = (zone) => shell('cmd', 'alarm', 'set-timezone', zone);
let small = false;
const phone = {
  connect: async (port) => void (await adb(serial, ['reverse', `tcp:${port}`, `tcp:${port}`])),
  disconnect: async (port) => void (await adb(serial, ['reverse', '--remove', `tcp:${port}`])),
  async makeSmall() {
    small = true;
    await shell('wm', 'size', '720x1280');
    await shell('wm', 'density', '320');
    await shell('settings', 'put', 'system', 'font_scale', '2.0');
  },
  async restoreScreen() {
    if (!small) return;
    await shell('wm', 'size', 'reset');
    await shell('wm', 'density', 'reset');
    if (before.textSize === 'null') await shell('settings', 'delete', 'system', 'font_scale');
    else await shell('settings', 'put', 'system', 'font_scale', before.textSize);
    small = false;
  },
  async screenshot(name) {
    const child = spawn(
      join(androidSdk(), 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb'),
      ['-s', serial, 'exec-out', 'screencap', '-p'],
      { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
    );
    const file = child.stdout.pipe(createWriteStream(join(pictures, `${name}.png`)));
    await new Promise((done, fail) => file.once('finish', done).once('error', fail));
  },
};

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
    await attempt(() => phone.restoreScreen());
    await attempt(() => setZone(before.zone));
    for (const name of ANIMATIONS) await attempt(() => setAnimation(name, before[name]));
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
  // A test must not meet a sleeping screen.
  await shell('input', 'keyevent', 'KEYCODE_WAKEUP');
  await shell('wm', 'dismiss-keyguard');
  for (const name of ANIMATIONS) await setAnimation(name, '0');
  // Before the apps start, because a program keeps the zone it started with.
  await setZone('Asia/Tokyo');

  const { startTestEnvironment } = await import('../packages/test-environment/src/index.ts');
  const { startPhoneLine } = await import('../packages/test-environment/src/phone-line.ts');

  if (await (early ?? prepare())) {
    for (const app of apps.filter(({ name }) => runs(name))) {
      await part(`${app.name}: the flow on the phone`, async () => {
        // One for each app: a test database ends by itself after half an hour, and the first builds
        // on a computer can take that long together.
        environment = await startTestEnvironment();
        line = await startPhoneLine(environment, phone);
        return flutter(
          [
            ...['test', 'integration_test', '--device-id', serial, '--reporter', 'expanded'],
            `--dart-define=API_URL=http://127.0.0.1:${line.appPort}`,
            `--dart-define=CONTROL_URL=http://127.0.0.1:${line.controlPort}`,
          ],
          { cwd: join(copy, app.path) },
        );
      });
      await closeEnvironment();
    }
    if (runs('installed')) {
      const platform = await platformOf(serial);
      let built = true;
      for (const app of apps) if (!app.release) built = (await buildBoth(app, platform)) && built;
      if (built) {
        await part('The installed apps', () =>
          node(['--test', ...globSync('acceptance/phone/*.test.mjs', { cwd: root })], {
            env: { PHONE_SERIAL: serial, APP_PORT: String(releasePort), APPS: JSON.stringify(apps) },
          }),
        );
      }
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
      ? `✓ The part "${only}" passed on ${serial}. The other parts did not run: ${PARTS.filter((part) => part !== only).join(', ')}.`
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
