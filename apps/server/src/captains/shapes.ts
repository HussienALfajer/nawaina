// What the panel sees of applications, papers and captains (F037, F082).
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { ProblemError } from '../http/problem.ts';
import { Name } from '../phone/name.ts';
import { suspendedBefore } from '../phone/suspended-numbers.ts';
import type { VehicleType as Type } from '../prices/price.ts';
import { VehicleType, Words } from '../rides/shapes.ts';
import type { Secrets } from '../staff/secrets.ts';
import { PAPERS, PaperKind } from './papers.ts';
import { mayKeepRecord } from './storing.ts';

export const Moment = z.iso.datetime();
export const applicationNumber = (number: string | number) => `J-${number}`;
export const captainNumber = (number: string | number) => `C-${number}`;
/** Of a phone number only the end, to tell two people apart. Nothing of somebody who deleted the account. */
export const hidden = (number: string) => (number ? `+963 ••• ••• ${number.slice(-3)}` : '');
export const notFound = () => new ProblemError(404, 'not_found', 'Nothing has this ID');
export const idIn = (id: string): string => {
  if (!z.uuid().safeParse(id).success) throw notFound();
  return id;
};

export const Car = z
  .object({
    type: VehicleType,
    model: Words(40).describe('With the year in which it was built.'),
    colour: Words(20),
    plate: Words(20),
    isOwn: z.boolean().describe('It is registered in the name of the applicant.'),
  })
  .meta({ id: 'ApplicantCar' });
export const AboutApplicant = { firstName: Name, lastName: Name, car: Car };

/** What the application waits for. The first one that fits. */
export const Stage = z.enum([
  ...(['sentBack', 'expired', 'papers', 'toReview', 'interview', 'face', 'car', 'agreement'] as const),
  ...(['criminalRecord', 'ready', 'rejected', 'activated'] as const),
]);
export type Stage = z.infer<typeof Stage>;

export const Paper = z
  .object({
    kind: PaperKind,
    id: z.uuid().nullable().describe('Null as long as nothing arrived.'),
    version: z.int().nullable(),
    state: z.enum(['missing', 'arriving', 'sent', 'accepted', 'sentBack', 'toBring']),
    pictures: z.int().describe('How many belong to it.'),
    arrived: z.array(z.int()).describe('The parts that are here, from 1.'),
    day: z.enum(['ends', 'issued']).nullable().describe('What the date on it says. Null without one.'),
    date: z.iso.date().nullable(),
    isValid: z.boolean().describe('False when the date on it is no longer good.'),
    isReturned: z.boolean().describe('It was read and given back, so there is no picture.'),
    reason: z.string().nullable(),
  })
  .meta({ id: 'ApplicationPaper' });
export type Paper = z.infer<typeof Paper>;
const Done = z.object({ by: z.string(), at: Moment }).meta({ id: 'DoneBy' });
export const OtherCaptain = z
  .object({ id: z.uuid(), name: z.string(), since: Moment })
  .meta({ id: 'OtherCaptain' });

export const Application = z
  .object({
    id: z.uuid(),
    number: z.string(),
    version: z.int().describe('Send back the one that you saw.'),
    state: z.enum(['sent', 'rejected', 'activated']),
    stage: Stage,
    firstName: z.string(),
    lastName: z.string(),
    hiddenNumber: z.string(),
    car: Car.nullable().describe('Null after the activation: it stands with the captain.'),
    sentAt: Moment.nullable(),
    openedBy: z.string().nullable().describe('Null when the person applied on their phone.'),
    sameCar: z.array(OtherCaptain).describe('Captains with the same plate and type.'),
    papers: z.array(Paper),
    hasSignedConsent: z.boolean().describe('Without it no criminal record is photographed.'),
    canMeet: z.boolean().describe('Every paper is accepted, or will be brought.'),
    officeAddress: z.string().nullable().describe('Without it no interview is arranged.'),
    interview: z.object({ at: Moment, note: z.string().nullable() }).nullable(),
    face: Done.nullable(),
    carCheck: Done.nullable(),
    agreement: Done.nullable(),
    decision: Done.extend({ reason: z.string().nullable() }).nullable(),
    captainId: z.uuid().nullable(),
    suspendedBefore: z
      .array(
        z
          .object({ app: z.enum(['customer', 'captain']), reason: z.string(), until: Moment })
          .meta({ id: 'SuspendedBefore' }),
      )
      .describe('An account of this number was suspended and then deleted, less than a year ago (D-079).'),
    today: z.iso.date().describe('In Syria.'),
    oldestRecord: z.iso.date().describe('A criminal record that was issued earlier is too old.'),
  })
  .meta({ id: 'Application' });
export type Application = z.infer<typeof Application>;

export const fullName = (first: string | null, last: string | null) => `${first ?? ''} ${last ?? ''}`.trim();

export function stageOf(application: {
  state: string;
  papers: Pick<Paper, 'kind' | 'state' | 'isValid'>[];
  hasInterview: boolean;
  face: boolean;
  car: boolean;
  agreement: boolean;
}): Stage {
  const { state, papers } = application;
  if (state === 'rejected' || state === 'activated') return state;
  const has = (...states: Paper['state'][]) => papers.some((paper) => states.includes(paper.state));
  if (has('sentBack')) return 'sentBack';
  if (papers.some(({ isValid }) => !isValid)) return 'expired';
  if (has('missing', 'arriving')) return 'papers';
  if (has('sent')) return 'toReview';
  if (!application.face) return application.hasInterview ? 'face' : 'interview';
  if (!application.car) return 'car';
  if (!application.agreement) return 'agreement';
  return has('toBring') ? 'criminalRecord' : 'ready';
}

export const canMeet = (papers: Pick<Paper, 'state' | 'isValid'>[]): boolean =>
  papers.every(({ state, isValid }) => isValid && (state === 'accepted' || state === 'toBring'));

/** The papers that these applications need, whether something arrived or not. */
export async function papersOf(db: Kysely<DB>, ids: string[]): Promise<Map<string, Paper[]>> {
  const { rows } = ids.length
    ? await sql<{
        application_id: string;
        kind: PaperKind;
        id: string | null;
        version: number | null;
        state: Paper['state'] | null;
        arrived: number[];
        date: string | null;
        is_valid: boolean;
        is_returned: boolean | null;
        reason: string | null;
      }>`
      select a.id as application_id, need.kind, d.id, d.version, d.state, d.is_returned, d.reason,
        d.printed_date::text as date,
        d.state is distinct from 'accepted' or is_paper_valid(need.kind, d.printed_date) as is_valid,
        array(select part from document_pictures where document_id = d.id order by part) as arrived
      from applications a
        cross join unnest(papers_needed(a.vehicle_type, a.is_own_car)) with ordinality as need (kind, place)
        left join documents d on d.application_id = a.id and d.kind = need.kind
      where a.id = any (${ids}::uuid[]) order by a.id, need.place`.execute(db)
    : { rows: [] };
  const all = new Map<string, Paper[]>();
  for (const row of rows) {
    const { pictures, day } = PAPERS[row.kind];
    const list = all.get(row.application_id) ?? [];
    all.set(row.application_id, list);
    list.push({
      ...{ kind: row.kind, id: row.id, version: row.version, state: row.state ?? 'missing' },
      ...{ pictures, arrived: row.arrived, day, date: row.date, isValid: row.is_valid },
      ...{ isReturned: row.is_returned ?? false, reason: row.reason },
    });
  }
  return all;
}

/** Who else drives this car (CAP-8). */
export async function sameCar(
  db: Kysely<DB>,
  { type, plate }: { type: string; plate: string },
  besides?: string,
): Promise<z.infer<typeof OtherCaptain>[]> {
  const rows = await db
    .selectFrom('captains')
    .select(['id', 'first_name', 'last_name', 'created_at'])
    .where('vehicle_type', '=', type)
    .where('gone_at', 'is', null)
    .where(sql`plate_key(plate)`, '=', sql`plate_key(${plate})`)
    .$if(besides !== undefined, (query) => query.where('id', '!=', besides as string))
    .orderBy('created_at')
    .execute();
  return rows.map((row) => ({
    ...{ id: row.id, name: fullName(row.first_name, row.last_name), since: row.created_at.toISOString() },
  }));
}

/** One application as it is at this moment. */
export const readApplication = (database: Kysely<DB>, secrets: Secrets, id: string): Promise<Application> =>
  database
    .transaction()
    .setIsolationLevel('repeatable read')
    .setAccessMode('read only')
    .execute(async (db) => {
      const row = await db
        .selectFrom('applications as a')
        .leftJoin('captains as k', 'k.id', 'a.captain_id')
        .leftJoin('staff as o', 'o.id', 'a.opened_by')
        .leftJoin('staff as f', 'f.id', 'a.face_matched_by')
        .leftJoin('staff as c', 'c.id', 'a.car_checked_by')
        .leftJoin('staff as d', 'd.id', 'a.decided_by')
        .selectAll('a')
        .select([
          'k.first_name as captain_first',
          'k.last_name as captain_last',
          'k.number as captain_number',
        ])
        .select(['o.name as opened', 'f.name as face_by', 'c.name as car_by', 'd.name as decided'])
        .select(sql<string>`(now() at time zone 'Asia/Damascus')::date::text`.as('today'))
        .select(sql<string | null>`setting_at('officeAddress') #>> '{}'`.as('address'))
        .select(
          sql<string>`(select min(day)::text from (
            select (now() at time zone 'Asia/Damascus')::date - back as day from generate_series(0, 400) as back
          ) as days where is_paper_valid('criminalRecord', day))`.as('oldest_record'),
        )
        .where('a.id', '=', id)
        .where('a.state', 'in', ['sent', 'rejected', 'activated'])
        .executeTakeFirst();
      if (!row) throw notFound();
      const papers = (await papersOf(db, [id])).get(id) ?? [];
      const agreement = await db
        .selectFrom('documents as d')
        .innerJoin('staff as p', 'p.id', 'd.decided_by')
        .select(['p.name', 'd.decided_at'])
        .where('d.application_id', '=', id)
        .where('d.kind', '=', 'agreement')
        .where('d.state', '=', 'accepted')
        .executeTakeFirst();
      const done = (by: string | null, at: Date | null) => at && { by: by ?? '', at: at.toISOString() };
      const car =
        row.vehicle_type && row.plate
          ? {
              ...{ type: row.vehicle_type as Type, model: row.model ?? '', colour: row.colour ?? '' },
              ...{ plate: row.plate, isOwn: row.is_own_car ?? false },
            }
          : null;
      const decision = done(row.decided, row.decided_at);
      return {
        id: row.id,
        number: applicationNumber(row.short_number),
        version: row.version,
        state: row.state as Application['state'],
        stage: stageOf({
          ...{ state: row.state, papers, hasInterview: row.interview_at !== null },
          ...{ face: row.face_matched_at !== null, car: row.car_checked_at !== null },
          agreement: agreement !== undefined,
        }),
        firstName: row.first_name ?? row.captain_first ?? '',
        lastName: row.last_name ?? row.captain_last ?? '',
        hiddenNumber: hidden(row.phone ?? row.captain_number ?? ''),
        car,
        sentAt: row.sent_at?.toISOString() ?? null,
        openedBy: row.opened,
        sameCar: car ? await sameCar(db, car) : [],
        papers,
        hasSignedConsent: await mayKeepRecord(db, id),
        canMeet: canMeet(papers),
        officeAddress: row.address,
        interview: row.interview_at && { at: row.interview_at.toISOString(), note: row.interview_note },
        face: done(row.face_by, row.face_matched_at),
        carCheck: done(row.car_by, row.car_checked_at),
        agreement: agreement ? done(agreement.name, agreement.decided_at) : null,
        decision: decision && { ...decision, reason: row.reason },
        captainId: row.captain_id,
        suspendedBefore: row.phone
          ? (await suspendedBefore(db, secrets, row.phone)).map((one) => ({
              ...one,
              until: one.until.toISOString(),
            }))
          : [],
        today: row.today,
        oldestRecord: row.oldest_record,
      };
    });

export const ApplicationList = z
  .object({
    applications: z.array(
      z
        .object({
          id: z.uuid(),
          number: z.string(),
          name: z.string(),
          model: z.string(),
          sentAt: Moment,
          stage: Stage,
          missing: z.int().describe('With papers: how many have not arrived.'),
          interviewAt: Moment.nullable(),
        })
        .meta({ id: 'ApplicationRow' }),
    ),
    waiting: z.int().describe('Without the rejected ones, which stand at the end until they are erased.'),
  })
  .meta({ id: 'ApplicationList' });
export type ApplicationList = z.infer<typeof ApplicationList>;

export async function readApplications(db: Kysely<DB>): Promise<ApplicationList> {
  const rows = await db
    .selectFrom('applications as a')
    .select(['a.id', 'a.short_number', 'a.state', 'a.first_name', 'a.last_name', 'a.model', 'a.sent_at'])
    .select(['a.interview_at', 'a.face_matched_at', 'a.car_checked_at'])
    .select(
      sql<boolean>`exists (select from documents d
        where d.application_id = a.id and d.kind = 'agreement' and d.state = 'accepted')`.as('has_agreement'),
    )
    .where('a.state', 'in', ['sent', 'rejected'])
    .orderBy(sql`a.state = 'rejected'`)
    .orderBy('a.sent_at')
    .limit(500)
    .execute();
  const papers = await papersOf(
    db,
    rows.filter(({ state }) => state === 'sent').map(({ id }) => id),
  );
  return {
    applications: rows.map((row) => {
      const own = papers.get(row.id) ?? [];
      return {
        id: row.id,
        number: applicationNumber(row.short_number),
        name: fullName(row.first_name, row.last_name),
        model: row.model ?? '',
        sentAt: (row.sent_at as Date).toISOString(),
        stage: stageOf({
          ...{ state: row.state, papers: own, hasInterview: row.interview_at !== null },
          ...{ face: row.face_matched_at !== null, car: row.car_checked_at !== null },
          agreement: row.has_agreement,
        }),
        missing: own.filter(({ state }) => state === 'missing' || state === 'arriving').length,
        interviewAt: row.interview_at?.toISOString() ?? null,
      };
    }),
    waiting: rows.filter(({ state }) => state === 'sent').length,
  };
}
