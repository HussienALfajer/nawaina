import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { inDevelopment } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { writeLog } from './audit-log.ts';
import { matchingStep } from './changing-code.ts';
import { hashPassword, isPassword } from './password.ts';
import type { Role } from './roles.ts';
import { hashOf, Secrets } from './secrets.ts';
import { type Person, Sessions } from './sessions.ts';

/** RFC 4226 recommends 160 bits. */
const SECRET_BYTES = 20;
const PAPER_CODES = 10;

const linkGone = () =>
  new ProblemError(410, 'link_gone', 'This link was used, is older than 24 hours or was replaced');

export type NewStaff = { email: string; name: string; role: Role };
export type Opened = { person: Person; token: string; paperCodes: string[] };

/** Accounts of the staff, and the link that opens one. */
@Injectable()
export class People {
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

  /** Returns the secret part of the link, or nothing when the e-mail has an account. */
  add(person: NewStaff): Promise<string | undefined> {
    return this.#database.transaction().execute(async (db) => {
      const added = await this.insert(db, person);
      if (!added) return undefined;
      await writeLog(db, { action: 'link_made', forStaffId: added.id });
      return this.linkToken(added.linkId);
    });
  }

  /** For somebody who lost the password or the phone: everything old ends, and a new link begins. */
  reset(email: string): Promise<{ name: string; token: string } | undefined> {
    return this.#database.transaction().execute(async (db) => {
      const person = await db
        .selectFrom('staff')
        .select(['id', 'name', 'stopped_at'])
        .where(sql`lower(email)`, '=', email.toLowerCase())
        .forNoKeyUpdate()
        .executeTakeFirst();
      if (!person) return undefined;
      if (person.stopped_at) throw new ProblemError(409, 'transition_refused', `${person.name} was stopped`);
      const linkId = await this.beginAgain(db, person.id);
      await writeLog(db, { action: 'link_made', forStaffId: person.id });
      return { name: person.name, token: this.linkToken(linkId) };
    });
  }

  /** A person and their link, or nothing when the e-mail has an account. The caller writes the log. */
  async insert(
    db: Kysely<DB>,
    { email, name, role }: NewStaff,
  ): Promise<{ id: string; linkId: string } | undefined> {
    const added = await db
      .insertInto('staff')
      .values({ email: email.toLowerCase(), name, role })
      .onConflict((conflict) => conflict.expression(sql`lower(email)`).doNothing())
      .returning('id')
      .executeTakeFirst();
    return added && { id: added.id, linkId: await this.#makeLink(db, added.id) };
  }

  /** Takes password, phone, paper codes, sessions and open links away. Returns the ID of the new link. */
  async beginAgain(db: Kysely<DB>, staffId: string): Promise<string> {
    await db
      .updateTable('staff')
      .set({ password_hash: null, totp_secret: null })
      .where('id', '=', staffId)
      .execute();
    await db.deleteFrom('staff_paper_codes').where('staff_id', '=', staffId).execute();
    await this.shutOut(db, staffId, 'reset');
    return this.#makeLink(db, staffId);
  }

  /** Ends every session and every link that nobody has used yet. */
  async shutOut(db: Kysely<DB>, staffId: string, why: 'reset' | 'stopped'): Promise<void> {
    await db.deleteFrom('staff_links').where('staff_id', '=', staffId).where('used_at', 'is', null).execute();
    await db
      .updateTable('staff_sessions')
      .set({ ended_at: sql`clock_timestamp()`, ended_why: why })
      .where('staff_id', '=', staffId)
      .where('ended_at', 'is', null)
      .execute();
  }

  /** Calculated, so that a repeated request gets the same link and nobody has to store it (INV-11). */
  linkToken(linkId: string): string {
    return this.#secrets.keyed('staffLink', linkId).toString('base64url');
  }

  async #makeLink(db: Kysely<DB>, staffId: string): Promise<string> {
    const id = randomUUID();
    const secret = this.#secrets.encrypt(randomBytes(SECRET_BYTES), staffId);
    await db
      .insertInto('staff_links')
      .values({ id, staff_id: staffId, token_hash: hashOf(this.linkToken(id)), totp_secret: secret })
      .execute();
    return id;
  }

  async #linkOf(token: string) {
    const link = await this.#database
      .selectFrom('staff_links as l')
      .innerJoin('staff as p', 'p.id', 'l.staff_id')
      .select(['l.id', 'l.staff_id', 'l.totp_secret', 'l.used_key', 'p.name', 'p.email', 'p.role'])
      .select('p.password_hash')
      .where('l.token_hash', '=', hashOf(token))
      .where('l.expires_at', '>', sql<Date>`clock_timestamp()`)
      .where('p.stopped_at', 'is', null)
      .$if(!inDevelopment(), (query) => query.where('p.invented', '=', false))
      .executeTakeFirst();
    if (!link) throw linkGone();
    return link;
  }

  /** What the page behind the link shows. Opening it does not use it up. */
  async openLink(token: string): Promise<NewStaff & { secret: Buffer }> {
    const { totp_secret, staff_id, email, name, role } = await this.#linkOf(token);
    if (!totp_secret) throw linkGone();
    return { email, name, role: role as Role, secret: this.#secrets.decrypt(totp_secret, staff_id) };
  }

  /** The password and the phone of a person, once per link. The person is inside afterwards. */
  async useLink(token: string, password: string, code: string, key: string): Promise<Opened> {
    const link = await this.#linkOf(token);
    if (!link.totp_secret) return this.#usedBefore(link, password, key);
    const step = matchingStep(
      this.#secrets.decrypt(link.totp_secret, link.staff_id),
      code.replace(/\s/g, ''),
    );
    if (step === undefined) throw new ProblemError(401, 'code_wrong', 'The code does not fit this secret');

    const passwordHash = await hashPassword(password);
    const session = await this.#database.transaction().execute(async (db) => {
      // First the person, as a reset does, so that the two never wait for each other.
      await db.selectFrom('staff').select('id').where('id', '=', link.staff_id).forNoKeyUpdate().execute();
      const used = await db
        .updateTable('staff_links')
        .set({ used_at: sql`clock_timestamp()`, used_key: key, totp_secret: null })
        .where('id', '=', link.id)
        .where('used_at', 'is', null)
        .returning('id')
        .executeTakeFirst();
      if (!used) return undefined;
      await db
        .updateTable('staff')
        .set({ password_hash: passwordHash, totp_secret: link.totp_secret, totp_last_step: step })
        .where('id', '=', link.staff_id)
        .execute();
      const codes = this.#paperCodesOf(link);
      if (codes.length > 0) {
        await db
          .insertInto('staff_paper_codes')
          .values(
            codes.map((paper) => ({
              staff_id: link.staff_id,
              code_hash: this.#secrets.keyed('paperHash', link.staff_id, paper),
            })),
          )
          .execute();
      }
      return this.#sessions.open(db, link.staff_id, key, { step });
    });
    // Somebody was faster. Perhaps it was this same request, whose answer was lost.
    if (!session) return this.#usedBefore(await this.#linkOf(token), password, key);
    return this.#opened(link, session);
  }

  /** INV-11: the same request gets the same answer again, paper codes included. Any other one is too late. */
  async #usedBefore(link: Link, password: string, key: string): Promise<Opened> {
    const session =
      link.used_key === key &&
      (await isPassword(link.password_hash, password)) &&
      (await this.#sessions.openedBy(this.#database, link.staff_id, key));
    if (!session) throw linkGone();
    return this.#opened(link, session.token);
  }

  #opened(link: Link, token: string): Opened {
    const person = { id: link.staff_id, name: link.name, role: link.role as Role };
    return { person, token, paperCodes: this.#paperCodesOf(link) };
  }

  /** Ten different ones for an owner, whom nobody else can let in again. Calculated, so never stored. */
  #paperCodesOf({ id, role }: Pick<Link, 'id' | 'role'>): string[] {
    const codes = new Set<string>();
    for (let at = 0; role === 'owner' && codes.size < PAPER_CODES; at += 1) {
      const number = this.#secrets.keyed('paper', id, String(at)).readBigUInt64BE() % 10n ** 10n;
      codes.add(String(number).padStart(10, '0'));
    }
    return [...codes];
  }
}
type Link = {
  id: string;
  staff_id: string;
  used_key: string | null;
  name: string;
  role: string;
  password_hash: string | null;
};
