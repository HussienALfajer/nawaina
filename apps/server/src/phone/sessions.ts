import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { hashOf, Secrets } from '../staff/secrets.ts';
import type { App } from './channel.ts';

/** Whoever is not a captain yet has only an application, and its ID (F037). */
export type PhonePerson = {
  id: string;
  app: App | 'applicant';
  firstName: string;
  lastName: string;
  number: string;
};

export const signedOut = (reason?: 'other_phone' | 'ended' | 'application_over') =>
  new ProblemError(401, 'signed_out', 'Nobody is signed in', reason && { reason });
export const notACaptain = (title = 'No captain has this number') =>
  new ProblemError(403, 'not_a_captain', title);
const WHOSE = { customer: 'customer_id', captain: 'captain_id', applicant: 'application_id' } as const;
const ENDED = { other_phone: 'other_phone', over: 'application_over' } as const;

/** The sessions of the two apps. They have no end by time; a new phone ends the old one (D-047). */
@Injectable()
export class PhoneSessions {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  /** Calculated and not random, so that a repeated request gets the same one and nobody has to store it. */
  tokenOf(sessionId: string): string {
    return this.#secrets.keyed('phoneSession', sessionId).toString('base64url');
  }

  /**
   * In the transaction that proved the number and holds its lock. `id` is the one of the code that was
   * used, so that the same request finds the same session (INV-11).
   */
  async open(db: Kysely<DB>, person: Pick<PhonePerson, 'id' | 'app'>, id: string): Promise<string> {
    const token = this.tokenOf(id);
    const whose = WHOSE[person.app];
    const there = await db.selectFrom('phone_sessions').select('id').where('id', '=', id).executeTakeFirst();
    if (there) return token;
    await db
      .updateTable('phone_sessions')
      .set({ ended_at: sql`clock_timestamp()`, ended_why: 'other_phone' })
      .where(whose, '=', person.id)
      .where('ended_at', 'is', null)
      .execute();
    await db
      .insertInto('phone_sessions')
      .values({ id, token_hash: hashOf(token), [whose]: person.id })
      .execute();
    return token;
  }

  /** Who sends this request. */
  async use(token: string | undefined): Promise<PhonePerson> {
    if (!token) throw signedOut();
    const session = await this.#database
      .selectFrom('phone_sessions as s')
      .leftJoin('customers as c', 'c.id', 's.customer_id')
      .leftJoin('captains as k', 'k.id', 's.captain_id')
      .leftJoin('applications as a', 'a.id', 's.application_id')
      .select(['s.customer_id', 's.captain_id', 's.application_id', 's.ended_at', 's.ended_why'])
      .select((eb) => [
        eb.fn.coalesce('c.first_name', 'k.first_name', 'a.first_name').as('first_name'),
        eb.fn.coalesce('c.last_name', 'k.last_name', 'a.last_name').as('last_name'),
        eb.fn.coalesce('c.number', 'k.number', 'a.phone').as('number'),
      ])
      .where('s.token_hash', '=', hashOf(token))
      .executeTakeFirst();
    if (!session) throw signedOut();
    if (session.ended_at) throw signedOut(ENDED[session.ended_why as keyof typeof ENDED] ?? 'ended');
    return {
      id: session.customer_id ?? session.captain_id ?? session.application_id ?? '',
      app: session.customer_id ? 'customer' : session.captain_id ? 'captain' : 'applicant',
      firstName: session.first_name ?? '',
      lastName: session.last_name ?? '',
      number: session.number ?? '',
    };
  }

  /** «تسجيل الخروج». Whoever is out already stays out, and that is no error. */
  async leave(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.#database
      .updateTable('phone_sessions')
      .set({ ended_at: sql`clock_timestamp()`, ended_why: 'left' })
      .where('token_hash', '=', hashOf(token))
      .where('ended_at', 'is', null)
      .execute();
  }
}
