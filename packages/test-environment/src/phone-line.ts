// The line between an app on a phone and the server of a test, and what a test may do to it. The
// app sees one address. A second one, which is never cut, takes the orders of the test.
import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, request, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import * as streets from '../acceptance/rides.ts';
import { openAccount } from '../acceptance/staff.ts';
import type { TestEnvironment } from './index.ts';

export type Phone = {
  /** Lets the phone reach a port of this computer under the same local address. */
  connect(port: number): Promise<void>;
  disconnect(port: number): Promise<void>;
  /** 360 × 640 and the largest text size of Android. An iPhone keeps its size, and gets the text. */
  makeSmall(): Promise<void>;
  /** Switches the setting for dark on or off. */
  setNight(on: boolean): Promise<void>;
  /** The size, the text size and the setting for dark as they were. */
  restoreScreen(): Promise<void>;
  screenshot(name: string): Promise<void>;
  /** Everything that the page «جهّز هاتفك للعمل» of the captain app asks for (S-014), and the camera (S-017). */
  allowEverything(): Promise<void>;
  /** The phone finds itself here. */
  standAt(place: { longitude: number; latitude: number }): Promise<void>;
};

export type PhoneLine = {
  appPort: number;
  controlPort: number;
  /** What became of each request of the app, for when a test failed: nothing else shows where one got lost. */
  requests: string[];
  close(): Promise<void>;
};

async function listen(server: Server): Promise<number> {
  await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  return (server.address() as AddressInfo).port;
}

async function read(stream: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(part);
  return Buffer.concat(parts);
}

/** Sends a request on. Its answer may stay open, as the one of `GET /v1/live` does. */
const pass = (url: string, incoming: IncomingMessage, body: Buffer) =>
  new Promise<IncomingMessage>((done, fail) => {
    const { method, headers } = incoming;
    request(new URL(incoming.url ?? '/', url), { method, headers }, done)
      .once('error', fail)
      .end(body);
  });

/** Invented, and nobody else has it: every test begins with a number of its own. */
const newNumber = () => `+963944${String(randomInt(1_000_000)).padStart(6, '0')}`;

/** What the app waits for is 15 seconds, so this leaves it plenty. */
const QUICK = 1_000;
/** Well below the number of codes that one address may ask for in an hour. */
const TRIES = 8;
/** As long as the app waits. A server that never answers must not keep the tests from saying so. */
const LONGEST = 15_000;

export async function startPhoneLine(environment: TestEnvironment, phone: Phone): Promise<PhoneLine> {
  let isCut = false;
  /** Of every request, or of the one with this name, such as `POST /v1/rides`. */
  let loseNext: true | string | undefined;

  const started = Date.now();
  const requests: string[] = [];
  const line = createServer(async (incoming, response) => {
    const arrived = Date.now();
    // The addresses hold no number and no code, only the names of what is asked for.
    const note = (what: string) =>
      requests.push(
        `${((arrived - started) / 1000).toFixed(1)} s: ${incoming.method} ${incoming.url} ${what} after ${Date.now() - arrived} ms`,
      );
    response.once('close', () => {
      if (!response.writableFinished) note('lost its connection');
    });
    try {
      const body = await read(incoming);
      const lose = loseNext === true || loseNext === `${incoming.method} ${incoming.url}`;
      if (lose) loseNext = undefined;
      const answer = await pass(environment.apiUrl, incoming, body);
      note(lose ? 'was answered, and the answer was thrown away' : `was answered with ${answer.statusCode}`);
      if (lose) {
        await read(answer);
        incoming.socket.destroy();
        return;
      }
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      response.flushHeaders();
      response.once('close', () => answer.destroy());
      await pipeline(answer, response).catch(() => {});
    } catch (error) {
      note(`failed (${error})`);
      // Also when the app has given up: there is nobody left to answer.
      incoming.socket.destroy();
    }
  });
  // An emulator loses the way to this port as well. An iPhone shares the network of the computer.
  line.on('connection', (socket) => {
    if (!isCut) return;
    requests.push(
      `${((Date.now() - started) / 1000).toFixed(1)} s: a connection was refused, the line is cut`,
    );
    socket.destroy();
  });
  // As the server itself does (apps/server/src/main.ts): the app talks to this line in its place.
  line.keepAliveTimeout = 60_000;
  const appPort = await listen(line);

  /** What a person reads in the message, here where the server prints it. */
  const codeFor = (number: string, app: string): string => {
    const lines = environment.serverOutput().split(/\r?\n/);
    const start = `Code for ${number} in the ${app} app: `;
    const last = lines.findLast((line) => line.startsWith(start));
    if (!last) throw new Error(`no code was sent to ${number}`);
    return last.slice(start.length);
  };
  const post = async (path: string, body: object, signal?: AbortSignal) => {
    const answer = await fetch(`${environment.apiUrl}/v1/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(body),
      signal,
    });
    if (!answer.ok) throw new Error(`${path}: ${await answer.text()}`);
  };
  /**
   * Right after the start of an app, GitHub's Mac has needed 11 seconds for the first request to the server,
   * and the app gave up before the answer came. The tests are about the app and not about that computer, so
   * they begin when the server answers quickly. When it never does, they begin all the same, and what
   * they then say is about something real.
   */
  const settle = async () => {
    for (let tries = 0; tries < TRIES; tries += 1) {
      const asked = Date.now();
      const code = { number: newNumber(), app: 'customer' };
      const problem = await post('sign-in/codes', code, AbortSignal.timeout(LONGEST)).then(
        () => '',
        (error) => ` with ${error}`,
      );
      const took = Date.now() - asked;
      requests.push(
        `${((asked - started) / 1000).toFixed(1)} s: before the tests, the server answered after ${took} ms${problem}`,
      );
      if (took < QUICK && !problem) return;
      await sleep(500);
    }
  };
  let settled: Promise<void> | undefined;

  let askedApp = 'customer';

  /** For the ride of S-013: an Azaz with prices, and one captain who does what the test says. */
  let city: Promise<void> | undefined;
  let driver: { captain: streets.Captain; place: streets.Point; sending: NodeJS.Timeout } | undefined;
  const openCity = async () => {
    await streets.openCity(environment, await openAccount(environment, 'owner', 'سليم المجرّب'));
    for (const [name, type, { longitude, latitude }] of [
      ['مستشفى الحكمة التخصصي', 'hospital', streets.THERE],
      ['سوق الخضار', 'market', streets.FURTHER],
      ['مسجد قباء', 'mosque', streets.HERE],
    ] as const) {
      await environment.query(
        `insert into landmarks (city, name, type, state, place)
         values ('azaz', $1, $2, 'shown', st_setsrid(st_makepoint($3, $4), 4326)::geography)`,
        [name, type, longitude, latitude],
      );
    }
    // The first price asks the routing server and opens the connections of the database. On GitHub's Mac, busy with the
    // iPhone that has just started, that took more than 5 seconds, and the app rightly said that there is no price.
    const early = await streets.newCustomer(environment, 'سلمى');
    const isPriced = async () => (await streets.quoteFor(environment, early)).status === 201;
    await streets.until('a first price', isPriced, 60_000);
  };
  /** For the ride of S-014: an invented customer who orders, while the captain is the person at the phone. */
  let guest: streets.Customer | undefined;
  /** The latest ride of whoever ordered last. */
  const lastRide = async () => {
    const [ride] = await environment.query<{ id: string; state: string; note: string | null; count: number }>(
      `select id, state, note, (select count(*)::int from rides r where r.customer_id = l.customer_id) as count
       from rides l order by number desc limit 1`,
    );
    return ride;
  };
  const leaveStreet = () => {
    clearInterval(driver?.sending);
    driver = undefined;
  };

  const orders: Record<string, (how: never) => unknown> = {
    /** The line works again. The screen stays as it is. Every test asks for this first. */
    async reset() {
      settled ??= settle();
      await settled;
      isCut = false;
      loseNext = undefined;
      line.closeAllConnections();
      await phone.connect(appPort);
    },
    async cut() {
      isCut = true;
      await phone.disconnect(appPort);
      line.closeAllConnections();
    },
    'lose-next-answer': ({ to }: { to?: string }) => {
      loseNext = to ?? true;
    },
    'new-number': () => {
      askedApp = 'customer';
      return { number: newNumber() };
    },
    async 'new-captain'() {
      askedApp = 'captain';
      const number = newNumber();
      await environment.query(
        `insert into captains (number, first_name, last_name, vehicle_type, model, colour, plate)
         values ($1, 'خالد', 'الحسن', 'taxi', 'كيا ريو', 'أصفر', 'حلب 000000')`,
        [number],
      );
      return { number };
    },
    /** Whoever has no captain may begin an application (S-017). This is a number of such a person. */
    async 'new-applicant'() {
      askedApp = 'captain';
      await environment.query(
        `insert into setting_changes (name, value, made_by, reason)
         values ('joiningOpen', 'true'::jsonb, gen_random_uuid(), 'a test')`,
      );
      return { number: newNumber() };
    },
    /** Which sides of which papers have arrived, such as `identityCard-2`. */
    async 'papers-of'({ number }: { number: string }) {
      const rows = await environment.query<{ side: string }>(
        `select d.kind || '-' || p.part as side from document_pictures p
         join documents d on d.id = p.document_id join applications a on a.id = d.application_id
         where a.phone = $1 order by d.kind, p.part`,
        [number],
      );
      return { sides: rows.map(({ side }) => side) };
    },
    code: ({ number }: { number: string }) => ({ code: codeFor(number, askedApp) }),
    /** How many phones the person is signed in on. */
    async person({ number, app }: { number: string; app: 'customer' | 'captain' }) {
      const [row] = await environment.query<{ sessions: number }>(
        `select count(*)::int as sessions from phone_sessions s
         join ${app === 'captain' ? 'captains' : 'customers'} p on p.id = s.${app === 'captain' ? 'captain_id' : 'customer_id'}
         where p.number = $1 and s.ended_at is null`,
        [number],
      );
      return row;
    },
    /** The same person with a second phone. */
    async 'enter-elsewhere'({ number, app }: { number: string; app: string }) {
      await post('sign-in/codes', { number, app });
      await post('sign-in/sessions', { number, app, code: codeFor(number, app) });
    },
    'open-city': () => (city ??= openCity()),
    /** A captain near the customer, whose phone sends its place. The one before goes home. */
    async 'captain-works'() {
      leaveStreet();
      await streets.clearStreets(environment);
      const captain = await streets.newCaptain(environment);
      const place = streets.around(0);
      await streets.works(environment, captain, place);
      const send = () =>
        driver && void streets.sendPosition(environment, captain, driver.place).catch(() => {});
      driver = { captain, place, sending: setInterval(send, 2_000) };
    },
    async 'captain-accepts'() {
      if (!driver) throw new Error('no captain works');
      const { captain } = driver;
      streets.good(await streets.accept(environment, captain, (await streets.ring(environment, captain)).id));
    },
    /** Arrives where the customer stands, starts with the code that they read out, or takes the money. */
    async 'captain-does'({ what, ...more }: { what: streets.Act; code?: string; received?: number }) {
      const ride = await lastRide();
      if (!driver || !ride) throw new Error('there is no captain, or no ride');
      const [at] = await environment.query<streets.Point>(
        `select st_x(p::geometry) as longitude, st_y(p::geometry) as latitude
         from (select ${what === 'finish' ? 'to_place' : 'from_place'} as p from rides where id = $1) as r`,
        [ride.id],
      );
      if (at) driver.place = at;
      streets.good(await streets.act(environment, driver.captain, ride.id, what, { place: at, ...more }));
    },
    ride: () => lastRide(),
    'allow-everything': () => phone.allowEverything(),
    /** The captain stands at the market, where the customer waits, or where they want to go. */
    'stand-at': ({ where }: { where: 'market' | 'pickup' | 'destination' }) =>
      phone.standAt({ market: streets.FURTHER, pickup: streets.HERE, destination: streets.THERE }[where]),
    async 'customer-orders'() {
      await streets.clearStreets(environment);
      guest = await streets.newCustomer(environment, 'ليلى');
    },
    /** As soon as the captain is at work and the server knows where. */
    async 'customer-pulls'() {
      if (!guest) throw new Error('there is no customer');
      await streets.until('a captain at work', async () => {
        const [work] = await environment.query<{ is_there: boolean }>(
          'select place_at is not null as is_there from captain_work where at_work_since is not null',
        );
        return work?.is_there;
      });
      const { price } = await streets.orderNow(environment, guest);
      return { price };
    },
    async 'customer-says-code'() {
      const ride = await lastRide();
      if (!guest || !ride) throw new Error('there is no ride');
      return { code: String(streets.good(await streets.rideOf(environment, guest, ride.id)).code) };
    },
    async 'customer-cancels'() {
      const ride = await lastRide();
      if (!guest || !ride) throw new Error('there is no ride');
      streets.good(await streets.cancel(environment, guest, ride.id));
    },
    /** What the customer sees at the end, and the steps in the order in which they happened. */
    async 'customer-sees'() {
      const ride = await lastRide();
      if (!guest || !ride) throw new Error('there is no ride');
      const seen = streets.good(await streets.rideOf(environment, guest, ride.id));
      const steps = (seen.steps as { state: string }[]).map(({ state }) => state);
      return { state: seen.state, receipt: seen.receipt, stop: seen.stop, steps };
    },
    'small-phone': () => phone.makeSmall(),
    night: ({ on }: { on: boolean }) => phone.setNight(on),
    'own-screen': () => phone.restoreScreen(),
    screenshot: ({ name }: { name: string }) => phone.screenshot(name),
  };
  const control = createServer(async (incoming: IncomingMessage, response: ServerResponse) => {
    try {
      const order = orders[(incoming.url ?? '').slice(1)];
      if (!order) throw new Error('no such order');
      const how = (await read(incoming)).toString();
      response.end(JSON.stringify((await order(JSON.parse(how || '{}') as never)) ?? {}));
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  const controlPort = await listen(control);
  await Promise.all([phone.connect(appPort), phone.connect(controlPort)]);

  return {
    appPort,
    controlPort,
    requests,
    async close() {
      leaveStreet();
      for (const server of [line, control]) {
        server.closeAllConnections();
        await new Promise((done) => server.close(done));
      }
      await Promise.all(
        [phone.disconnect(appPort), phone.disconnect(controlPort)].map((p) => p.catch(() => {})),
      );
    },
  };
}
