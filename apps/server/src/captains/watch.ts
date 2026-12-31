import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql, type Transaction } from 'kysely';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { holdCaptain, lockCaptain, withCaptain } from '../rides/hold-captain.ts';
import { decideSignal } from '../signals/deciding.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import { changed, refused } from './applications.ts';
import { logAs, onceForOffice, type Request } from './office.ts';
import { type DocumentKind, dayOn, type PaperKind } from './papers.ts';
import { notFound } from './shapes.ts';
import { needsDate } from './storing.ts';
import { appealOwner, touch } from './working.ts';

type Trx = Transaction<DB>;
/** Whose paper it was, and which one. Null for a paper of another car, which counts for nothing yet. */
type Decided = { captain: string; kind: DocumentKind | null };
const now = sql<Date>`clock_timestamp()`;

/**
 * What a reviewer decides about a captain who works (F047, CAP-6, CAP-20, CAP-24). Every decision holds the
 * captain first and names the version that was seen, so that of two at the same moment one counts (INV-9).
 */
@Injectable()
export class Watch {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  /** From this moment no offer comes. A ride that is on runs to its end, and the database ends the work then. */
  suspend(
    captain: string,
    { reason, paper, signalId }: { reason: string; paper: PaperKind | null; signalId?: string | undefined },
    request: Request,
  ): Promise<void> {
    return this.#decide(captain, request, { suspend: reason, paper, signalId }, async (trx, { isOnRide }) => {
      if (await openSuspension(trx, captain)) throw changed();
      const { id } = await trx
        .insertInto('suspensions')
        .values({ captain_id: captain, reason, paper, suspended_by: request.person.id })
        .returning('id')
        .executeTakeFirstOrThrow();
      if (!isOnRide) await sql`select take_off_work(${captain})`.execute(trx);
      if (signalId) await decideSignal(trx, signalId, 'suspended', reason, request.person, captain);
      await logAs(trx, request.person, {
        ...{ action: 'captain_suspended', subject: captain, new: { suspension: id } },
      });
    });
  }

  /** «أعده إلى العمل». It starts no work, and answers an appeal that waits. */
  restore(captain: string, version: number, request: Request): Promise<void> {
    return this.#decide(captain, request, { restore: version }, async (trx, { isOnRide }) => {
      const suspension = await openSuspension(trx, captain);
      if (!suspension || suspension.version !== version) throw changed();
      await this.#mayDecide(trx, suspension.id, request.person);
      await trx
        .updateTable('appeals')
        .set({ outcome: 'lifted', answered_by: request.person.id, answered_at: now })
        .where('suspension_id', '=', suspension.id)
        .where('answered_at', 'is', null)
        .execute();
      await trx
        .updateTable('suspensions')
        .set({ ended_by: request.person.id, ended_at: now, version: version + 1 })
        .where('id', '=', suspension.id)
        .execute();
      // During a ride the captain has not read of it, so there is nothing to tell.
      if (!isOnRide) {
        await trx
          .updateTable('captain_work')
          .set({ news: 'back' })
          .where('captain_id', '=', captain)
          .where('at_work_since', 'is', null)
          .execute();
      }
      await logAs(trx, request.person, {
        ...{ action: 'captain_restored', subject: captain, new: { suspension: suspension.id } },
      });
    });
  }

  /** «أجب وأبقِ الإيقاف» */
  async keep(appeal: string, version: number, words: string, request: Request): Promise<void> {
    const captain = await this.#captainOf(appeal);
    await this.#once(request, { keep: appeal, version, words }, async (trx) => {
      await lockCaptain(trx, captain);
      const suspension = await openSuspension(trx, captain);
      const waiting = await trx
        .selectFrom('appeals')
        .select('suspension_id')
        .where('id', '=', appeal)
        .where('answered_at', 'is', null)
        .executeTakeFirst();
      if (!suspension || suspension.version !== version || waiting?.suspension_id !== suspension.id) {
        throw changed();
      }
      await this.#mayDecide(trx, suspension.id, request.person);
      await trx
        .updateTable('appeals')
        .set({ outcome: 'kept', answer: words, answered_by: request.person.id, answered_at: now })
        .where('id', '=', appeal)
        .execute();
      await trx
        .updateTable('suspensions')
        .set({ version: version + 1 })
        .where('id', '=', suspension.id)
        .execute();
      await logAs(trx, request.person, { action: 'appeal_answered', subject: captain, new: { appeal } });
    });
  }

  /** Words and picture. The line in the log is saved before the picture is read (INV-10). */
  async openAppeal(id: string, person: Person) {
    const captain = await this.#captainOf(id);
    await logAs(this.#database, person, { action: 'appeal_opened', subject: captain, new: { appeal: id } });
    const { words, picture } = await this.#database
      .selectFrom('appeals')
      .select(['words', 'picture'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const opened = picture && this.#secrets.decrypt(picture, appealOwner(id), 'document');
    return { id, words, picture: opened?.toString('base64') ?? null };
  }

  /** A newer paper takes the place of the old one, which is erased. */
  accept(id: string, version: number, date: string | null, request: Request): Promise<Decided> {
    return this.#onPaper(id, version, request, { accept: date }, async (trx, { kind, captain, change }) => {
      if (dayOn(kind)) {
        if (!date) throw new ProblemError(400, 'validation_failed', 'date: this paper carries one');
        await needsDate(trx, kind, date);
      }
      if (!change) {
        await trx
          .deleteFrom('documents')
          .where('captain_id', '=', captain)
          .where('kind', '=', kind)
          .where('id', '!=', id)
          .execute();
      }
      const isPortrait = kind === 'portrait';
      if (isPortrait) await this.#showPortrait(trx, id, captain);
      await logAs(trx, request.person, {
        ...{ action: isPortrait ? 'portrait_changed' : 'document_accepted', subject: captain },
        new: { document: id, kind },
      });
      return { state: 'accepted', printed_date: dayOn(kind) ? date : null, reason: null };
    });
  }

  sendBack(id: string, version: number, reason: string, request: Request): Promise<Decided> {
    return this.#onPaper(id, version, request, { sendBack: reason }, async (trx, { kind, captain }) => {
      await logAs(trx, request.person, {
        ...{ action: 'document_sent_back', subject: captain, new: { document: id, kind } },
      });
      return { state: 'sentBack', printed_date: null, reason };
    });
  }

  /** «فحصتها، وافق»: the papers were accepted, and now the car itself. The database looks at them again. */
  async acceptCar(id: string, version: number, request: Request): Promise<void> {
    const captain = await this.#captainOfChange(id);
    await this.#decide(captain, request, { acceptCar: id, version }, async (trx) => {
      const change = await sentChange(trx, id, version);
      const { person } = request;
      await touch(trx, change, {
        ...{ state: 'accepted', car_checked_by: person.id, car_checked_at: now },
        ...{ decided_by: person.id, decided_at: now },
      });
      await sql`select use_the_new_car(${captain})`.execute(trx);
      await logAs(trx, person, { action: 'car_changed', subject: captain });
    });
  }

  async rejectCar(id: string, version: number, reason: string, request: Request): Promise<void> {
    const captain = await this.#captainOfChange(id);
    await this.#once(request, { rejectCar: id, version, reason }, async (trx) => {
      await lockCaptain(trx, captain);
      const change = await sentChange(trx, id, version);
      await trx.deleteFrom('documents').where('car_change_id', '=', id).execute();
      const { person } = request;
      await touch(trx, change, { state: 'rejected', reason, decided_by: person.id, decided_at: now });
      await logAs(trx, person, { action: 'car_change_rejected', subject: captain });
    });
  }

  async #onPaper(
    id: string,
    version: number,
    request: Request,
    asked: object,
    work: (
      trx: Trx,
      paper: { kind: DocumentKind; captain: string; change: string | null },
    ) => Promise<Record<string, unknown>>,
  ): Promise<Decided> {
    const found = await this.#database
      .selectFrom('documents as d')
      .leftJoin('car_changes as c', 'c.id', 'd.car_change_id')
      .select(['d.car_change_id', 'd.kind'])
      .select(sql<string | null>`coalesce(d.captain_id, c.captain_id)`.as('captain'))
      .where('d.id', '=', id)
      .executeTakeFirst();
    const captain = found?.captain;
    if (!captain) throw notFound();
    const { car_change_id: change } = found;
    await this.#once(request, { paper: id, version, ...asked }, async (trx) => {
      await lockCaptain(trx, captain);
      const held = change
        ? await trx
            .selectFrom('car_changes')
            .select(['id', 'version', 'state'])
            .where('id', '=', change)
            .forUpdate()
            .executeTakeFirstOrThrow()
        : undefined;
      const document = await trx
        .selectFrom('documents')
        .select(['kind', 'state', 'version'])
        .where('id', '=', id)
        .executeTakeFirst();
      if (!document || document.version !== version || (held && held.state !== 'sent')) throw changed();
      // Of another car also an accepted one: the original in the office may show that it is wrong.
      if (document.state !== 'sent' && !(held && document.state === 'accepted')) {
        throw refused('Nothing to decide here');
      }
      const set = await work(trx, { kind: document.kind as DocumentKind, captain, change });
      await trx
        .updateTable('documents')
        .set({ ...set, decided_by: request.person.id, decided_at: now })
        .set({ version: version + 1, changed_at: now })
        .where('id', '=', id)
        .execute();
      if (held) await touch(trx, held);
    });
    return { captain, kind: change ? null : (found.kind as DocumentKind) };
  }

  /** From here on the customers see this one. */
  async #showPortrait(trx: Trx, id: string, captain: string): Promise<void> {
    const stored = await trx
      .selectFrom('document_pictures')
      .select(['part', 'picture'])
      .where('document_id', '=', id)
      .executeTakeFirstOrThrow();
    const picture = this.#secrets.decrypt(stored.picture, `${id} ${stored.part}`, 'document');
    await trx
      .insertInto('photos')
      .values({ captain_id: captain, picture })
      .onConflict((conflict) => conflict.column('captain_id').doUpdateSet({ picture }))
      .execute();
  }

  /** CAP-24. The database refuses it as well. */
  async #mayDecide(trx: Trx, suspension: string, { role }: Person): Promise<void> {
    const { rows } = await sql<{ late: boolean }>`select is_with_owner(${suspension}) as late`.execute(trx);
    if (rows[0]?.late && role !== 'owner') {
      throw new ProblemError(403, 'appeal_with_owner', 'Only the owner answers this now');
    }
  }

  async #captainOf(appeal: string): Promise<string> {
    const found = await this.#database
      .selectFrom('appeals as a')
      .innerJoin('suspensions as s', 's.id', 'a.suspension_id')
      .select('s.captain_id')
      .where('a.id', '=', appeal)
      .executeTakeFirst();
    if (!found) throw notFound();
    return found.captain_id;
  }
  async #captainOfChange(id: string): Promise<string> {
    const found = await this.#database
      .selectFrom('car_changes')
      .select('captain_id')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!found) throw notFound();
    return found.captain_id;
  }

  /** What touches the work: holds the ride and the offer of this moment too, or begins again. */
  #decide(
    captain: string,
    request: Request,
    asked: object,
    work: (trx: Trx, held: { isOnRide: boolean }) => Promise<void>,
  ): Promise<void> {
    return withCaptain(() =>
      this.#once(request, { captain, ...asked }, async (trx) => work(trx, await holdCaptain(trx, captain))),
    );
  }

  #once(request: Request, asked: object, work: (trx: Trx) => Promise<void>): Promise<void> {
    return onceForOffice(this.#database, this.#secrets, request, asked, work);
  }
}

const openSuspension = (trx: Kysely<DB>, captain: string) =>
  trx
    .selectFrom('suspensions')
    .select(['id', 'version'])
    .where('captain_id', '=', captain)
    .where('ended_at', 'is', null)
    .executeTakeFirst();

async function sentChange(trx: Trx, id: string, version: number) {
  const change = await trx
    .selectFrom('car_changes')
    .select(['id', 'version', 'state'])
    .where('id', '=', id)
    .forUpdate()
    .executeTakeFirst();
  if (change?.version !== version || change.state !== 'sent') throw changed();
  return change;
}
