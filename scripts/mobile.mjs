// What the commands need for the mobile apps: the pinned Flutter, the Android SDK and a phone.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { output, root } from './run.mjs';

const windows = process.platform === 'win32';
const program = (path) => (windows ? `${path}.exe` : path);

export const flutterVersion = JSON.parse(readFileSync(resolve(root, '.fvmrc'), 'utf8')).flutter;
/**
 * Where FVM keeps this version too, so that whoever uses FVM has it once. A Flutter installed
 * anywhere else is never looked at.
 */
export const flutterFolder = join(
  process.env.FVM_CACHE_PATH || join(homedir(), 'fvm'),
  'versions',
  flutterVersion,
);
const dartProgram = program(join(flutterFolder, 'bin/cache/dart-sdk/bin/dart'));
const flutterProgram = join(flutterFolder, 'bin/cache/flutter_tools.snapshot');
export const flutterIsInstalled = () => existsSync(dartProgram) && existsSync(flutterProgram);

/** Google keeps no statistics about this project, and nobody needs to update Flutter by hand. */
const QUIET = ['--suppress-analytics', '--no-version-check'];

export const dart = (args, options) => output(dartProgram, args, options);

/** Flutter without its start script, which on Windows would need a shell: the program, its words and its settings. */
export function flutterProcess(args) {
  const packages = join(flutterFolder, 'packages/flutter_tools/.dart_tool/package_config.json');
  const sdk = androidSdk();
  return {
    program: dartProgram,
    args: [`--packages=${packages}`, flutterProgram, ...QUIET, ...args],
    env: { FLUTTER_ROOT: flutterFolder, ...(sdk && { ANDROID_HOME: sdk }) },
  };
}

export function flutter(args, { env, ...options } = {}) {
  const it = flutterProcess(args);
  return output(it.program, it.args, { ...options, env: { ...it.env, ...env } });
}

/** The files of the project that Git keeps or would keep, below these folders. */
export function projectFiles(...paths) {
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...paths];
  const { stdout } = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 });
  return [...new Set(stdout.split('\0'))].filter((path) => path && existsSync(resolve(root, path)));
}

const isDart = (folder) => existsSync(resolve(root, folder, 'pubspec.yaml'));
const foldersIn = (parent) =>
  readdirSync(resolve(root, parent))
    .map((name) => `${parent}/${name}`)
    .filter(isDart);
export const mobileApps = () => foldersIn('apps');
export const dartPackages = () => [...mobileApps(), ...foldersIn('packages')];

/**
 * Copies the Dart side of the project. Flutter builds beside the sources and cannot be told
 * otherwise, so a check works on a copy and leaves the project and another check alone.
 */
export async function copyMobile(folder) {
  const files = ['pubspec.yaml', 'pubspec.lock', 'analysis_options.yaml', ...projectFiles(...dartPackages())];
  for (const file of files) cpSync(resolve(root, file), resolve(folder, file));
  await flutter(['pub', 'get', '--offline', '--enforce-lockfile'], { cwd: folder });
}

export function androidSdk() {
  const usual = {
    win32: join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk'),
    darwin: join(homedir(), 'Library/Android/sdk'),
    linux: join(homedir(), 'Android/Sdk'),
  };
  // Whoever names a folder means that one, and not another one that happens to exist.
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || usual[process.platform];
  return sdk && existsSync(program(join(sdk, 'platform-tools/adb'))) ? sdk : undefined;
}

export const SDK_MISSING =
  'The Android SDK is missing, so the mobile apps cannot run on a phone. Install Android Studio from https://developer.android.com/studio, open it once and accept what it offers, then try again.';

/** An answer of a phone takes seconds, and an app of 100 MB on a slow one a minute or two. */
const PHONE_ANSWERS = 60_000;
const PHONE_INSTALLS = 5 * 60_000;

/** Talks to one phone. One that hangs is given up: its connection can break without a word, and `adb` waits for ever. */
export const adb = (serial, args, options) =>
  output(program(join(androidSdk(), 'platform-tools/adb')), [...(serial ? ['-s', serial] : []), ...args], {
    longest: args[0] === 'install' ? PHONE_INSTALLS : PHONE_ANSWERS,
    ...options,
  });

/** The phones and emulators that this computer sees: `state` is `device` when one is ready. */
export async function devices() {
  const list = await adb(undefined, ['devices', '-l']);
  return [...list.matchAll(/^(\S+)[ \t]+(device|offline|unauthorized|no permissions)\b(.*)$/gm)].map(
    ([, serial, state, rest]) => ({
      serial,
      state,
      emulator: serial.startsWith('emulator-'),
      name: (/model:(\S+)/.exec(rest)?.[1] ?? 'phone').replaceAll('_', ' '),
    }),
  );
}

/** What Flutter calls the processor of this phone. */
export async function platformOf(serial) {
  const processor = (await adb(serial, ['shell', 'getprop', 'ro.product.cpu.abi'])).trim();
  const platform = { x86_64: 'android-x64', 'arm64-v8a': 'android-arm64', 'armeabi-v7a': 'android-arm' }[
    processor
  ];
  if (!platform) throw new Error(`Flutter does not support the processor of this phone, ${processor}.`);
  return platform;
}

/** Builds an app for one processor only, which takes a third of the time. */
export async function buildApp(platform, cwd, mode, address, ...more) {
  const target = ['--target-platform', platform, `--dart-define=API_URL=${address}`, ...more];
  await flutter(['build', 'apk', `--${mode}`, ...target], { cwd });
  return resolve(root, cwd, `build/app/outputs/flutter-apk/app-${mode}.apk`);
}
