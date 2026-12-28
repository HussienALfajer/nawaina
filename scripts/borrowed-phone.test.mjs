// What `pnpm try` may see on a phone that somebody lent.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { borrowedPhone, borrowPhone, inFront, isFree, isOurs, returnPhone } from './borrowed-phone.mjs';

test('only Nawaina and the question about a permission are looked at', () => {
  assert.equal(isOurs('com.nawaina.captain'), true);
  assert.equal(isOurs('com.google.android.permissioncontroller'), true);
  for (const other of ['com.example.messages', 'com.nawaina.captain.other', undefined])
    assert.equal(isOurs(other), false);
});

test('the app that has the screen is read out of the windows of Android', () => {
  const focus = (window) => `  mGlobalConfig={1.0}\n  mCurrentFocus=${window}\n  mFocusedApp=x`;
  assert.equal(
    inFront(focus('Window{3f0 u0 com.nawaina.captain/com.nawaina.captain.MainActivity}')),
    'com.nawaina.captain',
  );
  assert.equal(inFront(focus('Window{3f0 u0 NotificationShade}')), 'NotificationShade');
  assert.equal(inFront(focus('null')), undefined);
});

test('a phone is borrowed only from its home screen, not from under somebody', () => {
  const home = 'priority=0 preferredOrder=0\ncom.example.launcher/.Home';
  const showing = (name) => `mCurrentFocus=Window{3f0 u0 ${name}}`;
  assert.equal(isFree(showing('com.example.launcher/com.example.launcher.Home'), home), true);
  assert.equal(isFree(showing('com.nawaina.captain/.MainActivity'), home), true);
  for (const other of ['com.example.messages/.Chat', 'NotificationShade', 'com.example.launcher.other/.A'])
    assert.equal(isFree(showing(other), home), false);
  assert.equal(isFree('mCurrentFocus=null', home), false);
});

test('a real phone that nobody lent is refused, and is not given back either', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-borrowed-'));
  await assert.rejects(borrowedPhone('INVENTED1', folder), /somebody's own/);
  await assert.rejects(returnPhone('INVENTED1', folder), /was not borrowed/);
});

/** What an Android phone answers, as far as borrowing needs it. */
function inventedPhone({ front = 'com.example.launcher/.Home', apps = [] } = {}) {
  const has = {
    apps: new Set(apps),
    sources: new Set(),
    mock: 'default',
    reverse: new Set(['3500', '13000']),
  };
  const phone = { has, front, refuses: undefined };
  phone.run = async (_, [first, ...rest]) => {
    const said = [first, ...rest].join(' ');
    if (phone.refuses?.test(said)) throw new Error('refused');
    if (first === 'uninstall') has.apps.delete(rest[0]);
    if (said === 'reverse --list') return [...has.reverse].map((one) => `UsbFfs tcp:${one} tcp:1`).join('\n');
    if (said.startsWith('reverse --remove')) has.reverse.delete(rest[1].slice(4));
    if (said.includes('resolve-activity')) return 'priority=0\ncom.example.launcher/.Home';
    if (said.endsWith('dumpsys window')) return `mCurrentFocus=Window{3f0 u0 ${phone.front}}`;
    if (said.includes('pm list')) return [...has.apps].map((id) => `package:${id}`).join('\n');
    if (said.includes('appops set')) has.mock = rest.at(-1);
    if (said.includes('add-test-provider') && has.mock === 'allow') has.sources.add(rest.at(-1));
    if (said.includes('remove-test-provider') && has.mock === 'allow') has.sources.delete(rest.at(-1));
    if (said.includes('set-test-provider-location') && has.sources.size < 3)
      throw new Error('gps provider is not a test provider');
    return '';
  };
  phone.with = {
    run: phone.run,
    connected: async () => [{ serial: 'INVENTED1', state: 'device' }],
    pause: 0,
  };
  return phone;
}
const newFolder = () => mkdtempSync(join(tmpdir(), 'nawaina-borrowed-'));

test('a phone in use, or with Nawaina on it already, is refused before anything changes', async () => {
  for (const one of [{ front: 'com.example.messages/.Chat' }, { apps: ['com.nawaina.captain'] }]) {
    const phone = inventedPhone(one);
    const folder = newFolder();
    await assert.rejects(borrowPhone('INVENTED1', folder, phone.with), /Nothing was changed/);
    assert.equal(phone.has.mock, 'default');
    assert.deepEqual(readdirSync(folder), []);
  }
});

test('a phone is given back as it was, also when it refuses at first and a ride still runs', async () => {
  const phone = inventedPhone();
  const folder = newFolder();
  await borrowPhone('INVENTED1', folder, phone.with);
  phone.has.apps.add('com.nawaina.captain');
  const riding = await borrowedPhone('INVENTED1', folder, phone.with);
  // The phone took them away by itself.
  phone.has.sources.clear();
  await riding.standAt({ latitude: 36.58, longitude: 37.04 });
  assert.equal(phone.has.sources.size, 3);

  phone.refuses = /remove-test-provider network/;
  await assert.rejects(returnPhone('INVENTED1', folder, '3500', phone.with), /its own network/);
  phone.refuses = undefined;
  await assert.rejects(riding.standAt({ latitude: 36.58, longitude: 37.04 }), /given back/);
  await returnPhone('INVENTED1', folder, '3500', phone.with);
  await assert.rejects(riding.standAt({ latitude: 36.58, longitude: 37.04 }), /given back/);

  assert.deepEqual([...phone.has.apps, ...phone.has.sources], []);
  assert.equal(phone.has.mock, 'default');
  assert.deepEqual([...phone.has.reverse], ['13000']);
  assert.deepEqual(readdirSync(folder), []);
});
