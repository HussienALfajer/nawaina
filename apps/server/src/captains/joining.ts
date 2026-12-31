import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql, type Transaction } from 'kysely';
import type { z } from 'zod';
import { Database } from '../database/database.ts';
import { asProblem } from '../database/refusal.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { Codes, lockFor, openApplicationOf } from '../phone/codes.ts';
import { type Entered, findPerson } from '../phone/customers.ts';
import { PhoneSessions, signedOut } from '../phone/sessions.ts';
import { onceForPhone } from '../rides/once.ts';
import { notFound } from '../rides/ride.ts';
import { settingAt } from '../settings/settings.ts';
import { Secrets } from '../staff/secrets.ts';
import { closed, dropOtherCar, eraseWithEarlier, type Held, refused, takeOver } from './applications.ts';
import { type Joining, joinedAs, joiningOf } from './joining-shapes.ts';
import type { PaperKind } from './papers.ts';
import type { Car } from './shapes.ts';
import { cleanPart, isNeeded, mayKeepRecord, paperIn, storePart } from './storing.ts';

type Trx = Transaction<DB>;
type AboutMe = { firstName: string; lastName: string; car: z.infer<typeof Car> | null };
/** What a request of an applicant carries: which phone, and the key of the request (INV-11). */
export type Asking = { token: string | undefined; key: string };

const now = sql<Date>`clock_timestamp()`;

/**
 * From «ابدأ الطلب» to the last word of the applicant (F037). Which application it is follows from the session
 * alone, and every change holds its row first, as those of the office do.
 */
@Injectable()
export class JoiningOnPhone {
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

  /** Makes the application, keeps the consent and opens the session, all or nothing (INV-12). */
  start(token: string | undefined, consentVersion: string, key: string): Promise<Entered> {
    if (!token) throw signedOut();
    return this.#database.transaction().execute(async (db) => {
      const { id: codeId, number, phoneMark } = await this.#codes.signingUp(db, token, 'captain', key);
      const session = await db
        .selectFrom('phone_sessions')
        .select('ended_at')
        .where('id', '=', codeId)
        .executeTakeFirst();
      // It was begun with this code and is over. Whoever begins again needs a new one.
      if (session?.ended_at) throw signedOut('ended');
      let application = await openApplicationOf(db, number, true);
      const person = await findPerson(db, number, 'captain');
      if (person) {
        await this.#sessions.mark(db, { id: person.id, app: 'captain' }, phoneMark);
        return { token: await this.#sessions.open(db, person, codeId), person };
      }
      if (!application) {
        await this.#needsOpenDoor(db);
        application = await db
          .insertInto('applications')
          .values({ state: 'draft', phone: number, code_id: codeId })
          .returning(['id', 'state'])
          .executeTakeFirstOrThrow();
        await this.#keepConsent(db, application.id, 'joining', consentVersion);
      }
      return {
        token: await this.#sessions.open(db, { id: application.id, app: 'applicant' }, codeId, phoneMark),
        person: null,
        joining: await joiningOf(db, application.id),
      };
    });
  }

  async read(token: string | undefined): Promise<Joining> {
    const person = await this.#sessions.use(token);
    if (person.app === 'captain') return joinedAs(this.#database, person.id);
    if (person.app === 'customer') throw notFound();
    const joining = await joiningOf(this.#database, person.id);
    if (joining) return joining;
    // It became a captain's, or ended, between the two questions.
    const { id, app } = await this.#sessions.use(token);
    if (app !== 'captain') throw signedOut('application_over');
    return joinedAs(this.#database, id);
  }

  say(asking: Asking, about: AboutMe): Promise<Joining> {
    return this.#change(asking, { about }, async (trx, held) => {
      if (held.state !== 'draft') throw refused('It was sent already');
      const { firstName, lastName, car } = about;
      await dropOtherCar(trx, held, car);
      await this.#touch(trx, held, {
        ...{ first_name: firstName, last_name: lastName, vehicle_type: car?.type ?? null },
        ...{ model: car?.model ?? null, colour: car?.colour ?? null, plate: car?.plate ?? null },
        is_own_car: car?.isOwn ?? null,
      });
    });
  }

  /** LAW-7: the criminal record is kept only for whoever agrees to it. All others bring it with them. */
  consent(asking: Asking, isGiven: boolean, version: string): Promise<Joining> {
    return this.#change(asking, { consent: isGiven, version }, async (trx, held) => {
      if (held.state === 'rejected') throw refused('It was rejected');
      const document = await paperIn(trx, { application_id: held.id }, 'criminalRecord');
      const has = await mayKeepRecord(trx, held.id);
      if (isGiven) {
        if (!has) await this.#keepConsent(trx, held.id, 'criminalRecord', version);
      } else {
        const isDecided =
          document?.state === 'accepted' || (held.state === 'sent' && document?.state === 'sent');
        if (isDecided) throw refused('This paper is under review');
        if (has) await this.#keepConsent(trx, held.id, 'criminalRecord', version, false);
        const toBring = { state: 'toBring', reason: null, decided_by: null, decided_at: null };
        if (document) {
          await trx.deleteFrom('document_pictures').where('document_id', '=', document.id).execute();
          await trx
            .updateTable('documents')
            .set({ ...toBring, version: document.version + 1, changed_at: now })
            .where('id', '=', document.id)
            .execute();
        } else {
          await trx
            .insertInto('documents')
            .values({ ...toBring, application_id: held.id, kind: 'criminalRecord' })
            .execute();
        }
      }
      await this.#touch(trx, held);
    });
  }

  async photograph(
    asking: Asking,
    { kind, part, picture }: { kind: PaperKind; part: number; picture: Buffer },
  ): Promise<Joining> {
    // A stranger learns nothing about a picture. Whose it is, is asked again when the change begins.
    await this.#sessions.use(asking.token);
    const clean = cleanPart(kind, part, picture);
    const asked = { kind, part, picture: picture.toString('base64') };
    return this.#change(asking, asked, async (trx, held) => {
      if (held.state === 'rejected') throw refused('It was rejected');
      if (!(await isNeeded(trx, kind, held))) throw refused('This car needs no such paper');
      if (kind === 'criminalRecord' && !(await mayKeepRecord(trx, held.id))) {
        throw refused('No picture of a criminal record without a consent');
      }
      const document = await paperIn(trx, { application_id: held.id }, kind);
      const isHere = document?.state === 'sent' || document?.state === 'accepted';
      if (held.state === 'sent' && isHere) throw refused('This paper is here already');
      const { id, isWhole } = await storePart(
        ...([trx, this.#secrets, { application_id: held.id }] as const),
        { kind, part, clean, by: null },
        document,
        // Before the sending one side of a paper that is here may be taken again.
        document?.state !== 'arriving' && document?.state !== 'sent',
      );
      if (isWhole) await trx.updateTable('documents').set({ state: 'sent' }).where('id', '=', id).execute();
      await this.#touch(trx, held);
    });
  }

  /** «أرسل الطلب» */
  send(asking: Asking): Promise<Joining> {
    return this.#change(asking, { send: true }, async (trx, held) => {
      if (held.state === 'sent') return;
      if (held.state !== 'draft') throw refused('It was decided');
      const papers = (await joiningOf(trx, held.id))?.papers ?? [];
      const isReady =
        papers.length > 0 && papers.every(({ state }) => ['sent', 'accepted', 'toBring'].includes(state));
      if (!isReady || !held.first_name || !held.last_name) throw refused('Something is missing');
      await this.#touch(trx, held, { state: 'sent', sent_at: now });
    });
  }

  /** After a rejection, with what was good. Pressed twice, it is one application. */
  async again(asking: Asking, consentVersion: string): Promise<Joining> {
    const person = await this.#sessions.use(asking.token);
    if (person.app === 'applicant') {
      try {
        await this.#database.transaction().execute(async (trx) => {
          await lockFor(trx, 'number', person.number);
          const held = await this.#hold(trx, person.id);
          if (held.state !== 'rejected') return;
          await this.#needsOpenDoor(trx);
          const { id } = await trx
            .insertInto('applications')
            .values({
              ...{
                state: 'draft',
                phone: held.phone,
                first_name: held.first_name,
                last_name: held.last_name,
              },
              ...{ vehicle_type: held.vehicle_type, model: held.model, colour: held.colour },
              ...{ plate: held.plate, is_own_car: held.is_own_car, previous_id: held.id },
            })
            .returning('id')
            .executeTakeFirstOrThrow();
          await this.#keepConsent(trx, id, 'joining', consentVersion);
          await takeOver(trx, held.id, id);
        });
      } catch (error) {
        throw asProblem(error);
      }
    }
    const joining = await this.read(asking.token);
    // Pressed again after it went on: a second press finds the draft that the first one made.
    if (joining.state !== 'draft')
      throw joining.state === 'activated' ? closed() : refused('Nothing to repeat');
    return joining;
  }

  /** «احذف الطلب» and «اسحب الطلب». Whoever asks again after it is done hears no error. */
  async withdraw(asking: Asking): Promise<void> {
    try {
      const person = await this.#sessions.use(asking.token);
      if (person.app === 'captain') throw closed();
      if (person.app === 'customer') throw notFound();
      await this.#database.transaction().execute(async (trx) => {
        await eraseWithEarlier(trx, await this.#hold(trx, person.id));
      });
    } catch (error) {
      const isDone = error instanceof ProblemError && error.details.reason === 'application_over';
      if (!isDone) throw asProblem(error);
    }
  }

  /** One change of the application of this phone, once, and what it looks like afterwards. */
  async #change(
    { token, key }: Asking,
    asked: object,
    work: (trx: Trx, held: Held) => Promise<void>,
  ): Promise<Joining> {
    const person = await this.#sessions.use(token);
    if (person.app === 'captain') throw closed();
    if (person.app === 'customer') throw notFound();
    // Only a hash with a key is kept of what they asked: names, numbers and pictures must not outlive an
    // erased application (INV-12).
    const hash = this.#secrets.keyed('request', JSON.stringify(asked)).toString('base64url');
    await onceForPhone(this.#database, { key, personId: person.id, asked: hash }, async (trx) => {
      await work(trx, await this.#hold(trx, person.id));
      return {};
    });
    return this.read(token);
  }

  async #hold(trx: Trx, id: string): Promise<Held> {
    const held = await trx
      .selectFrom('applications')
      .selectAll()
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (held?.state === 'activated') throw closed();
    if (!held || held.state === 'erased') throw signedOut('application_over');
    return held;
  }

  async #touch(trx: Trx, { id, version }: Held, set: Record<string, unknown> = {}): Promise<void> {
    await trx
      .updateTable('applications')
      .set({ ...set, version: version + 1, changed_at: now })
      .where('id', '=', id)
      .execute();
  }

  async #needsOpenDoor(db: Kysely<DB>): Promise<void> {
    if (await settingAt(db, 'joiningOpen')) return;
    throw new ProblemError(403, 'joining_closed', 'Nobody new may apply yet');
  }

  async #keepConsent(
    db: Kysely<DB>,
    application: string,
    which: 'joining' | 'criminalRecord',
    version: string,
    isGiven = true,
  ): Promise<void> {
    await db
      .insertInto('consents')
      .values({ application_id: application, which, version, is_given: isGiven })
      .execute();
  }
}
