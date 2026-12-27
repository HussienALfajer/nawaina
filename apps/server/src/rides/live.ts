// The open connection of a phone: an HTTP answer that never ends (server-sent events). Each message is the
// whole state, so a lost one does no harm, and a phone that cannot hold a connection asks for the same.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import pg from 'pg';
import { Database } from '../database/database.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { bearerOf } from '../phone/sign-in.ts';
import { Secrets } from '../staff/secrets.ts';
import { currentRide, workOf } from './shapes.ts';

/** Looks again even when nobody said that something changed, and shows the network that somebody is there. */
const LOOK_EVERY_MS = 15_000;
const CONNECT_AGAIN_MS = 1_000;

type Phone = { token: string; response: Response; last: string; isBusy: boolean; isStale: boolean };

@Injectable()
export class Live implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #secrets: Secrets;
  readonly #logger = new Logger('Live');
  readonly #phones = new Map<string, Set<Phone>>();
  #listener: pg.Client | undefined;
  #timers: NodeJS.Timeout[] = [];
  #isOver = false;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#secrets = secrets;
  }

  onApplicationBootstrap(): void {
    void this.#listen();
    this.#timers.push(setInterval(() => this.#tellAll(), LOOK_EVERY_MS));
  }

  async onModuleDestroy(): Promise<void> {
    this.#isOver = true;
    for (const timer of this.#timers) clearInterval(timer);
    for (const { response } of this.#all()) response.end();
    await this.#listener?.end().catch(() => {});
  }

  async open(request: Request, response: Response): Promise<void> {
    const token = bearerOf(request);
    const { id } = await this.#sessions.use(token);
    // It may have gone away meanwhile, and then nobody would hear of its end.
    if (response.destroyed) return;
    if (this.#isOver) throw new ProblemError(503, 'database_unavailable', 'This server is about to stop');
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      // For a proxy that would otherwise wait for the end.
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders();
    const phone: Phone = { token: token ?? '', response, last: '', isBusy: false, isStale: false };
    const same = this.#phones.get(id) ?? new Set();
    this.#phones.set(id, same.add(phone));
    response.on('close', () => {
      same.delete(phone);
      if (same.size === 0 && this.#phones.get(id) === same) this.#phones.delete(id);
    });
    void this.#tell(phone);
  }

  #all = () => [...this.#phones.values()].flatMap((phones) => [...phones]);
  #tellAll(): void {
    for (const phone of this.#all()) void this.#tell(phone);
  }

  /** One message after the other. What changes while one is on its way comes with the next. */
  async #tell(phone: Phone): Promise<void> {
    phone.isStale = true;
    if (phone.isBusy) return;
    phone.isBusy = true;
    try {
      while (phone.isStale && !phone.response.writableEnded && !phone.response.destroyed) {
        phone.isStale = false;
        await this.#send(phone);
      }
    } catch (error) {
      // Signed out, or the database is away: the phone comes back and hears which of the two.
      if (!(error instanceof ProblemError)) {
        this.#logger.warn({ code: 'live_failed', name: error instanceof Error ? error.name : 'unknown' });
      }
      phone.response.end();
    } finally {
      phone.isBusy = false;
    }
  }

  async #send(phone: Phone): Promise<void> {
    // Before each message, because this connection may outlive the session.
    const { id, app } = await this.#sessions.use(phone.token);
    const isCustomer = app === 'customer';
    const state = isCustomer
      ? await currentRide(this.#database, this.#secrets, id)
      : await workOf(this.#database, id);
    const { response } = phone;
    if (response.writableEnded || response.destroyed) return;
    // Nothing new but the clock, or for a captain the version that their own car has raised.
    const last = JSON.stringify(state, (key, value) =>
      key === 'now' || (key === 'version' && !isCustomer) ? undefined : value,
    );
    const isNew = last !== phone.last;
    phone.last = last;
    const isTaken = response.write(
      isNew ? `event: state\ndata: ${JSON.stringify(state)}\n\n` : ': still here\n\n',
    );
    // A phone that has stopped reading gets the newest state when it reads again, not every one in between.
    if (!isTaken) {
      await new Promise<void>((done) => {
        const go = () => {
          response.off('drain', go).off('close', go);
          done();
        };
        response.once('drain', go).once('close', go);
      });
    }
  }

  /** PostgreSQL says to every server whose phone has something new to see (0009). */
  async #listen(): Promise<void> {
    if (this.#isOver) return;
    const client = new pg.Client({ connectionString: requiredSetting('DATABASE_URL'), keepAlive: true });
    let isLost = false;
    const again = () => {
      if (isLost) return;
      isLost = true;
      void client.end().catch(() => {});
      if (!this.#isOver) this.#timers.push(setTimeout(() => void this.#listen(), CONNECT_AGAIN_MS));
    };
    client.on('error', again).on('end', again);
    client.on('notification', ({ payload = '' }) => {
      for (const phone of this.#phones.get(payload) ?? []) void this.#tell(phone);
    });
    try {
      await client.connect();
      await client.query('listen live');
      this.#listener = client;
      // For what was said while nobody listened.
      this.#tellAll();
    } catch {
      again();
    }
  }
}
