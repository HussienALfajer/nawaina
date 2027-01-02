// RIDE-43: one published price between Azaz and Aleppo. The owner's table, what a door costs by it, and the page
// «أعزاز وحلب» of «الأسعار».
import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { CityPlace, isMoved } from '../city/place.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { requiredSetting } from '../environment.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { type City, type Point, routeBetween, waysTo } from '../routes/routes.ts';
import { settingAt } from '../settings/settings.ts';
import { type LoggedAleppo, writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { areaInForce } from './areas.ts';
import { furtherPrice } from './fare.ts';
import { pointIn, VEHICLE_TYPES, type VehicleType } from './price.ts';
import { byStart, clockOf, lockCity, MadeBy, risesNow, Start, Starts, startsOf } from './versions.ts';

/** From where every way of the table is measured, so that each door in Azaz costs the same (D-090): its citadel. */
const MIDDLE: Point = { longitude: 37.0447, latitude: 36.5862 };

const Minor = z.int().describe('Minor units: 90000 is 900 SYP');
/** What people pay in cash has no smaller note than 10 SYP. */
const Cash = z
  .int()
  .min(1_000)
  .max(100_000_000)
  .multipleOf(1_000)
  .describe('Minor units, in whole tens of SYP');
const PointDraft = z
  .object({ landmarkId: z.uuid(), taxi: Cash, private: Cash })
  .meta({ id: 'AleppoPointDraft' });
const Draft = {
  points: z.array(PointDraft).min(1).max(20),
  furtherKm: z.int().min(0).max(100_000_000).describe('For each kilometre beyond the nearest point.'),
  penalty: Cash.describe('For cancelling late or not coming, on this road.'),
};
type Draft = { points: z.infer<typeof PointDraft>[]; furtherKm: number; penalty: number };

const AleppoPoint = z
  .object({
    landmarkId: z.uuid(),
    name: z.string().describe('As it was called when the table was saved.'),
    metres: z.int().describe('By road from the middle of Azaz.'),
    taxi: Minor,
    private: Minor,
    ...CityPlace.shape,
  })
  .meta({ id: 'AleppoPoint' });
const AleppoTable = z
  .object({
    id: z.uuid(),
    number: z.int(),
    startsAt: z.iso.datetime(),
    savedAt: z.iso.datetime(),
    madeBy: MadeBy,
    points: z.array(AleppoPoint),
    furtherKm: Minor,
    penalty: Minor,
  })
  .meta({ id: 'AleppoTable' });
export type AleppoTable = z.infer<typeof AleppoTable>;
const AleppoTables = z
  .object({
    inForce: AleppoTable.nullable(),
    waiting: z.array(AleppoTable).describe('Approved, and not started yet. The next one first.'),
    latest: z.uuid().nullable().describe('For `basedOn` of the next approval.'),
    history: z.array(AleppoTable).describe('The last twenty, newest first.'),
  })
  .meta({ id: 'AleppoTables' });
type AleppoTables = z.infer<typeof AleppoTables>;

const AleppoDraft = z
  .object({
    ...Draft,
    furtherMetres: z
      .int()
      .min(0)
      .max(100_000)
      .describe('Of the example: how far the door is beyond the point.'),
    examplePoint: z.int().min(0).optional().describe('Its place in `points`. The first one when left out.'),
    exampleType: z.enum(VEHICLE_TYPES).optional().describe('A taxi when left out.'),
  })
  .meta({ id: 'AleppoDraft' });
type AleppoDraft = z.infer<typeof AleppoDraft>;
const NewAleppoTable = z
  .object({
    ...Draft,
    start: Start,
    basedOn: z.uuid().nullable().describe('`latest` of what the person saw.'),
  })
  .meta({ id: 'NewAleppoTable' });
type NewAleppoTable = z.infer<typeof NewAleppoTable>;
const ApprovedAleppoTable = z
  .object({
    table: AleppoTable,
    changedMeanwhile: z.boolean().describe('Somebody approved another one since the person looked.'),
  })
  .meta({ id: 'ApprovedAleppoTable' });
type ApprovedAleppoTable = z.infer<typeof ApprovedAleppoTable>;
const AleppoPreview = z
  .object({
    rises: z.boolean().describe('Some door becomes dearer, so it cannot start now (INV-8).'),
    largeChanges: z
      .array(
        z.object({
          landmarkId: z.uuid().nullable().describe('Null for a kilometre and the penalty.'),
          amount: z.enum(['taxi', 'private', 'furtherKm', 'penalty']),
          old: Minor,
          new: Minor,
        }),
      )
      .describe('By more than `priceWarningPercent`.'),
    places: z
      .array(CityPlace)
      .describe(
        'Where each point stands on the map now, in the same order. The next table measures from there.',
      ),
    example: z
      .object({ pointPrice: Minor, furtherPrice: Minor, price: Minor })
      .describe('Worked out as for a customer.'),
    starts: Starts,
  })
  .meta({ id: 'AleppoPreview' });
type AleppoPreview = z.infer<typeof AleppoPreview>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

/** The last ones with their points, or these. Newest first. */
async function tablesOf(db: Kysely<DB>, ids?: string[]): Promise<AleppoTable[]> {
  const rows = await db
    .selectFrom('aleppo_tables as t')
    .innerJoin('staff as by', 'by.id', 't.made_by')
    .select(['t.id', 't.number', 't.starts_at', 't.saved_at', 't.further_km', 't.penalty'])
    .select(['by.id as by_id', 'by.name as by_name'])
    .select(
      sql<AleppoTable['points']>`(
        select json_agg(json_build_object('landmarkId', p.landmark_id, 'name', p.name, 'metres', p.metres,
          'taxi', p.taxi, 'private', p.private, 'longitude', st_x(p.place::geometry),
          'latitude', st_y(p.place::geometry)) order by p.position)
        from aleppo_points p where p.table_id = t.id)`.as('points'),
    )
    .$if(ids !== undefined, (query) => query.where('t.id', 'in', ids as string[]))
    .orderBy('t.number', 'desc')
    .$if(ids === undefined, (query) => query.limit(20))
    .execute();
  return rows.map((row) => ({
    id: row.id,
    number: Number(row.number),
    startsAt: row.starts_at.toISOString(),
    savedAt: row.saved_at.toISOString(),
    madeBy: { id: row.by_id, name: row.by_name },
    points: row.points,
    ...{ furtherKm: Number(row.further_km), penalty: Number(row.penalty) },
  }));
}

/** By the clock of the database, when `moment` is left out. */
export async function aleppoTableAt(db: Kysely<DB>, moment?: Date): Promise<AleppoTable | undefined> {
  const { rows } = await sql<{ id: string | null }>`
    select aleppo_at(coalesce(${moment ?? null}::timestamptz, clock_timestamp())) as id`.execute(db);
  const id = rows[0]?.id;
  return id ? (await tablesOf(db, [id]))[0] : undefined;
}
export const aleppoTable = async (db: Kysely<DB>, id: string): Promise<AleppoTable> => {
  const [table] = await tablesOf(db, [id]);
  if (!table) throw new Error(`There is no table ${id}`);
  return table;
};

async function tablesThatWait(db: Kysely<DB>, now: Date): Promise<AleppoTable[]> {
  const rows = await db
    .selectFrom('aleppo_tables')
    .distinctOn('starts_at')
    .select('id')
    .where('starts_at', '>', now)
    .orderBy('starts_at')
    .orderBy('number', 'desc')
    .execute();
  if (rows.length === 0) return [];
  const ids = rows.map(({ id }) => id);
  return (await tablesOf(db, ids)).sort(byStart);
}

/** A table, or one that nobody has saved yet: then its points stand where the landmarks are now. */
type Compared = Omit<Draft, 'points'> & { points: (Draft['points'][number] & Point)[] };

/** D-096: an amount that is higher, or a point that is new, gone or somewhere else, can make a door dearer. */
function rises(old: Compared, now: Compared): boolean {
  if (now.furtherKm > old.furtherKm || now.penalty > old.penalty) return true;
  if (now.points.length !== old.points.length) return true;
  return now.points.some((point) => {
    const was = old.points.find(({ landmarkId }) => landmarkId === point.landmarkId);
    return !was || VEHICLE_TYPES.some((type) => point[type] > was[type]) || isMoved(point, was);
  });
}

/** INV-8: when the next dearer table begins, from its approval on. */
export async function nextAleppoRise(db: Kysely<DB>): Promise<string | null> {
  const { now } = await clockOf(db, 'now');
  let before = await aleppoTableAt(db, now);
  for (const table of await tablesThatWait(db, now)) {
    if (before && rises(before, table)) return table.startsAt;
    before = table;
  }
  return null;
}

/** What the apps show before anybody asks for a price. Null while nobody sells this road. */
export async function aleppoForPhones(db: Kysely<DB>) {
  const [area, table] = await Promise.all([areaInForce(db, 'aleppo'), aleppoTableAt(db)]);
  if (!area || !table) return null;
  return { area, points: table.points };
}

/** What a door in Aleppo costs by this table, whichever direction and whichever door in Azaz. */
type DoorPrice = {
  /** Which point is the nearest. */
  position: number;
  furtherMetres: number;
  price: number;
};
/** What the table says for this many metres beyond one of its points. */
export function priceAt(
  table: AleppoTable,
  {
    position,
    furtherMetres,
    vehicleType,
  }: { position: number; furtherMetres: number; vehicleType: VehicleType },
): number {
  const pointPrice = table.points[position]?.[vehicleType];
  if (pointPrice === undefined) throw new Error(`The table has no point ${position}`);
  return pointPrice + furtherPrice(table.furtherKm, furtherMetres);
}
export async function priceOfDoor(
  city: City,
  table: AleppoTable,
  { door, landmarkId, vehicleType }: { door: Point; landmarkId: string | null; vehicleType: VehicleType },
): Promise<DoorPrice> {
  const made = (position: number, furtherMetres: number): DoorPrice => ({
    ...{ position, furtherMetres },
    price: priceAt(table, { position, furtherMetres, vehicleType }),
  });
  // Whoever chose the point itself pays for the point, wherever the owner has put it since (RIDE-43).
  const itself = table.points.findIndex((point) => landmarkId !== null && point.landmarkId === landmarkId);
  if (itself >= 0) return made(itself, 0);
  const [ways, road] = await Promise.all([
    waysTo(city, table.points, door),
    routeBetween(city, MIDDLE, door),
  ]);
  let nearest = -1;
  for (const [position, way] of ways.entries()) {
    if (way && way.metres < (ways[nearest]?.metres ?? Number.POSITIVE_INFINITY)) nearest = position;
  }
  if (nearest < 0) throw new ProblemError(409, 'no_route', 'No point of the table has a way to this place');
  // Both on the map of today: a map that got a new street does not make a door dearer that lies beside its point.
  const toPoint = await routeBetween(city, MIDDLE, table.points[nearest] as Point);
  return made(nearest, Math.max(0, road.metres - toPoint.metres));
}

/** The points of a draft as they are on the map now. Refuses one that is not a place in Aleppo that people can choose. */
async function placed(db: Kysely<DB>, points: Draft['points']) {
  if (new Set(points.map(({ landmarkId }) => landmarkId)).size !== points.length) {
    throw new ProblemError(400, 'validation_failed', 'A point stands there twice', { reason: 'point_twice' });
  }
  const rows = await db
    .selectFrom('landmarks')
    .select(['id', 'name'])
    .select([
      sql<number>`st_x(place::geometry)`.as('longitude'),
      sql<number>`st_y(place::geometry)`.as('latitude'),
    ])
    .where('city', '=', 'aleppo')
    .where('state', '=', 'shown')
    .where(
      'id',
      'in',
      points.map(({ landmarkId }) => landmarkId),
    )
    .execute();
  return points.map((point) => {
    const found = rows.find(({ id }) => id === point.landmarkId);
    if (!found) {
      throw new ProblemError(400, 'validation_failed', 'A point is no place in Aleppo', {
        reason: 'point_gone',
      });
    }
    return { ...point, name: found.name, longitude: found.longitude, latitude: found.latitude };
  });
}

@Controller('v1/admin/prices/aleppo')
export class AleppoPriceController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'readAleppoTables' })
  @ApiResponse({
    status: 200,
    description: 'The prices between Azaz and Aleppo of now, of later and of before',
    standardSchema: AleppoTables,
  })
  @Failure()
  async read(): Promise<AleppoTables> {
    return this.#database
      .transaction()
      .setIsolationLevel('repeatable read')
      .setAccessMode('read only')
      .execute(async (db) => {
        const { now } = await clockOf(db, 'now');
        const [inForce, history] = [await aleppoTableAt(db, now), await tablesOf(db)];
        return {
          inForce: inForce ?? null,
          waiting: await tablesThatWait(db, now),
          latest: history[0]?.id ?? null,
          history,
        };
      });
  }

  /** Changes nothing. The panel never works out a price by itself. */
  @Post('preview')
  @HttpCode(200)
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'previewAleppoTable' })
  @ApiResponse({ status: 200, description: 'What it would mean', standardSchema: AleppoPreview })
  @Failure()
  async preview(@Body({ schema: AleppoDraft }) draft: AleppoDraft): Promise<AleppoPreview> {
    const db = this.#database;
    const points = await placed(db, draft.points);
    const { now } = await clockOf(db, 'now');
    const [before, percent, starts] = await Promise.all([
      aleppoTableAt(db, now),
      settingAt(db, 'priceWarningPercent'),
      startsOf(db),
    ]);
    const { furtherKm, penalty, furtherMetres, examplePoint = 0, exampleType = 'taxi' } = draft;
    const pointPrice = (points[examplePoint] ?? points[0])?.[exampleType] ?? 0;
    const further = furtherPrice(furtherKm, furtherMetres);
    return {
      rises: before !== undefined && rises(before, { points, furtherKm, penalty }),
      largeChanges: before ? largeChanges(before, { points, furtherKm, penalty }, percent) : [],
      places: points.map(({ longitude, latitude }) => ({ longitude, latitude })),
      example: { pointPrice, furtherPrice: further, price: pointPrice + further },
      starts,
    };
  }

  @Post()
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'approveAleppoTable' })
  @ApiResponse({
    status: 201,
    description: 'It counts from its start on',
    standardSchema: ApprovedAleppoTable,
  })
  @Failure()
  async approve(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewAleppoTable }) asked: NewAleppoTable,
  ): Promise<ApprovedAleppoTable> {
    const { furtherKm, penalty, start, basedOn } = asked;
    const city = { db: this.#database, routingUrl: requiredSetting('ROUTING_URL') };
    return once(this.#database, { key, staffId: person.id, asked: { aleppo: asked } }, async (trx) => {
      // Nobody waits for the routing server while the prices are locked. Under the lock the places are looked at again.
      const roads = new Map<string, { place: Point; metres: number }>();
      for (const { landmarkId, longitude, latitude } of await placed(trx, asked.points)) {
        const place = { longitude, latitude };
        roads.set(landmarkId, { place, metres: (await routeBetween(city, MIDDLE, place)).metres });
      }
      await lockCity(trx);
      const { now, startsAt } = await clockOf(trx, start);
      const points = (await placed(trx, asked.points)).map((point) => {
        const road = roads.get(point.landmarkId);
        if (road?.place.longitude !== point.longitude || road.place.latitude !== point.latitude) {
          throw new ProblemError(409, 'transition_refused', 'A point was moved meanwhile');
        }
        return { ...point, metres: road.metres };
      });
      const before = await aleppoTableAt(trx, now);
      // The first table changes no price that anybody has seen.
      if (start === 'now' && before && rises(before, { points, furtherKm, penalty })) throw risesNow();
      const [latest] = await tablesOf(trx);
      const { id } = await trx
        .insertInto('aleppo_tables')
        .values({
          ...{ middle: sql<string>`${pointIn(MIDDLE)}::geography`, further_km: furtherKm, penalty },
          made_by: person.id,
          ...(start !== 'now' && { starts_at: startsAt }),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('aleppo_points')
        .values(
          points.map((point, position) => ({
            ...{ table_id: id, position, landmark_id: point.landmarkId, name: point.name },
            place: sql<string>`${pointIn(point)}::geography`,
            ...{ metres: point.metres, taxi: point.taxi, private: point.private },
          })),
        )
        .execute();
      const table = await aleppoTable(trx, id);
      await writeLog(trx, {
        action: 'aleppo_approved',
        subject: id,
        old: { table: latest ? logged(latest) : null },
        new: { number: table.number, startsAt: table.startsAt, table: logged(table) },
        staffId: person.id,
        channel: 'panel',
      });
      return { table, changedMeanwhile: (latest?.id ?? null) !== basedOn };
    });
  }
}

const logged = ({ points, furtherKm, penalty }: AleppoTable): LoggedAleppo => ({
  points: points.map(({ metres: _, ...point }) => point),
  ...{ furtherKm, penalty },
});

function largeChanges(old: Compared, now: Compared, percent: number): AleppoPreview['largeChanges'] {
  const isLarge = (was: number, is: number) => was > 0 && Math.abs(is - was) * 100 > was * percent;
  const ofPoints = now.points.flatMap((point) => {
    const was = old.points.find(({ landmarkId }) => landmarkId === point.landmarkId);
    return VEHICLE_TYPES.flatMap((amount) =>
      was && isLarge(was[amount], point[amount])
        ? [{ landmarkId: point.landmarkId, amount, old: was[amount], new: point[amount] }]
        : [],
    );
  });
  const others = (['furtherKm', 'penalty'] as const).flatMap((amount) =>
    isLarge(old[amount], now[amount])
      ? [{ landmarkId: null, amount, old: old[amount], new: now[amount] }]
      : [],
  );
  return [...ofPoints, ...others];
}
