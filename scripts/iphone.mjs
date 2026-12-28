// The virtual iPhone that `pnpm check:phone --iphone` uses, on a Mac with Xcode: what a test may change
// on it, and how it gets back what it had. It shares the network of the computer, so there is no line
// to put up or to cut: packages/test-environment refuses its connections instead.
import { createWriteStream } from 'node:fs';
import { copyFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { flutter } from './mobile.mjs';
import { output } from './run.mjs';

const MINUTE = 60_000;
/** Every step ends, so that a stuck one says where it was before GitHub stops the job (40 minutes). */
const simctl = (...args) => output('xcrun', ['simctl', ...args], { longest: 3 * MINUTE });
/** Took up to 3 minutes at GitHub. */
const START = 10 * MINUTE;
/** Took 9 minutes at GitHub, the build included. */
const FLOW = 20 * MINUTE;
/** From the start of the app until Flutter reaches it. */
const REACHED = 90_000;

/** The iPhone that is named or running, or else the smallest one, which is started. */
export async function chooseIphone(wanted) {
  if (process.platform !== 'darwin') {
    throw new Error(
      'A virtual iPhone runs only on a Mac with Xcode. GitHub runs this part on every pull request that can reach it.',
    );
  }
  const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '--json'));
  const phones = Object.values(devices)
    .flat()
    .filter(({ name }) => name.startsWith('iPhone'));
  const found = wanted
    ? phones.find(({ udid }) => udid === wanted)
    : (phones.find(({ state }) => state === 'Booted') ??
      phones.find(({ name }) => /^iPhone (SE|\d+e)\b/.test(name)) ??
      phones[0]);
  if (!found) {
    throw new Error(
      wanted
        ? `${wanted} is no virtual iPhone of this Mac. \`xcrun simctl list devices available\` shows them.`
        : 'This Mac has no virtual iPhone. Open Xcode, Settings, Components, and add an iOS platform.',
    );
  }
  // Starts it when it is not running, and waits until it is ready.
  await output('xcrun', ['simctl', 'bootstatus', found.udid, '-b'], { longest: START });
  console.log(`Using the virtual ${found.name}.`);
  return { serial: found.udid };
}

/**
 * @param {string} id
 * @param {string} pictures the folder for the screenshots
 */
export async function virtualIphone(id, pictures) {
  const setting = async (name) => (await simctl('ui', id, name)).trim();
  const before = { appearance: await setting('appearance'), textSize: await setting('content_size') };
  const phone = {
    async connect() {},
    async disconnect() {},
    /** No virtual iPhone is 360 wide. The text is the largest there is, which the apps hold at twice. */
    makeSmall: async () =>
      void (await simctl('ui', id, 'content_size', 'accessibility-extra-extra-extra-large')),
    setNight: async (on) => void (await simctl('ui', id, 'appearance', on ? 'dark' : 'light')),
    async restoreScreen() {
      await simctl('ui', id, 'content_size', before.textSize);
      await simctl('ui', id, 'appearance', before.appearance);
    },
    /** Not the notifications: iOS lets only a person allow them. */
    allowEverything: async () =>
      void (await simctl('privacy', id, 'grant', 'location-always', 'com.nawaina.captain')),
    standAt: async ({ longitude, latitude }) =>
      void (await simctl('location', id, 'set', `${latitude},${longitude}`)),
    screenshot: async (name) => void (await simctl('io', id, 'screenshot', join(pictures, `${name}.png`))),
  };
  const began = Date.now();
  return {
    phone,
    async prepare() {},
    restore: [() => phone.restoreScreen(), () => keepCrashes(pictures, began)],
  };
}

/**
 * macOS writes down why an app ended, and Flutter says no more than "did not complete". Nothing in it is
 * secret: the app and its people are invented. It stands beside the pictures, which GitHub keeps after a failure.
 */
export async function keepCrashes(
  pictures,
  since,
  reports = join(homedir(), 'Library/Logs/DiagnosticReports'),
) {
  for (const name of await readdir(reports).catch(() => [])) {
    if (!name.endsWith('.ips')) continue;
    if ((await stat(join(reports, name))).mtimeMs < since) continue;
    await copyFile(join(reports, name), join(pictures, `crash-${name}`));
    console.log(`  The report of a crash was kept: crash-${name}`);
  }
}

/**
 * Flutter learns the address of the app from one line of the log, and starts the app without waiting until
 * it reads that log. On a slow computer the line is gone by then, and Flutter waits for it for ever
 * (https://github.com/flutter/flutter/issues/181771). Started again, the app prints it again. No test has
 * begun then, because the tests wait for Flutter: nothing that failed is repeated.
 * The betas after 3.50 wait for the log. This goes when the version in .fvmrc does (docs/backlog.md).
 * @param {{ startAgain: (command: string[]) => Promise<unknown>, patience?: number }} how
 */
export function watchStart({ startAgain, patience = REACHED }) {
  let timer;
  /** Changes with every stop, so that an attempt that ends after it is not followed by another. */
  let turn = 0;
  const stop = () => {
    turn += 1;
    clearTimeout(timer);
  };
  const waitFor = (command, mine) => {
    timer = setTimeout(async () => {
      console.log('  Flutter missed the start of the app. Starting the app again.');
      await startAgain(command).catch(({ message }) => console.error(`  That failed: ${message}`));
      if (mine === turn) waitFor(command, mine);
    }, patience);
  };
  /** @param {string} line of `flutter --verbose` */
  const read = (line) => {
    const command = /\bexecuting: (.*\bsimctl launch .+)$/.exec(line)?.[1].split(' ');
    if (command) {
      stop();
      command.splice(command.indexOf('launch') + 1, 0, '--terminate-running-process');
      waitFor(command, turn);
    } else if (line.includes('VM Service URL on device')) stop();
  };
  return { read, stop };
}

/**
 * What a person wants to read of `flutter --verbose`: everything but what it tells about itself. It writes
 * its errors in the same form, but to the other stream, so those are always kept.
 */
export function withoutTrace() {
  const kept = [];
  let inTrace = false;
  return {
    /** @type {(line: string, isError: boolean) => void} */
    read(line, isError) {
      if (isError) return void kept.push(line);
      // Further lines of one message are moved in as far as its first one.
      inTrace = /^\[[ +\d]*(ms)?\] /.test(line) || (inTrace && /^( {11}|\s*$)/.test(line));
      if (!inTrace) kept.push(line);
    },
    text: () => kept.join('\n').trim(),
  };
}

/**
 * `flutter test` on the virtual iPhone. Everything that it said is kept in the file `log`, which everybody
 * can read at GitHub after a failure: no secret may ever be given to this command.
 */
export async function flutterOnIphone(args, { cwd, log }) {
  const file = createWriteStream(log);
  const start = watchStart({
    startAgain: ([command, ...rest]) => output(command, rest, { longest: 3 * MINUTE }),
  });
  const readable = withoutTrace();
  try {
    await flutter(['--verbose', ...args], {
      cwd,
      longest: FLOW,
      onLine: (line, isError) => {
        file.write(`${line}\n`);
        start.read(line);
        readable.read(line, isError);
      },
    });
    return readable.text();
  } catch (error) {
    if (error.message.startsWith('Stopped after')) throw error;
    throw new Error(readable.text() || error.message);
  } finally {
    start.stop();
    await new Promise((done) => file.end(done));
  }
}
