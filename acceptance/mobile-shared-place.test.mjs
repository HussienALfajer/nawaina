// S-003, AC-7: both apps take their texts and time limits from one place. That both show them is
// proved on a phone, by the test in the integration_test folder of each app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { projectFiles } from '../scripts/mobile.mjs';

const root = resolve(import.meta.dirname, '..');
const files = projectFiles('*.dart', '*.arb')
  .filter((path) => !/\/(acceptance|test|generated)\/|\/l10n\/.*\.dart$/.test(path))
  .map((path) => ({ path, text: readFileSync(resolve(root, path), 'utf8') }));
const places = (text) => files.filter((file) => file.text.includes(text)).map(({ path }) => path);

const arb = files.find(({ path }) => path.endsWith('.arb'));
const texts = Object.entries(JSON.parse(arb.text)).filter(([id]) => !id.startsWith('@'));

test('AC-7 every text of the apps is in one place', () => {
  assert.ok(texts.length >= 12);
  for (const [, text] of texts) assert.deepEqual(places(`"${text}"`), [arb.path]);
  const arabic = files.filter(({ path, text }) => path.endsWith('.dart') && /[\u0600-\u06ff]/.test(text));
  assert.deepEqual(arabic, [], 'a text for users is written in the code');
});

test('AC-7 the slow limit and the time limit are in one place', () => {
  for (const limit of ['Duration(seconds: 3)', 'Duration(seconds: 15)']) {
    assert.equal(places(limit).length, 1, places(limit).join());
  }
});
