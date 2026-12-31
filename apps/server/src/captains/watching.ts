// What the panel sees of captains who work: suspensions and appeals, papers that end, and changes (F047).
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import type { VehicleType as Type } from '../prices/price.ts';
import { daysLeft, NewerState } from '../rides/account.ts';
import { DATED, PAPERS, PaperKind } from './papers.ts';
import { Car, fullName, Moment, OtherCaptain, Paper, sameCar } from './shapes.ts';

const Whom = z.object({ id: z.uuid(), name: z.string() }).meta({ id: 'CaptainName' });
const SeenVersion = z.int().describe('Send back the one that you saw.');

const Appeal = z
  .object({
    id: z.uuid(),
    at: Moment,
    words: z.string(),
    hasPicture: z.boolean(),
    answerBy: Moment.describe('From then on only the owner answers (CAP-24).'),
    isLate: z.boolean().describe('It waited longer than that.'),
    answer: z.string().nullable(),
    outcome: z.enum(['kept', 'lifted']).nullable(),
    answeredBy: z.string().nullable(),
    answeredAt: Moment.nullable(),
  })
  .meta({ id: 'Appeal' });
export const Suspension = z
  .object({
    id: z.uuid(),
    version: SeenVersion,
    captain: Whom,
    reason: z.string().describe('As the captain reads it.'),
    paper: PaperKind.nullable(),
    by: z.string().nullable().describe('Null for one from before the suspensions had a name.'),
    at: Moment,
    isWithOwner: z.boolean().describe('Only the owner may answer and lift it, whatever follows.'),
    appeal: Appeal.nullable().describe('The last one.'),
  })
  .meta({ id: 'Suspension' });
export type Suspension = z.infer<typeof Suspension>;
export const SuspensionList = z
  .object({ now: Moment, suspensions: z.array(Suspension) })
  .meta({ id: 'SuspensionList' });
export type SuspensionList = z.infer<typeof SuspensionList>;

/** The open ones: first the appeals that wait, the oldest of them on top. */
export async function suspensionsNow(db: Kysely<DB>, captainId?: string): Promise<Suspension[]> {
  const rows = await db
    .selectFrom('suspensions as s')
    .innerJoin('captains as k', 'k.id', 's.captain_id')
    .leftJoin('staff as p', 'p.id', 's.suspended_by')
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom('appeals')
          .select(['id', 'words', 'created_at', 'answer', 'outcome', 'answered_at', 'answered_by'])
          .select(sql<boolean>`picture is not null`.as('has_picture'))
          .select(sql<Date>`answer_by(created_at)`.as('answer_by'))
          .whereRef('suspension_id', '=', 's.id')
          .orderBy('created_at', 'desc')
          .limit(1)
          .as('a'),
      (join) => join.onTrue(),
    )
    .leftJoin('staff as w', 'w.id', 'a.answered_by')
    .select(['s.id', 's.version', 's.captain_id', 's.reason', 's.paper', 's.suspended_at', 'p.name as by'])
    .select(['k.first_name', 'k.last_name'])
    .select(['a.id as appeal_id', 'a.words', 'a.has_picture', 'a.created_at', 'a.answer', 'a.outcome'])
    .select(['a.answered_at', 'a.answer_by', 'w.name as answered_by'])
    .select(sql<boolean>`is_with_owner(s.id)`.as('is_with_owner'))
    .select(sql<boolean>`coalesce(a.answered_at, clock_timestamp()) >= a.answer_by`.as('is_late'))
    .where('s.ended_at', 'is', null)
    // Nobody is left to read an answer.
    .where('k.gone_at', 'is', null)
    .$if(captainId !== undefined, (query) => query.where('s.captain_id', '=', captainId as string))
    .orderBy(sql`a.id is null or a.answered_at is not null`)
    .orderBy(sql`case when a.answered_at is null then a.created_at end`)
    .orderBy('s.suspended_at', 'desc')
    .limit(500)
    .execute();
  return rows.map((row) => ({
    ...{ id: row.id, version: row.version },
    captain: { id: row.captain_id, name: fullName(row.first_name, row.last_name) },
    ...{ reason: row.reason, paper: row.paper as PaperKind | null, by: row.by },
    ...{ at: row.suspended_at.toISOString(), isWithOwner: row.is_with_owner },
    appeal: row.appeal_id
      ? {
          ...{ id: row.appeal_id, at: (row.created_at as Date).toISOString(), words: row.words ?? '' },
          ...{ hasPicture: row.has_picture ?? false, answerBy: (row.answer_by as Date).toISOString() },
          ...{ isLate: row.is_late, answer: row.answer, outcome: row.outcome as 'kept' | null },
          ...{ answeredBy: row.answered_by, answeredAt: row.answered_at?.toISOString() ?? null },
        }
      : null,
  }));
}

export const NewerInOffice = z
  .object({ id: z.uuid(), version: SeenVersion, state: NewerState })
  .meta({ id: 'NewerToReview' });
export const ExpiringList = z
  .object({
    papers: z.array(
      z
        .object({
          captain: Whom,
          isSuspended: z.boolean(),
          kind: PaperKind,
          date: z.iso.date().nullable().describe('When the one that counts ends.'),
          daysLeft: z.int().nullable().describe('In Syrian days. Below zero it has ended.'),
          reminders: z.int().describe('How often the app has shown a warning of it.'),
          newer: NewerInOffice.nullable().describe('What the captain has sent since.'),
        })
        .meta({ id: 'ExpiringPaper' }),
    ),
    today: z.iso.date().describe('In Syria.'),
    warnsBefore: z
      .array(z.int())
      .describe('So many days before the end the app warns, three falling numbers.'),
  })
  .meta({ id: 'ExpiringList' });
export type ExpiringList = z.infer<typeof ExpiringList>;

type Expiring = {
  captain_id: string;
  first_name: string;
  last_name: string;
  is_suspended: boolean;
  kind: PaperKind;
  date: string | null;
  days_left: number | null;
  reminders: number;
  newer_id: string | null;
  newer_version: number | null;
  newer_state: z.infer<typeof NewerState> | null;
};
/** Papers that end soon or have ended, and every newer one that was sent. The first to end on top. */
export async function expiringNow(db: Kysely<DB>): Promise<ExpiringList> {
  const { rows } = await sql<Expiring>`
    select k.id as captain_id, k.first_name, k.last_name, d.kind, d.printed_date::text as date,
      ${daysLeft(sql.ref('d.printed_date'))} as days_left,
      exists (select from suspensions s where s.captain_id = k.id and s.ended_at is null) as is_suspended,
      (select count(*)::int from document_reminders where document_id = d.id) as reminders,
      n.id as newer_id, n.version as newer_version, n.state as newer_state
    from documents d
      join captains k on k.id = d.captain_id
      left join documents n on n.captain_id = d.captain_id and n.kind = d.kind and n.state in ('sent', 'sentBack')
    where d.state = 'accepted' and d.kind = any (${DATED}::text[]) and (n.id is not null
      or ${daysLeft(sql.ref('d.printed_date'))} <= (setting_at('documentWarningDays') ->> 0)::integer)
    order by d.printed_date, k.short_number, d.kind limit 500`.execute(db);
  const { rows: days } = await sql<{ today: string; warns_before: number[] }>`
    select (clock_timestamp() at time zone 'Asia/Damascus')::date::text as today,
      setting_at('documentWarningDays') as warns_before`.execute(db);
  return {
    papers: rows.map((row) => ({
      captain: { id: row.captain_id, name: fullName(row.first_name, row.last_name) },
      ...{ isSuspended: row.is_suspended, kind: row.kind, date: row.date, daysLeft: row.days_left },
      reminders: row.reminders,
      newer:
        row.newer_id && row.newer_state
          ? { id: row.newer_id, version: row.newer_version ?? 0, state: row.newer_state }
          : null,
    })),
    ...{ today: days[0]?.today ?? '', warnsBefore: days[0]?.warns_before ?? [] },
  };
}

export const ChangeList = z
  .object({
    cars: z.array(
      z
        .object({
          id: z.uuid(),
          version: SeenVersion,
          captain: Whom,
          sentAt: Moment,
          car: Car,
          present: z
            .object({ model: z.string(), plate: z.string() })
            .meta({ id: 'PresentCar' })
            .describe('What the customers see until this one is accepted.'),
          sameCar: z.array(OtherCaptain).describe('Captains with the same plate and type (CAP-8).'),
          papers: z.array(Paper),
        })
        .meta({ id: 'OtherCarToReview' }),
    ),
    portraits: z.array(
      z
        .object({
          captain: Whom,
          sentAt: Moment,
          presentId: z.uuid().nullable().describe('The paper that customers see now.'),
          newer: NewerInOffice,
        })
        .meta({ id: 'PortraitToReview' }),
    ),
    today: z.iso.date().describe('In Syria.'),
  })
  .meta({ id: 'ChangeList' });
export type ChangeList = z.infer<typeof ChangeList>;

export async function changesNow(db: Kysely<DB>): Promise<ChangeList> {
  const cars = await db
    .selectFrom('car_changes as c')
    .innerJoin('captains as k', 'k.id', 'c.captain_id')
    .selectAll('c')
    .select(['k.first_name', 'k.last_name', 'k.model as present_model', 'k.plate as present_plate'])
    .where('c.state', '=', 'sent')
    .orderBy('c.sent_at')
    .limit(200)
    .execute();
  const portraits = await db
    .selectFrom('documents as n')
    .innerJoin('captains as k', 'k.id', 'n.captain_id')
    .leftJoin('documents as d', (join) =>
      join
        .onRef('d.captain_id', '=', 'n.captain_id')
        .on('d.kind', '=', 'portrait')
        .on('d.state', '=', 'accepted'),
    )
    .select(['n.id', 'n.version', 'n.changed_at', 'd.id as present_id'])
    .select(['k.id as captain_id', 'k.first_name', 'k.last_name'])
    .where('n.kind', '=', 'portrait')
    .where('n.state', '=', 'sent')
    .orderBy('n.changed_at')
    .limit(200)
    .execute();
  const { rows: days } = await sql<{ today: string }>`
    select (clock_timestamp() at time zone 'Asia/Damascus')::date::text as today`.execute(db);
  const papers = await papersOfCars(
    db,
    cars.map(({ id }) => id),
  );
  return {
    cars: await Promise.all(
      cars.map(async (row) => {
        const car = {
          ...{ type: row.vehicle_type as Type, model: row.model ?? '', colour: row.colour ?? '' },
          ...{ plate: row.plate ?? '', isOwn: row.is_own_car ?? false },
        };
        return {
          ...{ id: row.id, version: row.version, sentAt: (row.sent_at as Date).toISOString(), car },
          captain: { id: row.captain_id, name: fullName(row.first_name, row.last_name) },
          present: { model: row.present_model, plate: row.present_plate },
          sameCar: await sameCar(db, car, row.captain_id),
          papers: papers.get(row.id) ?? [],
        };
      }),
    ),
    portraits: portraits.map((row) => ({
      captain: { id: row.captain_id, name: fullName(row.first_name, row.last_name) },
      ...{ sentAt: row.changed_at.toISOString(), presentId: row.present_id },
      newer: { id: row.id, version: row.version, state: 'sent' as const },
    })),
    today: days[0]?.today ?? '',
  };
}

async function papersOfCars(db: Kysely<DB>, ids: string[]): Promise<Map<string, Paper[]>> {
  if (ids.length === 0) return new Map();
  const { rows } = await sql<{ id: string; kind: PaperKind; paper: Partial<Paper>; arrived: number[] }>`
    select c.id, need.kind,
      json_build_object('id', d.id, 'version', d.version, 'state', coalesce(d.state, 'missing'),
        'reason', d.reason, 'date', d.printed_date,
        'isValid', d.state is distinct from 'accepted' or is_paper_valid(need.kind, d.printed_date)) as paper,
      array(select part from document_pictures where document_id = d.id order by part) as arrived
    from car_changes c
      cross join unnest(car_papers_needed(c.vehicle_type, c.is_own_car)) with ordinality as need (kind, place)
      left join documents d on d.car_change_id = c.id and d.kind = need.kind
    where c.id = any (${ids}::uuid[]) order by c.id, need.place`.execute(db);
  const all = new Map<string, Paper[]>();
  for (const { id, kind, paper, arrived } of rows) {
    const { pictures, day } = PAPERS[kind];
    const whole = { ...paper, kind, pictures, arrived, day, isReturned: false } as Paper;
    all.set(id, [...(all.get(id) ?? []), whole]);
  }
  return all;
}
