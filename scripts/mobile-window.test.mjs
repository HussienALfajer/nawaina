// `pnpm window` listens to what Flutter prints. With another Flutter these lines can change, and then no change of
// the code would reach the window any more.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { flutterFolder } from './mobile.mjs';
import { heard, pubspecOf } from './window.mjs';

test('the words that Flutter says while an app runs are still the ones that the window waits for', () => {
  const tools = join(flutterFolder, 'packages/flutter_tools/lib/src');
  const text = readdirSync(tools, { recursive: true })
    .filter((file) => /(run_hot|resident_runner)\.dart$/.test(file))
    .map((file) => readFileSync(join(tools, file), 'utf8'))
    .join('\n');
  for (const [words, meaning] of [
    ['Flutter run key commands.', 'open'],
    ['Restarted application in', 'shown'],
    ['Try performing a hot restart instead.', 'restart'],
    ['Try again after fixing the above error(s).', 'refused'],
  ]) {
    assert.ok(text.includes(words), `Flutter does not say «${words}» any more`);
    assert.equal(heard(words), meaning);
  }
  assert.equal(heard('Reloaded 2 of 812 libraries in 640ms.'), 'shown');
  assert.equal(heard('lib/src/app.dart:12: Error: Expected ;'), undefined);
});

test('the small app takes both packages from the project', () => {
  const pubspec = pubspecOf('D:/project', { sdk: '^3.14.0' });
  assert.match(pubspec, /nawaina_mobile:\n {4}path: D:\/project\/packages\/mobile/);
  assert.match(pubspec, /nawaina_api_client:\n {4}path: D:\/project\/packages\/api-client-dart/);
});
