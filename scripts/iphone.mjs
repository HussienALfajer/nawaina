// The virtual iPhone that `pnpm check:phone --iphone` uses, on a Mac with Xcode: what a test may change
// on it, and how it gets back what it had. It shares the network of the computer, so there is no line
// to put up or to cut: packages/test-environment refuses its connections instead.
import { join } from 'node:path';
import { output } from './run.mjs';

const simctl = (...args) => output('xcrun', ['simctl', ...args]);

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
  await simctl('bootstatus', found.udid, '-b');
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
    screenshot: async (name) => void (await simctl('io', id, 'screenshot', join(pictures, `${name}.png`))),
  };
  return { phone, async prepare() {}, restore: [() => phone.restoreScreen()] };
}
