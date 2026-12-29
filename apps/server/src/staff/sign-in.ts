import { timingSafeEqual } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { inDevelopment } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';
import { codeAt, matchingStep } from './changing-code.ts';
import { isPassword } from './password.ts';
import type { Role } from './roles.ts';
import { Secrets } from './secrets.ts';
import { type Person, Sessions, type UsedCode } from './sessions.ts';

export type Credentials = { email: string; password: string; code: string };
export type SignedIn = { person: Person; token: string };

/** A refusal takes at least this long, so that the work behind it cannot be measured from outside. */
const REFUSAL_MS = 250;
/** Rows of e-mails that nobody tries any more. Longer than the longest wait. */
const FORGET_AFTER = sql`interval '2 days'`;

const PAPER_CODE = /^\d{10}$/;
/** Dashes and spaces are how a code is shown, not part of it. */
const plain = (code: string) => code.replace(/[\s-]/g, '');

@Injectable()
export class SignIn {
  readonly #database: Database;
  readonly #secrets: Secrets;
  readonly #sessions: Sessions;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Secrets) secrets: Secrets,
    @Inject(Sessions) sessions: Sessions,
  ) {
    this.#database = database;
    this.#secrets = secrets;
    this.#sessions = sessions;
  }

  signIn(credentials: Credentials, key: string): Promise<SignedIn> {
    return this.prove(
      credentials,
      key,
      async (db, person, used) => ({ person, token: await this.#sessions.open(db, person.id, key, used) }),
      (person, token) => ({ person, token }),
    );
  }

  /**
   * Does `act` in the name of the person these three belong to. Everything else is refused in the same
   * words after the same time, whichever of the three was wrong and whether the e-mail exists (D-049).
   * `again` answers a request that opened a session before and lost the answer.
   */
  async prove<Result extends object>(
    { email, password, code }: Credentials,
    key: string,
    act: (db: Kysely<DB>, person: Person, used: UsedCode) => Promise<Result>,
    again?: (person: Person, token: string) => Result,
  ): Promise<Result> {
    const started = performance.now();
    const address = email.trim().toLowerCase();
    const emailHash = this.#secrets.keyed('email', address);
    // Counted before anything is looked at, so that fifty at the same moment are not fifty looks.
    const attempt = await this.#count(emailHash, key);

    const found = await this.#database
      .selectFrom('staff')
      .select(['id', 'password_hash'])
      .where(sql`lower(email)`, '=', address)
      .$if(!inDevelopment(), (query) => query.where('invented', '=', false))
      .executeTakeFirst();
    const fits = await isPassword(found?.password_hash, password);
    const result =
      found && fits
        ? await this.#database.transaction().execute(async (db) => {
            const staff = await db
              .selectFrom('staff')
              .select(['id', 'name', 'role', 'password_hash', 'totp_secret', 'totp_last_step'])
              .select('stopped_at')
              .where('id', '=', found.id)
              // One after the other, so that a code is taken once.
              .forNoKeyUpdate()
              .executeTakeFirstOrThrow();
            // Stopped, or reset while the password was being checked.
            if (staff.stopped_at) return undefined;
            if (staff.password_hash !== found.password_hash || !staff.totp_secret) return undefined;
            const person = { id: staff.id, name: staff.name, role: staff.role as Role };
            const secret = this.#secrets.decrypt(staff.totp_secret, staff.id);
            const typed = plain(code);

            const opened = again && (await this.#sessions.openedBy(db, staff.id, key));
            if (opened) {
              if (!this.#isCodeOf(opened, secret, typed, staff.id)) return undefined;
              await this.#forget(db, emailHash);
              return again(person, opened.token);
            }
            const used = await this.#take(db, staff.id, secret, typed, Number(staff.totp_last_step));
            if (!used) return undefined;
            await this.#forget(db, emailHash);
            return act(db, person, used);
          })
        : undefined;
    if (result) return result;

    await this.#database
      .updateTable('staff_tries')
      .set({ refused: true })
      .where('email_hash', '=', emailHash)
      .where('last_key', '=', key)
      .execute();
    await sleep(Math.max(0, REFUSAL_MS - (performance.now() - started)));
    throw this.#refusal(attempt);
  }

  /** Takes one try, or refuses at once: while the e-mail waits, or when this request was refused before. */
  async #count(emailHash: Buffer, key: string) {
    const most = await settingAt(this.#database, 'staffTries');
    const minutes = await settingAt(this.#database, 'staffWaitMinutes');
    const over = sql<boolean>`t.last_at <= clock_timestamp() - make_interval(mins => ${minutes})`;
    await sql`
      delete from staff_tries where email_hash in (
        select email_hash from staff_tries where last_at < clock_timestamp() - ${FORGET_AFTER}
        limit 100 for update skip locked
      )`.execute(this.#database);
    const { rows } = await sql<{ tries: number; last_at: Date }>`
      insert into staff_tries as t (email_hash, tries, last_key) values (${emailHash}, 1, ${key})
      on conflict (email_hash) do update set
        tries = case when ${over} then 1 else t.tries + 1 end,
        last_key = excluded.last_key, refused = false, last_at = clock_timestamp()
      where ${over} or (t.tries < ${most} and not (t.refused and t.last_key = excluded.last_key))
      returning tries, last_at`.execute(this.#database);
    const [counted] = rows;
    if (counted) return { ...counted, most, minutes };

    const before = await this.#database
      .selectFrom('staff_tries')
      .select(['tries', 'last_at'])
      .where('email_hash', '=', emailHash)
      .executeTakeFirst();
    // Gone, because the right person came in at this very moment. The next try is the first one again.
    throw this.#refusal({ ...(before ?? { tries: 1, last_at: new Date() }), most, minutes });
  }

  #refusal(attempt: { tries: number; last_at: Date; most: number; minutes: number }): ProblemError {
    const triesLeft = attempt.most - attempt.tries;
    if (triesLeft > 0) {
      return new ProblemError(401, 'code_wrong', 'The e-mail, the password or the code is wrong', {
        triesLeft,
      });
    }
    const waitsUntil = new Date(attempt.last_at.getTime() + attempt.minutes * 60_000).toISOString();
    return new ProblemError(429, 'too_many_tries', 'Too many wrong tries for this e-mail', { waitsUntil });
  }

  async #forget(db: Kysely<DB>, emailHash: Buffer): Promise<void> {
    await db.deleteFrom('staff_tries').where('email_hash', '=', emailHash).execute();
  }

  /** Uses the code up, if it is a right one that nobody used before. */
  async #take(
    db: Kysely<DB>,
    staffId: string,
    secret: Buffer,
    code: string,
    lastStep: number,
  ): Promise<UsedCode | undefined> {
    if (PAPER_CODE.test(code)) {
      const paperCodeHash = this.#secrets.keyed('paperHash', staffId, code);
      const taken = await db
        .updateTable('staff_paper_codes')
        .set({ used_at: sql`clock_timestamp()` })
        .where('staff_id', '=', staffId)
        .where('code_hash', '=', paperCodeHash)
        .where('used_at', 'is', null)
        .returning('staff_id')
        .executeTakeFirst();
      return taken && { paperCodeHash };
    }
    const step = matchingStep(secret, code);
    if (step === undefined || step <= lastStep) return undefined;
    await db.updateTable('staff').set({ totp_last_step: step }).where('id', '=', staffId).execute();
    return { step };
  }

  #isCodeOf(
    session: { step: string | null; paper_code_hash: Buffer | null },
    secret: Buffer,
    code: string,
    staffId: string,
  ): boolean {
    if (session.paper_code_hash) {
      return timingSafeEqual(session.paper_code_hash, this.#secrets.keyed('paperHash', staffId, code));
    }
    return session.step !== null && codeAt(secret, Number(session.step)) === code;
  }
}
