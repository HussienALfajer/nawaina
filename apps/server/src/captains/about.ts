// What the app of a captain keeps: the car, how each paper stands, and another car or portrait under review
// (F047). No picture and no ID of a paper goes there.
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import type { DB } from '../database/schema.generated.ts';
import { signedOut } from '../phone/sessions.ts';
import type { VehicleType as Type } from '../prices/price.ts';
import { daysLeft, NewerState } from '../rides/account.ts';
import { VehicleType } from '../rides/shapes.ts';
import { numbersNow } from '../settings/settings.ts';
import { PAPERS, PaperKind, RENEWABLE } from './papers.ts';
import { Car } from './shapes.ts';

const Newer = z
  .object({
    state: NewerState,
    arrived: z.array(z.int()).describe('The parts that are here, from 1.'),
    reason: z.string().nullable().describe('Why it was sent back, as somebody wrote it.'),
  })
  .meta({ id: 'NewerPaper' });
const OwnPaper = z
  .object({
    kind: PaperKind,
    pictures: z.int().describe('How many belong to it.'),
    date: z.iso.date().nullable().describe('When the one that counts ends. Null as long as none counts.'),
    daysLeft: z.int().nullable().describe('In Syrian days. Below zero it has ended.'),
    newer: Newer.nullable(),
  })
  .meta({ id: 'OwnPaper' });
const ChangePaper = z
  .object({
    kind: PaperKind,
    state: z.enum(['missing', 'arriving', 'sent', 'accepted', 'sentBack']),
    pictures: z.int(),
    arrived: z.array(z.int()),
    reason: z.string().nullable(),
  })
  .meta({ id: 'CarChangePaper' });
const CarChange = z
  .object({
    state: z
      .enum(['draft', 'sent', 'accepted', 'rejected'])
      .describe('accepted: the captain drives it when the ride has ended.'),
    car: Car,
    papers: z.array(ChangePaper).describe('In the order in which they are asked for.'),
    reason: z.string().nullable().describe('Why it was rejected.'),
  })
  .meta({ id: 'CarChange' });

export const AboutCaptain = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    number: z.string(),
    car: z
      .object({ vehicleType: VehicleType, model: z.string(), colour: z.string(), plate: z.string() })
      .meta({ id: 'CaptainCar' }),
    papers: z.array(OwnPaper).describe('Those that end.'),
    portrait: Newer.nullable().describe('A new one. Customers see the present one until it is accepted.'),
    change: CarChange.nullable(),
    draftKeptDays: z.int().describe('Another car that is not finished is erased after so many days.'),
    nearMetres: z.int().describe('How near a car has to be before the captain can say that it is there.'),
    noShowMinutes: z.int().describe('How long a captain waits before «لم يأتِ».'),
    account: z.int().describe('To which `account` of `captain/work` this belongs.'),
  })
  .meta({ id: 'AboutCaptain' });
export type AboutCaptain = z.infer<typeof AboutCaptain>;

const arrivedOf = (document: string) =>
  sql<
    number[]
  >`array(select part from document_pictures where document_id = ${sql.ref(document)} order by part)`;

export const aboutCaptain = (database: Kysely<DB>, id: string): Promise<AboutCaptain> =>
  database
    .transaction()
    .setIsolationLevel('repeatable read')
    .setAccessMode('read only')
    .execute(async (db) => {
      const captain = await db
        .selectFrom('captains')
        .select(['first_name', 'last_name', 'number', 'version'])
        .select(['vehicle_type', 'model', 'colour', 'plate'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      // Deleted since this request was let in.
      if (!captain.number) throw signedOut('account_deleted');
      const numbers = await numbersNow(db, 'nearMetres', 'noShowMinutes', 'draftKeptDays');
      const { vehicle_type, model, colour, plate } = captain;
      return {
        ...{ firstName: captain.first_name, lastName: captain.last_name, number: captain.number },
        car: { vehicleType: vehicle_type as Type, model, colour, plate },
        ...(await papersOf(db, id)),
        change: await changeOf(db, id),
        ...{ ...numbers, account: captain.version },
      };
    });

async function papersOf(db: Kysely<DB>, id: string): Promise<Pick<AboutCaptain, 'papers' | 'portrait'>> {
  const rows = await db
    .selectFrom('documents as d')
    .select(['d.kind', 'd.state', 'd.reason', arrivedOf('d.id').as('arrived')])
    .select(sql<string | null>`d.printed_date::text`.as('date'))
    .select(daysLeft(sql.ref('d.printed_date')).as('days_left'))
    .where('d.captain_id', '=', id)
    .where('d.kind', 'in', [...RENEWABLE])
    .execute();
  const newerOf = (kind: string) => {
    const row = rows.find((one) => one.kind === kind && one.state !== 'accepted');
    return row
      ? { state: row.state as z.infer<typeof NewerState>, arrived: row.arrived, reason: row.reason }
      : null;
  };
  return {
    papers: RENEWABLE.filter((kind) => kind !== 'portrait' && rows.some((row) => row.kind === kind)).map(
      (kind) => {
        const present = rows.find((row) => row.kind === kind && row.state === 'accepted');
        return {
          ...{ kind, pictures: PAPERS[kind].pictures, date: present?.date ?? null },
          ...{ daysLeft: present?.days_left ?? null, newer: newerOf(kind) },
        };
      },
    ),
    portrait: newerOf('portrait'),
  };
}

/** The other car that is on its way, or the last one while the captain can still read why not. */
async function changeOf(db: Kysely<DB>, id: string): Promise<AboutCaptain['change']> {
  const row = await db
    .selectFrom('car_changes')
    .selectAll()
    .where('captain_id', '=', id)
    .orderBy('created_at', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (!row || row.state === 'erased' || row.applied_at) return null;
  const isOpen = row.state === 'draft' || row.state === 'sent';
  const { rows: papers } = isOpen
    ? await sql<{
        kind: PaperKind;
        state: z.infer<typeof ChangePaper>['state'];
        reason: string | null;
        arrived: number[];
      }>`select need.kind, coalesce(d.state, 'missing') as state, d.reason, ${arrivedOf('d.id')} as arrived
        from unnest(car_papers_needed(${row.vehicle_type}, ${row.is_own_car})) with ordinality as need (kind, place)
        left join documents d on d.car_change_id = ${row.id} and d.kind = need.kind
        order by need.place`.execute(db)
    : { rows: [] };
  return {
    state: row.state as 'draft',
    car: {
      ...{ type: row.vehicle_type as Type, model: row.model ?? '', colour: row.colour ?? '' },
      ...{ plate: row.plate ?? '', isOwn: row.is_own_car ?? false },
    },
    papers: papers.map((paper) => ({ ...paper, pictures: PAPERS[paper.kind].pictures })),
    reason: row.reason,
  };
}
