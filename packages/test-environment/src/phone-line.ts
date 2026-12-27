// The line between an app on a phone and the server of a test, and what a test may do to it. The
// app sees one address. A second one, which is never cut, takes the orders of the test.
import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, request, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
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

/** Sends a request on and returns the whole answer. */
async function pass(url: string, incoming: IncomingMessage, body: Buffer) {
  const answer = await new Promise<IncomingMessage>((done, fail) => {
    const { method, headers } = incoming;
    request(new URL(incoming.url ?? '/', url), { method, headers }, done)
      .once('error', fail)
      .end(body);
  });
  return { status: answer.statusCode ?? 502, headers: answer.headers, body: await read(answer) };
}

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
  let loseNext = false;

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
      const lose = loseNext;
      loseNext = false;
      const answer = await pass(environment.apiUrl, incoming, body);
      note(lose ? 'was answered, and the answer was thrown away' : `was answered with ${answer.status}`);
      if (lose) incoming.socket.destroy();
      else response.writeHead(answer.status, answer.headers).end(answer.body);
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

  const orders: Record<string, (how: never) => unknown> = {
    /** The line works again. The screen stays as it is. Every test asks for this first. */
    async reset() {
      settled ??= settle();
      await settled;
      isCut = false;
      loseNext = false;
      line.closeAllConnections();
      await phone.connect(appPort);
    },
    async cut() {
      isCut = true;
      await phone.disconnect(appPort);
      line.closeAllConnections();
    },
    'lose-next-answer': () => {
      loseNext = true;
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
