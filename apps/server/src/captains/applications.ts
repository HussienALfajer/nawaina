import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, type Selectable, sql, type Transaction } from 'kysely';
import type { z } from 'zod';
import { Database } from '../database/database.ts';
import { asProblem } from '../database/refusal.ts';
import type { DB, Applications as Row } from '../database/schema.generated.ts';
import { once } from '../http/once.ts';
import { ProblemError } from '../http/problem.ts';
import { Codes } from '../phone/codes.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import {
  CAR_PAPERS,
  CRIMINAL_RECORD_CONSENT,
  type DocumentKind,
  dayOn,
  isOfficePaper,
  JOINING_CONSENT,
  type PaperKind,
  PICTURE_BYTES,
  PORTRAIT_BYTES,
  picturesOf,
  TAKEN_OVER,
  TAKEN_OVER_WITH_THE_CAR,
} from './papers.ts';
import { cleanPicture } from './picture.ts';
import { type Car, canMeet, notFound, papersOf, stageOf } from './shapes.ts';

/** Who of the staff asks, and the key of the request (INV-11). */
export type Request = { key: string; person: Person };
export type About = { firstName: string; lastName: string; car: z.infer<typeof Car> };
type Held = Selectable<Row>;
type Trx = Transaction<DB>;

const now = sql<Date>`clock_timestamp()`;
const refused = (title: string) => new ProblemError(409, 'transition_refused', title);
const changed = () => new ProblemError(409, 'application_changed', 'Somebody changed this application');
const taken = (title: string, reason?: string) =>
  new ProblemError(409, 'number_taken', title, reason ? { reason } : {});
/** No name, number or word about a person stays in a row that was erased or activated (INV-12). */
const EMPTY = {
  ...{ phone: null, first_name: null, last_name: null, vehicle_type: null, model: null, colour: null },
  ...{ plate: null, is_own_car: null, interview_note: null, reason: null },
};

/** Takes an application out of the world: pictures, papers and every word about the person. */
export async function emptyApplication(trx: Kysely<DB>, id: string): Promise<void> {
  await trx.deleteFrom('documents').where('application_id', '=', id).execute();
  await trx
    .updateTable('applications')
    .set({ state: 'erased', ...EMPTY, changed_at: now })
    .set((row) => ({ version: row('version', '+', 1) }))
    .where('id', '=', id)
    .execute();
}

/**
 * From the first word in the office to a captain (F037). Every change holds the row of the application
 * first, so two people never decide at the same moment, and names the version that was seen.
 */
@Injectable()
export class Applications {
  readonly #database: Database;
  readonly #codes: Codes;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Codes) codes: Codes,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#database = database;
    this.#codes = codes;
    this.#secrets = secrets;
  }

  /** The code goes to the phone of the applicant, who reads it out: so the number is theirs. */
  sendCode(number: string, address: string, key: string): Promise<Date> {
    return this.#codes.send(number, 'captain', address, key, async (db) => {
      const open = await db
        .selectFrom('applications')
        .select('id')
        .where('phone', '=', number)
        .where('state', '=', 'sent')
        .executeTakeFirst();
      if (open) throw taken('This number has an application', 'application');
    });
  }

  /** Opens an application with the code, or goes on with what was begun on the phone. Returns its ID. */
  async open(
    { number, code, firstName, lastName, car }: About & { number: string; code: string },
    { key, person }: Request,
  ): Promise<string> {
    try {
      const proof = { number, app: 'captain', code, purpose: 'application' } as const;
      return await this.#codes.take(proof, key, async (db, { codeId }) => {
        const before = await db
          .selectFrom('applications')
          .select('id')
          .where('code_id', '=', codeId)
          .executeTakeFirst();
        if (before) return before.id;
        const captain = await db
          .selectFrom('captains')
          .select('id')
          .where('number', '=', number)
          .executeTakeFirst();
        if (captain) throw taken('This number belongs to a captain', 'captain');
        const earlier = await db
          .selectFrom('applications')
          .selectAll()
          .where('phone', '=', number)
          .orderBy('created_at', 'desc')
          .forUpdate()
          .execute();
        if (earlier.some(({ state }) => state === 'sent')) {
          throw taken('This number has an application', 'application');
        }
        const about = {
          ...{ state: 'sent', phone: number, first_name: firstName, last_name: lastName },
          ...{ vehicle_type: car.type, model: car.model, colour: car.colour, plate: car.plate },
          ...{ is_own_car: car.isOwn, opened_by: person.id, code_id: codeId, sent_at: now },
        };
        const draft = earlier.find(({ state }) => state === 'draft');
        const rejected = earlier.find(({ state }) => state === 'rejected');
        const { id } = draft
          ? await db
              .updateTable('applications')
              .set({ ...about, version: draft.version + 1, changed_at: now })
              .where('id', '=', draft.id)
              .returning('id')
              .executeTakeFirstOrThrow()
          : await db
              .insertInto('applications')
              .values({ ...about, previous_id: rejected?.id ?? null })
              .returning('id')
              .executeTakeFirstOrThrow();
        await db
          .insertInto('consents')
          .values({
            ...{ application_id: id, which: 'joining', how: 'office', given_to: person.id },
            version: JOINING_CONSENT,
          })
          .execute();
        if (rejected && !draft) await this.#takeOver(db, rejected.id, id);
        // Whoever comes to the office brings it to the interview, unless it is photographed before.
        await db
          .insertInto('documents')
          .columns(['application_id', 'kind', 'state'])
          .expression(
            sql`select ${id}::uuid, 'criminalRecord', 'toBring' where not exists (
              select from documents where application_id = ${id} and kind = 'criminalRecord')`,
          )
          .execute();
        await this.#log(db, person, { action: 'application_opened', subject: id });
        return id;
      });
    } catch (error) {
      throw asProblem(error);
    }
  }

  /** What was accepted before and is still good. No photos of the car and no criminal record (D-065). */
  async #takeOver(db: Kysely<DB>, from: string, to: string): Promise<void> {
    await sql`
      update documents d set application_id = ${to}
      from applications old, applications new
      where old.id = ${from} and new.id = ${to} and d.application_id = old.id and d.state = 'accepted'
        and is_paper_valid(d.kind, d.printed_date)
        and d.kind = any (papers_needed(new.vehicle_type, new.is_own_car))
        and (d.kind = any (${TAKEN_OVER}::text[]) or d.kind = any (${TAKEN_OVER_WITH_THE_CAR}::text[])
          and old.vehicle_type = new.vehicle_type and plate_key(old.plate) = plate_key(new.plate)
          and old.is_own_car = new.is_own_car)`.execute(db);
  }

  correct(id: string, version: number, about: About, request: Request): Promise<void> {
    return this.#change(id, version, request, { correct: about }, async (trx, held) => {
      const { car } = about;
      const { rows } = await sql<{ same: boolean }>`
        select ${held.vehicle_type} = ${car.type} and ${held.is_own_car} = ${car.isOwn}
          and plate_key(${held.plate}) = plate_key(${car.plate}) as same`.execute(trx);
      const isSameCar = rows[0]?.same === true;
      if (!isSameCar) {
        await trx
          .deleteFrom('documents')
          .where('application_id', '=', id)
          .where('kind', 'in', [...CAR_PAPERS])
          .execute();
      }
      await this.#log(trx, request.person, { action: 'application_corrected', subject: id });
      return {
        ...{ first_name: about.firstName, last_name: about.lastName, vehicle_type: car.type },
        ...{ model: car.model, colour: car.colour, plate: car.plate, is_own_car: car.isOwn },
        ...(!isSameCar && { car_checked_by: null, car_checked_at: null }),
      };
    });
  }

  interview(
    id: string,
    version: number,
    { at, note }: { at: string; note: string | null },
    request: Request,
  ): Promise<void> {
    return this.#change(id, version, request, { interview: { at, note } }, async (trx) => {
      await this.#needsPapers(trx, id);
      if (!(await settingAt(trx, 'officeAddress'))) throw refused('The office has no address yet');
      const { rows } = await sql<{ late: boolean }>`select ${at}::timestamptz <= now() as late`.execute(trx);
      if (rows[0]?.late) throw new ProblemError(400, 'validation_failed', 'at: lies in the past');
      await this.#log(trx, request.person, { action: 'interview_set', subject: id });
      return {
        ...{ interview_at: new Date(at), interview_note: note },
        // Whoever comes at another time is looked at again.
        ...{ face_matched_by: null, face_matched_at: null },
      };
    });
  }

  face(id: string, version: number, isDone: boolean, request: Request): Promise<void> {
    return this.#change(id, version, request, { face: isDone }, async (trx) => {
      if (isDone) await this.#needsPapers(trx, id);
      await this.#log(trx, request.person, { action: 'face_matched', subject: id, new: { isDone } });
      return isDone
        ? { face_matched_by: request.person.id, face_matched_at: now }
        : { face_matched_by: null, face_matched_at: null };
    });
  }

  car(id: string, version: number, isDone: boolean, request: Request): Promise<void> {
    return this.#change(id, version, request, { car: isDone }, async (trx, held) => {
      if (isDone) await this.#needsPapers(trx, id);
      if (isDone && !held.face_matched_at) throw refused('First the face');
      await this.#log(trx, request.person, { action: 'car_checked', subject: id, new: { isDone } });
      return isDone
        ? { car_checked_by: request.person.id, car_checked_at: now }
        : { car_checked_by: null, car_checked_at: null };
    });
  }

  /** The person refused that a picture is kept: it was read and given back, and only its date stays. */
  criminalRecord(id: string, version: number, date: string, request: Request): Promise<void> {
    return this.#change(id, version, request, { criminalRecord: date }, async (trx) => {
      await this.#needsDate(trx, 'criminalRecord', date);
      const document = await trx
        .selectFrom('documents')
        .select(['id', 'version', 'state', 'is_returned'])
        .where('application_id', '=', id)
        .where('kind', '=', 'criminalRecord')
        .executeTakeFirst();
      if (document?.state === 'accepted' && !document.is_returned) throw refused('It was accepted already');
      const read = {
        ...{ state: 'accepted', printed_date: date, is_returned: true, reason: null },
        ...{ decided_by: request.person.id, decided_at: now, photographed_by: null },
      };
      if (document) {
        await trx.deleteFrom('document_pictures').where('document_id', '=', document.id).execute();
        await trx
          .updateTable('documents')
          .set({ ...read, version: document.version + 1, changed_at: now })
          .where('id', '=', document.id)
          .execute();
      } else {
        await trx
          .insertInto('documents')
          .values({ ...read, application_id: id, kind: 'criminalRecord' })
          .execute();
      }
      await this.#log(trx, request.person, { action: 'criminal_record_read', subject: id });
      return {};
    });
  }

  /** CAP-1, CAP-2, CAP-9: all of it in one transaction. The database looks at everything again by itself. */
  activate(id: string, version: number, request: Request): Promise<void> {
    return this.#change(id, version, request, { activate: true }, async (trx, held) => {
      const papers = (await papersOf(trx, [id])).get(id) ?? [];
      const portrait = await trx
        .selectFrom('documents as d')
        .innerJoin('document_pictures as p', 'p.document_id', 'd.id')
        .select(['d.id', 'p.part', 'p.picture'])
        .where('d.application_id', '=', id)
        .where('d.kind', '=', 'portrait')
        .where('d.state', '=', 'accepted')
        .executeTakeFirst();
      const agreement = await trx
        .selectFrom('documents')
        .select('id')
        .where('application_id', '=', id)
        .where('kind', '=', 'agreement')
        .where('state', '=', 'accepted')
        .executeTakeFirst();
      const stage = stageOf({
        ...{ state: held.state, papers, hasInterview: held.interview_at !== null },
        ...{ face: held.face_matched_at !== null, car: held.car_checked_at !== null },
        agreement: agreement !== undefined,
      });
      if (stage === 'expired') throw dateNotValid('A paper has ended since it was accepted');
      if (stage !== 'ready' || !portrait) throw refused(`Missing: ${stage}`);
      const there = await trx
        .selectFrom('captains')
        .select('id')
        .where('number', '=', held.phone)
        .executeTakeFirst();
      if (there) throw taken('This number belongs to a captain', 'captain');

      const captain = await trx
        .insertInto('captains')
        .values({
          ...{ number: held.phone as string, first_name: held.first_name as string },
          ...{ last_name: held.last_name as string, vehicle_type: held.vehicle_type as string },
          ...{ model: held.model as string, colour: held.colour as string, plate: held.plate as string },
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      // The trigger asks for face, car, agreement and every paper, while they still hang here.
      await trx
        .updateTable('applications')
        .set({ state: 'activated', ...EMPTY, captain_id: captain.id })
        .set({ decided_by: request.person.id, decided_at: now })
        .where('id', '=', id)
        .execute();
      await this.#dropCriminalRecord(trx, id);
      await trx
        .updateTable('documents')
        .set({ application_id: null, captain_id: captain.id })
        .where('application_id', '=', id)
        .execute();
      await trx
        .insertInto('photos')
        .values({ captain_id: captain.id, picture: this.#open(portrait.picture, portrait.id, portrait.part) })
        .execute();
      await this.#log(trx, request.person, { action: 'application_activated', subject: id });
      return {};
    });
  }

  reject(id: string, version: number, reason: string, request: Request): Promise<void> {
    return this.#change(id, version, request, { reject: reason }, async (trx) => {
      await this.#dropCriminalRecord(trx, id);
      await this.#log(trx, request.person, { action: 'application_rejected', subject: id });
      return { state: 'rejected', reason, decided_by: request.person.id, decided_at: now };
    });
  }

  /** «احذفه بطلب منه», also after a rejection. With it go the earlier ones of this person. */
  async erase(id: string, version: number, request: Request): Promise<void> {
    await this.#once(request, { id, version, erase: true }, async (trx) => {
      const held = await this.#hold(trx, id, version);
      if (held.state !== 'sent' && held.state !== 'rejected') throw closed();
      const all = await trx
        .selectFrom('applications')
        .select('id')
        .where('phone', '=', held.phone)
        .where('short_number', '<=', held.short_number)
        .orderBy('short_number', 'desc')
        .forUpdate()
        .execute();
      for (const one of all) {
        await emptyApplication(trx, one.id);
        await this.#log(trx, request.person, { action: 'application_erased', subject: one.id });
      }
    });
  }

  async showNumber(id: string, request: Request): Promise<string> {
    const read = (db: Kysely<DB>) =>
      db
        .selectFrom('applications')
        .select('phone')
        .where('id', '=', id)
        .where('state', 'in', ['sent', 'rejected'])
        .executeTakeFirst();
    await this.#once(request, { id, number: true }, async (trx) => {
      if (!(await read(trx))) throw notFound();
      await this.#log(trx, request.person, { action: 'applicant_number_shown', subject: id });
    });
    const row = await read(this.#database);
    if (!row?.phone) throw notFound();
    return row.phone;
  }

  /** One picture of one paper, taken in the office. */
  async photograph(
    { id, kind, part, picture }: { id: string; kind: DocumentKind; part: number; picture: Buffer },
    request: Request,
  ): Promise<void> {
    if (part > picturesOf(kind)) throw new ProblemError(400, 'validation_failed', `part: ${kind} has fewer`);
    // Outside the transaction: whatever is no picture never waits for a lock.
    const clean = cleanPicture(picture, kind === 'portrait' ? PORTRAIT_BYTES : PICTURE_BYTES);
    const asked = { id, kind, part, picture: picture.toString('base64') };
    await this.#once(request, asked, async (trx) => {
      const held = await this.#hold(trx, id);
      if (held.state !== 'sent') throw closed();
      const isOffice = isOfficePaper(kind);
      if (!isOffice) {
        const { rows } = await sql<{ needed: boolean }>`
          select ${kind} = any (papers_needed(${held.vehicle_type}, ${held.is_own_car})) as needed`.execute(
          trx,
        );
        if (!rows[0]?.needed) throw refused('This car needs no such paper');
      }
      if (kind === 'agreement' && !held.car_checked_at) throw refused('First the car');
      const document = await trx
        .selectFrom('documents')
        .select(['id', 'state', 'version'])
        .where('application_id', '=', id)
        .where('kind', '=', kind)
        .executeTakeFirst();
      // A paper that somebody looks at or accepted is sent back first. What only we take may be taken again.
      if (!isOffice && (document?.state === 'sent' || document?.state === 'accepted')) {
        throw refused('This paper is here already');
      }
      const begins = document?.state !== 'arriving';
      const fresh = {
        ...{ state: 'arriving', reason: null, printed_date: null, is_returned: false },
        ...{ photographed_by: request.person.id, decided_by: null, decided_at: null },
      };
      const { id: documentId } = document
        ? await trx
            .updateTable('documents')
            .set({ ...(begins && fresh), version: document.version + 1, changed_at: now })
            .where('id', '=', document.id)
            .returning('id')
            .executeTakeFirstOrThrow()
        : await trx
            .insertInto('documents')
            .values({ ...fresh, application_id: id, kind })
            .returning('id')
            .executeTakeFirstOrThrow();
      if (begins) {
        await trx.deleteFrom('document_pictures').where('document_id', '=', documentId).execute();
      }
      const hiddenPicture = this.#secrets.encrypt(clean, `${documentId} ${part}`, 'document');
      await trx
        .insertInto('document_pictures')
        .values({ document_id: documentId, part, picture: hiddenPicture })
        .onConflict((conflict) =>
          conflict.columns(['document_id', 'part']).doUpdateSet({ picture: hiddenPicture }),
        )
        .execute();
      const { count } = await trx
        .selectFrom('document_pictures')
        .select(({ fn }) => fn.countAll<string>().as('count'))
        .where('document_id', '=', documentId)
        .executeTakeFirstOrThrow();
      if (Number(count) === picturesOf(kind)) {
        await trx
          .updateTable('documents')
          .set(
            isOffice
              ? { state: 'accepted', decided_by: request.person.id, decided_at: now }
              : { state: 'sent' },
          )
          .where('id', '=', documentId)
          .execute();
      }
      if (kind === 'signedConsent') await this.#keepConsent(trx, id, request.person);
      const photographed = { document: documentId, kind };
      await this.#log(trx, request.person, {
        ...{ action: 'document_photographed', subject: id, new: photographed },
      });
      await this.#touch(trx, held);
    });
  }

  /** What only the paper says, signed by hand (LAW-7). Once, also when the paper is photographed again. */
  async #keepConsent(trx: Trx, id: string, person: Person): Promise<void> {
    const there = await trx
      .selectFrom('consents')
      .select('id')
      .where('application_id', '=', id)
      .where('which', '=', 'criminalRecord')
      .executeTakeFirst();
    if (there) return;
    await trx
      .insertInto('consents')
      .values({
        ...{ application_id: id, which: 'criminalRecord', how: 'paper', given_to: person.id },
        version: CRIMINAL_RECORD_CONSENT,
      })
      .execute();
  }

  /** All pictures of one paper. The line in the log is saved before the first of them is read (INV-10). */
  async openDocument(id: string, person: Person) {
    const document = await this.#database
      .selectFrom('documents as d')
      .leftJoin('applications as a', 'a.id', 'd.application_id')
      .select(['d.id', 'd.kind', 'd.application_id', 'd.captain_id'])
      .where('d.id', '=', id)
      .where((where) =>
        where.or([where('d.captain_id', 'is not', null), where('a.state', 'in', ['sent', 'rejected'])]),
      )
      .where(sql<boolean>`exists (select from document_pictures where document_id = d.id)`)
      .executeTakeFirst();
    if (!document) throw notFound();
    const kind = document.kind as DocumentKind;
    await this.#log(this.#database, person, {
      ...{ action: 'document_opened', subject: document.application_id ?? document.captain_id ?? '' },
      new: { document: id, kind },
    });
    // In one statement, so that version and pictures belong together.
    const rows = await this.#database
      .selectFrom('documents as d')
      .innerJoin('document_pictures as p', 'p.document_id', 'd.id')
      .select(['d.version', 'p.part', 'p.picture'])
      .where('d.id', '=', id)
      .orderBy('p.part')
      .execute();
    const [first] = rows;
    if (!first) throw notFound();
    return {
      ...{ id, kind, version: first.version },
      pictures: rows.map(({ part, picture }) => this.#open(picture, id, part).toString('base64')),
    };
  }

  #open(picture: Buffer, documentId: string, part: number): Buffer {
    return this.#secrets.decrypt(picture, `${documentId} ${part}`, 'document');
  }

  /** Also another date for one that was accepted. Returns the ID of the application. */
  accept(id: string, version: number, date: string | null, request: Request): Promise<string> {
    return this.#decide(id, version, request, { accept: date }, async (trx, { kind, application }) => {
      if (dayOn(kind)) {
        if (!date) throw new ProblemError(400, 'validation_failed', 'date: this paper carries one');
        await this.#needsDate(trx, kind, date);
      }
      const accepted = { document: id, kind };
      await this.#log(trx, request.person, {
        ...{ action: 'document_accepted', subject: application, new: accepted },
      });
      return {
        ...{ state: 'accepted', printed_date: dayOn(kind) ? date : null, reason: null },
        ...{ decided_by: request.person.id, decided_at: now },
      };
    });
  }

  sendBack(id: string, version: number, reason: string, request: Request): Promise<string> {
    return this.#decide(id, version, request, { sendBack: reason }, async (trx, document) => {
      const { kind, application, isReturned } = document;
      // The face was compared with this card (CAP-2). With another one it is compared again.
      if (kind === 'identityCard') {
        await trx
          .updateTable('applications')
          .set({ face_matched_by: null, face_matched_at: null })
          .where('id', '=', application)
          .execute();
      }
      const sentBack = { document: id, kind };
      await this.#log(trx, request.person, {
        ...{ action: 'document_sent_back', subject: application, new: sentBack },
      });
      const cleared = { printed_date: null, is_returned: false };
      // Of one that was given back there is no picture to send again. It is brought once more.
      return isReturned
        ? { ...cleared, state: 'toBring', decided_by: null, decided_at: null }
        : { ...cleared, state: 'sentBack', reason, decided_by: request.person.id, decided_at: now };
    });
  }

  async #decide(
    id: string,
    version: number,
    request: Request,
    asked: object,
    work: (
      trx: Trx,
      document: { kind: DocumentKind; application: string; isReturned: boolean },
    ) => Promise<Record<string, unknown>>,
  ): Promise<string> {
    const found = await this.#database
      .selectFrom('documents')
      .select('application_id')
      .where('id', '=', id)
      .executeTakeFirst();
    const application = found?.application_id;
    if (!application) throw found ? closed() : notFound();
    await this.#once(request, { id, version, ...asked }, async (trx) => {
      const held = await this.#hold(trx, application);
      const document = await trx
        .selectFrom('documents')
        .select(['kind', 'state', 'version', 'is_returned'])
        .where('id', '=', id)
        .where('application_id', '=', application)
        .executeTakeFirst();
      if (!document || document.version !== version) throw changed();
      if (held.state !== 'sent') throw closed();
      if (document.state !== 'sent' && document.state !== 'accepted') throw refused('Nothing to decide here');
      const kind = document.kind as DocumentKind;
      const set = await work(trx, { kind, application, isReturned: document.is_returned });
      await trx
        .updateTable('documents')
        .set({ ...set, version: version + 1, changed_at: now })
        .where('id', '=', id)
        .execute();
      await this.#touch(trx, held);
    });
    return application;
  }

  /** Does a change of an application that is open, on the version that was seen. */
  #change(
    id: string,
    version: number,
    request: Request,
    asked: object,
    work: (trx: Trx, held: Held) => Promise<Record<string, unknown>>,
  ): Promise<void> {
    return this.#once(request, { id, version, ...asked }, async (trx) => {
      const held = await this.#hold(trx, id, version);
      if (held.state !== 'sent') throw closed();
      await this.#touch(trx, held, await work(trx, held));
    });
  }

  async #hold(trx: Trx, id: string, version?: number): Promise<Held> {
    const held = await trx
      .selectFrom('applications')
      .selectAll()
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!held || held.state === 'draft' || held.state === 'erased') throw notFound();
    if (version !== undefined && held.version !== version) throw changed();
    return held;
  }

  async #touch(trx: Trx, { id, version }: Held, set: Record<string, unknown> = {}): Promise<void> {
    await trx
      .updateTable('applications')
      .set({ ...set, version: version + 1, changed_at: now })
      .where('id', '=', id)
      .execute();
  }

  async #needsPapers(trx: Trx, id: string): Promise<void> {
    if (!canMeet((await papersOf(trx, [id])).get(id) ?? [])) throw refused('First the papers');
  }

  async #needsDate(trx: Trx, kind: string, date: string): Promise<void> {
    const { rows } = await sql<{
      good: boolean;
    }>`select is_paper_valid(${kind}, ${date}::date) as good`.execute(trx);
    if (!rows[0]?.good) throw dateNotValid('This date is not good any more, or not yet');
  }

  /** INV-10: with the decision the picture goes. Who saw it, when, and the date on it stay. */
  async #dropCriminalRecord(trx: Trx, id: string): Promise<void> {
    const ofIt = trx
      .selectFrom('documents')
      .select('id')
      .where('application_id', '=', id)
      .where('kind', '=', 'criminalRecord' satisfies PaperKind);
    await trx.deleteFrom('document_pictures').where('document_id', 'in', ofIt).execute();
  }

  /**
   * INV-11 and INV-12 together: a repeated request does nothing again, and what it asked for is kept only as
   * a hash with a key, because names, numbers and pictures must not outlive an erased application.
   */
  async #once({ key, person }: Request, asked: object, work: (trx: Trx) => Promise<void>): Promise<void> {
    const hash = this.#secrets.keyed('request', JSON.stringify(asked)).toString('base64url');
    const request = { key, staffId: person.id, asked: { application: hash } };
    await once(this.#database, request, async (trx) => {
      await work(trx);
      return {};
    });
  }

  #log(
    db: Kysely<DB>,
    person: Person,
    line: DistributiveOmit<Parameters<typeof writeLog>[1], 'staffId' | 'channel'>,
  ): Promise<void> {
    const whole = { ...line, staffId: person.id, channel: 'panel' };
    return writeLog(db, whole as Parameters<typeof writeLog>[1]);
  }
}
type DistributiveOmit<Type, Key extends PropertyKey> = Type extends unknown ? Omit<Type, Key> : never;

const closed = () => new ProblemError(409, 'application_closed', 'This application was decided');
const dateNotValid = (title: string) => new ProblemError(409, 'date_not_valid', title);
