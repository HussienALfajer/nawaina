// S-014, AC-1, AC-2 and AC-5: the installed captain app on a locked phone, looked at from outside. The server is a
// small one in this process, so that the moment of the order is known. `pnpm check:phone` starts it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { adb } from '../../scripts/mobile.mjs';

const { PHONE_SERIAL: serial, APP_PORT, APPS } = process.env;
const app = JSON.parse(APPS).find(({ name }) => name === 'captain');
const phone = (...args) => adb(serial, args);
const shell = (...args) => phone('shell', ...args);

const PERSON = { firstName: 'أحمد', lastName: 'العلي', number: '+963944000123' };
const FROM = { longitude: 37.0421743, latitude: 36.5854085, name: 'مسجد قباء' };
const TO = { longitude: 37.0517722, latitude: 36.5847925, name: 'مستشفى الحكمة التخصصي' };
const uuid = (number) => `01981111-2222-7333-8444-${String(number).padStart(12, '0')}`;
const inSeconds = (seconds) => new Date(Date.now() + seconds * 1_000).toISOString();

let atWork = false;
let offer = null;
let lastOffer = null;
const positions = [];
const lines = new Set();
const work = () => ({
  ...{ now: inSeconds(0), atWork, asksIfHere: null, offer, lastOffer, ride: null },
  ...{ suspension: null, warnings: [], news: null, account: 1 },
});
const tell = () => {
  for (const line of lines) line.write(`event: state\ndata: ${JSON.stringify(work())}\n\n`);
};

const server = createServer(async (request, response) => {
  const parts = [];
  for await (const part of request) parts.push(part);
  const body = parts.length > 0 ? JSON.parse(Buffer.concat(parts).toString()) : {};
  const say = (status, answer) =>
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
  switch (`${request.method} ${request.url}`) {
    case 'POST /v1/sign-in/codes':
      return say(201, { number: PERSON.number, expiresAt: inSeconds(300) });
    case 'POST /v1/sign-in/sessions':
      return say(201, { token: 'a-token-of-a-session', person: PERSON });
    case 'GET /v1/me':
      return say(200, PERSON);
    case 'GET /v1/captain/about': {
      const car = { vehicleType: 'taxi', model: 'كيا ريو', colour: 'أصفر', plate: 'حلب 000000' };
      const office = { papers: [], portrait: null, change: null, draftKeptDays: 30, account: 1 };
      return say(200, { ...PERSON, car, ...office, nearMetres: 150, noShowMinutes: 5 });
    }
    case 'GET /v1/captain/work':
      return say(200, work());
    case 'POST /v1/captain/work':
      atWork = body.atWork;
      return say(200, work());
    case 'POST /v1/captain/position':
      positions.push(Date.now());
      return response.writeHead(204).end();
    case 'GET /v1/live':
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      lines.add(response);
      response.once('close', () => lines.delete(response));
      return tell();
    default:
      return say(404, {});
  }
});

function order(seconds) {
  const line = [FROM, TO].map(({ longitude, latitude }) => ({ longitude, latitude }));
  offer = {
    ...{ id: uuid(Date.now() % 1e12), sentAt: inSeconds(0), endsAt: inSeconds(seconds), vehicleType: 'taxi' },
    ...{ from: FROM, to: TO, note: null, price: 160_00, payment: 'cash', metres: 1510, minutes: 4 },
    ...{ metresToPickup: 850, minutesToPickup: 3, line, customer: { firstName: 'خالد', rides: 12 } },
  };
  tell();
}
function endOffer() {
  lastOffer = { id: offer.id, answer: 'expired' };
  offer = null;
  tell();
}

before(async () => {
  await new Promise((done, fail) => server.once('error', fail).listen(Number(APP_PORT), '127.0.0.1', done));
  await phone('reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`);
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await shell('input', 'keyevent', 'KEYCODE_WAKEUP').catch(() => {});
  await shell('wm', 'dismiss-keyguard').catch(() => {});
  await phone('reverse', '--remove', `tcp:${APP_PORT}`).catch(() => {});
  await phone('uninstall', app.id).catch(() => {});
});

const plain = (text) => text.replace(/[\u200e\u200f\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');

async function onScreen() {
  const xml = await phone('exec-out', 'uiautomator', 'dump', '/dev/tty').catch(() => '');
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const [, left, top, right, bottom] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node) ?? [];
    return ['text', 'content-desc', 'hint']
      .map((name) => new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1])
      .filter(Boolean)
      .map((text) => ({
        text: plain(text),
        x: Math.round((Number(left) + Number(right)) / 2),
        y: Math.round((Number(top) + Number(bottom)) / 2),
      }));
  });
}
async function shows(text, isWhole = false) {
  let last = [];
  for (const deadline = Date.now() + 40_000; Date.now() < deadline; await sleep(300)) {
    last = await onScreen();
    const found = last.find((item) => (isWhole ? item.text === text : item.text.includes(text)));
    if (found) return found;
  }
  assert.fail(`«${text}» did not appear. On the screen: ${last.map((item) => item.text).join(' | ')}`);
}
/** The one field of the page. Android before 14 does not say what it is for in this list. */
async function field() {
  const xml = await phone('exec-out', 'uiautomator', 'dump', '/dev/tty');
  const [, left, top, right, bottom] =
    /class="android\.widget\.EditText"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(xml) ??
    assert.fail('there is no field');
  return { x: (Number(left) + Number(right)) >> 1, y: (Number(top) + Number(bottom)) >> 1 };
}
async function press(text) {
  const { x, y } = await shows(text, true);
  await shell('input', 'tap', String(x), String(y));
}

/** What the phone shows of this app outside of it, also while it is locked. */
const notifications = async () => {
  const all = await shell('dumpsys', 'notification', '--noredact');
  const list = all.slice(0, all.indexOf('mArchive') > 0 ? all.indexOf('mArchive') : undefined);
  return plain(
    list
      .split('NotificationRecord(')
      .slice(1)
      .filter((record) => record.includes(`pkg=${app.id} `))
      .join('\n'),
  );
};
async function until(what, look, longest) {
  const begun = Date.now();
  for (;;) {
    const found = await look();
    if (found) return Date.now() - begun;
    assert.ok(Date.now() - begun < longest, `${what} did not come within ${longest} ms`);
    await sleep(50);
  }
}
const isAsleep = async () => /mWakefulness=(Asleep|Dozing)/.test(await shell('dumpsys', 'power'));
const lock = async () => {
  await shell('input', 'keyevent', 'KEYCODE_SLEEP');
  await until('a dark screen', isAsleep, 10_000);
  await sleep(1_500);
};

test('AC-1 AC-2 a locked phone rings with destination, fare, distance and cash within 2 seconds', async () => {
  await phone('uninstall', app.id).catch(() => {});
  await phone('install', app.development);
  await shell('am', 'force-stop', app.id);
  await shell('am', 'start', '-W', '-n', `${app.id}/.MainActivity`);
  await shows('أهلًا بك كابتن');
  const { x, y } = await field();
  await shell('input', 'tap', String(x), String(y));
  await sleep(1_000);
  await shell('input', 'text', '0944000123');
  await shows('+963 944 000 123');
  await shell('input', 'keyevent', 'KEYCODE_ESCAPE');
  await sleep(1_000);
  // An older keyboard closes with «back» alone.
  if (!(await onScreen()).some(({ text }) => text === 'أرسل الرمز')) {
    await shell('input', 'keyevent', 'KEYCODE_BACK');
    await sleep(1_000);
  }
  await press('أرسل الرمز');
  await shows('اكتب الرمز');
  await sleep(1_500);
  for (let digit = 1; digit <= 6; digit += 1) await press(String(digit));
  await shows('جهّز هاتفك للعمل');
  const names = ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'ACCESS_BACKGROUND_LOCATION'];
  for (const name of [...names, 'POST_NOTIFICATIONS'])
    await shell('pm', 'grant', app.id, `android.permission.${name}`);
  await shell('dumpsys', 'deviceidle', 'whitelist', `+${app.id}`);
  // As somebody does who allowed it in the settings of the phone and comes back.
  await shell('input', 'keyevent', 'KEYCODE_HOME');
  await sleep(1_500);
  await shell('am', 'start', '-W', '-n', `${app.id}/.MainActivity`);
  await phone('emu', 'geo', 'fix', String(FROM.longitude), String(FROM.latitude));
  await sleep(3_000);
  await press('هاتفي جاهز');
  await sleep(2_000);
  assert.equal(positions.length, 0, 'a position was sent off work');
  assert.doesNotMatch(await notifications(), /أنت في العمل/);
  await press('ابدأ العمل');
  await shows('تنتظر الطلب التالي');
  await until('the visible service', async () => (await notifications()).includes('أنت في العمل'), 10_000);
  await phone('emu', 'geo', 'fix', String(FROM.longitude + 0.0001), String(FROM.latitude));
  await until('a position', () => positions.length > 0, 20_000);

  await lock();
  await sleep(10_000);
  order(30);
  const took = await until('the order', async () => (await notifications()).includes('طلب جديد'), 2_000);
  console.log(`The locked phone rang after ${took} ms.`);
  const shown = await notifications();
  for (const part of ['مستشفى الحكمة التخصصي', '160', 'نقدًا', '850 متر'])
    assert.ok(shown.includes(part), part);
  // It lights the screen, over the lock.
  await until('a lit screen', async () => !(await isAsleep()), 5_000);
  await shows('أقبل الرحلة');
  endOffer();
  await until('silence', async () => !(await notifications()).includes('طلب جديد'), 5_000);
});

test('AC-5 the system ends the app, and at work it comes back by itself and rings', async () => {
  await lock();
  const before = lines.size;
  assert.ok(before > 0, 'the connection was there');
  const pid = (await shell('pidof', app.id)).trim();
  // As the system does when it needs the memory: the app is not asked. A phone as the shops sell it, and an emulator
  // like it, lets nobody do that from outside, but it can make the app fall over.
  await shell('su', '0', 'kill', '-9', pid).catch(() => shell('am', 'crash', app.id));
  await until('the end of the connection', () => lines.size === 0, 10_000);
  await until('a new connection', () => lines.size > 0, 60_000);
  assert.notEqual((await shell('pidof', app.id)).trim(), pid);
  order(30);
  await until('the order', async () => (await notifications()).includes('طلب جديد'), 2_000);
  endOffer();
});

test('AC-1 whoever stops working is not followed any more', async () => {
  await shell('input', 'keyevent', 'KEYCODE_WAKEUP');
  await shell('wm', 'dismiss-keyguard');
  await shell('am', 'start', '-W', '-n', `${app.id}/.MainActivity`);
  await press('أوقف العمل');
  await shows('أنت خارج العمل');
  assert.equal(atWork, false);
  await until('no service', async () => !(await notifications()).includes('أنت في العمل'), 10_000);
  const count = positions.length;
  await phone('emu', 'geo', 'fix', String(TO.longitude), String(TO.latitude));
  await sleep(15_000);
  assert.equal(positions.length, count);
});
