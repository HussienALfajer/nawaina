// What `pnpm try` may see on a phone that somebody lent.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { borrowedPhone, inFront, isFree, isOurs, returnPhone } from './borrowed-phone.mjs';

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
