// The Android phone or emulator that `pnpm check:phone` uses: what a test may change on it, and how it
// gets back what it had.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { adb, androidSdk } from './mobile.mjs';

/** Without animations, whatever this phone does otherwise. */
const ANIMATIONS = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];

/**
 * Android ends a program that does not answer, instead of a window about it over the app that is tested. A build
 * takes every processor, and then its own screen is the one that does not answer (GitHub, 2026-12-30). Android
 * acts on a change of it at once.
 */
const HIDE_ERRORS = 'hide_error_dialogs';
/** Ended by itself or by Android because it did not answer: `am_crash` and `am_anr` with the name of an app of ours. */
const OUR_FAULT = /\bam_(?:crash|anr)\b.*\bcom\.nawaina\./;

/**
 * @param {string} serial
 * @param {string} pictures the folder for the screenshots
 */
export async function androidPhone(serial, pictures) {
  const shell = async (...args) => (await adb(serial, ['shell', ...args])).trim();
  const before = {
    zone: await shell('getprop', 'persist.sys.timezone'),
    textSize: await shell('settings', 'get', 'system', 'font_scale'),
    // It answers "Night mode: no".
    night: (await shell('cmd', 'uimode', 'night')).split(':').at(-1).trim(),
  };
  for (const name of [...ANIMATIONS, HIDE_ERRORS])
    before[name] = await shell('settings', 'get', 'global', name);
  const setGlobal = (name, value) =>
    value === 'null'
      ? shell('settings', 'delete', 'global', name)
      : shell('settings', 'put', 'global', name, value);
  const setZone = (zone) => shell('cmd', 'alarm', 'set-timezone', zone);
  let small = false;
  let nightChanged = false;
  const restoreSize = async () => {
    await shell('wm', 'size', 'reset');
    await shell('wm', 'density', 'reset');
    if (before.textSize === 'null') await shell('settings', 'delete', 'system', 'font_scale');
    else await shell('settings', 'put', 'system', 'font_scale', before.textSize);
    small = false;
  };
  const phone = {
    connect: async (port) => void (await adb(serial, ['reverse', `tcp:${port}`, `tcp:${port}`])),
    disconnect: async (port) => void (await adb(serial, ['reverse', '--remove', `tcp:${port}`])),
    async makeSmall() {
      small = true;
      await shell('wm', 'size', '720x1280');
      await shell('wm', 'density', '320');
      await shell('settings', 'put', 'system', 'font_scale', '2.0');
    },
    async setNight(on) {
      nightChanged = true;
      await shell('cmd', 'uimode', 'night', on ? 'yes' : 'no');
    },
    async restoreScreen() {
      if (small) await restoreSize();
      // Last, so that a phone that refuses it has its size back all the same.
      if (nightChanged) await shell('cmd', 'uimode', 'night', before.night);
      nightChanged = false;
    },
    async allowEverything() {
      const id = 'com.nawaina.captain';
      const names = ['FINE_LOCATION', 'COARSE_LOCATION', 'BACKGROUND_LOCATION'].map(
        (name) => `ACCESS_${name}`,
      );
      for (const name of [...names, 'POST_NOTIFICATIONS', 'CAMERA'])
        await shell('pm', 'grant', id, `android.permission.${name}`);
      await shell('dumpsys', 'deviceidle', 'whitelist', `+${id}`);
    },
    /** Twice, because Android tells an app only about a place that has changed. */
    async standAt({ longitude, latitude }) {
      for (const off of [0.00001, 0]) {
        await adb(serial, ['emu', 'geo', 'fix', String(longitude + off), String(latitude)]);
        await new Promise((done) => setTimeout(done, 1_200));
      }
    },
    /** A car goes by: one place, and no wait. */
    passes: async ({ longitude, latitude }) =>
      void (await adb(serial, ['emu', 'geo', 'fix', String(longitude), String(latitude)])),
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
  /** By the clock of the phone, because its log is as well. */
  let since;
  return {
    phone,
    /** What ended apps of ours since `prepare`, as its log says. No window tells it any more. */
    async faults() {
      const events = await adb(serial, ['logcat', '-d', '-b', 'events', '-v', 'epoch', '-T', `${since}.000`]);
      return events.split('\n').filter((line) => OUR_FAULT.test(line));
    },
    async prepare() {
      // A test must not meet a sleeping screen.
      await shell('input', 'keyevent', 'KEYCODE_WAKEUP');
      await shell('wm', 'dismiss-keyguard');
      for (const name of ANIMATIONS) await setGlobal(name, '0');
      await setGlobal(HIDE_ERRORS, '1');
      // One that is there already stays, and this closes it.
      await shell('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS');
      since = await shell('date', '+%s');
      // Before the apps start, because a program keeps the zone it started with.
      await setZone('Asia/Tokyo');
    },
    /** Each one by itself, so that one that fails keeps none of the others back. */
    restore: [
      () => phone.restoreScreen(),
      () => setZone(before.zone),
      ...[...ANIMATIONS, HIDE_ERRORS].map((name) => () => setGlobal(name, before[name])),
    ],
  };
}
