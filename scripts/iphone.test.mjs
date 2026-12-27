// What `pnpm check:phone --iphone` does when Flutter or the virtual iPhone gets stuck. The iPhone itself
// runs only on a Mac: at GitHub, on main.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { watchStart, withoutTrace } from './iphone.mjs';
import { output } from './run.mjs';

/** As `flutter --verbose` 3.50.4 prints it on GitHub's Mac. */
const LAUNCH =
  '[  +22 ms] executing: /usr/bin/arch -arm64e xcrun simctl launch 0CB5E252 com.nawaina.customer --enable-dart-profiling --verify-entry-points';
const REACHED = '[ +310 ms] VM Service URL on device: http://127.0.0.1:59663/abc=/';

function watched(patience) {
  const started = [];
  const watch = watchStart({ patience, startAgain: async (command) => void started.push(command) });
  return { ...watch, started };
}

test('an app whose start Flutter missed is started again, the same way, until Flutter reaches it', async () => {
  const { read, started, stop } = watched(20);
  read(LAUNCH);
  while (started.length < 2) await sleep(5);
  read(REACHED);
  const { length } = started;
  await sleep(100);
  stop();
  assert.equal(started.length, length);
  assert.deepEqual(started[0], [
    ...['/usr/bin/arch', '-arm64e', 'xcrun', 'simctl', 'launch', '--terminate-running-process'],
    ...['0CB5E252', 'com.nawaina.customer', '--enable-dart-profiling', '--verify-entry-points'],
  ]);
});

test('an app that Flutter reached, or a flow that has ended, is left alone', async () => {
  const reached = watched(50);
  reached.read(LAUNCH);
  reached.read(REACHED);
  const ended = watched(50);
  ended.read(LAUNCH);
  ended.stop();
  const never = watched(50);
  never.read('[  +12 ms] executing: xcrun simctl install 0CB5E252 Runner.app');
  await sleep(200);
  assert.deepEqual([...reached.started, ...ended.started, ...never.started], []);
});

test('a flow that failed is told without what Flutter says about itself', () => {
  const said = [
    LAUNCH,
    '[        ] Waiting for VM Service port to be available...',
    '           and a second line of the same message',
    '00:35 +3: AC-7 after a sign-in on a second phone',
    "            'خالد الحسن'",
    '[+1,204 ms] executing: xcrun simctl terminate',
    'Some tests failed.',
  ];
  assert.equal(withoutTrace(said.join('\n')), [said[3], said[4], said[6]].join('\n'));
});

test('a program that never ends is stopped, and its last lines are shown, also when it left another behind', async () => {
  // The second program keeps the output open after the first one was stopped.
  const stuck = `
    const { spawn } = require('node:child_process');
    const { pid } = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { stdio: 'inherit' });
    console.log('started ' + pid);
    setTimeout(() => {}, 20000);`;
  const lines = [];
  const begun = Date.now();
  const refusal = await output(process.execPath, ['-e', stuck], {
    longest: 2_000,
    onLine: (line) => lines.push(line),
  }).catch(({ message }) => message);
  assert.ok(Date.now() - begun < 10_000);
  process.kill(Number(lines[0].slice('started '.length)));
  assert.match(refusal, /^Stopped after 2 s without an end: node/);
  assert.match(refusal, /Its last lines:\nstarted \d+$/);
});
