// A real phone, for as long as somebody lends it to `pnpm try`. Two things change on it: the apps of Nawaina are
// installed, and its place is invented, for every app on it. `returnPhone` takes both back. Nothing else is touched.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { adb, devices } from './mobile.mjs';

/** The apps listen to all of them, so a real place would come in through one that was left out. */
const SOURCES = ['gps', 'network', 'fused'];
const APPS = ['com.nawaina.captain', 'com.nawaina.customer', 'com.nawaina.customer.pieces'];
/** Android's own question about a permission stands above the app that asks. */
const ASKING = ['com.google.android.permissioncontroller', 'com.android.permissioncontroller'];
const HOME = ['-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.HOME'];
const MOCK = 'com.android.shell android:mock_location';

class PhoneProblem extends Error {
  name = 'PhoneProblem';
}
export const isOurs = (name) => APPS.includes(name) || ASKING.includes(name);
/** The app that has the screen, out of the answer of `dumpsys window`. */
export const inFront = (windows) => /mCurrentFocus=Window\{\S+ \S+ ([^\s/}]+)/.exec(windows)?.[1];
/** Nobody uses the phone: its home screen is in front, or Nawaina from an earlier time. */
export function isFree(windows, home) {
  const name = inFront(windows);
  const launcher = home.trim().split('\n').at(-1).split('/')[0];
  return Boolean(name) && (name === launcher || APPS.includes(name));
}

const noteOf = (serial, folder) => join(folder, `borrowed-${serial.replaceAll(/[^\w.-]/g, '_')}.json`);
const shellOf =
  (serial) =>
  async (...args) =>
    (await adb(serial, ['shell', ...args])).trim();

async function installed(shell) {
  const all = (await shell('pm', 'list', 'packages', 'com.nawaina')).split(/\s+/);
  return APPS.filter((id) => all.includes(`package:${id}`));
}

async function inventPlace(shell) {
  await shell('appops', 'set', ...MOCK.split(' '), 'allow');
  for (const source of SOURCES) {
    await shell('cmd', 'location', 'providers', 'add-test-provider', source);
    await shell('cmd', 'location', 'providers', 'set-test-provider-enabled', source, 'true');
  }
}

export async function borrowPhone(serial, folder) {
  if (!(await devices()).some((one) => one.serial === serial && one.state === 'device'))
    throw new PhoneProblem(`${serial} is not connected and ready. Unlock it and allow USB debugging.`);
  const shell = shellOf(serial);
  // Read before anything changes: whoever has an app open there, a person or another project, is using the phone.
  const home = await shell('cmd', 'package', 'resolve-activity', '--brief', ...HOME);
  if (!isFree(await shell('dumpsys', 'window'), home))
    throw new PhoneProblem(
      `${serial} is locked, or another app is open on it, so somebody may be using it. Ask its owner. Nothing was changed.`,
    );
  const note = noteOf(serial, folder);
  // Borrowed twice, the first note is the true one.
  if (!existsSync(note)) writeFileSync(note, JSON.stringify({ apps: await installed(shell) }));
  await inventPlace(shell);
  console.log(
    `✓ ${serial} is borrowed. Its place is invented for every app until \`pnpm try return --device ${serial}\`.`,
  );
}

export async function borrowedPhone(serial, folder) {
  if (!existsSync(noteOf(serial, folder)))
    throw new PhoneProblem(
      `${serial} is a real phone, which is somebody's own. When its owner lent it for this: \`pnpm try borrow --device ${serial}\`.`,
    );
  const shell = shellOf(serial);
  let place;
  const tell = () =>
    shell(
      SOURCES.map(
        (source) =>
          `cmd location providers set-test-provider-location ${source} --location ${place.latitude},${place.longitude} --accuracy 8`,
      ).join(' && '),
    );
  /** Some phones take the invented sources away by themselves, within seconds. */
  const say = () =>
    tell().catch(async (error) => {
      if (!/is not a test provider/.test(error.message)) throw error;
      await inventPlace(shell);
      await tell();
    });
  return {
    isOurs,
    /** A satellite receiver speaks every second, also when nobody moves. */
    async standAt(next) {
      const first = !place;
      place = next;
      await say();
      if (first)
        void (async () => {
          for (;;) {
            await sleep(1_000, undefined, { ref: false });
            await say().catch(() => {});
          }
        })();
      await sleep(1_200);
    },
    /** Its owner may look at a notification or take a call: that is waited for, without touching anything. */
    async onlyOurs() {
      for (let seconds = 0; seconds < 30; seconds += 1) {
        if (isOurs(inFront(await shell('dumpsys', 'window')))) return;
        await sleep(1_000);
      }
      throw new PhoneProblem('Another app has the screen of the phone. Open Nawaina on it and try again.');
    },
  };
}

export async function returnPhone(serial, folder, port) {
  const note = noteOf(serial, folder);
  if (!existsSync(note)) throw new PhoneProblem(`${serial} was not borrowed.`);
  const { apps } = JSON.parse(readFileSync(note, 'utf8'));
  const shell = shellOf(serial);
  const problems = [];
  const attempt = (what, doing) => doing().catch(() => problems.push(what));
  for (const id of await installed(shell)) {
    await attempt(`stop ${id}`, () => shell('am', 'force-stop', id));
    if (!apps.includes(id)) await attempt(`remove ${id}`, () => adb(serial, ['uninstall', id]));
  }
  for (const source of SOURCES)
    await attempt(`its own ${source}`, () =>
      shell('cmd', 'location', 'providers', 'remove-test-provider', source),
    );
  await attempt('the permission to invent a place', () =>
    shell('appops', 'set', ...MOCK.split(' '), 'default'),
  );
  // Only the way to our server: another project may have one of its own.
  if ((await adb(serial, ['reverse', '--list'])).includes(`tcp:${port} `))
    await attempt('the way to the server', () => adb(serial, ['reverse', '--remove', `tcp:${port}`]));
  if (problems.length > 0)
    throw new PhoneProblem(
      `${serial} is not as it was: ${problems.join(', ')}. Run this again; starting the phone anew brings its own place back too.`,
    );
  rmSync(note);
  console.log(`✓ ${serial} has its own place again.`);
}
