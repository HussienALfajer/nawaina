// The line between an app on a phone and the server of a test, and what a test may do to it. The
// app sees one address. A second one, which is never cut, takes the orders of the test.
import { createServer, type IncomingMessage, request, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { TestEnvironment } from './index.ts';

export type Phone = {
  /** Lets the phone reach a port of this computer under the same local address. */
  connect(port: number): Promise<void>;
  disconnect(port: number): Promise<void>;
  /** 360 × 640 and the largest text size of Android. */
  makeSmall(): Promise<void>;
  /** Switches the setting for dark on or off. */
  setNight(on: boolean): Promise<void>;
  /** The size, the text size and the setting for dark as they were. */
  restoreScreen(): Promise<void>;
  screenshot(name: string): Promise<void>;
};

export type PhoneLine = { appPort: number; controlPort: number; close(): Promise<void> };

const REQUEST_ID = '01981111-2222-7333-8444-555555555555';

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

export async function startPhoneLine(environment: TestEnvironment, phone: Phone): Promise<PhoneLine> {
  let requests = 0;
  let delay = 0;
  let silent = false;
  let loseNext = false;
  let answerNext: { status: number; code: string } | undefined;

  const line = createServer(async (incoming, response) => {
    requests += 1;
    try {
      const body = await read(incoming);
      if (silent) return;
      if (delay) await sleep(delay);
      if (answerNext) {
        const { status, code } = answerNext;
        answerNext = undefined;
        response.writeHead(status, { 'Content-Type': 'application/problem+json' });
        response.end(
          JSON.stringify({ type: 'about:blank', title: code, status, code, requestId: REQUEST_ID }),
        );
        return;
      }
      const lose = loseNext;
      loseNext = false;
      const answer = await pass(environment.apiUrl, incoming, body);
      if (lose) incoming.socket.destroy();
      else response.writeHead(answer.status, answer.headers).end(answer.body);
    } catch {
      // Also when the app has given up: there is nobody left to answer.
      incoming.socket.destroy();
    }
  });
  const appPort = await listen(line);

  const orders: Record<string, (how: never) => unknown> = {
    /** The line works again. The screen stays as it is. */
    async reset() {
      delay = 0;
      silent = false;
      loseNext = false;
      answerNext = undefined;
      line.closeAllConnections();
      await phone.connect(appPort);
    },
    records: async () => ({
      records: (await environment.connectionChecks()).map(({ number, app, received_at }) => ({
        number,
        app,
        receivedAt: received_at.toISOString(),
      })),
    }),
    requests: () => ({ requests }),
    async cut() {
      await phone.disconnect(appPort);
      line.closeAllConnections();
    },
    silent: () => {
      silent = true;
    },
    delay: ({ milliseconds }: { milliseconds: number }) => {
      delay = milliseconds;
    },
    'lose-next-answer': () => {
      loseNext = true;
    },
    'answer-next': (answer: { status: number; code: string }) => {
      answerNext = answer;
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
