// The open connection of a phone: an HTTP answer that never ends (server-sent events). Each message is the
// whole state (only the way on the map comes once and then when it changes), so a lost one does no harm, and
// a phone that cannot hold a connection asks for the same.
import { constants, createGzip, type Gzip } from 'node:zlib';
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
import { agentTokenIn } from '../money/agent-cookie.ts';
import { agentHomeOf } from '../money/agent-home.ts';
import type { AgentHome } from '../money/shapes.ts';
import { notACaptain, PhoneSessions } from '../phone/sessions.ts';
import { bearerOf } from '../phone/sign-in.ts';
import { type AlarmNews, alarmNewsFor } from '../safety/news.ts';
import { tokenIn } from '../staff/gate.ts';
import { may } from '../staff/roles.ts';
import { Secrets } from '../staff/secrets.ts';
import { Sessions } from '../staff/sessions.ts';
import { type CurrentRide, currentRide, type Ride, type Work, workOf } from './shapes.ts';

/** Looks again even when nobody said that something changed, and shows the network that somebody is there. */
const LOOK_EVERY_MS = 15_000;
const CONNECT_AGAIN_MS = 1_000;

/** Much of a message was in the one before it, so a window of 16 KB makes it small (AC-11 of S-013). */
const SMALL = { flush: constants.Z_SYNC_FLUSH, windowBits: 14, memLevel: 7 };

/** What the database says when an alarm has changed (0017). */
const ALARMS = 'alarms';

type Phone = {
  /** Whose page or app it is: the page of an agent and the panel have their secret in a cookie. */
  door: 'app' | 'shop' | 'panel';
  token: string;
  response: Response;
  out: Response | Gzip;
  last: string;
  /** The way that it has. Sent with every place of the car it would cost more than all the rest (AC-11 of S-013). */
  way: string;
  isBusy: boolean;
  isStale: boolean;
};

/** The way that both follow, and for a captain its turns and prices, apart from the rest of the state. */
type State = CurrentRide | Work | AgentHome | AlarmNews;
function apart(state: State): { way: string; rest: State } {
  if (!('ride' in state)) return { way: '', rest: state };
  const { ride } = state;
  if (!ride) return { way: '', rest: state };
  if ('priceAlong' in ride) {
    const { line, turns, priceAlong, ...rest } = ride;
    // Of two rides over the same streets each has its own.
    const way = JSON.stringify([ride.id, line, turns, priceAlong]);
    return { way, rest: { ...(state as Work), ride: rest } };
  }
  const { captain, ...others } = ride as Ride;
  if (!captain?.line) return { way: '', rest: state };
  const { line, ...rest } = captain;
  return {
    way: JSON.stringify(line),
    rest: { ...(state as CurrentRide), ride: { ...others, captain: rest } },
  };
}

@Injectable()
export class Live implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #secrets: Secrets;
  readonly #staff: Sessions;
  readonly #logger = new Logger('Live');
  readonly #phones = new Map<string, Set<Phone>>();
  #listener: pg.Client | undefined;
  #timers: NodeJS.Timeout[] = [];
  #isOver = false;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Secrets) secrets: Secrets,
    @Inject(Sessions) staff: Sessions,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#secrets = secrets;
    this.#staff = staff;
  }

  onApplicationBootstrap(): void {
    void this.#listen();
    this.#timers.push(setInterval(() => this.#tellAll(), LOOK_EVERY_MS));
  }

  async onModuleDestroy(): Promise<void> {
    this.#isOver = true;
    for (const timer of this.#timers) clearInterval(timer);
    for (const { out } of this.#all()) out.end();
    await this.#listener?.end().catch(() => {});
  }

  async open(request: Request, response: Response): Promise<void> {
    const token = bearerOf(request);
    const { id, app } = await this.#sessions.use(token);
    if (app === 'applicant') throw notACaptain('This application is not decided');
    this.#hold({ id, token, door: 'app' }, request, response);
  }

  /** The same for the page of an agent. */
  async openForAgent(request: Request, response: Response): Promise<void> {
    const token = agentTokenIn(request);
    this.#hold({ id: await this.#sessions.useAgent(token), token, door: 'shop' }, request, response);
  }

  /** What a page of the panel hears of alarms, all of them under one name. */
  openForPanel(request: Request, response: Response): void {
    this.#hold({ id: ALARMS, token: tokenIn(request), door: 'panel' }, request, response);
  }

  #hold(
    { id, token, door }: { id: string; token: string | undefined; door: Phone['door'] },
    request: Request,
    response: Response,
  ): void {
    // It may have gone away meanwhile, and then nobody would hear of its end.
    if (response.destroyed) return;
    if (this.#isOver) throw new ProblemError(503, 'database_unavailable', 'This server is about to stop');
    const isSmall = Boolean(request.acceptsEncodings('gzip')) && Boolean(request.header('Accept-Encoding'));
    response.writeHead(200, {
      ...(isSmall && { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }),
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      // For a proxy that would otherwise wait for the end.
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders();
    const out = isSmall ? createGzip(SMALL) : response;
    // An error of it means that the phone has gone.
    if (out !== response) out.on('error', () => {}).pipe(response);
    const phone: Phone = {
      door,
      token: token ?? '',
      response,
      out,
      last: '',
      way: '',
      isBusy: false,
      isStale: false,
    };
    const same = this.#phones.get(id) ?? new Set();
    this.#phones.set(id, same.add(phone));
    response.on('close', () => {
      if (out !== response) out.destroy();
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
      phone.out.end();
    } finally {
      phone.isBusy = false;
    }
  }

  async #stateFor({ door, token }: Phone): Promise<{ state: State; isCaptain: boolean }> {
    if (door === 'shop') {
      const id = await this.#sessions.useAgent(token);
      return { state: await agentHomeOf(this.#database, id), isCaptain: false };
    }
    if (door === 'panel') {
      const person = await this.#staff.use(token, { isByItself: true });
      // The owner may have switched it off since the page was opened.
      if (!(await may(this.#database, person.role, 'followAlarms'))) {
        throw new ProblemError(403, 'not_allowed', 'This role may no longer follow alarms');
      }
      return { state: await alarmNewsFor(this.#database, person.id), isCaptain: false };
    }
    const { id, app } = await this.#sessions.use(token);
    return app === 'customer'
      ? { state: await currentRide(this.#database, this.#secrets, id), isCaptain: false }
      : { state: await workOf(this.#database, id), isCaptain: true };
  }

  async #send(phone: Phone): Promise<void> {
    // Before each message, because this connection may outlive the session.
    const { state, isCaptain } = await this.#stateFor(phone);
    const { response, out } = phone;
    if (out.writableEnded || out.destroyed || response.writableEnded || response.destroyed) return;
    // Nothing new but the clock, or for a captain the version that their own car has raised.
    const last = JSON.stringify(state, (key, value) =>
      key === 'now' || (key === 'version' && isCaptain) ? undefined : value,
    );
    const isNew = last !== phone.last;
    const { way, rest } = apart(state);
    const hasWay = way !== '' && way === phone.way;
    if (isNew) phone.way = way;
    phone.last = last;
    const isTaken = out.write(
      isNew ? `event: state\ndata: ${JSON.stringify(hasWay ? rest : state)}\n\n` : ': still here\n\n',
    );
    // A phone that has stopped reading gets the newest state when it reads again, not every one in between.
    if (!isTaken) {
      await new Promise<void>((done) => {
        const go = () => {
          out.off('drain', go);
          response.off('close', go);
          done();
        };
        out.once('drain', go);
        response.once('close', go);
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
