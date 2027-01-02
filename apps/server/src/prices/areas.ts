import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, type RawBuilder, sql } from 'kysely';
import { z } from 'zod';
import { CityPlace } from '../city/place.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { requiredSetting } from '../environment.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import type { Point } from '../routes/routes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { CITY, priceBetween, priceWithBorder } from './price.ts';
import { byStart, clockOf, lockCity, MadeBy, risesNow, Start, Starts, startsOf } from './versions.ts';

const AreaKind = z
  .enum(['cityBorder', 'serviceArea', 'aleppo'])
  .describe('aleppo is «حدود حلب»: as far as the published price goes');
type AreaKind = z.infer<typeof AreaKind>;
const Points = z.array(CityPlace).min(3).max(100).describe('The corners, one after the other, each once.');
const Area = z
  .object({
    id: z.uuid(),
    kind: AreaKind,
    startsAt: z.iso.datetime(),
    savedAt: z.iso.datetime(),
    madeBy: MadeBy,
    points: Points,
  })
  .meta({ id: 'CityArea' });
type Area = z.infer<typeof Area>;
const OfKind = z.object({
  inForce: Area.nullable(),
  waiting: z.array(Area).describe('Approved, and not started yet. The next one first.'),
  latest: z.uuid().nullable().describe('For `basedOn` of the next approval.'),
});
const Areas = z
  .object({
    cityBorder: OfKind,
    serviceArea: OfKind,
    aleppo: OfKind,
    history: z.array(Area).describe('The last twenty of all, newest first.'),
  })
  .meta({ id: 'CityAreas' });
type Areas = z.infer<typeof Areas>;

const AreaDraft = z.object({ kind: AreaKind, points: Points }).meta({ id: 'CityAreaDraft' });
type AreaDraft = z.infer<typeof AreaDraft>;
const NewArea = z
  .object({ kind: AreaKind, points: Points, start: Start, basedOn: z.uuid().nullable() })
  .meta({ id: 'NewCityArea' });
type NewArea = z.infer<typeof NewArea>;
const ApprovedArea = z.object({ area: Area, changedMeanwhile: z.boolean() }).meta({ id: 'ApprovedCityArea' });
type ApprovedArea = z.infer<typeof ApprovedArea>;
const AreaProblem = z.object({
  kind: z
    .enum(['crosses', 'leaves', 'touches'])
    .describe('The line crosses itself, the city leaves the service area, or Aleppo touches it'),
  at: CityPlace,
});
type AreaProblem = z.infer<typeof AreaProblem>;
const AreaPreview = z
  .object({
    problem: AreaProblem.nullable(),
    example: z
      .object({
        from: z.string(),
        to: z.string(),
        old: z.int().nullable().describe('Minor units'),
        new: z.int(),
      })
      .nullable()
      .describe('A known ride, when prices and its way are known.'),
    rises: z.boolean().describe('Some place becomes dearer, so it cannot start now (INV-8).'),
    starts: Starts,
  })
  .meta({ id: 'CityAreaPreview' });
type AreaPreview = z.infer<typeof AreaPreview>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

/** The ride of the approved drawing, by the places of the open map. */
const EXAMPLE = {
  from: { name: 'مسجد قباء', longitude: 37.037805, latitude: 36.579727 },
  to: { name: 'مستشفى الحكمة', longitude: 37.061725, latitude: 36.584992 },
};

/**
 * Saved with as many decimals as it is read with, about a centimetre. Otherwise a corner that nobody
 * touched comes back a little beside itself, and a larger border would not cover the one before.
 */
const DECIMALS = 7;
const geometryOf = (points: Point[]): RawBuilder<unknown> => {
  const ring = [...points, points[0] as Point].map(
    ({ longitude, latitude }) => `${longitude.toFixed(DECIMALS)} ${latitude.toFixed(DECIMALS)}`,
  );
  return sql`st_geomfromtext(${`POLYGON((${ring.join(',')}))`}, 4326)`;
};
type Written = { coordinates: [number, number][][] };
const pointsOf = ({ coordinates: [ring = []] }: Written): Point[] =>
  // The last corner is the first one again.
  ring.slice(0, -1).map(([longitude, latitude]) => ({ longitude, latitude }));

async function areasOf(
  db: Kysely<DB>,
  which: { id?: string; kind?: AreaKind; waitsAt?: Date } = {},
): Promise<Area[]> {
  const rows = await db
    .selectFrom('city_areas as a')
    .innerJoin('staff as by', 'by.id', 'a.made_by')
    .select(['a.id', 'a.kind', 'a.starts_at', 'a.saved_at', 'by.id as by_id', 'by.name as by_name'])
    .select(sql<Written>`st_asgeojson(a.area, ${DECIMALS}::int)::json`.as('line'))
    .where('a.city', '=', CITY)
    .$if(which.id !== undefined, (query) => query.where('a.id', '=', which.id as string))
    .$if(which.kind !== undefined, (query) => query.where('a.kind', '=', which.kind as string))
    // Those that have not started. Of several with one start only the last one ever counts.
    .$if(which.waitsAt !== undefined, (query) =>
      query
        .distinctOn('a.starts_at')
        .where('a.starts_at', '>', which.waitsAt as Date)
        .orderBy('a.starts_at'),
    )
    .orderBy('a.number', 'desc')
    .$if(which.waitsAt === undefined, (query) => query.limit(20))
    .execute();
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as AreaKind,
    startsAt: row.starts_at.toISOString(),
    savedAt: row.saved_at.toISOString(),
    madeBy: { id: row.by_id, name: row.by_name },
    points: pointsOf(row.line),
  }));
}

/** AC-17: what is wrong with a line and where, or nothing. */
async function problemOf(
  db: Kysely<DB>,
  kind: AreaKind,
  points: Point[],
  start: Date,
): Promise<AreaProblem | null> {
  const { rows } = await sql<{ crosses: string | null }>`
    select case when not (detail).valid
      then st_asgeojson(coalesce((detail).location, st_pointn(st_exteriorring(area), 1))) end as crosses
    from (select area, st_isvaliddetail(area) as detail from (select ${geometryOf(points)} as area) as one) as looked
  `.execute(db);
  const at = (written: string): Point => {
    const [longitude = 0, latitude = 0] = (JSON.parse(written) as { coordinates: number[] }).coordinates;
    return { longitude, latitude };
  };
  if (rows[0]?.crosses) return { kind: 'crosses', at: at(rows[0].crosses) };
  const { rows: beside } = await sql<{ leaves: string | null; touches: string | null }>`
    select case when ${kind} <> 'aleppo' then
        st_asgeojson(area_leaves(${CITY}, ${kind}, ${geometryOf(points)}, ${start})) end as leaves,
      st_asgeojson(area_touches(${CITY}, ${kind}, ${geometryOf(points)}, ${start})) as touches`.execute(db);
  const { leaves, touches } = beside[0] ?? {};
  if (leaves) return { kind: 'leaves', at: at(leaves) };
  return touches ? { kind: 'touches', at: at(touches) } : null;
}

/**
 * INV-8: whether some place changes to a dearer rate. That is where the city ends earlier while a km
 * outside costs more, or where it begins earlier while a km inside costs more. Every change of «حدود حلب» counts as
 * one (D-096): a door that lay inside has no price any more. Once rides to Aleppo are sold, «حدود المدينة» also says
 * where getting out begins to cost the road, and for a village the service area does (D-098).
 */
const SELLS_ALEPPO = (at: RawBuilder<unknown>) =>
  sql`(area_at(${CITY}, 'aleppo', ${at}) is not null and exists (select from aleppo_tables where starts_at <= ${at}))`;

async function rises(db: Kysely<DB>, kind: AreaKind, points: Point[], now: Date): Promise<boolean> {
  if (kind === 'serviceArea') {
    const { rows } = await sql<{ shrinks: boolean }>`
      select ${SELLS_ALEPPO(sql`${now}::timestamptz`)} and exists (select from city_areas old
        where old.id = area_at(${CITY}, 'serviceArea', ${now})
          and not st_covers(${geometryOf(points)}, old.area::geometry)) as shrinks`.execute(db);
    return rows[0]?.shrinks ?? false;
  }
  if (kind === 'aleppo') {
    const { rows } = await sql<{ changes: boolean }>`
      select exists (select from city_areas old where old.id = area_at(${CITY}, 'aleppo', ${now})
        and not st_equals(old.area::geometry, ${geometryOf(points)})) as changes`.execute(db);
    return rows[0]?.changes ?? false;
  }
  const { rows } = await sql<{ rises: boolean }>`
    select exists (
      select from city_areas old, tariff_periods p join tariff_rates r on r.period_id = p.id
      where old.id = area_at(${CITY}, 'cityBorder', ${now}) and p.tariff_id = tariff_at(${CITY}, ${now})
        and (
          r.km_outside > r.km_inside and not st_covers(${geometryOf(points)}, old.area::geometry)
          or r.km_inside > r.km_outside and not st_covers(old.area::geometry, ${geometryOf(points)})
        )
    ) or ${SELLS_ALEPPO(sql`${now}::timestamptz`)} and exists (
      select from city_areas old where old.id = area_at(${CITY}, 'cityBorder', ${now})
        and not st_equals(old.area::geometry, ${geometryOf(points)})
    ) as rises`.execute(db);
  return rows[0]?.rises ?? false;
}

/**
 * INV-8: when the next border begins that makes some place dearer. Each is compared with the one that counts
 * right before it, at the rates of its own first moment.
 */
export async function nextDearerBorder(db: Kysely<DB>): Promise<string | null> {
  const { rows } = await sql<{ starts_at: Date | null }>`
    select min(n.starts_at) as starts_at
    from city_areas n
    join city_areas old on old.id = area_at(${CITY}, 'cityBorder', n.starts_at - interval '1 microsecond')
    left join tariff_periods p on p.tariff_id = tariff_at(${CITY}, n.starts_at)
    left join tariff_rates r on r.period_id = p.id
    where n.kind = 'cityBorder' and n.starts_at > statement_timestamp()
      and n.id = area_at(${CITY}, 'cityBorder', n.starts_at)
      and (
        ${SELLS_ALEPPO(sql`n.starts_at`)} and not st_equals(old.area::geometry, n.area::geometry)
        or r.km_outside > r.km_inside and not st_covers(n.area::geometry, old.area::geometry)
        or r.km_inside > r.km_outside and not st_covers(old.area::geometry, n.area::geometry)
      )`.execute(db);
  return rows[0]?.starts_at?.toISOString() ?? null;
}

/** The same for «حدود حلب», of which every change is announced, and for a service area that loses a village. */
export async function nextOtherAleppo(db: Kysely<DB>): Promise<string | null> {
  const { rows } = await sql<{ starts_at: Date | null }>`
    select min(n.starts_at) as starts_at
    from city_areas n
    join city_areas old on old.id = area_at(${CITY}, n.kind, n.starts_at - interval '1 microsecond')
    where n.kind in ('aleppo', 'serviceArea') and n.starts_at > statement_timestamp()
      and n.id = area_at(${CITY}, n.kind, n.starts_at)
      and case n.kind when 'aleppo' then not st_equals(old.area::geometry, n.area::geometry)
        else ${SELLS_ALEPPO(sql`n.starts_at`)} and not st_covers(n.area::geometry, old.area::geometry) end`.execute(
    db,
  );
  return rows[0]?.starts_at?.toISOString() ?? null;
}

/** Where rides begin and end now, or how far Aleppo goes. */
export async function areaInForce(db: Kysely<DB>, kind: AreaKind): Promise<Point[] | null> {
  const row = await db
    .selectFrom('city_areas')
    .select(sql<Written>`st_asgeojson(area, ${DECIMALS}::int)::json`.as('line'))
    .where('id', '=', sql<string>`area_at(${CITY}, ${kind}, statement_timestamp())`)
    .executeTakeFirst();
  return row ? pointsOf(row.line) : null;
}

@Controller('v1/admin/areas')
export class AreaController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('changeAreas')
  @ApiOperation({ operationId: 'readCityAreas' })
  @ApiResponse({
    status: 200,
    description: 'The borders of now, of later and of before',
    standardSchema: Areas,
  })
  @Failure()
  async read(): Promise<Areas> {
    return this.#database
      .transaction()
      .setIsolationLevel('repeatable read')
      .setAccessMode('read only')
      .execute(async (db) => {
        const { now } = await clockOf(db, 'now');
        const ofKind = async (kind: AreaKind) => {
          const all = await areasOf(db, { kind });
          const { rows } = await sql<{
            id: string | null;
          }>`select area_at(${CITY}, ${kind}, ${now}) as id`.execute(db);
          const id = rows[0]?.id;
          return {
            inForce: (id && (await areasOf(db, { id }))[0]) || null,
            waiting: (await areasOf(db, { kind, waitsAt: now })).sort(byStart),
            latest: all[0]?.id ?? null,
          };
        };
        return {
          cityBorder: await ofKind('cityBorder'),
          serviceArea: await ofKind('serviceArea'),
          aleppo: await ofKind('aleppo'),
          history: await areasOf(db),
        };
      });
  }

  /** Changes nothing. */
  @Post('preview')
  @HttpCode(200)
  @StaffOnly('changeAreas')
  @ApiOperation({ operationId: 'previewCityArea' })
  @ApiResponse({ status: 200, description: 'What it would mean', standardSchema: AreaPreview })
  @Failure()
  async preview(@Body({ schema: AreaDraft }) { kind, points }: AreaDraft): Promise<AreaPreview> {
    const { now } = await clockOf(this.#database, 'now');
    const problem = await problemOf(this.#database, kind, points, now);
    const starts = await startsOf(this.#database);
    if (problem) return { problem, example: null, rises: false, starts };
    return {
      problem,
      example: kind === 'cityBorder' ? await this.#example(points) : null,
      rises: await rises(this.#database, kind, points, now),
      starts,
    };
  }

  @Post()
  @StaffOnly('changeAreas')
  @ApiOperation({ operationId: 'approveCityArea' })
  @ApiResponse({ status: 201, description: 'It counts from its start on', standardSchema: ApprovedArea })
  @Failure()
  async approve(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewArea }) asked: NewArea,
  ): Promise<ApprovedArea> {
    const { kind, points, start, basedOn } = asked;
    return once(this.#database, { key, staffId: person.id, asked: { area: asked } }, async (trx) => {
      // The same lock as for prices: whether a border makes something dearer depends on them.
      await lockCity(trx);
      const { now, startsAt } = await clockOf(trx, start);
      const problem = await problemOf(trx, kind, points, startsAt);
      if (problem) {
        throw new ProblemError(400, 'validation_failed', 'This line cannot be used', {
          reason: problem.kind,
        });
      }
      if (start === 'now' && (await rises(trx, kind, points, now))) throw risesNow();
      const [latest] = await areasOf(trx, { kind });
      const { id } = await trx
        .insertInto('city_areas')
        .values({
          city: CITY,
          kind,
          area: sql<string>`${geometryOf(points)}::geography`,
          made_by: person.id,
          ...(start !== 'now' && { starts_at: startsAt }),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      // A place inside «حدود حلب» can be chosen for the table from now on, and is none of Azaz any more. One that an
      // older line counted to Aleppo comes back with the service area.
      const city = { aleppo: 'aleppo', serviceArea: CITY, cityBorder: undefined }[kind];
      if (city) {
        await trx
          .updateTable('landmarks')
          .set({ city })
          .where('city', '<>', city)
          .where(sql<boolean>`st_covers(${geometryOf(points)}, place::geometry)`)
          .execute();
      }
      const [area] = await areasOf(trx, { id });
      if (!area) throw new Error('The area that was just saved is not there');
      await writeLog(trx, {
        action: 'area_approved',
        subject: id,
        new: { kind, startsAt: area.startsAt },
        staffId: person.id,
        channel: 'panel',
      });
      return { area, changedMeanwhile: (latest?.id ?? null) !== basedOn };
    });
  }

  /** AC-15: one known ride with both borders, or nothing where one part of its price is missing. */
  async #example(points: Point[]): Promise<AreaPreview['example']> {
    const { from, to } = EXAMPLE;
    const city = { db: this.#database, routingUrl: requiredSetting('ROUTING_URL') };
    const asked = { from, to, vehicleType: 'taxi' } as const;
    const orNothing = (error: unknown) => {
      if (error instanceof ProblemError) return null;
      throw error;
    };
    const [old, now] = await Promise.all([
      priceBetween(city, asked).then(({ price }) => price, orNothing),
      priceWithBorder(city, asked, geometryOf(points)).catch(orNothing),
    ]);
    return now === null ? null : { from: from.name, to: to.name, old, new: now };
  }
}
