// What an applicant sees of their own application on the phone (F037). No picture, no ID of a paper and no
// date that a reviewer has read ever goes there.
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import type { VehicleType } from '../prices/price.ts';
import { settingAt } from '../settings/settings.ts';
import { PAPERS, PaperKind } from './papers.ts';
import { Car, Moment, papersOf } from './shapes.ts';

const PaperOnPhone = z
  .object({
    kind: PaperKind,
    state: z.enum(['missing', 'arriving', 'sent', 'accepted', 'sentBack', 'toBring']),
    pictures: z.int().describe('How many belong to it.'),
    arrived: z.array(z.int()).describe('The parts that are here, from 1.'),
    reason: z.string().nullable().describe('Why it was sent back, as somebody wrote it.'),
  })
  .meta({ id: 'JoiningPaper' });

export const Joining = z
  .object({
    state: z.enum(['draft', 'sent', 'rejected', 'activated']),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    car: Car.nullable(),
    papers: z.array(PaperOnPhone).describe('That this car needs, in the order in which they are asked for.'),
    hasConsent: z.boolean().describe('The picture of the criminal record may be sent (LAW-7).'),
    sentAt: Moment.nullable(),
    interview: z.object({ at: Moment, note: z.string().nullable() }).nullable(),
    isMet: z.boolean().describe('Face, car and agreement are done. Only the activation is left.'),
    reason: z.string().nullable().describe('Why the application was rejected.'),
    officeAddress: z.string().nullable(),
    officeHours: z.string().nullable(),
    draftKeptDays: z.int().describe('A draft that nobody changes is erased after so many days.'),
    rejectedKeptDays: z.int().describe('The same for the papers of a rejected application.'),
  })
  .meta({ id: 'Joining' });
export type Joining = z.infer<typeof Joining>;

/**
 * Whether the picture of the criminal record may come: there is a consent, and nobody has taken it back by
 * choosing to bring the paper.
 */
export const hasRecordConsent = (application: string) => sql<boolean>`exists (
  select from consents c where c.application_id = ${application} and c.which = 'criminalRecord'
    and not exists (
      select from documents d where d.application_id = c.application_id and d.kind = 'criminalRecord'
        and d.state = 'toBring' and d.changed_at > c.given_at
    )
)`;

const officeNow = async (db: Kysely<DB>) => ({
  officeAddress: await settingAt(db, 'officeAddress'),
  officeHours: await settingAt(db, 'officeHours'),
  draftKeptDays: await settingAt(db, 'draftKeptDays'),
  rejectedKeptDays: await settingAt(db, 'rejectedKeptDays'),
});
type About = {
  vehicle_type: string | null;
  model: string | null;
  colour: string | null;
  plate: string | null;
};
const carOf = ({ vehicle_type, model, colour, plate }: About, isOwn: boolean) =>
  vehicle_type && plate
    ? { type: vehicle_type as VehicleType, model: model ?? '', colour: colour ?? '', plate, isOwn }
    : null;

/** Nothing for one that was erased. */
export async function joiningOf(db: Kysely<DB>, id: string): Promise<Joining | undefined> {
  const row = await db
    .selectFrom('applications as a')
    .selectAll('a')
    .select([
      hasRecordConsent(id).as('has_consent'),
      sql<boolean>`exists (select from documents where application_id = ${id} and kind = 'agreement'
        and state = 'accepted')`.as('has_agreement'),
    ])
    .where('a.id', '=', id)
    .where('a.state', 'in', ['draft', 'sent', 'rejected'])
    .executeTakeFirst();
  if (!row) return undefined;
  const isDraft = row.state === 'draft';
  // Which papers are needed is known once the car is.
  const papers = row.vehicle_type ? ((await papersOf(db, [id])).get(id) ?? []) : [];
  return {
    state: row.state as Joining['state'],
    ...{ firstName: row.first_name, lastName: row.last_name, car: carOf(row, row.is_own_car ?? false) },
    papers: papers.map(({ kind, state, isValid, arrived, reason }) => {
      // One that was taken over from an earlier application and has ended meanwhile is asked for again.
      const isOver = isDraft && !isValid;
      return {
        ...{ kind, state: isOver ? 'missing' : state, pictures: PAPERS[kind].pictures },
        ...{ arrived: isOver ? [] : arrived, reason },
      };
    }),
    hasConsent: row.has_consent,
    sentAt: row.sent_at?.toISOString() ?? null,
    interview: row.interview_at && { at: row.interview_at.toISOString(), note: row.interview_note },
    isMet: row.face_matched_at !== null && row.car_checked_at !== null && row.has_agreement,
    reason: row.reason,
    ...(await officeNow(db)),
  };
}

/** For a phone that asks about its application after the activation: it is one of a captain now. */
export async function joinedAs(db: Kysely<DB>, captainId: string): Promise<Joining> {
  const captain = await db
    .selectFrom('captains')
    .select(['first_name', 'last_name', 'vehicle_type', 'model', 'colour', 'plate'])
    .where('id', '=', captainId)
    .executeTakeFirstOrThrow();
  return {
    ...{ state: 'activated', firstName: captain.first_name, lastName: captain.last_name },
    ...{ car: carOf(captain, false), papers: [], hasConsent: false, sentAt: null, interview: null },
    ...{ isMet: true, reason: null },
    ...(await officeNow(db)),
  };
}
