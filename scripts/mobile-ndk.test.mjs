// GitHub downloads the NDK before Flutter is there to say which one it builds with. With another one
// Gradle would fetch the right one a second time, in the middle of the build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { flutterFolder } from './mobile.mjs';
import { root } from './run.mjs';

test('check.yml downloads the NDK that this version of Flutter builds with', () => {
  const extension = 'packages/flutter_tools/gradle/src/main/kotlin/FlutterExtension.kt';
  const wanted = /val ndkVersion: String = "([\d.]+)"/.exec(
    readFileSync(join(flutterFolder, extension), 'utf8'),
  );
  const workflow = readFileSync(resolve(root, '.github/workflows/check.yml'), 'utf8');
  assert.ok(wanted, 'Flutter names its NDK in another place now');
  assert.equal(/'ndk;([\d.]+)'/.exec(workflow)?.[1], wanted[1]);
});
