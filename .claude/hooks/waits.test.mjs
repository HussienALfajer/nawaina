// node --test .claude/hooks/waits.test.mjs (also run by scripts/check.mjs)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { longestWait } from './waits.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const waits = (cases) => {
  for (const [seconds, command] of cases) assert.equal(longestWait(command), seconds, command);
};

test('adds the pauses that come one after another', () => {
  waits([
    [0, 'ls'],
    [2, 'kill 1; sleep 2; ls'],
    [35, 'sleep 5 && curl x && sleep 0.5m'],
    [45, 'Start-Sleep 5; Start-Sleep -Seconds 40'],
    [1.5, 'Start-Sleep -Milliseconds 1500'],
  ]);
});

test('counts the turns of a loop', () => {
  waits([
    [9, 'for i in 1 2 3; do curl -f x && break; sleep 3; done'],
    [150, 'for i in $(seq 1 30); do grep ok log && break; sleep 5; done'],
    [20, 'for i in {1..20}; do\n  curl -f x && break\n  sleep 1\ndone'],
    [60, 'for ((i=0; i<30; i++)); do sleep 2; done'],
    [10, 'n=0; until curl -f x; do n=$((n+1)); [ $n -ge 5 ] && break; sleep 2; done'],
    [40, 'for i in 1 2; do for j in 1 2 3 4; do sleep 5; done; done'],
    [Infinity, 'until grep -q ok log; do sleep 3; done; cat log'],
    [Infinity, 'while true; do ls; sleep 1; done'],
    [Infinity, 'while (-not (Test-Path x)) { Start-Sleep 2 }'],
    [Infinity, 'do { Start-Sleep -Seconds 5 } until (Test-Path x)'],
    [60, 'foreach ($i in 1..12) { if (Test-Path x) { break }; Start-Sleep 5 }'],
    [60, '1..12 | ForEach-Object { Start-Sleep 5 }'],
    [0, 'while read -r f; do wc -l "$f"; done < list'],
    [20, 'i=0; while [ "$i" -lt 10 ]; do sleep 2; ((i++)); done'],
    [10, '$i = 0; while ($i -lt 5) { Start-Sleep 2; $i++ }'],
  ]);
});

test('takes a number for the end of a loop only when the loop counts to it', () => {
  waits([
    [Infinity, 'until [ "$(gh run view 1 | grep -c completed)" -ge 1 ]; do sleep 20; done'],
    [Infinity, 'while [ "$(docker ps -q | wc -l)" -eq 0 ]; do sleep 20; done'],
    [Infinity, 'while [ $(grep -c done x.log) -lt 1 ]; do sleep 10; done'],
    [Infinity, 'until grep -q done x.log; do sleep 5; done'],
    [Infinity, 'until grep -q "^done" x.log\ndo\n  sleep 5\ndone'],
    [Infinity, 'until [ -f /tmp/build.done ]; do sleep 5; done'],
    [Infinity, 'while [ ! -f out/done ]; do sleep 5; done'],
    [Infinity, 'n=100; while [ $n -gt 0 ]; do sleep 5; n=$((n-1)); done'],
    [10, 'until curl x || (( i++ >= 5 )); do sleep 2; done'],
    [10, 'until curl x || [ $((i++)) -ge 5 ]; do sleep 2; done'],
    [6, 'for i in 1 2; do if a; then b; fi done; for i in 1 2 3; do { sleep 2; } done'],
    [40, 'for i in $(seq 1 20); do if grep -q done x.log; then break; fi; sleep 2; done'],
    [Infinity, 'while ((gh run list | Measure-Object).Count -gt 0) { Start-Sleep 20 }'],
    [Infinity, 'n=0; while [ $n -lt 1 ]; do sleep 10; n=$(grep -c done x.log); done'],
  ]);
});

test('sees what follows a file or a run until it ends', () => {
  waits([
    [Infinity, 'tail -f x.log'],
    [Infinity, 'tail -n 5 -F x.log | grep ok'],
    [Infinity, 'Get-Content x.log -Wait'],
    [Infinity, 'docker compose logs --follow server'],
    [Infinity, 'gh run watch 12 --exit-status'],
    [Infinity, 'gh pr checks 12 --watch'],
    [0, 'tail -n 5 x.log; gh run view 12; docker logs x'],
    [Infinity, 'if true; then tail -f x.log; fi'],
    [0, 'tail -5 a.log\nrm -rf build'],
    [0, 'git log | tail -3\ngit commit -F msg.txt'],
    [0, 'docker compose -f compose.yaml logs server'],
  ]);
});

test('knows what of a phone never ends', () => {
  waits([
    [Infinity, 'adb -s emulator-5554 logcat'],
    [Infinity, 'adb -s emulator-5554 wait-for-device shell getprop x'],
    [Infinity, 'adb logcat -v time | grep nawaina'],
    [0, 'adb -s emulator-5554 logcat -d -b events'],
    [0, 'adb -s emulator-5554 logcat -c'],
    [0, 'adb -s emulator-5554 shell getprop x'],
  ]);
});

test('is quick on a long command', () => {
  for (const word of ['docker logs ', 'tail -n ', 'gh run ', 'adb logcat ', 'until x; do ', 'if (a) { b } ']) {
    const began = performance.now();
    longestWait(word.repeat(2000));
    assert.ok(performance.now() - began < 2000, word);
  }
});

test('ends with the time limit over it, and looks inside another shell', () => {
  waits([
    [20, 'timeout 20 tail -f x.log'],
    [25, "timeout 25 bash -c 'until curl -f x; do sleep 1; done'"],
    [Infinity, "bash -c 'until curl -f x; do sleep 1; done'"],
    [120, 'timeout 2m gh run watch 12'],
    [100, 'timeout -k 5 100 tail -f x.log'],
    [10, 'timeout -s KILL 10 tail -f x.log'],
    [10, 'timeout --signal=KILL --foreground 10 tail -f x.log'],
    [Infinity, "bash <<'EOF'\nwhile true; do sleep 10; done\nEOF"],
    [92, 'bash -s <<EOF && sleep 2\nsleep 90\nEOF\nls'],
    [0, "cat > a.sh <<'EOF'\nsleep 90\nEOF"],
  ]);
});

test('knows the length of a pause that a variable gives, and takes an unknown one for long', () => {
  waits([
    [600, 'N=60; for i in $(seq 1 10); do sleep $N; done'],
    [6, 'n=2; for i in 1 2 3; do curl -f x && break; sleep "$n"; done'],
    [120, 'N=2m; sleep ${N}'],
    [12, 'for s in 1 2 4; do curl -f x && break; sleep $s; done'],
    [9, 'for s in {1..3}; do sleep $s; done'],
    [60, 'sleep $1'],
    [60, 'sleep $((RANDOM % 5))'],
    [120, 'n=1; for i in 1 2; do sleep $n; n=$((n*2)); done'],
    [45, '$n = 45; Start-Sleep -Seconds $n'],
    [0.5, '$n = 500; Start-Sleep -Milliseconds $n'],
    [60, 'Start-Sleep $n'],
  ]);
});

test('leaves text and what runs beside alone', () => {
  waits([
    [0, 'grep -rn "sleep 90" docs; echo "until x; do sleep 9; done"'],
    [0, 'git commit -m "$(cat <<\'EOF\'\nwhile true; do sleep 60; done\nEOF\n)"'],
    [0, '(sleep 60; kill 1) & ls'],
  ]);
});

test('guard-command refuses a long wait, but not in the background nor under a short limit', () => {
  const guard = (input) =>
    spawnSync(process.execPath, [join(here, 'guard-command.mjs')], {
      input: JSON.stringify({ cwd: here, tool_input: input }),
      encoding: 'utf8',
    });
  const command = 'until grep -q ok log; do sleep 3; done';
  const refused = guard({ command });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /run_in_background/);
  assert.equal(guard({ command, run_in_background: true }).status, 0);
  assert.equal(guard({ command, timeout: 30_000 }).status, 0);
  assert.equal(guard({ command, timeout: 600_000 }).status, 2);
  assert.equal(guard({ command: 'sleep 30' }).status, 0);
  assert.equal(guard({ command: 'sleep 31' }).status, 2);
});
