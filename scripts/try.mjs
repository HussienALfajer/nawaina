// pnpm try <what> ... : an emulator and an invented customer, driven from the command line, for `/verify`.
// It needs `pnpm start` running, with its output in build/try/start.log. Pictures and what it remembers stay in
// build/try. A real phone is somebody's own: it has to be borrowed first, and given back at the end.
//
//   pnpm try borrow --device <serial>          before the apps are installed: from now on its place is invented
//   pnpm try return --device <serial>          its own place again, and the apps of Nawaina are gone
//   pnpm try enter --device emulator-5580      the captain app: from the number to work
//   pnpm try ride --device emulator-5580       one whole ride with a picture of every state, and one sheet of all
//   pnpm try ride --device … --offline         the same without internet from the arrival to the cash; the receipt is
//                                              looked at again when the internet is back
//   pnpm try ride --device … --asked           the same while a shop asks: the order takes the place of its question
//   pnpm try lead --device emulator-5580       a drive to the customer that is led turn by turn, with a picture of every
//                                              state: another street, without internet, the whole way
//   pnpm try lead --device … --minutes 20      a long drive, and how many frames were lost. For numbers that count, build
//                                              the app with `pnpm phone captain --device … --profile`
//   pnpm try phone --device … dump, tap <text>, has <text>, digits <n>, type <latin>, key <name>, shot <name>,
//                                              at <longitude,latitude>, cut, back, sleep <seconds>: any number of them
//   pnpm try customer order [<from> <to>] | get | cancel | complain <amount paid> [<words>] | lose <words>
//                     | ask <METHOD> <path> [<json>]   complain and lose are about the newest ride that has ended
//   pnpm try shop top-up <pounds> | cancel   an invented shop takes cash of the captain of --captain, or takes it back
//   pnpm try money --device emulator-5580      the captain app at work: the question of a shop put aside, answered and taken
//                                              back, the balance and where to pay, with a picture of every state. Where to pay
//                                              is there only after `pnpm try terms 200`: nobody needs a top-up while it is free
//   pnpm try money --device … --offline        a question that cannot be answered without internet, and then can
//   pnpm try terms <pounds> | free             from this moment each ride costs a commission, and orders pause that many
//                                              pounds below zero; or nothing is taken. Without the seven days of notice
//   pnpm try commission --device emulator-5580 the captain app at work with nothing on the balance: a ride that costs, the
//                                              pause and its end, the balance and the earnings. Before `pnpm try money`
//   pnpm try correct --device emulator-5580    the captain app at work: a customer who paid less is reported and the team says
//                                              yes, cash comes back and is taken back, and the lines of the balance. It
//                                              begins with `terms 200` and a top-up of 300
//   pnpm try alarm --device emulator-5580      the button of emergencies in the captain app, at work or on a ride: the
//                                              dialler opens with a number that reaches nobody, the phone moves behind it,
//                                              and the page stands there afterwards. The panel then shows a place that moved
//   pnpm try alarm --device … --app customer   the same in the customer app, which has to be signed in already
//   pnpm try alarm --device … --offline        the same without internet, and then with it
//   pnpm try team yes | no | payout <pounds> | cancel   what the office does about the captain of --captain
//   pnpm try sheet <name> <picture> ...        pictures side by side
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect as connectTo, createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { androidPhone } from './android-phone.mjs';
import { borrowedPhone, borrowPhone, returnPhone } from './borrowed-phone.mjs';
import { databaseUrl, routingUrl, setting } from './environment.mjs';
import { adb } from './mobile.mjs';
import { buildServer, node, output, root, serverBuild } from './run.mjs';

const HELP =
  'Say what: `pnpm try borrow|return|enter|ride|lead|terms|commission|money|correct|alarm|phone|customer|shop|team|sheet`. The head of scripts/try.mjs explains each.';
const folder = resolve(root, 'build/try');
const picture = (name) => join(folder, `${name}.png`);
mkdirSync(folder, { recursive: true });

class Stop extends Error {}
const stop = (problem) => {
  throw new Stop(problem);
};

const texts = JSON.parse(readFileSync(resolve(root, 'packages/mobile/lib/src/l10n/app_ar.arb'), 'utf8'));
/** An invented captain, whom no other script signs in. */
const CAPTAIN = '0933000456';
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    device: { type: 'string' },
    captain: { type: 'string', default: CAPTAIN },
    offline: { type: 'boolean', default: false },
    asked: { type: 'boolean', default: false },
    app: { type: 'string', default: 'captain' },
    minutes: { type: 'string' },
  },
});
const [what, ...rest] = positionals;
const port = setting('SERVER_PORT');

// ---- The phone

/** Marks that turn the direction of a text, and spaces that do not break, are not on anybody's screen. */
const plain = (text) =>
  text
    .replaceAll('&#10;', ' ')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/[\u200e\u200f\u2066-\u2069]/g, '')
    .replaceAll('\u00a0', ' ');

async function openPhone() {
  const serial = values.device ?? stop('Say which phone: --device emulator-5580.');
  const { phone } = await androidPhone(serial, folder);
  const borrowed = serial.startsWith('emulator-') ? undefined : await borrowedPhone(serial, folder);
  if (borrowed) {
    phone.standAt = borrowed.standAt;
    phone.passes = (place) => borrowed.passes(place);
    const { screenshot } = phone;
    phone.screenshot = async (name) => {
      await borrowed.onlyOurs();
      await screenshot(name);
    };
  }
  const shell = (...args) => adb(serial, ['shell', ...args]);
  /** A call can come at any moment, and what is meant for Nawaina must not answer it. */
  async function input(...args) {
    await borrowed?.onlyOurs();
    await shell('input', ...args);
  }

  /** Every text on the screen with its middle. */
  async function look() {
    const page = await adb(serial, ['exec-out', 'uiautomator', 'dump', '/dev/tty']).catch(() => '');
    return [...page.matchAll(/<node [^>]*>/g)].flatMap(([one]) => {
      // What else is on a borrowed phone is neither read, printed nor tapped.
      if (borrowed && !borrowed.isOurs(/ package="([^"]*)"/.exec(one)?.[1])) return [];
      const box = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(one)?.slice(1).map(Number);
      return ['text', 'content-desc', 'hint'].flatMap((name) => {
        const text = plain(new RegExp(` ${name}="([^"]*)"`).exec(one)?.[1] ?? '');
        return box && text ? [{ text, x: (box[0] + box[2]) >> 1, y: (box[1] + box[3]) >> 1 }] : [];
      });
    });
  }
  /** The text that is whole the same comes first; otherwise one that begins with it, and then one that holds it. */
  const among = (all, text) =>
    all.find((one) => one.text === text) ??
    all.find((one) => one.text.startsWith(text)) ??
    all.find((one) => one.text.includes(text));
  async function has(wanted, seconds = 20) {
    const any = [wanted].flat();
    const until = Date.now() + seconds * 1_000;
    let all = [];
    while (Date.now() < until) {
      all = await look();
      for (const text of any) {
        const found = among(all, text);
        if (found) return { ...found, wanted: text };
      }
      await sleep(300);
    }
    const seen = all.map(({ text }) => text).join(' | ') || 'nothing';
    return stop(`«${any.join('» or «')}» did not come within ${seconds} s. On the screen: ${seen}`);
  }
  async function tap(text, seconds) {
    const { x, y } = await has(text, seconds);
    await input('tap', String(x), String(y));
  }
  return {
    ...{ serial, borrowed, phone, shell, input, look, has, tap },
    async digits(number) {
      // The keys stand still, so one look is enough for all of them: each look takes about two seconds.
      await has('0');
      const keys = await look();
      for (const digit of number) {
        const { x, y } = keys.find(({ text }) => text === digit) ?? stop(`There is no key ${digit}.`);
        await input('tap', String(x), String(y));
      }
    },
    connect: () => phone.connect(port),
    cut: () => phone.disconnect(port),
  };
}

/**
 * A line to the server that can really be cut. Taking the way of `adb reverse` away leaves the connections that are
 * open, and the app has one open all the time.
 */
async function openLine({ serial, borrowed, shell }, app = 'captain') {
  const open = new Set();
  let isCut = false;
  const line = createServer((phone) => {
    // The app may be gone already when it is refused.
    phone.on('error', () => phone.destroy());
    if (isCut) return phone.destroy();
    const server = connectTo(Number(port), '127.0.0.1');
    for (const [one, other] of [
      [phone, server],
      [server, phone],
    ]) {
      open.add(one);
      one
        .on('error', () => one.destroy())
        .on('close', () => {
          open.delete(one);
          other.destroy();
        })
        .pipe(other);
    }
  });
  await new Promise((done) => line.listen(0, '127.0.0.1', done));
  await adb(serial, ['reverse', `tcp:${port}`, `tcp:${line.address().port}`]);
  // The connections from before go another way, and end with the app. At work it goes on where it was.
  await borrowed?.onlyOurs();
  await shell('am', 'force-stop', `com.nawaina.${app}`);
  // Not `monkey`, which switches the turning of the screen on for good.
  await shell('am', 'start', '-n', `com.nawaina.${app}/com.nawaina.${app}.MainActivity`);
  const cut = () => {
    isCut = true;
    for (const one of open) one.destroy();
  };
  return {
    cut,
    mend: () => {
      isCut = false;
    },
    /** Afterwards the app reaches the server without this program. */
    async close() {
      cut();
      line.close();
      await adb(serial, ['reverse', `tcp:${port}`, `tcp:${port}`]);
    },
  };
}

/** The last code that `pnpm start` has printed for this number. */
async function codeFor(number) {
  const log = join(folder, 'start.log');
  if (!existsSync(log))
    stop('There is no build/try/start.log. Start with `pnpm start > build/try/start.log`.');
  for (let tries = 0; tries < 40; tries += 1) {
    const lines = readFileSync(log, 'utf8').split('\n');
    const line = lines.findLast((one) => one.includes(`Code for +963${number.slice(1)} in the captain app`));
    const code = /(\d+)\s*$/.exec(line ?? '')?.[1];
    if (code) return code;
    await sleep(250);
  }
  return stop(
    `No code for ${number} was printed. A number gets five a day: take another one with --captain.`,
  );
}

/** The captain app is installed (`pnpm phone captain`) and open. Afterwards the captain waits for an order. */
async function enter() {
  const { borrowed, phone, shell, input, has, tap, connect, digits } = await openPhone();
  await connect();
  // An emulator stands somewhere already.
  if (borrowed) await phone.standAt((await twoPlaces())[0]);
  await phone.allowEverything();
  // Not its button: on a phone the keyboard opens by itself and covers it.
  // Older Android does not say the name of an empty field, but everyone says the button.
  const steps = [texts.numberFirst, texts.phoneReady, texts.startWork, texts.waitForNext];
  for (;;) {
    const { wanted } = await has(steps, 40);
    if (wanted === texts.waitForNext) return console.log('✓ The captain is at work.');
    if (wanted === texts.numberFirst) {
      const field = await has('+963');
      const { width } = await sizeOf(shell);
      await input('tap', String(width >> 1), String(field.y));
      await input('text', values.captain);
      // The keyboard covers the button.
      await input('keyevent', 'BACK');
      await tap(texts.sendCode);
      await sleep(1_500);
      await digits(await codeFor(values.captain));
      steps.shift();
    } else {
      await tap(wanted);
      await sleep(1_500);
    }
  }
}
const sizeOf = async (shell) => {
  const [, width, height] = /(\d+)x(\d+)\s*$/.exec((await shell('wm', 'size')).trim()) ?? [];
  return { width: Number(width), height: Number(height) };
};

// ---- The customer

const kept = join(folder, 'people.json');
/** Skips the notice that captains get, which only the owner of the database can do. */
async function terms(margin) {
  const amount = margin === 'free' ? margin : String(Number(margin) * 100);
  if (process.env.DATABASE_URL) stop('`pnpm try terms` is only for the database of this computer.');
  if (!process.env.BUILD_FOLDER) await buildServer();
  await node([`${serverBuild()}/play-prepare.js`, 'terms', amount], {
    cwd: 'apps/server',
    env: {
      ...process.env,
      ...{
        NAWAINA_DEVELOPMENT: 'true',
        DATABASE_URL: databaseUrl('nawaina_owner', 'POSTGRES_OWNER_PASSWORD'),
      },
    },
  });
}

/** The invented owner in the office. The server tells the phone, as if somebody had pressed it in the panel. */
async function team([does, pounds]) {
  if (!process.env.DATABASE_URL) process.env.NAWAINA_DEVELOPMENT ??= 'true';
  if (!process.env.BUILD_FOLDER) await buildServer();
  const number = `+963${values.captain.slice(1)}`;
  const amount = does === 'payout' ? [String(Number(pounds) * 100)] : [];
  await node([`${serverBuild()}/play-prepare.js`, 'team', number, does ?? '', ...amount], {
    cwd: 'apps/server',
    env: {
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL || databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD'),
    },
  });
}

/** Invented people who are signed in, as `pnpm play` makes them. */
async function people() {
  if (!process.env.DATABASE_URL) process.env.NAWAINA_DEVELOPMENT ??= 'true';
  process.env.DATABASE_URL ||= databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD');
  if (!process.env.BUILD_FOLDER) await buildServer();
  process.env.ROUTING_URL ||= await routingUrl();
  const said = await node([`${serverBuild()}/play-prepare.js`], { cwd: 'apps/server' });
  const made = said.trim().split('\n').at(-1);
  writeFileSync(kept, made);
  return JSON.parse(made);
}
let world = existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : undefined;
// Kept by a version that made no shops yet.
if (!world?.agents) world = undefined;

async function ask(method, path, body, of = () => ({ Authorization: `Bearer ${world.customers[0].token}` })) {
  world ??= await people();
  const send = () =>
    fetch(`http://127.0.0.1:${port}/v1/${path}`, {
      method,
      headers: {
        ...of(),
        ...(method !== 'GET' && { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() }),
      },
      ...(method !== 'GET' && { body: JSON.stringify(body ?? {}) }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => stop('Nawaina does not answer. Run `pnpm start` first and leave it open.'));
  let answer = await send();
  // Another database, or somebody who signed this customer out.
  if (answer.status === 401) {
    world = await people();
    answer = await send();
  }
  const text = await answer.text();
  if (!answer.ok) stop(`${method} ${path} was answered with ${answer.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}
const current = async () => (await ask('GET', 'rides/current')).ride;
const point = (text) => {
  const [longitude, latitude] = text.split(',').map(Number);
  return { longitude, latitude };
};
async function order(from, to) {
  const quote = await ask('POST', 'quotes', { from, to, vehicleType: 'taxi' });
  return ask('POST', 'rides', { quoteId: quote.id });
}
/** Two places of the city, not too far from each other. */
async function twoPlaces() {
  world ??= await people();
  const [from, ...others] = world.places;
  const far = (one) => Math.hypot(one.longitude - from.longitude, one.latitude - from.latitude);
  const to = others.sort((one, other) => far(one) - far(other)).find((one) => far(one) > 0.008);
  return [from, to ?? stop('The city has too few places. `pnpm start` brings them.')].map(
    ({ longitude, latitude }) => ({ longitude, latitude }),
  );
}

async function customer([first, ...more]) {
  if (first === 'order') {
    const [from, to] = more.length === 2 ? more.map(point) : await twoPlaces();
    console.log(JSON.stringify(await order(from, to)));
  } else if (first === 'get') console.log(JSON.stringify(await current()));
  else if (first === 'cancel') await ask('POST', `rides/${(await current()).id}/cancel`);
  else if ((first === 'complain' && Number(more[0]) > 0) || (first === 'lose' && more[0])) {
    const { rides } = await ask('GET', 'rides');
    const { id } =
      rides.find(({ helpUntil }) => helpUntil) ?? stop('No ride of the last days can be asked about.');
    const [what, body] =
      first === 'lose'
        ? ['lost-item', { words: more.join(' ') }]
        : [
            'complaint',
            { kind: 'paid_more', paid: Number(more[0]) * 100, words: more.slice(1).join(' ') || null },
          ];
    console.log(JSON.stringify(await ask('POST', `rides/${id}/${what}`, body)));
  } else if (first === 'ask' && more.length >= 2)
    console.log(JSON.stringify(await ask(more[0], more[1], more[2] && JSON.parse(more[2]))));
  else stop('`pnpm try customer` takes order, get, cancel, complain, lose or ask.');
}

// ---- A shop that takes cash

const asShop = (method, path, body) =>
  ask(method, `agent/${path}`, body, () => ({ Cookie: `__Host-nawaina-agent=${world.agents[0].token}` }));
async function topUp(pounds) {
  const { captain } = await asShop('POST', 'captains', { number: `+963${values.captain.slice(1)}` });
  if (!captain) stop(`Nobody has the number ${values.captain}. \`pnpm captain:add\` adds this captain.`);
  return asShop('POST', 'top-ups', { captainId: captain.id, amount: Number(pounds) * 100 });
}
async function takeBack() {
  const { topUps } = await asShop('GET', 'home');
  const one =
    topUps.find(({ state }) => state === 'waiting') ?? stop('Nothing waits for an answer at this shop.');
  await asShop('POST', `top-ups/${one.id}/cancel`);
}
async function shop([first, pounds]) {
  if (first === 'top-up' && Number(pounds) > 0) console.log(JSON.stringify(await topUp(pounds)));
  else if (first === 'cancel') await takeBack();
  else stop('`pnpm try shop` takes top-up with an amount, or cancel.');
}

/** The captain is at work (`pnpm try enter`) and nobody orders meanwhile. */
async function money() {
  const opened = await openPhone();
  const { borrowed, phone, has, tap, connect } = opened;
  const taken = [];
  const shot = async (name) => {
    await sleep(1_200);
    const file = `money-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  await connect();
  if (borrowed) await phone.standAt((await twoPlaces())[0]);
  if (values.offline) return await withoutInternet();
  await has(texts.waitForNext, 40);
  await topUp(300);
  await has(texts.didYouPay);
  await shot('question');
  await tap(texts.close);
  await has('300');
  await shot('put-aside');
  await tap(texts.didYouPayAmount.split('{')[0].trim());
  await has(texts.didYouPay);
  await tap(texts.yesPaid.split('{')[0].trim());
  await has(texts.topUpArrived);
  await shot('arrived');
  await tap(texts.done);
  await topUp(200);
  await has(texts.didYouPay);
  await takeBack();
  await has(texts.shopTookItBack);
  await shot('taken-back');
  await tap(texts.done);
  await tap(texts.myBalance);
  await has(texts.howToTopUp);
  await shot('balance');
  await tap(texts.howToTopUp);
  await has(texts.payStep1);
  await shot('where-to-pay');
  await tap(texts.close);
  await sheet('money', taken);

  async function withoutInternet() {
    const line = await openLine(opened);
    try {
      await has(texts.waitForNext, 40);
      await topUp(150);
      await has(texts.didYouPay);
      line.cut();
      await has(texts.answerNeedsInternet, 60);
      await shot('offline-question');
      await tap(texts.waitsForInternet);
      await has(texts.answerNeedsInternet);
      await shot('offline-pressed');
      const { topUps } = await asShop('GET', 'home');
      if (topUps[0].state !== 'waiting') stop(`The shop reads «${topUps[0].state}» before anybody answered.`);
      line.mend();
      await has(texts.answerAfterPaying.split('{')[0].trim(), 60);
      await tap(texts.yesPaid.split('{')[0].trim());
      await has(texts.topUpArrived);
      await shot('online-arrived');
      await tap(texts.done);
      await sheet('money-offline', taken);
    } finally {
      await line.close();
    }
  }
}

/** One ride takes the balance to the margin, and a top-up brings the orders back. */
async function commission() {
  await terms('5');
  await ride('commission-ride');
  const { phone, has, tap, connect } = await openPhone();
  const taken = [];
  const shot = async (name) => {
    await sleep(1_200);
    const file = `commission-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  await connect();
  await has(texts.ordersStopped, 40);
  await shot('paused');
  await tap(texts.myBalance);
  await has(texts.ordersStopped);
  await shot('balance-paused');
  await tap(texts.commissionFrom.replace('{rate}', '10%').split('{')[0].trim());
  await has(texts.takenFromBalance);
  await shot('one-commission');
  await tap(texts.close);
  await tap(texts.back);
  await topUp(300);
  await has(texts.didYouPay);
  await tap(texts.yesPaid.split('{')[0].trim());
  await has(texts.topUpArrived);
  await tap(texts.done);
  await has(texts.waitForNext, 30);
  await shot('orders-again');
  await tap(texts.stopWork);
  await tap(texts.myAccount);
  await tap(texts.myEarnings);
  await has(texts.receivedOfCustomers);
  await shot('earnings');
  await tap(texts.back);
  await sheet('commission', taken);
}

/** A mistake is put right, and the rest of the balance goes home (S-022). */
async function correct() {
  await terms('200');
  const { phone, has, tap, connect } = await openPhone();
  await connect();
  await has(texts.waitForNext, 40);
  await topUp(300);
  await has(texts.didYouPay);
  await tap(texts.yesPaid.split('{')[0].trim());
  await has(texts.topUpArrived);
  await tap(texts.done);
  await ride('correct-ride', { isPaidLess: true });
  const taken = [];
  const shot = async (name) => {
    await sleep(1_200);
    const file = `correct-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  await team(['payout', '100']);
  await has(texts.didYouReceive);
  await shot('question');
  await tap(texts.close);
  await tap(texts.didYouReceiveAmount.split('{')[0].trim());
  await has(texts.didYouReceive);
  await tap(texts.yesReceived.split('{')[0].trim());
  await has(texts.moneyGivenBack);
  await shot('given-back');
  await tap(texts.done);
  await team(['payout', '50']);
  await has(texts.didYouReceive);
  await team(['cancel']);
  await has(texts.teamTookItBack);
  await shot('taken-back');
  await tap(texts.done);
  await tap(texts.tabRides);
  await has(texts.reportYes);
  await shot('my-rides');
  await tap(texts.tabWork);
  await tap(texts.myBalance);
  await has(texts.reportYes);
  await shot('balance');
  await tap(texts.reportYes);
  await has(texts.theReason);
  await shot('a-correction');
  await tap(texts.close);
  await sheet('correct', taken);
}

// ---- One whole ride

async function ride(
  name = values.offline ? 'ride-offline' : values.asked ? 'ride-asked' : 'ride',
  { isPaidLess = false } = {},
) {
  const opened = await openPhone();
  const { phone, has, tap, digits, connect } = opened;
  const taken = [];
  const shot = async (name) => {
    await sleep(1_200);
    const file = `ride-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  const [from, to] = await twoPlaces();
  await connect();
  const line = values.offline ? await openLine(opened) : undefined;
  try {
    await drive();
  } finally {
    await line?.close();
  }

  async function drive() {
    await phone.standAt({ ...from, longitude: from.longitude + 0.004 });
    await has(texts.waitForNext, 30);
    await sleep(4_000);
    if (values.asked) {
      await topUp(150);
      await has(texts.didYouPay);
      await shot('question');
    }
    await order(from, to);
    await has(texts.acceptRide);
    await shot('order');
    await tap(texts.acceptRide);
    await has(texts.cannotReach);
    await shot('way');
    const { code, price } = await current();
    await phone.standAt(from);
    await has(texts.iArrived);
    if (line) {
      line.cut();
      await has(texts.offline, 60);
    }
    await tap(texts.iArrived);
    await shot('code');
    if (!line) {
      await digits(code === '1111' ? '2222' : '1111');
      await shot('wrong-code');
      await sleep(1_500);
    }
    await digits(code);
    await sleep(2_500);
    await shot('ride');
    await phone.standAt(to);
    await tap(texts.weArrived, 30);
    await shot('cash');
    if (isPaidLess) {
      await tap(texts.iReceivedOther);
      await digits('50');
      await tap(texts.recordAmount.replace('{amount}', '50'));
      await has(texts.tellNawaina);
      await shot('paid-less');
      await tap(texts.tellNawaina);
      await has(texts.reportSent);
      await shot('reported');
      await team(['yes']);
      await has(texts.reportYes);
      await shot('commission-back');
    } else {
      await tap(texts.iReceived.replace('{amount}', (price / 100).toLocaleString('en-US')));
      await has(texts.goOnWorking);
      await shot('end');
    }
    if (line) {
      line.mend();
      await has([texts.balanceNow, texts.wouldHaveBeen], 60);
      await shot('end-online');
    }
    await tap(texts.goOnWorking);
    await has([texts.waitForNext, texts.ordersStopped], 30);
    // What waited on the phone goes one after another.
    const newest = async () => (await ask('GET', 'rides')).rides[0];
    let last = await newest();
    for (let tries = 0; tries < 30 && last?.state !== 'completed'; tries += 1) {
      await sleep(1_000);
      last = await newest();
    }
    if (values.asked) {
      await has(texts.didYouPayAmount.replace('{amount}', '150 ل.س'));
      await shot('waits');
    }
    if (last?.state !== 'completed') stop(`The server says «${last?.state}» about the ride.`);
    await sheet(name, taken);
    console.log(`✓ ${last.number} is completed on the server.`);
  }
}

// ---- A drive that is led

const METRE = 1 / 111_195;
const across = (latitude) => METRE / Math.cos((latitude * Math.PI) / 180);
const metresBetween = (one, other) =>
  Math.hypot(
    (other.longitude - one.longitude) / across(one.latitude),
    (other.latitude - one.latitude) / METRE,
  );

/** The way between two places, from the routing server of `pnpm start`. */
async function wayBetween(from, to) {
  const port = await output('docker', ['compose', 'port', 'routing', '5000']);
  const places = [from, to].map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
  const answer = await fetch(
    `http://${port.trim()}/route/v1/driving/${places}?overview=full&geometries=geojson`,
  );
  const [route] = (await answer.json()).routes ?? [];
  if (!route) stop(`There is no way between ${places}.`);
  return route.geometry.coordinates.map(([longitude, latitude]) => ({ longitude, latitude }));
}

/** The place after so many metres of a line, and so many metres to its right. */
function placeOn(line, metres, beside = 0) {
  let left = metres;
  for (const [index, from] of line.slice(0, -1).entries()) {
    const to = line[index + 1];
    const long = metresBetween(from, to);
    if (left > long && index < line.length - 2) {
      left -= long;
      continue;
    }
    const share = long === 0 ? 0 : Math.min(1, left / long);
    const [east, north] = [
      (to.longitude - from.longitude) / across(from.latitude) / (long || 1),
      (to.latitude - from.latitude) / METRE / (long || 1),
    ];
    return {
      longitude:
        from.longitude + (to.longitude - from.longitude) * share + north * beside * across(from.latitude),
      latitude: from.latitude + (to.latitude - from.latitude) * share - east * beside * METRE,
    };
  }
  return line.at(-1);
}
const longOf = (line) =>
  line.slice(1).reduce((sum, place, index) => sum + metresBetween(line[index], place), 0);

/**
 * When the phone really showed each picture of the app, from the display itself. The app tells when it drew a picture,
 * which is not the same: one that is a little late is often still shown in time.
 */
async function watchFrames({ serial, shell }) {
  const list = await shell('dumpsys', 'SurfaceFlinger', '--list');
  const layer = list
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('SurfaceView[com.nawaina.captain/') && line.includes('(BLAST)'));
  if (!layer) stop('The display does not name the pictures of the app.');
  const shown = new Set();
  let refresh = 0;
  let isOver = false;
  let [missed, readAt] = [0, 0];
  /** The display remembers the last 127, which are two seconds. */
  const read = async () => {
    const answer = await adb(serial, ['shell', `dumpsys SurfaceFlinger --latency '${layer}'`]);
    const [first, ...lines] = answer.trim().split('\n');
    refresh = Number(first);
    if (readAt > 0 && Date.now() - readAt > 2_000) missed += 1;
    readAt = Date.now();
    for (const line of lines) {
      const at = Number(line.trim().split(/\s+/)[1]);
      // One that is still on its way has no time yet.
      if (at > 0 && at < Number.MAX_SAFE_INTEGER) shown.add(at);
    }
  };
  await read();
  const begun = Math.max(0, ...shown);
  const reading = (async () => {
    while (!isOver) {
      await read().catch(() => {});
      await sleep(900);
    }
  })();
  return async () => {
    isOver = true;
    await reading;
    const times = [...shown].filter((at) => at > begun).sort((one, other) => one - other);
    const gaps = times.slice(1).map((at, index) => (at - times[index]) / refresh);
    // The car drives all the time, so a picture that stands was lost, however long it stands.
    const lost = gaps.reduce((sum, gap) => sum + Math.max(0, Math.round(gap) - 1), 0);
    writeFileSync(join(folder, 'frames.json'), JSON.stringify({ refresh, times }));
    return { frames: times.length, lost, longest: Math.max(...gaps), missed };
  };
}

async function lead() {
  const opened = await openPhone();
  const { phone, has, tap, connect } = opened;
  const SPEED = 11;
  const taken = [];
  const shot = async (name) => {
    const file = `lead-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  const minutes = Number(values.minutes ?? 0);
  const [to, destination] = await twoPlaces();
  /** One place in a second, however long it takes to say it. */
  async function drive(line, from, until, { beside = () => 0, at = {} } = {}) {
    const start = Date.now();
    const waiting = Object.entries(at).map(([metres, doing]) => [Number(metres), doing]);
    for (let second = 0; ; second += 1) {
      const metres = Math.min(until, from + second * SPEED);
      await phone.passes(placeOn(line, metres, beside(metres)));
      while (waiting.length > 0 && waiting[0][0] <= metres) void (await waiting.shift()[1]());
      if (metres >= until) return;
      await sleep(Math.max(0, start + (second + 1) * 1_000 - Date.now()));
    }
  }
  await connect();
  const network = minutes > 0 ? undefined : await openLine(opened);
  try {
    await phone.standAt({ ...to, longitude: to.longitude + 0.004 });
    await has(texts.waitForNext, 30);
    await sleep(4_000);
    await order(to, destination);
    await tap(texts.acceptRide, 30);
    await has(texts.cannotReach);
    if (minutes > 0) return await longDrive();
    // From the edge of the town to the customer, through its streets.
    const start = { longitude: to.longitude + 0.014, latitude: to.latitude + 0.004 };
    let line = await wayBetween(start, to);
    await phone.standAt(line[0]);
    await sleep(3_000);
    await shot('begins');
    const long = longOf(line);
    await drive(line, 0, long * 0.45, {
      at: Object.fromEntries([0.1, 0.2, 0.3, 0.4].map((share) => [long * share, () => shot('leads')])),
    });
    await tap(texts.showWholeWay);
    await sleep(1_500);
    await shot('whole');
    await tap(texts.followMyCar);
    // Another street: the line of the way is left behind.
    await drive(line, long * 0.45, long * 0.45 + 60, { beside: () => 80 });
    await shot('other-street');
    await sleep(1_500);
    await shot('new-way');
    line = await wayBetween(placeOn(line, long * 0.45 + 60, 80), to);
    await drive(line, 0, 150);
    await shot('leads-again');
    network.cut();
    await has(texts.offline, 60);
    await drive(line, 150, 210, { beside: () => 80 });
    await sleep(1_500);
    await shot('offline');
    await drive(line, 210, longOf(line) - 30);
    await shot('customer');
    network.mend();
    await sheet('lead', taken);
  } finally {
    await network?.close();
  }

  /** The car is put outside the town, so that the app asks for a way that is long enough. */
  async function longDrive() {
    const far = minutes * 60 * SPEED;
    let line;
    for (const share of [0.9, 1.1, 1.3, 1.6, 2]) {
      line = await wayBetween(
        { longitude: to.longitude, latitude: to.latitude - far * share * METRE * 0.8 },
        to,
      );
      if (longOf(line) >= far) break;
    }
    const from = Math.max(0, longOf(line) - far);
    await phone.standAt(placeOn(line, from));
    await sleep(8_000);
    await shot('long-begins');
    // Counted from when it drives: while it stands there is nothing new to show.
    await drive(line, from, from + 3 * SPEED);
    const seen = await watchFrames(opened);
    await drive(line, from + 3 * SPEED, longOf(line) - 20, {
      at: { [from + far / 2]: () => shot('long-middle') },
    });
    const { frames, lost, longest, missed } = await seen();
    const share = ((lost / (frames + lost)) * 100).toFixed(2);
    console.log(
      `${frames} frames in ${minutes} minutes and ${lost} lost, ${share} of 100. At most ${Math.round(longest) - 1} in a row. The display was asked too late ${missed} times: what it showed then counts as lost.`,
    );
  }
}

/** Pictures side by side, six in a row, with the browser of the tests. */
async function sheet(name, files) {
  const { chromium } = createRequire(resolve(root, 'apps/admin/package.json'))('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: Math.min(files.length, 6) * 332 + 12, height: 100 },
    });
    const images = files.map(
      (file) => `data:image/png;base64,${readFileSync(resolve(file)).toString('base64')}`,
    );
    await page.setContent(
      `<body style="margin:12px;display:flex;flex-wrap:wrap;gap:12px;background:gray">${images.map((one) => `<img width="320" src="${one}">`).join('')}`,
    );
    await page.screenshot({ path: picture(`sheet-${name}`), fullPage: true });
  } finally {
    await browser.close();
  }
  console.log(`build/try/sheet-${name}.png`);
}

/** Somebody is in danger. Nobody is called: the dialler only opens, and the number of the invented data reaches nobody. */
async function alarm() {
  const { app } = values;
  if (!['captain', 'customer'].includes(app)) stop('Say --app captain or --app customer.');
  const opened = await openPhone();
  const { phone, has, tap, shell, connect } = opened;
  const [from, to] = await twoPlaces();
  const taken = [];
  const shot = async (name) => {
    await sleep(1_200);
    const file = `alarm-${app}-${String(taken.length + 1).padStart(2, '0')}-${name}`;
    await phone.screenshot(file);
    taken.push(picture(file));
  };
  await connect();
  const line = values.offline ? await openLine(opened, app) : undefined;
  try {
    await phone.standAt(from);
    await has(texts.emergency, 40);
    if (line) {
      line.cut();
      // The customer app says it on some pages only.
      if (app === 'captain') await has(texts.offline, 60);
      else await sleep(8_000);
    }
    await tap(texts.emergency);
    await has(texts.inDanger);
    await shot('sheet');
    await tap(texts.callPolice);
    // The dialler stands in front of the app now, and nothing is pressed in it.
    for (const part of [0.25, 0.5, 0.75, 1]) {
      await sleep(6_000);
      await phone.standAt({
        longitude: from.longitude + (to.longitude - from.longitude) * part,
        latitude: from.latitude + (to.latitude - from.latitude) * part,
      });
    }
    await shell('am', 'start', '-n', `com.nawaina.${app}/com.nawaina.${app}.MainActivity`);
    if (line) {
      await has(texts.helpUnsent);
      await shot('unsent');
      line.mend();
    }
    await has([texts.helpRinging, texts.helpUnanswered], 40);
    await shot('rings');
    await sheet(`alarm-${app}`, taken);
    console.log(
      '✓ The team has the alarm. Look at the panel now: the place has to have moved along the way.',
    );
  } finally {
    await line?.close();
  }
}

async function phoneSteps(steps) {
  const { phone, input, look, has, tap, digits, connect, cut } = await openPhone();
  const doing = {
    tap,
    digits,
    has: async (text) => console.log((await has(text)).text),
    type: (text) => input('text', text),
    key: (name) => input('keyevent', name),
    shot: (name) => phone.screenshot(name),
    at: (place) => phone.standAt(point(place)),
    sleep: (seconds) => sleep(Number(seconds) * 1_000),
  };
  const alone = {
    dump: async () => console.log((await look()).map(({ text, x, y }) => `${text} @${x},${y}`).join('\n')),
    cut,
    back: connect,
  };
  const left = [...steps];
  while (left.length > 0) {
    const step = left.shift();
    if (alone[step]) await alone[step]();
    else if (doing[step] && left.length > 0) await doing[step](left.shift());
    else stop(`There is no step «${step}», or it lacks its value.`);
  }
}

const realPhone = () =>
  values.device && !values.device.startsWith('emulator-')
    ? values.device
    : stop('Say which phone: --device and its serial number. An emulator is not borrowed.');

try {
  if (what === 'borrow') await borrowPhone(realPhone(), folder);
  else if (what === 'return') await returnPhone(realPhone(), folder, port);
  else if (what === 'enter') await enter();
  else if (what === 'ride') await ride();
  else if (what === 'lead') await lead();
  else if (what === 'terms' && (rest[0] === 'free' || Number(rest[0]) >= 0)) await terms(rest[0]);
  else if (what === 'commission') await commission();
  else if (what === 'money') await money();
  else if (what === 'correct') await correct();
  else if (what === 'alarm') await alarm();
  else if (what === 'team') await team(rest);
  else if (what === 'phone' && rest.length > 0) await phoneSteps(rest);
  else if (what === 'customer') await customer(rest);
  else if (what === 'shop') await shop(rest);
  else if (what === 'sheet' && rest.length > 1) await sheet(rest[0], rest.slice(1));
  else stop(HELP);
} catch (error) {
  if (!(error instanceof Stop) && error.name !== 'PhoneProblem') throw error;
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
}
