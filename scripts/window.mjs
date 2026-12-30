// pnpm window : both mobile apps in a window of this computer (Windows), to try a page with the mouse. No phone, no
// server and no Docker: they stand in the invented Nawaina of the tests (packages/mobile/acceptance/window.dart),
// and what is changed in the code is in the window about a second later. Close the window to end it.
//
// The apps have no `windows` folder, because nobody gets them for Windows. So they run inside a small app that is
// written here, in build/window.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { endTurn, takeTurn } from './machine-queue.mjs';
import { flutter, flutterIsInstalled, flutterProcess } from './mobile.mjs';
import { root } from './run.mjs';

const NAME = 'nawaina_window';
/** The phone of 360 × 740, the buttons beside it, and the frame of the window. */
const SIZE = [630, 810];
const folder = resolve(root, 'build/window');

/** The small app: both packages by their folders, and otherwise the versions of the project. */
export const pubspecOf = (project, { sdk }) => `# Written by scripts/window.mjs.
name: ${NAME}
publish_to: none
environment:
  sdk: ${sdk}
dependencies:
  flutter:
    sdk: flutter
  flutter_test:
    sdk: flutter
  integration_test:
    sdk: flutter
  nawaina_mobile:
    path: ${project}/packages/mobile
dependency_overrides:
  nawaina_api_client:
    path: ${project}/packages/api-client-dart
flutter:
  uses-material-design: true
`;

/** What Flutter says while the app runs, as one of our words, or nothing. */
export function heard(line) {
  if (/^Flutter run key commands/.test(line)) return 'open';
  if (/^(Reloaded \d+|Restarted application)/.test(line)) return 'shown';
  if (/^Try performing a hot restart/.test(line)) return 'restart';
  if (/^Try again after fixing/.test(line)) return 'refused';
  return undefined;
}

/** What the apps say because no server is there, again and again. It is as it should be in the window. */
const NO_SERVER = /^(The map could not be loaded|The open connection ended): /;

const stop = (problem) => {
  console.error(`✗ ${problem}`);
  process.exit(1);
};

/** Writes the small app, or leaves the one that is there when nothing about it has changed. */
async function prepare() {
  mkdirSync(folder, { recursive: true });
  const main = join(folder, 'windows/runner/main.cpp');
  if (!existsSync(main)) {
    await flutter(['create', '--platforms=windows', `--project-name=${NAME}`, '--no-pub', '.'], {
      cwd: folder,
    });
    rmSync(join(folder, 'test'), { recursive: true, force: true });
    const text = readFileSync(main, 'utf8');
    writeFileSync(
      main,
      text
        .replace(/origin\(.*?\)/, 'origin(40, 10)')
        .replace(/size\(.*?\)/, `size(${SIZE.join(', ')})`)
        .replace(`L"${NAME}"`, 'L"Nawaina"'),
    );
  }
  const entry = pathToFileURL(resolve(root, 'packages/mobile/acceptance/window.dart')).href;
  writeFileSync(
    join(folder, 'lib/main.dart'),
    `import '${entry}' as window;\n\nFuture<void> main() => window.main();\n`,
  );
  const sdk = /^ {2}sdk: (.+)$/m.exec(readFileSync(resolve(root, 'pubspec.yaml'), 'utf8'))[1];
  const pubspec = pubspecOf(root.replaceAll('\\', '/'), { sdk });
  const lock = readFileSync(resolve(root, 'pubspec.lock'), 'utf8');
  const mark = join(folder, 'resolved');
  if (existsSync(mark) && readFileSync(mark, 'utf8') === pubspec + lock) return;
  writeFileSync(join(folder, 'pubspec.yaml'), pubspec);
  writeFileSync(join(folder, 'pubspec.lock'), lock);
  await flutter(['pub', 'get', '--offline'], { cwd: folder });
  writeFileSync(mark, pubspec + lock);
}

/** Opens it, and puts every change of the code into it until it is closed. */
async function open() {
  const began = Date.now();
  const since = (from) => `${((Date.now() - from) / 1000).toFixed(1)} s`;
  console.log('Building the window. The first time takes a minute or two, then about 20 seconds.');
  const { program, args, env } = flutterProcess(['run', '--no-pub', '--device-id=windows']);
  const app = spawn(program, args, { cwd: folder, env: { ...process.env, ...env }, windowsHide: true });
  let isOpen = false;
  let isAfresh = false;
  /** When the change that is on its way was asked for. */
  let asked = 0;
  let isAgain = false;
  let timer;
  /** One at a time: a change that comes meanwhile waits for the end of the one before. */
  const reload = () => {
    if (asked) {
      isAgain = true;
      return;
    }
    asked = Date.now();
    app.stdin.write('r');
  };
  const done = (words) => {
    console.log(`${words} (${since(asked)})`);
    asked = 0;
    if (isAgain) reload();
    isAgain = false;
  };
  const hear = (line) => {
    const word = heard(line);
    if (word === 'open') {
      isOpen = true;
      endTurn();
      console.log(`✓ The window is open (${since(began)}). Close it to end.`);
      for (const source of ['packages/mobile/lib', 'packages/mobile/acceptance']) {
        watch(resolve(root, source), { recursive: true }, (_, file) => {
          if (!file?.endsWith('.dart')) return;
          clearTimeout(timer);
          // An editor writes a file more than once.
          timer = setTimeout(reload, 300);
        });
      }
    } else if (word === 'shown') done('✓ The change is in the window');
    else if (word === 'restart') isAfresh = true;
    else if (word === 'refused') {
      if (isAfresh) app.stdin.write('R');
      else done('✗ The change has a mistake, and the window shows what was there before');
      isAfresh = false;
    } else if (!NO_SERVER.test(line) && (!isOpen || /error|exception|══/i.test(line))) console.log(line);
  };
  for (const stream of [app.stdout, app.stderr]) {
    let begun = '';
    stream.setEncoding('utf8').on('data', (text) => {
      const lines = (begun + text).split(/\r?\n/);
      begun = lines.pop();
      for (const line of lines) if (line.trim()) hear(line);
    });
  }
  await new Promise((end) => app.once('close', end));
  if (!isOpen) stop('The window did not open. Flutter says why above.');
  console.log('The window is closed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.platform !== 'win32')
    stop('The window is for Windows. `pnpm pictures` draws the pages everywhere.');
  if (!flutterIsInstalled()) stop('Flutter is missing. Run `pnpm bootstrap`.');
  await takeTurn('pnpm window');
  await prepare().catch(({ message }) => stop(message));
  await open();
  process.exit();
}
