import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { settingAt } from '../settings/settings.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { CITY, VEHICLE_TYPES, type VehicleType } from './price.ts';
import { compare, type Period, problemOf, rises } from './tariff.ts';
import { byStart, clockOf, lockCity, MadeBy, risesNow, Start, Starts, startsOf } from './versions.ts';

const Minor = z.int().describe('Minor units: 5000 is 50 SYP');
const TariffRates = z
  .object({ opening: Minor, kmInside: Minor, kmOutside: Minor, minute: Minor, minimum: Minor })
  .meta({ id: 'TariffRates' });
const TariffPeriod = z
  .object({
    name: z.string().trim().min(1).max(40),
    date: z.iso.date().nullable().describe('For one day only. It wins over the periods of every day.'),
    fromMinute: z.int().min(0).max(1_439).describe('Since midnight in Syria'),
    toMinute: z.int().min(1).max(1_440).describe('Before `fromMinute` when it goes over midnight'),
    rates: z.object({ taxi: TariffRates, private: TariffRates }),
  })
  .meta({ id: 'TariffPeriod' });
const Periods = z.array(TariffPeriod).max(40);
const Tariff = z
  .object({
    id: z.uuid(),
    number: z.int(),
    startsAt: z.iso.datetime(),
    savedAt: z.iso.datetime(),
    madeBy: MadeBy,
    periods: Periods,
  })
  .meta({ id: 'Tariff' });
type Tariff = z.infer<typeof Tariff>;
const Tariffs = z
  .object({
    inForce: Tariff.nullable(),
    waiting: z.array(Tariff).describe('Approved, and not started yet. The next one first.'),
    latest: z.uuid().nullable().describe('For `basedOn` of the next approval.'),
    history: z.array(Tariff).describe('The last twenty, newest first.'),
  })
  .meta({ id: 'Tariffs' });
type Tariffs = z.infer<typeof Tariffs>;

const TariffDraft = z.object({ periods: Periods }).meta({ id: 'TariffDraft' });
type TariffDraft = z.infer<typeof TariffDraft>;
const NewTariff = z
  .object({
    periods: Periods,
    start: Start,
    basedOn: z.uuid().nullable().describe('`latest` of what the person saw.'),
  })
  .meta({ id: 'NewTariff' });
type NewTariff = z.infer<typeof NewTariff>;
const ApprovedTariff = z
  .object({
    tariff: Tariff,
    changedMeanwhile: z.boolean().describe('Somebody approved another one since the person looked.'),
  })
  .meta({ id: 'ApprovedTariff' });
type ApprovedTariff = z.infer<typeof ApprovedTariff>;

const Which = { period: z.int().describe('Its place in what was sent'), vehicleType: z.enum(VEHICLE_TYPES) };
const TariffPreview = z
  .object({
    rides: z.array(
      z.object({
        ...Which,
        ride: z.enum(['inside', 'village', 'short']),
        old: Minor.nullable(),
        new: Minor,
      }),
    ),
    largeChanges: z.array(
      z.object({
        ...Which,
        amount: z.enum(['opening', 'kmInside', 'kmOutside', 'minute', 'minimum']),
        old: Minor,
        new: Minor,
      }),
    ),
    cheaperOutside: z.array(z.object(Which)),
    rises: z.boolean().describe('Then it cannot start now (INV-8).'),
    starts: Starts,
  })
  .meta({ id: 'TariffPreview' });
type TariffPreview = z.infer<typeof TariffPreview>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

/** The last ones with all their prices, or these. Newest first. */
async function tariffsOf(db: Kysely<DB>, ids?: string[]): Promise<Tariff[]> {
  const versions = await db
    .selectFrom('tariffs as t')
    .innerJoin('staff as by', 'by.id', 't.made_by')
    .select(['t.id', 't.number', 't.starts_at', 't.saved_at', 'by.id as by_id', 'by.name as by_name'])
    .where('t.city', '=', CITY)
    .$if(ids !== undefined, (query) => query.where('t.id', 'in', ids as string[]))
    .orderBy('t.number', 'desc')
    .$if(ids === undefined, (query) => query.limit(20))
    .execute();
  if (versions.length === 0) return [];
  const rates = await db
    .selectFrom('tariff_periods as p')
    .innerJoin('tariff_rates as r', 'r.period_id', 'p.id')
    .selectAll('r')
    .select(['p.tariff_id', 'p.position', 'p.name', 'p.from_minute', 'p.to_minute'])
    .select(sql<string | null>`p.on_date::text`.as('on_date'))
    .where(
      'p.tariff_id',
      'in',
      versions.map(({ id }) => id),
    )
    .orderBy('p.position')
    .execute();
  return versions.map((version) => {
    const periods = new Map<number, Period>();
    for (const row of rates.filter(({ tariff_id }) => tariff_id === version.id)) {
      const period = periods.get(row.position) ?? {
        name: row.name,
        date: row.on_date,
        fromMinute: row.from_minute,
        toMinute: row.to_minute,
        rates: {} as Period['rates'],
      };
      period.rates[row.vehicle_type as VehicleType] = {
        opening: Number(row.opening),
        kmInside: Number(row.km_inside),
        kmOutside: Number(row.km_outside),
        minute: Number(row.minute),
        minimum: Number(row.minimum),
      };
      periods.set(row.position, period);
    }
    return {
      id: version.id,
      number: Number(version.number),
      startsAt: version.starts_at.toISOString(),
      savedAt: version.saved_at.toISOString(),
      madeBy: { id: version.by_id, name: version.by_name },
      periods: [...periods.values()],
    };
  });
}

/** Those that have not started. Of several with one start only the last one ever counts. */
async function tariffsThatWait(db: Kysely<DB>, now: Date): Promise<Tariff[]> {
  const rows = await db
    .selectFrom('tariffs')
    .distinctOn('starts_at')
    .select('id')
    .where('city', '=', CITY)
    .where('starts_at', '>', now)
    .orderBy('starts_at')
    .orderBy('number', 'desc')
    .execute();
  return rows.length === 0
    ? []
    : (
        await tariffsOf(
          db,
          rows.map(({ id }) => id),
        )
      ).sort(byStart);
}

async function tariffAt(db: Kysely<DB>, moment: Date): Promise<Tariff | undefined> {
  const { rows } = await sql<{ id: string | null }>`select tariff_at(${CITY}, ${moment}) as id`.execute(db);
  const id = rows[0]?.id;
  return id ? (await tariffsOf(db, [id]))[0] : undefined;
}

/**
 * INV-8: when prices rise next, from the approval on. Each waiting tariff is compared with the one that counts
 * right before it.
 */
export async function nextRise(db: Kysely<DB>): Promise<{ now: Date; startsAt: string | null }> {
  const { now, today } = await clockOf(db, 'now');
  let before = await tariffAt(db, now);
  for (const tariff of await tariffsThatWait(db, now)) {
    if (before && rises(before.periods, tariff.periods, today)) return { now, startsAt: tariff.startsAt };
    before = tariff;
  }
  return { now, startsAt: null };
}

/** AC-13, before the database does it, to say which sentence fits. */
function mustBeWhole(periods: Period[]): void {
  const problem = problemOf(periods);
  if (problem) {
    throw new ProblemError(400, 'validation_failed', 'These prices cannot be used', { reason: problem });
  }
}

@Controller('v1/admin/tariffs')
export class TariffController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'readTariffs' })
  @ApiResponse({
    status: 200,
    description: 'The prices of now, of later and of before',
    standardSchema: Tariffs,
  })
  @Failure()
  async read(): Promise<Tariffs> {
    // All from one moment, also while somebody approves.
    return this.#database
      .transaction()
      .setIsolationLevel('repeatable read')
      .setAccessMode('read only')
      .execute(async (db) => {
        const { now } = await clockOf(db, 'now');
        const [inForce, history] = [await tariffAt(db, now), await tariffsOf(db)];
        return {
          inForce: inForce ?? null,
          waiting: await tariffsThatWait(db, now),
          latest: history[0]?.id ?? null,
          history,
        };
      });
  }

  /** Changes nothing. The panel never works out a price by itself. */
  @Post('preview')
  @HttpCode(200)
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'previewTariff' })
  @ApiResponse({ status: 200, description: 'What it would mean', standardSchema: TariffPreview })
  @Failure()
  async preview(@Body({ schema: TariffDraft }) { periods }: TariffDraft): Promise<TariffPreview> {
    mustBeWhole(periods);
    const { now, today } = await clockOf(this.#database, 'now');
    const [before, percent, starts] = await Promise.all([
      tariffAt(this.#database, now),
      settingAt(this.#database, 'priceWarningPercent'),
      startsOf(this.#database),
    ]);
    return {
      ...compare(before?.periods, periods, percent),
      rises: before !== undefined && rises(before.periods, periods, today),
      starts,
    };
  }

  @Post()
  @StaffOnly('changePrices')
  @ApiOperation({ operationId: 'approveTariff' })
  @ApiResponse({ status: 201, description: 'It counts from its start on', standardSchema: ApprovedTariff })
  @Failure()
  async approve(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewTariff }) asked: NewTariff,
  ): Promise<ApprovedTariff> {
    const { periods, start, basedOn } = asked;
    mustBeWhole(periods);
    return once(this.#database, { key, staffId: person.id, asked: { tariff: asked } }, async (trx) => {
      await lockCity(trx);
      const { now, startsAt, today } = await clockOf(trx, start);
      const before = await tariffAt(trx, now);
      // The first tariff changes no price that anybody has seen.
      if (start === 'now' && before && rises(before.periods, periods, today)) throw risesNow();
      const latest = await trx
        .selectFrom('tariffs')
        .select('id')
        .where('city', '=', CITY)
        .orderBy('number', 'desc')
        .limit(1)
        .executeTakeFirst();
      const { id } = await trx
        .insertInto('tariffs')
        // Without a start it is the moment of saving, by the same clock.
        .values({ city: CITY, made_by: person.id, ...(start !== 'now' && { starts_at: startsAt }) })
        .returning('id')
        .executeTakeFirstOrThrow();
      for (const [position, period] of periods.entries()) {
        const { id: period_id } = await trx
          .insertInto('tariff_periods')
          .values({
            tariff_id: id,
            position,
            name: period.name,
            on_date: period.date,
            from_minute: period.fromMinute,
            to_minute: period.toMinute,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('tariff_rates')
          .values(
            VEHICLE_TYPES.map((vehicle_type) => {
              const { opening, kmInside, kmOutside, minute, minimum } = period.rates[vehicle_type];
              return {
                ...{ period_id, vehicle_type, opening, minute, minimum },
                ...{ km_inside: kmInside, km_outside: kmOutside },
              };
            }),
          )
          .execute();
      }
      const [tariff] = await tariffsOf(trx, [id]);
      if (!tariff) throw new Error('The tariff that was just saved is not there');
      await writeLog(trx, {
        action: 'tariff_approved',
        subject: id,
        new: { number: tariff.number, startsAt: tariff.startsAt },
        staffId: person.id,
        channel: 'panel',
      });
      return { tariff, changedMeanwhile: (latest?.id ?? null) !== basedOn };
    });
  }
}
