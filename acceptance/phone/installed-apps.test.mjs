// S-003, AC-7 and AC-8: the apps as they are installed, looked at from outside like a person does.
// `pnpm check:phone` builds them and says where they are.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { adb } from '../../scripts/mobile.mjs';

const { PHONE_SERIAL: serial, APP_PORT, APPS } = process.env;
/** `[{ name, id, development, release }]`: both builds were given the same address. */
const apps = JSON.parse(APPS);
const NAMES = { customer: 'نوينا', captain: 'نوينا كابتن' };
const phone = (...args) => adb(serial, args);

let requests = 0;
const server = createServer((_, response) => {
  requests += 1;
  response.writeHead(201, { 'Content-Type': 'application/json' }).end(
    JSON.stringify({
      id: '01981111-2222-7333-8444-555555555555',
      number: 12,
      app: 'customer',
      receivedAt: '2026-12-24T11:05:00.000Z',
    }),
  );
});

before(async () => {
  await new Promise((done, fail) => server.once('error', fail).listen(Number(APP_PORT), '127.0.0.1', done));
  await phone('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await phone('reverse', '--remove', `tcp:${APP_PORT}`).catch(() => {});
  for (const { id } of apps) await phone('uninstall', id).catch(() => {});
});

/** What the phone reads out to someone who does not see the screen, with its place. */
async function onScreen() {
  const xml = await phone('exec-out', 'uiautomator', 'dump', '/dev/tty').catch(() => '');
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const [, left, top, right, bottom] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node) ?? [];
    return ['text', 'content-desc']
      .map((name) => new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1])
      .filter(Boolean)
      .map((text) => ({
        text: text.replace(/[\u200e\u200f\u2066-\u2069]/g, ''),
        x: Math.round((Number(left) + Number(right)) / 2),
        y: Math.round((Number(top) + Number(bottom)) / 2),
      }));
  });
}

async function shows(text, matches = (shown) => shown.includes(text)) {
  let last = [];
  for (const deadline = Date.now() + 40_000; Date.now() < deadline; await sleep(300)) {
    last = await onScreen();
    const found = last.find((item) => matches(item.text));
    if (found) return found;
  }
  assert.fail(`«${text}» did not appear. On the screen: ${last.map((item) => item.text).join(' | ')}`);
}

async function open({ id }) {
  await phone('shell', 'am', 'force-stop', id);
  await phone('shell', 'am', 'start', '-W', '-n', `${id}/.MainActivity`);
}

async function pressTry() {
  // The whole text, because the words of the button are also inside «لم تجرّب الاتصال بعد.».
  const { x, y } = await shows('جرّب الاتصال', (shown) => shown === 'جرّب الاتصال');
  await phone('shell', 'input', 'tap', String(x), String(y));
}

for (const app of apps) {
  test(`AC-8 ${app.name}: a release build refuses the http address that a development build reaches`, async () => {
    await phone('install', '-r', app.development);
    await open(app);
    requests = 0;
    await pressTry();
    await shows('وصل طلبك وحُفظ برقم 12 عند الساعة 14:05 بتوقيت سوريا.');
    assert.equal(requests, 1);

    await phone('install', '-r', app.release);
    // Without this permission a release build reaches nothing at all, and the test proves nothing.
    const { length } = (await phone('shell', 'dumpsys', 'package', app.id)).match(
      /android\.permission\.INTERNET: granted=true/g,
    ) ?? { length: 0 };
    assert.ok(length > 0, 'the release build has no INTERNET permission');
    await open(app);
    requests = 0;
    await pressTry();
    await shows('تعذّر الوصول إلى نوينا');
    assert.equal(requests, 0, 'the release build sent a request without encryption');
  });
}

test('AC-7 both apps are installed side by side, each with its own name', async () => {
  const installed = await phone('shell', 'pm', 'list', 'packages');
  for (const app of apps) {
    assert.match(installed, new RegExp(`^package:${app.id}\\r?$`, 'm'));
    assert.equal(app.label, NAMES[app.name], 'the name under the icon');
    await open(app);
    await shows('جرّب الاتصال');
    const texts = (await onScreen()).flatMap(({ text }) => text.split('\n'));
    assert.ok(texts.includes(NAMES[app.name]), `${NAMES[app.name]} is not in ${texts.join(' | ')}`);
  }
});
