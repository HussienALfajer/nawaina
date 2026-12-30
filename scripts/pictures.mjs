// pnpm pictures <group> ... : draws both mobile apps without a phone, in seconds. The widget tests in
// packages/mobile/acceptance walk through the pages, and `picture` and `film` there leave them as files.
//
//   pnpm pictures                              the groups there are
//   pnpm pictures captain money                every state of these, by day and by night, also with the text twice as
//                                              large by day and 1.3 times by night
//   pnpm pictures captain --look day           one look of day, night, day-large and night-130: while building
//   pnpm pictures films                        every movement, frame beside frame
//   pnpm pictures films --only "the ride"      the movements (or tests) with these words in their name
//   pnpm pictures films --buttons              on a phone with Android's three buttons, whose bar is twice as high
//   pnpm pictures all
//
// They are in build/pictures/<group>: look at `sheet-…` and `film-…` first. A map there is drawn (drawn_map.dart), and
// what only a phone has is not seen: the real map, the camera, the dialler, a sound and how fast it is.
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { takeTurn } from './machine-queue.mjs';
import { flutter, flutterIsInstalled } from './mobile.mjs';
import { root } from './run.mjs';

const mobile = resolve(root, 'packages/mobile');
const out = resolve(root, 'build/pictures');
const LOOKS = {
  day: 'light, text . 1',
  night: 'dark, text . 1',
  'day-large': 'light, text . 2',
  'night-130': 'dark, text . 2',
};

const stop = (problem) => {
  console.error(`✗ ${problem}`);
  process.exit(1);
};

const groups = globSync('acceptance/*_test.dart', { cwd: mobile })
  .filter((file) =>
    /(await (picture|_?complete|film)|^ +meets)\(/m.test(readFileSync(join(mobile, file), 'utf8')),
  )
  .map((file) => basename(file, '_test.dart'))
  .sort();

let asked;
try {
  asked = parseArgs({
    allowPositionals: true,
    options: { look: { type: 'string' }, only: { type: 'string' }, buttons: { type: 'boolean' } },
  });
} catch (error) {
  stop(error.message);
}
const { look, only, buttons } = asked.values;
if (asked.positionals.length === 0) {
  console.log(`Say which: ${groups.join(', ')} or all. The head of scripts/pictures.mjs explains the rest.`);
  process.exit();
}
// `films` stands for the films of both apps.
const named = (name) =>
  name === 'all' ? groups : groups.filter((group) => group === name || group.startsWith(`${name}_`));
const unknown = asked.positionals.filter((name) => named(name).length === 0);
if (unknown.length > 0) stop(`There is no ${unknown.join(', ')}. There is: ${groups.join(', ')}, all.`);
const wanted = [...new Set(asked.positionals.flatMap(named))];
if (look && !LOOKS[look]) stop(`A look is one of: ${Object.keys(LOOKS).join(', ')}.`);
if (!flutterIsInstalled()) stop('Flutter is missing. Run `pnpm bootstrap`.');

/**
 * One at a time in a checkout. Flutter keeps what it compiled in a file named after the settings of the run, and of
 * two that write it at once one waits for ever.
 */
async function myTurn() {
  const name = `nawaina-pictures-${Buffer.from(root).toString('hex').slice(-40)}`;
  const place = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : `\0${name}`;
  for (let tried = 0; ; tried += 1) {
    const taken = await new Promise((done) => {
      const server = createServer().unref();
      server.once('error', () => done(false)).listen(place, () => done(true));
    });
    if (taken) return;
    if (tried === 0) console.log('Another `pnpm pictures` is drawing here. Waiting for it.');
    if (tried === 300) stop('The other `pnpm pictures` did not end in five minutes.');
    await sleep(1000);
  }
}
await myTurn();
// Some of them take seconds. All of them load every processor for minutes.
if (wanted.length === groups.length) await takeTurn('pnpm pictures all');

const began = Date.now();
const seconds = (from) => `${((Date.now() - from) / 1000).toFixed(0)} s`;
const words = only?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const name = words ?? (look ? LOOKS[look] : 'text . [12]|film: ');
const failed = [];
/** `films` and `all` are several groups, and a word or a look may be in some of them alone. */
let matched = 0;

/** Every file by itself, so that a group has a folder of its own. `slot` names what Flutter compiles for it. */
async function draw(group, slot, begun) {
  const started = Date.now();
  const folder = join(out, group);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const args = ['test', '--no-pub', '--reporter', 'failures-only', '--name', name];
  if (begun) args.push('--file-reporter', `json:${begun}`);
  let problem;
  await flutter([...args, `--dart-define=PICTURES_SLOT=${slot}`, `acceptance/${group}_test.dart`], {
    cwd: mobile,
    env: { PICTURES: folder, ...(buttons && { PICTURES_BUTTONS: 'yes' }) },
    longest: 10 * 60_000,
  }).catch((error) => {
    problem = error.message;
  });
  const files = readdirSync(folder).filter((file) => file.endsWith('.png'));
  const here = (file) => relative(root, join(folder, file)).replaceAll('\\', '/');
  const [sheets, films] = ['sheet-', 'film-'].map((kind) => files.filter((file) => file.startsWith(kind)));
  const movements = new Set(films.map((file) => file.replace(/-\d+\.png$/, ''))).size;
  const states = files.length - sheets.length - films.length;
  const what = [states && `${states} pictures`, movements && `${movements} movements`].filter(Boolean);
  if (/No tests (ran|match)/.test(problem ?? '')) {
    console.log(`– ${group}: nothing of what you asked for is in it`);
    return;
  }
  matched += 1;
  console.log(`${problem ? '✗' : '✓'} ${group}: ${what.join(', ') || 'nothing drawn'} (${seconds(started)})`);
  for (const file of [...sheets, ...films]) console.log(`    ${here(file)}`);
  const flashes = join(folder, 'flashes.txt');
  if (existsSync(flashes)) console.log(`  LOOK AT\n${readFileSync(flashes, 'utf8').trimEnd()}`);
  const numbers = join(folder, 'numbers.txt');
  if (existsSync(numbers)) {
    console.log(`  Numbers that changed in a movement\n${readFileSync(numbers, 'utf8').trimEnd()}`);
  }
  if (problem) failed.push(`${group}: ${problem.trim()}`);
}

// Each one needs about four processors. The first starts alone: Flutter puts the pictures and fonts of the tests
// together before its first line, and two that do it at once break each other.
const waiting = [...wanted];
const slots = Math.min(4, Math.max(1, Math.floor(availableParallelism() / 4)), waiting.length);
mkdirSync(out, { recursive: true });
const events = join(out, 'begun.json');
rmSync(events, { force: true });
let isOver = false;
const first = draw(waiting.shift(), 0, events).finally(() => {
  isOver = true;
});
while (!isOver && !(existsSync(events) && statSync(events).size > 0)) await sleep(50);
const go = async (slot) => {
  for (let group = waiting.shift(); group; group = waiting.shift()) await draw(group, slot);
};
await Promise.all([
  first.then(() => go(0)),
  ...Array.from({ length: slots - 1 }, (_, index) => go(index + 1)),
]);
rmSync(events, { force: true });

if (failed.length > 0) {
  console.error(`✗ A state or a movement is at fault:\n${failed.join('\n\n')}`);
  process.exitCode = 1;
} else if (matched === 0) stop('No test has these words or this look in its name.');
else console.log(`✓ Drawn in ${seconds(began)}: ${relative(root, out).replaceAll('\\', '/')}`);
process.exit();
