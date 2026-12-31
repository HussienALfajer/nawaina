// A call from the press to its end. Each step is in the row, so a restart forgets nothing, and whichever server looks
// ends what nobody ends (INV-9). The voices go through the relay alone and never through here.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../database/database.ts';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';
import { ProblemError } from '../http/problem.ts';
import { onceForPhone } from '../rides/once.ts';
import type { Trx } from '../rides/ride.ts';
import { settingAt } from '../settings/settings.ts';
import { noChat } from '../writing/chats.ts';
import type { PhonePerson } from '../writing/who.ts';
import { describe, wayIn } from './description.ts';
import { hasRelay, LONGEST_CALL_SECONDS } from './relay.ts';
import type { SIGNAL_KINDS } from './shape.ts';

const LOOK_EVERY_MS = 1_000;
/** A phone with an open app says within this time that it rings. The caller knows within 3 seconds (AC-5). */
const REACHED_WITHIN_MS = 2_500;

export type Signal = { round: number; kind: (typeof SIGNAL_KINDS)[number]; text: string };
export type OwnEnd = 'done' | 'lost' | 'phone_call';
type Asked = { key: string; who: PhonePerson };

export const over = () => new ProblemError(409, 'transition_refused', 'This call has ended');
const notTheirs = () => new ProblemError(409, 'transition_refused', 'Only the other side does that');

@Injectable()
export class Calls implements OnApplicationBootstrap, OnModuleDestroy {
  readonly #database: Database;
  readonly #logger = new Logger('Calls');
  readonly #soon = new Set<NodeJS.Timeout>();
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  onApplicationBootstrap(): void {
    this.#timer = setInterval(() => {
      this.#running ??= this.#look().finally(() => {
        this.#running = undefined;
      });
    }, LOOK_EVERY_MS);
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.#timer);
    for (const timer of this.#soon) clearTimeout(timer);
    await this.#running;
  }

  async #look(): Promise<void> {
    try {
      await sql`update calls set how = case when answered_at is not null then 'done'
          when rang_at is null then 'not_reachable' else 'no_answer' end
        where ended_at is null and started_at < clock_timestamp() - make_interval(secs => case
          when answered_at is not null then ${LONGEST_CALL_SECONDS}::float8
          when rang_at is null then ${REACHED_WITHIN_MS / 1_000}::float8
          else number_setting('callRingSeconds') end)`.execute(this.#database);
    } catch (error) {
      if (!isDatabaseUnavailable(error)) {
        this.#logger.error({ code: 'calls_failed', name: error instanceof Error ? error.name : 'unknown' });
      }
    }
  }

  /** The second of two presses at the same moment waits here for the first, and finds its call (AC-6). */
  async call({ key, who }: Asked, rideId: string, conversationId: string): Promise<void> {
    const asked = { call: rideId, conversation: conversationId };
    await onceForPhone(this.#database, { key, personId: who.id, asked }, async (trx) => {
      const conversation = await trx
        .selectFrom('conversations')
        .select(['customer_id', 'captain_id', 'closed_at'])
        .where('id', '=', conversationId)
        .where('ride_id', '=', rideId)
        .where(who.side === 'customer' ? 'customer_id' : 'captain_id', '=', who.id)
        .executeTakeFirst();
      if (!conversation) throw noChat();
      if (conversation.closed_at) {
        throw new ProblemError(409, 'chat_closed', 'These two are on no ride together');
      }
      if (!hasRelay() || !(await settingAt(trx, 'callsOpen'))) {
        throw new ProblemError(409, 'calls_closed', 'Nobody can call inside the app at the moment');
      }
      const made = await trx
        .insertInto('calls')
        .values({
          ...{ ride_id: rideId, caller: who.side },
          customer_id: conversation.customer_id as string,
          captain_id: conversation.captain_id as string,
        })
        .onConflict((it) => it.column('ride_id').where('ended_at', 'is', null).doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!made) throw new ProblemError(409, 'call_running', 'These two have a call already');
      return { callId: made.id };
    });
    const timer = setTimeout(() => {
      this.#soon.delete(timer);
      void this.#look();
    }, REACHED_WITHIN_MS);
    this.#soon.add(timer);
  }

  /** The other phone says that it rings there. */
  rings(who: PhonePerson, id: string): Promise<{ rideId: string }> {
    return this.#database.transaction().execute(async (trx) => {
      const call = await this.#lock(trx, who, id);
      if (call.caller === who.side) throw notTheirs();
      if (call.ended_at) throw over();
      if (!call.rang_at) await this.#set(trx, id, { rang_at: new Date() });
      return { rideId: call.ride_id };
    });
  }

  answer(who: PhonePerson, id: string): Promise<{ rideId: string }> {
    return this.#database.transaction().execute(async (trx) => {
      const call = await this.#lock(trx, who, id);
      if (call.caller === who.side) throw notTheirs();
      if (call.ended_at) throw over();
      if (!call.answered_at) await this.#set(trx, id, { answered_at: new Date() });
      return { rideId: call.ride_id };
    });
  }

  /** The first word counts. Whoever says it once more, or later, is content as well. */
  async end(who: PhonePerson, id: string, how: OwnEnd | 'refused'): Promise<void> {
    await this.#database.transaction().execute(async (trx) => {
      const call = await this.#lock(trx, who, id);
      if (how === 'refused' && call.caller === who.side) throw notTheirs();
      if (call.ended_at) return;
      const before = call.caller === who.side ? 'withdrawn' : 'refused';
      const after = how === 'refused' ? 'done' : how;
      await this.#set(trx, id, { how: call.answered_at ? after : before });
    });
  }

  /** For the other phone. What says more than how to reach the relay stays here (AC-2). */
  async signal({ key, who }: Asked, id: string, { round, kind, text }: Signal): Promise<void> {
    const call = await this.#find(this.#database, who, id).executeTakeFirst();
    if (!call) throw noChat();
    if (call.ended_at) throw over();
    const clean = kind === 'again' ? '' : kind === 'candidate' ? wayIn(text) : describe(text);
    if (clean === null && kind === 'candidate') return;
    if (clean === null || clean === undefined) {
      throw new ProblemError(400, 'validation_failed', 'text: Nothing that two phones can connect with');
    }
    await onceForPhone(
      this.#database,
      { key, personId: who.id, asked: { id, round, kind, text } },
      async (trx) => {
        await trx
          .insertInto('call_signals')
          .values({ call_id: id, side: who.side, round, kind, text: clean })
          .execute();
        return { callId: id };
      },
    );
  }

  #find = (db: Database | Trx, { id: personId, side }: PhonePerson, id: string) =>
    db
      .selectFrom('calls')
      .select(['id', 'ride_id', 'caller', 'rang_at', 'answered_at', 'ended_at'])
      .where('id', '=', id)
      .where(side === 'customer' ? 'customer_id' : 'captain_id', '=', personId);

  async #lock(trx: Trx, who: PhonePerson, id: string) {
    const call = await this.#find(trx, who, id).forNoKeyUpdate().executeTakeFirst();
    // A stranger learns nothing, not even that there is a call.
    if (!call) throw noChat();
    return call;
  }

  /** The database writes its own time over these. */
  #set = (trx: Trx, id: string, what: { rang_at?: Date; answered_at?: Date; how?: string }) =>
    trx.updateTable('calls').set(what).where('id', '=', id).execute();
}
