// pnpm phone customer, pnpm phone captain
// Installs an app on the connected phone or emulator and opens it. It reaches the server that
// `pnpm start` runs on this computer.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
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
import { root } from './run.mjs';

function stop(problem) {
  console.error(`✗ ${problem}`);
  process.exit(1);
}

const apps = mobileApps().map((path) => path.split('/')[1]);
const [app, flag, wanted] = process.argv.slice(2);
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
const answer = await fetch(`${address}/health`, { signal: AbortSignal.timeout(5_000) }).catch(
  () => undefined,
);
if (!answer?.ok) {
  stop(
    `The server does not answer on ${address}. Run \`pnpm start\` in another terminal, wait for "Nawaina is running" and try again.`,
  );
}

const id = `com.nawaina.${app}`;
try {
  console.log('Building the app. The first time takes some minutes.');
  const file = await buildApp(await platformOf(serial), `apps/${app}`, 'debug', address);
  console.log('Installing it. If the phone asks, accept.');
  await adb(serial, ['install', '-r', file]);
  // The server listens on this computer only. The cable carries the same address to the phone.
  await adb(serial, ['reverse', `tcp:${port}`, `tcp:${port}`]);
  await adb(serial, ['shell', 'am', 'force-stop', id]);
  await adb(serial, ['shell', 'am', 'start', '-W', '-n', `${id}/.MainActivity`]);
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
  It reaches the server through the cable. After pulling the cable out, run ${command(serial)} again.
`);
// Gradle and adb stay in the background and would keep this command waiting.
process.exit();
