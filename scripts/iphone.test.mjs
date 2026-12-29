// What `pnpm check:phone --iphone` does when Flutter or the virtual iPhone gets stuck. The iPhone itself
// runs only on a Mac: at GitHub, on main.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { keepCrashes, keepQuiet, watchStart, withoutTrace } from './iphone.mjs';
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

test('the app is not started again while an attempt is running, nor after Flutter reached it meanwhile', async () => {
  let attempts = 0;
  let finish;
  const watch = watchStart({
    patience: 10,
    startAgain: () => {
      attempts += 1;
      return new Promise((done) => {
        finish = done;
      });
    },
  });
  watch.read(LAUNCH);
  while (!finish) await sleep(5);
  await sleep(100);
  assert.equal(attempts, 1);
  watch.read(REACHED);
  finish();
  await sleep(100);
  assert.equal(attempts, 1);
});

test('a flow that failed is told without what Flutter says about itself, and with every error', () => {
  const { read, text } = withoutTrace();
  read(LAUNCH, false);
  read('[        ] Waiting for VM Service port to be available...', false);
  read('', false);
  read('           and a further line of the same message', false);
  read('00:35 +3: AC-7 after a sign-in on a second phone', false);
  read("            'خالد الحسن'", false);
  read('[+1204 ms] executing: xcrun simctl terminate', false);
  read('[   +5 ms] Could not build the application for the simulator.', true);
  read('           Its second line.', true);
  read('Some tests failed.', false);
  assert.deepEqual(text().split('\n'), [
    '00:35 +3: AC-7 after a sign-in on a second phone',
    "            'خالد الحسن'",
    '[   +5 ms] Could not build the application for the simulator.',
    '           Its second line.',
    'Some tests failed.',
  ]);
});

test('whoever listens hears every line, also the last one without an end', async () => {
  const lines = [];
  await output(process.execPath, ['-e', "process.stdout.write('one\\ntwo')"], {
    onLine: (line) => lines.push(line),
  });
  assert.deepEqual(lines, ['one', 'two']);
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

test('the report of a crash during this check is kept, and nothing older or other', async (t) => {
  const folder = () => {
    const path = mkdtempSync(join(tmpdir(), 'nawaina-crash-'));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
  };
  const [reports, pictures] = [folder(), folder()];
  for (const name of ['Runner-now.ips', 'Runner-old.ips', 'other.log'])
    writeFileSync(join(reports, name), '');
  utimesSync(join(reports, 'Runner-old.ips'), 1_000, 1_000);
  await keepCrashes(pictures, Date.now() - 60_000, reports);
  assert.deepEqual(readdirSync(pictures), ['crash-Runner-now.ips']);
  await keepCrashes(pictures, 0, join(reports, 'missing'));
});

test('an iPhone starts without what the apps do not need, and keeps what it cannot start without', async () => {
  const place = mkdtempSync(join(tmpdir(), 'nawaina-quiet-'));
  try {
    await keepQuiet('0CB5E252', place);
    const file = join(place, 'com.apple.CoreSimulator.SimDevice.0CB5E252', 'disabled.plist');
    const off = [...readFileSync(file, 'utf8').matchAll(/<key>com\.apple\.(.+)<\/key>\s*<true\/>/g)].map(
      ([, name]) => name,
    );
    for (const name of ['chronod', 'PosterBoard', 'apsd']) assert.ok(off.includes(name), name);
    for (const name of ['nanoregistryd', 'sleepd', 'healthd', 'assistantd', 'locationd', 'sirittsd'])
      assert.ok(!off.includes(name), name);
  } finally {
    rmSync(place, { recursive: true });
  }
});
