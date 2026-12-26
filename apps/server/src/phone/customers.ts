import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { hashOf } from '../staff/secrets.ts';
import type { App } from './channel.ts';
import { Codes, lockFor } from './codes.ts';
import { type PhonePerson, PhoneSessions, signedOut } from './sessions.ts';

export type AboutCustomer = {
  firstName: string;
  lastName: string;
  gender: 'man' | 'woman';
  birthDate?: string | undefined;
  consentVersion: string;
};
/** Without a person the token opens only the form about them. */
export type Entered = { token: string; person: PhonePerson | null };

@Injectable()
export class Customers {
  readonly #database: Database;
  readonly #codes: Codes;
  readonly #sessions: PhoneSessions;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Codes) codes: Codes,
    @Inject(PhoneSessions) sessions: PhoneSessions,
  ) {
    this.#database = database;
    this.#codes = codes;
    this.#sessions = sessions;
  }

  /** With the right code: somebody we know comes in, and a new customer may say who they are. */
  enter(typed: { number: string; app: App; code: string }, key: string): Promise<Entered> {
    return this.#codes.take(typed, key, async (db, { codeId, signUpToken }) => {
      const person = await this.#find(db, typed.number, typed.app);
      if (person) return { token: await this.#sessions.open(db, person, codeId), person };
      // A captain who was removed while the code was on its way.
      if (typed.app === 'captain') throw signedOut();
      await this.#codes.offerSignUp(db, codeId, hashOf(signUpToken));
      return { token: signUpToken, person: null };
    });
  }

  /** Makes the account, keeps the consent and opens the session, all or nothing (INV-12). */
  async signUp(token: string | undefined, about: AboutCustomer, key: string): Promise<Entered> {
    if (!token) throw signedOut();
    return this.#database.transaction().execute(async (db) => {
      const found = await db
        .selectFrom('sign_in_codes')
        .select('number')
        .where('sign_up_hash', '=', hashOf(token))
        .executeTakeFirst();
      if (!found) throw signedOut();
      const { number } = found;
      // The same lock as every other step of this number, and in the same order.
      await lockFor(db, 'number', number);
      const code = await db
        .selectFrom('sign_in_codes')
        .select(['id', 'signed_up_key'])
        .select(sql<boolean>`sign_up_until > clock_timestamp()`.as('in_time'))
        .where('sign_up_hash', '=', hashOf(token))
        .executeTakeFirst();
      // In its time the form opens as often as it is sent, always with the same account and session: whoever
      // lost the answer may have changed a word before trying again, which makes it another request.
      if (!code || !(code.in_time || code.signed_up_key === key)) throw signedOut();

      // Somebody who filled in the form twice has one account, as the first one said.
      let person = await this.#find(db, number, 'customer');
      if (!person) {
        const { firstName, lastName, gender, birthDate, consentVersion } = about;
        const { id } = await db
          .insertInto('customers')
          .values({
            number,
            first_name: firstName,
            last_name: lastName,
            gender,
            birth_date: birthDate ?? null,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await db.insertInto('consents').values({ customer_id: id, version: consentVersion }).execute();
        person = { id, app: 'customer', firstName, lastName, number };
      }
      if (!code.signed_up_key) {
        await db.updateTable('sign_in_codes').set({ signed_up_key: key }).where('id', '=', code.id).execute();
      }
      return { token: await this.#sessions.open(db, person, code.id), person };
    });
  }

  async #find(db: Kysely<DB>, number: string, app: App): Promise<PhonePerson | undefined> {
    const row = await db
      .selectFrom(app === 'customer' ? 'customers' : 'captains')
      .select(['id', 'first_name', 'last_name'])
      .where('number', '=', number)
      .executeTakeFirst();
    return row && { id: row.id, app, firstName: row.first_name, lastName: row.last_name, number };
  }
}
