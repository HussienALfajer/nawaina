// pnpm phone customer, pnpm phone captain, pnpm phone pieces
// Installs an app on the connected phone or emulator and opens it. It reaches the server that
// `pnpm start` runs on this computer. With --build-only at the end it builds the app and leaves the phone alone.
// With --profile it is as fast as in the shops, and still says how it draws (`pnpm try lead --minutes 20`).
// `pieces` is the page with every piece of the screens; it stands
// beside the apps on the phone and needs no server.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { endTurn, takeTurn } from './machine-queue.mjs';
import {
  adb,
  androidSdk,
  buildApp,
  devices,
  flutterIsInstalled,
  mobileApps,
  platformOf,
  SDK_MISSING,
} from './mobile.mjs';
import { output, root } from './run.mjs';

function stop(problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

const PIECES = 'pieces';
const apps = [...mobileApps().map((path) => path.split('/')[1]), PIECES];
const given = process.argv.slice(2);
const buildOnly = given.includes('--build-only');
const mode = given.includes('--profile') ? 'profile' : 'debug';
const [app, flag, wanted] = given.filter((one) => one !== '--build-only' && one !== '--profile');
if (!apps.includes(app) || (flag !== undefined && !(flag === '--device' && wanted))) {
  stop(
    `Say which app: ${apps.map((name) => `\`pnpm phone ${name}\``).join(' or ')}. With several phones, add --device and its name.`,
  );
}
if (!androidSdk()) stop(SDK_MISSING);

const connected = await devices();
const ready = connected.filter(({ state }) => state === 'device');
const command = (serial) => `\`pnpm phone ${app} --device ${serial}\``;
if (wanted && !ready.some(({ serial }) => serial === wanted)) {
  const names = ready.map(({ serial, name }) => `${serial} (${name})`).join(', ') || 'nothing';
  stop(`${wanted} is not connected and ready. Ready is: ${names}.`);
}
if (!wanted && ready.length === 0) {
  if (connected.some(({ state }) => state === 'unauthorized')) {
    stop(
      'The phone waits for your permission. Unlock it, accept "Allow USB debugging" on its screen and try again.',
    );
  }
  if (connected.length > 0) {
    stop(
      'The phone is connected but does not answer. Pull the cable out and in again, or wait until the emulator shows its home screen, then try again.',
    );
  }
  stop(
    'No phone is connected. Connect one by cable and switch on USB debugging in its developer options, or start an emulator from Device Manager in Android Studio. Then try again.',
  );
}
if (!wanted && ready.length > 1) {
  stop(
    `Several phones are connected. Say which one:\n${ready.map(({ serial, name }) => `  ${name}: ${command(serial)}`).join('\n')}`,
  );
}
if (!flutterIsInstalled())
  stop('Flutter is not installed in the version of this project. Run `pnpm bootstrap`.');
const serial = wanted ?? ready[0].serial;

for (const file of ['.env', '.env.example']) {
  if (existsSync(resolve(root, file))) process.loadEnvFile(resolve(root, file));
}
const port = process.env.SERVER_PORT;
const address = `http://127.0.0.1:${port}`;
if (app !== PIECES) {
  const answer = await fetch(`${address}/health`, { signal: AbortSignal.timeout(5_000) }).catch(
    () => undefined,
  );
  if (!answer?.ok) {
    stop(
      `The server does not answer on ${address}. Run \`pnpm start\` in another terminal, wait for "Nawaina is running" and try again.`,
    );
  }
}

// The page of pieces is built out of the customer app, under a name of its own.
const [folder, id, more] =
  app === PIECES
    ? [
        'customer',
        'com.nawaina.customer.pieces',
        [
          `--target=${resolve(root, 'packages/mobile/test/pieces/main.dart')}`,
          '--android-project-arg=pieces=true',
        ],
      ]
    : [app, `com.nawaina.${app}`, []];
try {
  console.log('Building the app. The first time takes some minutes.');
  await takeTurn(`pnpm phone ${app}`);
  const file = await buildApp(await platformOf(serial), `apps/${folder}`, mode, address, ...more);
  endTurn();
  if (buildOnly) {
    console.log('✓ The app is built. Nothing was installed.');
    process.exit();
  }
  console.log('Installing it. If the phone asks, accept.');
  await adb(serial, ['install', '-r', file]);
  // The server listens on this computer only. The cable carries the same address to the phone.
  await adb(serial, ['reverse', `tcp:${port}`, `tcp:${port}`]);
  // The relay of the calls has another port each time, and only Docker knows it.
  const relay = await output('docker', ['compose', 'port', 'relay', '3478']).catch(() => '');
  const relayPort = /^127\.0\.0\.1:(\d+)$/m.exec(relay)?.[1];
  if (relayPort) await adb(serial, ['reverse', `tcp:${relayPort}`, `tcp:${relayPort}`]);
  else if (app !== PIECES) console.log('Calls inside the app will not connect: the relay does not run.');
  await adb(serial, ['shell', 'am', 'force-stop', id]);
  await adb(serial, ['shell', 'am', 'start', '-W', '-n', `${id}/com.nawaina.${folder}.MainActivity`]);
} catch (error) {
  console.error(error.message);
  stop(
    /INSTALL_FAILED_UPDATE_INCOMPATIBLE/.test(error.message)
      ? `This app is on the phone already, installed from another computer. Remove it there and run ${command(serial)} again.`
      : `The app could not be opened; the reason is above. Run ${command(serial)} again. If it repeats, copy the lines above to Claude Code.`,
  );
}
console.log(`
✓ The app is open on ${ready.find((device) => device.serial === serial).name}.
  ${
    app === PIECES
      ? 'It needs no server and stays on the phone until you remove it.'
      : `It reaches the server through the cable. After pulling the cable out, run ${command(serial)} again.`
  }
`);
// Gradle and adb stay in the background and would keep this command waiting.
process.exit();
