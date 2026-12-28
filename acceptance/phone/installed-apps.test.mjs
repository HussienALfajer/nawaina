// S-003, AC-7 and AC-8, and S-009, AC-8: the apps as they are installed, looked at from outside like a person does.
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

const PERSON = { firstName: 'خالد', lastName: 'الحسن', number: '+963944000123' };
const ANSWERS = {
  '/v1/sign-in/codes': [201, { number: PERSON.number, expiresAt: '2026-12-24T11:05:00.000Z' }],
  '/v1/sign-in/sessions': [201, { token: 'a-token-of-a-session', person: PERSON }],
  '/v1/me': [200, PERSON],
};
let requests = 0;
const server = createServer((request, response) => {
  requests += 1;
  const [status, body] = ANSWERS[request.url] ?? [404, {}];
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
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
    // An empty field has its name in the hint.
    return ['text', 'content-desc', 'hint']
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

const tap = ({ x, y }) => phone('shell', 'input', 'tap', String(x), String(y));
const press = async (text) => tap(await shows(text, (shown) => shown === text));

/** Writes the number as a person does, with the keyboard of the phone, and asks for the code. */
async function askForCode() {
  // On the number itself, and not on its country.
  const field = await shows('رقم الهاتف');
  await tap(field);
  await sleep(1_000);
  await phone('shell', 'input', 'text', '0944000123');
  // Once with the keyboard still there would cover the button on a small phone.
  await shows('+963 944 000 123');
  await phone('shell', 'input', 'keyevent', 'KEYCODE_ESCAPE');
  await sleep(1_000);
  await press('أرسل الرمز');
}

/** The page with the way out, behind a tab (S-013). A captain prepares the phone first (S-014). */
async function account({ name, id }) {
  if (name === 'customer') {
    // Android asks about the location first, over the whole page. The page is reached without it as well.
    const isRefusal = (text) => /^Don.t allow$/.test(text);
    const isTab = (text) => text === 'حسابي';
    for (let asked = 0; asked < 3; asked += 1) {
      await shows('حسابي', (text) => isTab(text) || isRefusal(text));
      // The city still covers the page at first, and the question can come a moment after it.
      await sleep(3_000);
      const refusal = (await onScreen()).find((item) => isRefusal(item.text));
      if (!refusal) break;
      await tap(refusal);
    }
  } else {
    for (const permission of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION'])
      await phone('shell', 'pm', 'grant', id, `android.permission.${permission}`);
    await phone('shell', 'pm', 'grant', id, 'android.permission.POST_NOTIFICATIONS');
    await phone('shell', 'dumpsys', 'deviceidle', 'whitelist', `+${id}`);
    const isPrepared = (text) => text === 'هاتفي جاهز';
    const page = await shows('حسابي', (text) => text === 'حسابي' || isPrepared(text));
    if (isPrepared(page.text)) {
      await sleep(3_000);
      await press(page.text);
    }
  }
  await press('حسابي');
  await shows('تسجيل الخروج');
}

for (const app of apps) {
  test(`S-009 AC-8 ${app.name}: who came in is still in after the app was closed, without internet`, async () => {
    await phone('install', '-r', app.development);
    await open(app);
    await askForCode();
    await shows('اكتب الرمز');
    await sleep(1_500);
    for (let digit = 1; digit <= 6; digit += 1) {
      await press(String(digit));
    }
    await account(app);
    await phone('reverse', '--remove', `tcp:${APP_PORT}`);
    try {
      await open(app);
      await account(app);
      await shows('خالد الحسن');
    } finally {
      await phone('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
    }
  });

  test(`S-009 AC-8 ${app.name}: Android backs up nothing and moves nothing to another phone`, async () => {
    for (const build of [app.development, app.release]) {
      await phone('install', '-r', build);
      const about = await phone('shell', 'dumpsys', 'package', app.id);
      const flags = /^\s+flags=\[ (.*) \]/m.exec(about)?.[1].split(' ') ?? [];
      assert.ok(flags.includes('HAS_CODE'), `the flags were not read: ${flags}`);
      assert.ok(!flags.includes('ALLOW_BACKUP'), flags.join(' '));
    }
  });

  test(`AC-8 ${app.name}: a release build refuses the http address that a development build reaches`, async () => {
    await phone('uninstall', app.id).catch(() => {});
    await phone('install', app.development);
    await open(app);
    requests = 0;
    await askForCode();
    await shows('اكتب الرمز');
    assert.equal(requests, 1);

    await phone('install', '-r', app.release);
    // Without this permission a release build reaches nothing at all, and the test proves nothing.
    const { length } = (await phone('shell', 'dumpsys', 'package', app.id)).match(
      /android\.permission\.INTERNET: granted=true/g,
    ) ?? { length: 0 };
    assert.ok(length > 0, 'the release build has no INTERNET permission');
    await open(app);
    requests = 0;
    await askForCode();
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
    // The whole text: the greeting of the captains begins with that of the customers.
    await shows('أهلًا بك', (shown) => shown === (app.name === 'captain' ? 'أهلًا بك كابتن' : 'أهلًا بك'));
  }
});
