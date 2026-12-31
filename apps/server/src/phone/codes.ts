import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';
import { hashOf, Secrets } from '../staff/secrets.ts';
import { type App, CodeChannel } from './channel.ts';
import { countryCodeOf } from './number.ts';
import { notACaptain, notAnAgent, signedOut } from './sessions.ts';

/** Longer than the longest limit counts, which is one Syrian day. */
const FORGET_AFTER = sql`interval '2 days'`;
/** How long somebody new may take for the form about them. */
const SIGN_UP = sql<Date>`clock_timestamp() + interval '30 minutes'`;
const SYRIA = '963';
/** The bill and the reason are the same for every request of a minute. One line is enough. */
const LOG_AGAIN_MS = 60_000;

const today = sql<Date>`date_trunc('day', clock_timestamp() at time zone 'Asia/Damascus') at time zone 'Asia/Damascus'`;

export type ProvenNumber = {
  codeId: string;
  /** For somebody without an account. */
  signUpToken: string;
  /** The same request arrived before, and did its work then. */
  isRepeat: boolean;
};

/** What a code opens. One for an application opens no account, also not later. */
type Purpose = 'signIn' | 'application';
const TABLE = { customer: 'customers', captain: 'captains', agent: 'agents' } as const;

/** One after the other for everything that these words name, until the transaction ends. */
export const lockFor = (db: Kysely<DB>, what: string, words: string) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${`${what} ${words}`}, 0))`.execute(db);

/**
 * The application that this number may still follow or continue. The caller holds the lock of the number, and
 * with `isHeld` nobody decides about it, or erases it, until the transaction ends.
 */
export const openApplicationOf = (db: Kysely<DB>, number: string, isHeld = false) =>
  db
    .selectFrom('applications')
    .select(['id', 'state'])
    .where('phone', '=', number)
    .orderBy('created_at', 'desc')
    .limit(1)
    .$if(isHeld, (query) => query.forUpdate())
    .executeTakeFirst();

@Injectable()
export class Codes {
  readonly #database: Database;
  readonly #secrets: Secrets;
  readonly #channel: CodeChannel;
  readonly #logger = new Logger('SignIn');
  readonly #logged = new Map<string, number>();

  constructor(
    @Inject(Database) database: Database,
    @Inject(Secrets) secrets: Secrets,
    @Inject(CodeChannel) channel: CodeChannel,
  ) {
    this.#database = database;
    this.#secrets = secrets;
    this.#channel = channel;
  }

  /**
   * Sends a code, when no limit is reached, and says until when it works. It ends the one before (D-050).
   * `forOffice` is the panel, which opens an application for a number that is no captain's yet.
   */
  async send(
    number: string,
    app: App,
    address: string,
    key: string,
    forOffice?: (db: Kysely<DB>) => Promise<void>,
  ): Promise<Date> {
    const countryCode = countryCodeOf(number);
    if (!countryCode) throw new ProblemError(400, 'validation_failed', 'This is not a clean phone number');
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const purpose: Purpose = forOffice ? 'application' : 'signIn';
    const addressHash = this.#secrets.keyed('address', address);
    await this.#forgetOld();

    const outcome = await this.#database.transaction().execute(async (db) => {
      // Always in this order, so that two requests never wait for each other.
      await lockFor(db, 'number', number);
      await lockFor(db, 'address', addressHash.toString('hex'));

      const before = await db
        .selectFrom('sign_in_codes')
        .select(['number', 'app', 'purpose', 'expires_at'])
        .where('idempotency_key', '=', key)
        .executeTakeFirst();
      if (before) {
        const isSame = before.number === number && before.app === app && before.purpose === purpose;
        if (isSame) return { expiresAt: before.expires_at };
        throw new ProblemError(409, 'idempotency_key_reused', 'This key was used for another request');
      }

      const known = await db
        .selectFrom(TABLE[app])
        .select('id')
        .where('number', '=', number)
        .executeTakeFirst();
      if (forOffice) {
        if (known) {
          throw new ProblemError(409, 'number_taken', 'This number belongs to a captain', {
            reason: 'captain',
          });
        }
        await forOffice(db);
      }
      const reached = await this.#sharedLimit(db, countryCode, addressHash);
      // Whoever has begun an application follows it, also when nobody new may begin one (F037).
      const isApplicant = app === 'captain' && !known && (await openApplicationOf(db, number)) !== undefined;
      const mayJoin = app === 'customer' || (app === 'captain' && (await settingAt(db, 'joiningOpen')));
      if (!known && !isApplicant && !forOffice && !mayJoin) {
        // Counted, so that nobody asks for one number after the other who drives for us or takes our money.
        if (reached === 'address') {
          this.#report(reached, countryCode);
          return this.#refused('shared');
        }
        await db
          .insertInto('sign_in_messages')
          .values({ country_code: countryCode, address_hash: addressHash })
          .execute();
        return { refusal: app === 'agent' ? notAnAgent() : notACaptain() };
      }

      const sent = await db
        .selectFrom('sign_in_messages')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('number', '=', number)
        .where('sent_at', '>=', today)
        .executeTakeFirstOrThrow();
      if (Number(sent.count) >= (await settingAt(db, 'messagesPerNumberPerDay')))
        return this.#refused('number');
      if (!this.#channel.works) return this.#refused('shared');
      if (reached) {
        this.#report(reached, countryCode);
        if (!known && !isApplicant) return this.#refused('shared');
      }

      await db
        .updateTable('sign_in_codes')
        .set({ ended_at: sql`clock_timestamp()`, ended_why: 'replaced' })
        .where('number', '=', number)
        .where('app', '=', app)
        .where('ended_at', 'is', null)
        .execute();
      const id = randomUUID();
      const minutes = await settingAt(db, 'signInCodeMinutes');
      const { expires_at } = await db
        .insertInto('sign_in_codes')
        .values({
          id,
          number,
          app,
          purpose,
          code_hash: this.#secrets.keyed('code', id, code),
          expires_at: sql`clock_timestamp() + make_interval(mins => ${minutes})`,
          idempotency_key: key,
        })
        .returning('expires_at')
        .executeTakeFirstOrThrow();
      await db
        .insertInto('sign_in_messages')
        .values({ number, country_code: countryCode, address_hash: addressHash })
        .execute();
      return { expiresAt: expires_at, send: true };
    });
    if ('refusal' in outcome) throw outcome.refusal;
    // After it is saved: a code that nobody can use must not arrive.
    if (outcome.send) await this.#channel.send(number, app, code);
    return outcome.expiresAt;
  }

  /**
   * Uses the code up and does `act` with it in the same transaction. The same request again gets what it
   * got before (INV-11); of any number at the same moment only as many wrong ones are looked at as there
   * are tries.
   */
  async take<Result>(
    { number, app, code, purpose = 'signIn' }: { number: string; app: App; code: string; purpose?: Purpose },
    key: string,
    act: (db: Kysely<DB>, proven: ProvenNumber) => Promise<Result>,
  ): Promise<Result> {
    const outcome = await this.#database.transaction().execute(async (db) => {
      await lockFor(db, 'number', number);
      const all = () =>
        db
          .selectFrom('sign_in_codes')
          .selectAll()
          .where('number', '=', number)
          .where('app', '=', app)
          .where('purpose', '=', purpose);
      const isRight = (row: { id: string; code_hash: Buffer }) =>
        timingSafeEqual(row.code_hash, this.#secrets.keyed('code', row.id, code));
      const proven = (id: string, isRepeat = false) => ({
        ...{ codeId: id, signUpToken: this.#signUpToken(id), isRepeat },
      });

      const usedBefore = await all().where('used_key', '=', key).executeTakeFirst();
      if (usedBefore) {
        return isRight(usedBefore)
          ? { result: await act(db, proven(usedBefore.id, true)) }
          : {
              refusal: new ProblemError(409, 'idempotency_key_reused', 'This key was used with another code'),
            };
      }

      const latest = await all().orderBy('created_at', 'desc').limit(1).executeTakeFirst();
      if (latest?.ended_why === 'tries') return { refusal: tooManyTries() };
      const { rows } = await sql<{ now: Date }>`select clock_timestamp() as now`.execute(db);
      if (!latest || latest.ended_at || latest.expires_at <= (rows[0]?.now ?? latest.expires_at)) {
        return { refusal: new ProblemError(401, 'code_expired', 'There is no code that still works') };
      }

      const most = await settingAt(db, 'signInCodeTries');
      if (latest.last_key === key) return { refusal: wrongCode(most - latest.tries) };
      if (!isRight(latest)) {
        const tries = latest.tries + 1;
        const dead = tries >= most;
        await db
          .updateTable('sign_in_codes')
          .set({
            tries,
            last_key: key,
            ...(dead && { ended_at: sql`clock_timestamp()`, ended_why: 'tries' }),
          })
          .where('id', '=', latest.id)
          .execute();
        return { refusal: dead ? tooManyTries() : wrongCode(most - tries) };
      }
      await db
        .updateTable('sign_in_codes')
        .set({ ended_at: sql`clock_timestamp()`, ended_why: 'used', used_key: key })
        .where('id', '=', latest.id)
        .execute();
      return { result: await act(db, proven(latest.id)) };
    });
    // Thrown out here, because inside it would undo the count.
    if ('refusal' in outcome) throw outcome.refusal;
    return outcome.result;
  }

  #signUpToken(codeId: string): string {
    return this.#secrets.keyed('signUp', codeId).toString('base64url');
  }

  /** Lets whoever holds the token fill in the form about them, once and for half an hour. `phoneMark`: of an applicant. */
  async offerSignUp(db: Kysely<DB>, codeId: string, tokenHash: Buffer, phoneMark?: Buffer): Promise<void> {
    await db
      .updateTable('sign_in_codes')
      .set({ sign_up_hash: tokenHash, sign_up_until: SIGN_UP, phone_mark: phoneMark ?? null })
      .where('id', '=', codeId)
      .where('sign_up_hash', 'is', null)
      .execute();
  }

  /**
   * Whose code let them say who they are, in the transaction that makes the account or the application. It
   * holds the lock of the number from here on, like every other step of this number.
   */
  async signingUp(
    db: Kysely<DB>,
    token: string,
    app: App,
    key: string,
  ): Promise<{ id: string; number: string; phoneMark: Buffer | null }> {
    const mine = db
      .selectFrom('sign_in_codes')
      .where('sign_up_hash', '=', hashOf(token))
      .where('app', '=', app);
    const found = await mine.select('number').executeTakeFirst();
    if (!found) throw signedOut();
    await lockFor(db, 'number', found.number);
    const code = await mine
      .select(['id', 'number', 'signed_up_key', 'phone_mark'])
      .select(sql<boolean>`sign_up_until > clock_timestamp()`.as('in_time'))
      .executeTakeFirst();
    // In its time the form opens as often as it is sent, always with the same account and session: whoever
    // lost the answer may have changed a word before trying again, which makes it another request.
    if (!code || !(code.in_time || code.signed_up_key === key)) throw signedOut();
    if (!code.signed_up_key) {
      // The mark goes from here into the session, and nothing of it stays.
      const used = { signed_up_key: key, phone_mark: null };
      await db.updateTable('sign_in_codes').set(used).where('id', '=', code.id).execute();
    }
    return { id: code.id, number: code.number, phoneMark: code.phone_mark };
  }

  async #sharedLimit(db: Kysely<DB>, countryCode: string, addressHash: Buffer) {
    const count = (query: 'address' | 'country') =>
      db
        .selectFrom('sign_in_messages')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .$if(query === 'address', (q) =>
          q
            .where('address_hash', '=', addressHash)
            .where('sent_at', '>', sql<Date>`clock_timestamp() - interval '1 hour'`),
        )
        .$if(query === 'country', (q) =>
          q
            .where('country_code', '=', countryCode)
            .where('number', 'is not', null)
            .where('sent_at', '>=', today),
        )
        .executeTakeFirstOrThrow()
        .then((row) => Number(row.count));
    if ((await count('address')) >= (await settingAt(db, 'codesPerAddressPerHour'))) return 'address';
    const setting = countryCode === SYRIA ? 'messagesToSyriaPerDay' : 'messagesPerCountryPerDay';
    // Locked last and only around the count: all of Syria comes through here.
    await lockFor(db, 'country', countryCode);
    return (await count('country')) >= (await settingAt(db, setting)) ? 'country' : undefined;
  }

  #refused(reason: 'number' | 'shared') {
    return { refusal: new ProblemError(429, 'too_many_messages', 'No more codes for now', { reason }) };
  }

  /** Somebody has to look: either we became popular or somebody spends our money. */
  #report(limit: 'address' | 'country', countryCode: string): void {
    const what = `${limit} ${countryCode}`;
    if (Date.now() - (this.#logged.get(what) ?? 0) < LOG_AGAIN_MS) return;
    this.#logged.set(what, Date.now());
    this.#logger.error({ message: 'The limit of sign-in messages is reached', limit, countryCode });
  }

  /** A few with every request, by one request at a time, so that nobody waits for it. */
  async #forgetOld(): Promise<void> {
    for (const { table, since } of [
      { table: sql.table('sign_in_messages'), since: sql.ref('sent_at') },
      { table: sql.table('sign_in_codes'), since: sql.ref('created_at') },
    ]) {
      await sql`
        with turn as materialized (select pg_try_advisory_xact_lock(hashtextextended('forget sign-ins', 0)) as mine)
        delete from ${table} where (select mine from turn) and id in (
          select id from ${table} where ${since} < clock_timestamp() - ${FORGET_AFTER} limit 100
        )`.execute(this.#database);
    }
  }
}

const wrongCode = (triesLeft: number) =>
  new ProblemError(401, 'code_wrong', 'The code is wrong', { triesLeft });
const tooManyTries = () => new ProblemError(429, 'too_many_tries', 'Too many wrong tries for this code');
