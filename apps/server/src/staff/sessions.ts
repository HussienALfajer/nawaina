import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { inDevelopment } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from './audit-log.ts';
import type { Role } from './roles.ts';
import { hashOf, Secrets } from './secrets.ts';

export type Person = { id: string; name: string; role: Role };
/** The code that proved the phone, which works only once. */
export type UsedCode = { step: number } | { paperCodeHash: Buffer };

const signedOut = (reason?: 'idle' | 'ended') =>
  new ProblemError(401, 'signed_out', 'Nobody is signed in', reason && { reason });

@Injectable()
export class Sessions {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  /** Calculated and not random, so that a repeated request gets the same one and nobody has to store it. */
  #tokenOf(sessionId: string): string {
    return this.#secrets.keyed('session', sessionId).toString('base64url');
  }

  /** In the transaction that took the code. Returns the token for the cookie. */
  async open(db: Kysely<DB>, staffId: string, key: string, used: UsedCode): Promise<string> {
    const id = randomUUID();
    const token = this.#tokenOf(id);
    await db
      .insertInto('staff_sessions')
      .values({
        id,
        staff_id: staffId,
        token_hash: hashOf(token),
        idempotency_key: key,
        ...('step' in used ? { step: used.step } : { paper_code_hash: used.paperCodeHash }),
      })
      .execute();
    await writeLog(db, { action: 'signed_in', staffId, channel: 'panel' });
    return token;
  }

  /** What this request opened earlier, when its answer was lost (INV-11). */
  async openedBy(db: Kysely<DB>, staffId: string, key: string) {
    const session = await db
      .selectFrom('staff_sessions')
      .select(['id', 'step', 'paper_code_hash'])
      .where('staff_id', '=', staffId)
      .where('idempotency_key', '=', key)
      .where('ended_at', 'is', null)
      .executeTakeFirst();
    return session && { ...session, token: this.#tokenOf(session.id) };
  }

  /**
   * Who sends this request. Every use starts the hours of the session again, but not a page that asks
   * by itself: an open page on an empty desk must not keep somebody inside.
   */
  async use(token: string | undefined, { isByItself = false } = {}): Promise<Person> {
    if (!token) throw signedOut();
    const hours = await settingAt(this.#database, 'staffIdleHours');
    const awake = sql<boolean>`s.last_used_at > clock_timestamp() - make_interval(hours => ${hours})`;
    const person = await this.#database
      .updateTable('staff_sessions as s')
      .from('staff as p')
      .set({ last_used_at: isByItself ? sql.ref('s.last_used_at') : sql`clock_timestamp()` })
      .whereRef('p.id', '=', 's.staff_id')
      .where('s.token_hash', '=', hashOf(token))
      .where('s.ended_at', 'is', null)
      .where(awake)
      .where('p.stopped_at', 'is', null)
      .$if(!inDevelopment(), (query) => query.where('p.invented', '=', false))
      .returning(['p.id', 'p.name', 'p.role'])
      .executeTakeFirst();
    if (person) return { ...person, role: person.role as Role };

    const idle = await this.#database
      .updateTable('staff_sessions as s')
      .set({ ended_at: sql`clock_timestamp()`, ended_why: 'idle' })
      .where('s.token_hash', '=', hashOf(token))
      .where('s.ended_at', 'is', null)
      .where(sql<boolean>`not (${awake})`)
      .returning('s.id')
      .executeTakeFirst();
    if (idle) throw signedOut('idle');
    const ended = await this.#database
      .selectFrom('staff_sessions')
      .select('ended_why')
      .where('token_hash', '=', hashOf(token))
      .where('ended_at', 'is not', null)
      .executeTakeFirst();
    throw signedOut(ended && (ended.ended_why === 'idle' ? 'idle' : 'ended'));
  }

  /** «تسجيل الخروج». Whoever is out already stays out, and that is no error. */
  async leave(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.#database.transaction().execute(async (db) => {
      const left = await db
        .updateTable('staff_sessions')
        .set({ ended_at: sql`clock_timestamp()`, ended_why: 'left' })
        .where('token_hash', '=', hashOf(token))
        .where('ended_at', 'is', null)
        .returning('staff_id')
        .executeTakeFirst();
      if (left) await writeLog(db, { action: 'signed_out', staffId: left.staff_id, channel: 'panel' });
    });
  }
}
