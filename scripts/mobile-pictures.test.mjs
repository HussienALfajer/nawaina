// `pnpm pictures` draws what the tests of the mobile apps see. If the tool drew nothing or missed a flash, every
// slice after it would look at pictures that say nothing. It once drew each page where the test had scrolled it to, and so
// hid a button that lay under the keyboard.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { copyMobile, flutter } from './mobile.mjs';

const copy = mkdtempSync(join(tmpdir(), 'nawaina-pictures-'));
after(() => rmSync(copy, { recursive: true, force: true, maxRetries: 5 }));

test('a state and a movement are drawn, and a movement with a flash is named', async () => {
  const folder = join(copy, 'drawn');
  mkdirSync(folder);
  await copyMobile(copy);
  await flutter(['test', '--no-pub', 'test/pictures_test.dart'], {
    cwd: join(copy, 'packages/mobile'),
    env: { PICTURES: folder },
    longest: 5 * 60_000,
  });
  const files = readdirSync(folder);
  for (const wanted of [
    /before.*\.png$/,
    /^sheet-.*\.png$/,
    /^film-it-glides-1\.png$/,
    /^film-it-flashes-1\.png$/,
  ]) {
    const file = files.find((name) => wanted.test(name));
    assert.ok(file, `${wanted} is not among ${files.join(', ')}`);
    const png = readFileSync(join(folder, file));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.ok(png.length > 1000, `${file} is empty`);
  }
  const flashes = readFileSync(join(folder, 'flashes.txt'), 'utf8').trim().split('\n');
  assert.equal(flashes.length, 1, flashes.join('\n'));
  assert.match(flashes[0], /it flashes/);

  const drawn = (name) => {
    const file = files.find((one) => new RegExp(`^day-\\d+-${name}\\.png$`).test(one));
    assert.ok(file, `${name} is not among ${files.join(', ')}`);
    return readFileSync(join(folder, file));
  };
  assert.ok(drawn('found').equals(drawn('scrolled')), 'a page is drawn where the test had scrolled it to');
  assert.ok(
    drawn('typing').equals(drawn('typing-scrolled')),
    'a field is drawn where the test had scrolled it to',
  );
  assert.ok(!drawn('found').equals(drawn('typing')), 'the keyboard is not drawn');

  const numbers = readFileSync(join(folder, 'numbers.txt'), 'utf8').trim().split('\n');
  assert.deepEqual(numbers, ['«it falls»: تنتظره منذ 74 ثانية → تنتظره منذ 0 ثانية']);
});
