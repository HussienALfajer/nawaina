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
/** `run` is `adb`, or an invented phone in the tests. */
const shellOf =
  (serial, run) =>
  async (...args) =>
    (await run(serial, ['shell', ...args])).trim();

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

export async function borrowPhone(serial, folder, { run = adb, connected = devices } = {}) {
  if (!(await connected()).some((one) => one.serial === serial && one.state === 'device'))
    throw new PhoneProblem(`${serial} is not connected and ready. Unlock it and allow USB debugging.`);
  const shell = shellOf(serial, run);
  const note = noteOf(serial, folder);
  // Read before anything changes: whoever has an app open there, a person or another project, is using the phone.
  const home = await shell('cmd', 'package', 'resolve-activity', '--brief', ...HOME);
  if (!isFree(await shell('dumpsys', 'window'), home))
    throw new PhoneProblem(
      `${serial} is locked, or another app is open on it, so somebody may be using it. Ask its owner. Nothing was changed.`,
    );
  if (!existsSync(note)) {
    // Its sign-in, permissions and version could not be given back.
    const there = await installed(shell);
    if (there.length > 0)
      throw new PhoneProblem(
        `${there.join(' and ')} is on ${serial} already. Ask its owner whether it may be removed first. Nothing was changed.`,
      );
  }
  writeFileSync(note, JSON.stringify({ returning: false }));
  await inventPlace(shell);
  console.log(
    `✓ ${serial} is borrowed. Its place is invented for every app until \`pnpm try return --device ${serial}\`.`,
  );
  if ((await shell('settings', 'get', 'global', 'zen_mode')) === '0')
    console.log(
      '  Its notifications are on: one that slides in can be on a picture, or under a press. Its owner can switch on Do Not Disturb.',
    );
}

export async function borrowedPhone(serial, folder, { run = adb } = {}) {
  const note = noteOf(serial, folder);
  const isLent = () => existsSync(note) && !JSON.parse(readFileSync(note, 'utf8')).returning;
  if (!isLent())
    throw new PhoneProblem(
      `${serial} is a real phone, which is somebody's own. When its owner lent it for this: \`pnpm try borrow --device ${serial}\`.`,
    );
  const shell = shellOf(serial, run);
  let place;
  const tell = () =>
    shell(
      SOURCES.map(
        (source) =>
          `cmd location providers set-test-provider-location ${source} --location ${place.latitude},${place.longitude} --accuracy 8`,
      ).join(' && '),
    );
  /** Some phones take the invented sources away by themselves, within seconds. */
  const say = async () => {
    if (!isLent()) throw new PhoneProblem(`${serial} was given back in the meantime.`);
    await tell().catch(async (error) => {
      if (!/is not a test provider/.test(error.message) || !isLent()) throw error;
      await inventPlace(shell);
      await tell();
    });
  };
  return {
    isOurs,
    /** A satellite receiver speaks every second, also when nobody moves. */
    async standAt(next) {
      const first = !place;
      place = next;
      await say();
      if (first)
        void (async () => {
          while (isLent()) {
            await sleep(1_000, undefined, { ref: false });
            await say().catch(() => {});
          }
        })();
      await sleep(1_200);
    },
    /** A car goes by. What speaks every second takes the place along. */
    async passes(next) {
      if (!place) return this.standAt(next);
      place = next;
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

export async function returnPhone(serial, folder, port, { run = adb, pause = 2_000 } = {}) {
  const note = noteOf(serial, folder);
  if (!existsSync(note)) throw new PhoneProblem(`${serial} was not borrowed.`);
  const shell = shellOf(serial, run);
  const problems = [];
  const attempt = (what, doing) => doing().catch(() => problems.push(what));
  // A ride that still runs stops inventing places first, or it would bring them back.
  writeFileSync(note, JSON.stringify({ returning: true }));
  await sleep(pause);
  for (const id of await installed(shell))
    await attempt(`remove ${id}`, () => run(serial, ['uninstall', id]));
  // Without the permission Android ignores the removal and says nothing.
  await attempt('its own place', () => shell('appops', 'set', ...MOCK.split(' '), 'allow'));
  for (const source of SOURCES)
    await attempt(`its own ${source}`, () =>
      shell('cmd', 'location', 'providers', 'remove-test-provider', source),
    );
  if (problems.length === 0)
    await attempt('the permission to invent a place', () =>
      shell('appops', 'set', ...MOCK.split(' '), 'default'),
    );
  // Only the way to our server: another project may have one of its own.
  await attempt('the way to the server', async () => {
    if ((await run(serial, ['reverse', '--list'])).includes(`tcp:${port} `))
      await run(serial, ['reverse', '--remove', `tcp:${port}`]);
  });
  if (problems.length > 0)
    throw new PhoneProblem(
      `${serial} is not as it was: ${problems.join(', ')}. Run this again; starting the phone anew brings its own place back too.`,
    );
  rmSync(note);
  console.log(`✓ ${serial} has its own place again, and Nawaina is gone from it.`);
}
