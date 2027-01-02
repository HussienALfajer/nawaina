// pnpm play [--only captains|customers] [--speed 4]
// Invented customers order and invented captains drive, beside a running `pnpm start`, until Ctrl+C. They
// send the same requests as the two apps. Now and then a captain brings cash to an invented shop. With
// `--only captains` a person orders in the customer app and an invented captain comes; with
// `--only customers` a person drives.
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { databaseUrl, routingUrl, setting } from './environment.mjs';
import { buildServer, node, serverBuild } from './run.mjs';

/** Metres in a second, as in a town. */
const SPEED = 11;
const EVERY_MS = 2_000;
/** Of ten rides so many end in another way. */
const CANCELS = 0.1;
const CHANGES_DESTINATION = 0.1;
const REFUSES = 0.15;
/** An invented shop writes a top-up about once in this time. */
const TOP_UP_EVERY_MS = 60_000;

const { only, speed: speedText } = parseArgs({
  options: { only: { type: 'string' }, speed: { type: 'string', default: '1' } },
}).values;
const speed = Number(speedText);
if ((only && only !== 'captains' && only !== 'customers') || !(speed > 0 && speed <= 20)) {
  console.error('✗ `pnpm play` takes --only captains, --only customers and --speed with a number up to 20.');
  process.exit(1);
}
// Another database than the one of this computer has to say itself that it is for development.
if (!process.env.DATABASE_URL) process.env.NAWAINA_DEVELOPMENT ??= 'true';
process.env.DATABASE_URL ||= databaseUrl('nawaina_server', 'POSTGRES_SERVER_PASSWORD');
const api = `http://127.0.0.1:${setting('SERVER_PORT')}`;
const isRunning = async () =>
  (await fetch(`${api}/health`, { signal: AbortSignal.timeout(5_000) }).catch(() => undefined))?.ok;
if (!(await isRunning())) {
  console.error('✗ Nawaina does not answer. Run `pnpm start` first and leave it open.');
  process.exit(1);
}
// `pnpm start` has built it. A check says where its own build is.
if (!process.env.BUILD_FOLDER) await buildServer();
process.env.ROUTING_URL ||= await routingUrl();
const prepare = async (...args) => {
  const said = await node([`${serverBuild()}/play-prepare.js`, ...args], { cwd: 'apps/server' });
  return JSON.parse(said.trim().split('\n').at(-1));
};
const world = await prepare().catch(({ message }) => {
  console.error(message);
  process.exit(1);
});
if (world.places.length < 2) {
  console.error('✗ There are no places inside the border of the city. `pnpm start` brings them.');
  process.exit(1);
}

let isOver = false;
const ending = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    isOver = true;
    ending.abort();
  });
}
const pause = (milliseconds) => sleep(milliseconds, undefined, { signal: ending.signal }).catch(() => {});
const say = (text) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${text}`);
const chance = (share) => Math.random() < share;
const oneOf = (all) => all[Math.floor(Math.random() * all.length)];
const between = (least, most) => least + Math.random() * (most - least);

/** As the apps do: with a key of its own, and again with the same key when no answer came. */
async function ask(person, method, path, body) {
  const key = randomUUID();
  for (;;) {
    const answer = await fetch(`${api}/v1/${path}`, {
      method,
      headers: {
        // A shop works on a web page, and its session is a cookie.
        ...(path.startsWith('agent/')
          ? { Cookie: `__Host-nawaina-agent=${person.token}` }
          : { Authorization: `Bearer ${person.token}` }),
        ...(method !== 'GET' && { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
      },
      ...(method !== 'GET' && { body: JSON.stringify(body ?? {}) }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => undefined);
    if (answer && answer.status < 500) {
      const text = await answer.text();
      return { ok: answer.ok, body: text ? JSON.parse(text) : {} };
    }
    if (isOver) return { ok: false, body: {} };
    await pause(EVERY_MS);
  }
}

const metresBetween = (one, other) => {
  const degree = 111_320;
  const east = (other.longitude - one.longitude) * Math.cos((one.latitude * Math.PI) / 180);
  return Math.hypot(east, other.latitude - one.latitude) * degree;
};
/** Drives along these points for a while. Returns where it is, and what is left of them. */
function along(place, points, metres) {
  const left = [...points];
  let here = place;
  let rest = metres;
  while (left.length > 0) {
    const next = left[0];
    const distance = metresBetween(here, next);
    if (distance > rest) {
      const share = rest / distance;
      return {
        here: {
          longitude: here.longitude + (next.longitude - here.longitude) * share,
          latitude: here.latitude + (next.latitude - here.latitude) * share,
        },
        left,
      };
    }
    rest -= distance;
    here = next;
    left.shift();
  }
  return { here, left };
}

async function drive(captain) {
  const { longitude, latitude } = oneOf(world.places);
  let place = { longitude, latitude };
  let way = [];
  let wayOf = '';
  const act = (id, what, more) => {
    const now = new Date().toISOString();
    return ask(captain, 'POST', `captain/rides/${id}/${what}`, {
      ...{ place, accuracy: 8, happenedAt: now, sentAt: now, ...more },
    });
  };
  await ask(captain, 'POST', 'captain/work', { atWork: true });
  while (!isOver) {
    const now = new Date().toISOString();
    await ask(captain, 'POST', 'captain/position', { place, accuracy: 8, takenAt: now, sentAt: now });
    const { ok, body: work } = await ask(captain, 'GET', 'captain/work');
    if (ok && (work.asksIfHere || !work.atWork) && !isOver)
      await ask(captain, 'POST', 'captain/work', { atWork: true });
    const ride = ok ? work.ride : null;
    const handover = ok ? work.money?.handover : null;
    if (handover?.state === 'waiting' && !work.offer && !ride) {
      await pause(between(2_000, 8_000));
      if ((await ask(captain, 'POST', `captain/handovers/${handover.id}/confirm`)).ok)
        say(`${captain.name} has paid ${handover.amount / 100} to ${handover.shop}`);
    } else if (work.offer) {
      await pause(between(1_000, 6_000));
      if (isOver) break;
      const isRefused = chance(REFUSES);
      const answer = await ask(
        captain,
        'POST',
        `captain/offers/${work.offer.id}/${isRefused ? 'refuse' : 'accept'}`,
      );
      if (answer.ok && !isRefused) say(`${answer.body.number}  ${captain.name} accepted`);
    } else if (ride?.state === 'accepted' || ride?.state === 'in_progress') {
      // The new way after another destination begins where the car is.
      const mark = `${ride.id} ${ride.state} ${ride.to.longitude} ${ride.to.latitude}`;
      if (wayOf !== mark) {
        wayOf = mark;
        way = ride.state === 'accepted' ? [ride.from] : [...ride.line, ride.to];
      }
      ({ here: place, left: way } = along(place, way, (SPEED * speed * EVERY_MS) / 1_000));
      if (way.length === 0) {
        const what = ride.state === 'accepted' ? 'arrive' : 'finish';
        const more = what === 'finish' ? { received: ride.price } : {};
        const done = await act(ride.id, what, more);
        if (done.ok) say(`${ride.number}  ${captain.name} ${what === 'finish' ? 'was paid' : 'arrived'}`);
      }
    } else if (ride?.state === 'arrived') {
      await pause(between(3_000, 8_000) / speed);
      // A person who tries the customer app is not asked for the code: this captain knows it.
      const { code } = await prepare('code', ride.id);
      if ((await act(ride.id, 'start', { code })).ok) say(`${ride.number}  ${captain.name} started`);
    }
    await pause(EVERY_MS);
  }
  await ask(captain, 'POST', 'captain/work', { atWork: false });
}

async function order(customer) {
  while (!isOver) {
    const { ok, body } = await ask(customer, 'GET', 'rides/current');
    const ride = ok ? body.ride : null;
    if (ride && !ride.endedBy && ride.state !== 'completed') {
      if (ride.question)
        await ask(customer, 'POST', `rides/${ride.id}/answers`, { question: ride.question, answer: 'yes' });
      // Decided anew every two seconds, so the chance is spread over about a minute.
      if (['searching', 'accepted'].includes(ride.state) && chance(CANCELS / 30)) {
        if ((await ask(customer, 'POST', `rides/${ride.id}/cancel`)).ok)
          say(`${ride.number}  ${customer.name} cancelled`);
      } else if (ride.state === 'in_progress' && chance(CHANGES_DESTINATION / 30)) {
        const { ok: hasPrice, body: quote } = await ask(customer, 'POST', `rides/${ride.id}/destination`, {
          to: oneOf(world.places),
        });
        if (hasPrice) {
          const yes = { question: 'new_destination', answer: 'yes', quoteId: quote.id };
          if ((await ask(customer, 'POST', `rides/${ride.id}/answers`, yes)).ok)
            say(`${ride.number}  ${customer.name} goes to ${quote.to.name} instead`);
        }
      }
      await pause(EVERY_MS);
      continue;
    }
    await pause(between(3_000, 25_000) / speed);
    if (isOver) return;
    const from = oneOf(world.places);
    const to = oneOf(world.places.filter((place) => metresBetween(place, from) > 500));
    if (!to) continue;
    const vehicleType = chance(0.7) ? 'taxi' : 'private';
    const quote = await ask(customer, 'POST', 'quotes', { from, to, vehicleType });
    const made = quote.ok && (await ask(customer, 'POST', 'rides', { quoteId: quote.body.id }));
    if (made?.ok) say(`${made.body.number}  ${customer.name} ordered: ${from.name} ← ${to.name}`);
    else say(`${customer.name} could not order: ${(made || quote).body.title ?? 'no answer'}`);
  }
}

/** Takes cash of the captains that are at work here. One that a person drives answers on their own phone. */
async function takeCash(shop) {
  while (!isOver) {
    await pause(between(0.5, 1.5) * TOP_UP_EVERY_MS);
    if (isOver) return;
    const { ok, body } = await ask(shop, 'POST', 'agent/captains', { number: oneOf(world.captains).number });
    if (!ok || !body.captain) continue;
    const amount = oneOf([200, 500, 1_000]) * 100;
    const wrote = await ask(shop, 'POST', 'agent/top-ups', { captainId: body.captain.id, amount });
    if (wrote.ok)
      say(`${shop.name} wrote ${amount / 100} for ${body.captain.firstName} ${body.captain.lastName}`);
  }
}

console.log(`
✓ ${only === 'customers' ? '' : `${world.captains.length} invented captains are at work. `}${
  only === 'captains' ? '' : `${world.customers.length} invented customers order.`
}
  See them in the admin panel: http://127.0.0.1:${setting('ADMIN_PORT')}/rides
  Ctrl+C ends it. A ride that is under way goes on with the next \`pnpm play\`.
`);
await Promise.all([
  ...(only === 'customers' ? [] : [...world.captains.map(drive), ...world.agents.map(takeCash)]),
  ...(only === 'captains' ? [] : world.customers.map(order)),
]);
