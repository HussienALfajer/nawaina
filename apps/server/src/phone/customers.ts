import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { type Joining, joiningOf } from '../captains/joining-shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { hashOf, Secrets } from '../staff/secrets.ts';
import type { PhoneApp } from './channel.ts';
import { Codes, openApplicationOf } from './codes.ts';
import { type PhonePerson, PhoneSessions, signedOut } from './sessions.ts';
import { suspendedBefore } from './suspended-numbers.ts';

export type AboutCustomer = {
  firstName: string;
  lastName: string;
  gender: 'man' | 'woman';
  birthDate?: string | undefined;
  consentVersion: string;
  phoneId?: string | undefined;
};
/** Without a person and an application the token opens only the form about them, or a new application. */
export type Entered = { token: string; person: PhonePerson | null; joining?: Joining | undefined };

@Injectable()
export class Customers {
  readonly #database: Database;
  readonly #codes: Codes;
  readonly #sessions: PhoneSessions;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Codes) codes: Codes,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#database = database;
    this.#codes = codes;
    this.#sessions = sessions;
    this.#secrets = secrets;
  }

  /** With the right code somebody we know comes in. Who is new says who they are, or applies as a captain. */
  enter(
    typed: { number: string; app: PhoneApp; code: string; phoneId?: string | undefined },
    key: string,
  ): Promise<Entered> {
    return this.#codes.take(typed, key, async (db, { codeId, signUpToken }) => {
      // Held before the captains are looked at, so that an activation at this moment is not missed.
      const application = typed.app === 'captain' && (await openApplicationOf(db, typed.number, true));
      const person = await findPerson(db, typed.number, typed.app);
      if (person) {
        await this.#sessions.mark(db, { id: person.id, app: typed.app }, typed.phoneId);
        return { token: await this.#sessions.open(db, person, codeId), person };
      }
      if (application) {
        const token = await this.#sessions.open(db, { id: application.id, app: 'applicant' }, codeId);
        return { token, person: null, joining: await joiningOf(db, application.id) };
      }
      await this.#codes.offerSignUp(db, codeId, hashOf(signUpToken));
      return { token: signUpToken, person: null };
    });
  }

  /** Makes the account, keeps the consent and opens the session, all or nothing (INV-12). */
  async signUp(token: string | undefined, about: AboutCustomer, key: string): Promise<Entered> {
    if (!token) throw signedOut();
    return this.#database.transaction().execute(async (db) => {
      const { id: codeId, number } = await this.#codes.signingUp(db, token, 'customer', key);
      // Somebody who filled in the form twice has one account, as the first one said.
      let person = await findPerson(db, number, 'customer');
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
        // Whoever was suspended and left does not begin anew with the same number (D-079).
        const [before] = (await suspendedBefore(db, this.#secrets, number)).filter(
          ({ app }) => app === 'customer',
        );
        if (before) {
          await db
            .insertInto('customer_suspensions')
            .values({ customer_id: id, reason: before.reason, until: before.until })
            .execute();
        }
        person = { id, app: 'customer', firstName, lastName, number };
      }
      await this.#sessions.mark(db, { id: person.id, app: 'customer' }, about.phoneId);
      return { token: await this.#sessions.open(db, person, codeId), person };
    });
  }
}

export async function findPerson(
  db: Kysely<DB>,
  number: string,
  app: PhoneApp,
): Promise<PhonePerson | undefined> {
  const row = await db
    .selectFrom(app === 'customer' ? 'customers' : 'captains')
    .select(['id', 'first_name', 'last_name'])
    .where('number', '=', number)
    // After a deletion that is under way, and then there is nobody.
    .forKeyShare()
    .executeTakeFirst();
  return row && { id: row.id, app, firstName: row.first_name, lastName: row.last_name, number };
}
