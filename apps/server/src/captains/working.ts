import { Inject, Injectable } from '@nestjs/common';
import { type Kysely, sql, type Transaction } from 'kysely';
import type { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { lockCaptain } from '../rides/hold-captain.ts';
import { onceForPhone } from '../rides/once.ts';
import { Secrets } from '../staff/secrets.ts';
import { refused } from './applications.ts';
import { type PaperKind, PICTURE_BYTES, type RENEWABLE } from './papers.ts';
import { cleanPicture } from './picture.ts';
import type { Car } from './shapes.ts';
import { cleanPart, type Holder, isNeeded, paperIn, storePart } from './storing.ts';

type Trx = Transaction<DB>;
/** Which captain, and the key of the request (INV-11). */
export type Asking = { captainId: string; key: string };
type Side = { kind: PaperKind; part: number; picture: Buffer };
/** No word about a car that nobody drives stays (INV-12). */
export const NO_CAR = {
  ...{ vehicle_type: null, model: null, colour: null, plate: null, is_own_car: null, reason: null },
};
const now = sql<Date>`clock_timestamp()`;

/** Takes another car that came to nothing out of the world, with its papers. */
export async function emptyChange(trx: Kysely<DB>, id: string): Promise<void> {
  await trx.deleteFrom('documents').where('car_change_id', '=', id).execute();
  await trx
    .updateTable('car_changes')
    .set({ state: 'erased', ...NO_CAR, changed_at: now })
    .set((row) => ({ version: row('version', '+', 1) }))
    .where('id', '=', id)
    .execute();
}

/**
 * What a captain who works sends from the phone: newer papers, another car, an appeal (F047, CAP-3, CAP-20).
 * Every change holds the row of the captain first, as the decisions of the panel do.
 */
@Injectable()
export class WorkingOnPhone {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#database = database;
    this.#secrets = secrets;
  }

  /** The old one counts until somebody has accepted the new one. */
  async renew(asking: Asking, side: Side & { kind: (typeof RENEWABLE)[number] }): Promise<void> {
    const clean = cleanPart(side.kind, side.part, side.picture);
    await this.#once(asking, { renew: side.kind, part: side.part, ...asked(side) }, async (trx) => {
      const { vehicle_type } = await trx
        .selectFrom('captains')
        .select('vehicle_type')
        .where('id', '=', asking.captainId)
        .executeTakeFirstOrThrow();
      if (!(await isNeeded(trx, side.kind, { vehicle_type, is_own_car: true }))) {
        throw refused('This car needs no such paper');
      }
      await this.#store(trx, { captain_id: asking.captainId }, { ...side, clean }, false);
    });
  }

  /** The app has shown that this paper ends. Only the nearest step that is due counts. */
  async reminded({ captainId }: Asking, kind: PaperKind): Promise<void> {
    await sql`
      insert into document_reminders (document_id, days)
      select d.id, min(step::integer) from documents d, jsonb_array_elements_text(setting_at('documentWarningDays')) as step
        where d.captain_id = ${captainId} and d.kind = ${kind} and d.state = 'accepted'
          and d.printed_date - (clock_timestamp() at time zone 'Asia/Damascus')::date <= step::integer
        group by d.id
      on conflict do nothing`.execute(this.#database);
  }

  /** «السيارة الجديدة». Another plate, type or owner takes the papers away that were sent already. */
  nameCar(asking: Asking, car: z.infer<typeof Car>): Promise<void> {
    return this.#once(asking, { car }, async (trx) => {
      const about = {
        ...{ vehicle_type: car.type, model: car.model, colour: car.colour, plate: car.plate },
        is_own_car: car.isOwn,
      };
      const open = await openChange(trx, asking.captainId);
      if (open && open.state !== 'draft') throw refused('Another car is under review');
      if (open) {
        const { rows } = await sql<{ same: boolean }>`select ${open.vehicle_type} = ${car.type}
          and ${open.is_own_car}::boolean = ${car.isOwn} and plate_key(${open.plate}) = plate_key(${car.plate}) as same
        `.execute(trx);
        if (!rows[0]?.same) await trx.deleteFrom('documents').where('car_change_id', '=', open.id).execute();
        await touch(trx, open, about);
        return;
      }
      const rejected = await trx
        .selectFrom('car_changes')
        .select('id')
        .where('captain_id', '=', asking.captainId)
        .where('state', '=', 'rejected')
        .execute();
      for (const { id } of rejected) await emptyChange(trx, id);
      await trx
        .insertInto('car_changes')
        .values({ ...about, captain_id: asking.captainId })
        .execute();
    });
  }

  async photographCar(asking: Asking, side: Side): Promise<void> {
    const clean = cleanPart(side.kind, side.part, side.picture);
    await this.#once(asking, { ofCar: side.kind, part: side.part, ...asked(side) }, async (trx) => {
      const change = await openChange(trx, asking.captainId);
      if (!change || change.state === 'accepted') throw refused('No other car waits for papers');
      if (!(await isNeeded(trx, side.kind, change))) throw refused('This car needs no such paper');
      const isDraft = change.state === 'draft';
      await this.#store(trx, { car_change_id: change.id }, { ...side, clean }, isDraft);
      await touch(trx, change);
    });
  }

  /** «أرسلها للمراجعة» */
  sendCar(asking: Asking): Promise<void> {
    return this.#once(asking, { sendCar: true }, async (trx) => {
      const change = await openChange(trx, asking.captainId);
      if (change?.state === 'sent') return;
      if (change?.state !== 'draft') throw refused('No other car waits to be sent');
      const { rows } = await sql<{ missing: number }>`
        select count(*)::int as missing
        from unnest(car_papers_needed(${change.vehicle_type}, ${change.is_own_car})) as kind
        where not exists (select from documents d where d.car_change_id = ${change.id} and d.kind = kind.kind
          and d.state in ('sent', 'accepted'))`.execute(trx);
      if (rows[0]?.missing) throw refused('A paper is missing');
      await touch(trx, change, { state: 'sent', sent_at: now });
    });
  }

  async appeal(asking: Asking, words: string, picture: Buffer | null): Promise<void> {
    const clean = picture && cleanPicture(picture, PICTURE_BYTES);
    await this.#once(asking, { appeal: words, picture: picture?.toString('base64') }, async (trx) => {
      const suspension = await trx
        .selectFrom('suspensions')
        .select('id')
        .where('captain_id', '=', asking.captainId)
        .where('ended_at', 'is', null)
        .executeTakeFirst();
      if (!suspension) throw refused('This captain is not suspended');
      const waiting = await trx
        .selectFrom('appeals')
        .select('id')
        .where('suspension_id', '=', suspension.id)
        .where('answered_at', 'is', null)
        .executeTakeFirst();
      if (waiting) throw refused('An appeal waits already');
      const { rows } = await sql<{ id: string }>`select uuidv7() as id`.execute(trx);
      const id = rows[0]?.id as string;
      const hidden = clean && this.#secrets.encrypt(clean, appealOwner(id), 'document');
      await trx
        .insertInto('appeals')
        .values({ id, suspension_id: suspension.id, words, picture: hidden })
        .execute();
      // Whoever saw the suspension without it decides again (INV-9).
      await trx
        .updateTable('suspensions')
        .set((row) => ({ version: row('version', '+', 1) }))
        .where('id', '=', suspension.id)
        .execute();
    });
  }

  /** `mayReplace`: before the sending one side of a paper that is here may be taken again. */
  async #store(
    trx: Trx,
    holder: Holder,
    { kind, part, clean }: Side & { clean: Buffer },
    mayReplace: boolean,
  ): Promise<void> {
    const document = await paperIn(trx, holder, kind);
    const isHere = document?.state === 'sent' || document?.state === 'accepted';
    if (isHere && !mayReplace) throw refused('This paper is here already');
    const begins = document?.state !== 'arriving' && document?.state !== 'sent';
    const side = { kind, part, clean, by: null };
    const { id, isWhole } = await storePart(trx, this.#secrets, holder, side, document, begins);
    if (isWhole) await trx.updateTable('documents').set({ state: 'sent' }).where('id', '=', id).execute();
  }

  /** Only a hash with a key is kept of what they asked: it may hold words, plates and pictures. */
  async #once({ captainId, key }: Asking, what: object, work: (trx: Trx) => Promise<void>): Promise<void> {
    const hash = this.#secrets.keyed('request', JSON.stringify(what)).toString('base64url');
    await onceForPhone(this.#database, { key, personId: captainId, asked: hash }, async (trx) => {
      await lockCaptain(trx, captainId);
      await work(trx);
      return {};
    });
  }
}

/** To whom the picture of an appeal is bound. Never the same words as for a paper. */
export const appealOwner = (id: string) => `appeal ${id}`;

const asked = ({ picture }: Side) => ({ picture: picture.toString('base64') });

/** The one that is not driven yet. */
export const openChange = (trx: Trx, captainId: string) =>
  trx
    .selectFrom('car_changes')
    .selectAll()
    .where('captain_id', '=', captainId)
    .where((where) =>
      where.or([
        where('state', 'in', ['draft', 'sent']),
        where.and([where('state', '=', 'accepted'), where('applied_at', 'is', null)]),
      ]),
    )
    .forUpdate()
    .executeTakeFirst();

export const touch = (
  trx: Trx,
  { id, version }: { id: string; version: number },
  set: Record<string, unknown> = {},
) =>
  trx
    .updateTable('car_changes')
    .set({ ...set, version: version + 1, changed_at: now })
    .where('id', '=', id)
    .execute();
