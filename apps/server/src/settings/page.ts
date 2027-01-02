import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Kysely } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem } from '../http/problem.ts';
import { clockOf } from '../prices/versions.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import {
  lockSetting,
  type Numbers,
  PAUSE_REASONS,
  pendingOf,
  RANGES,
  type Settings,
  saveSetting,
  settingAt,
} from './settings.ts';

/** The numbers with a field on the page. The others change with `pnpm setting`. */
const ON_THE_PAGE = [
  'captainsPerRound',
  'offerSeconds',
  'searchSeconds',
  'pickupMaxMetres',
  'aleppoPickupMaxMetres',
  'aleppoOfferSeconds',
  'aleppoSearchSeconds',
  'aleppoStopRestPercent',
  'noShowMinutes',
  'startCodeTries',
  'signInCodeMinutes',
  'signInCodeTries',
  'messagesPerNumberPerDay',
  'freeCancelMinutes',
  'captainLateMinutes',
  'waitingMinutePrice',
  'waitingMostMinutes',
  'penaltiesBeforeTalk',
] as const satisfies (keyof Numbers)[];
type OnThePage = (typeof ON_THE_PAGE)[number];
const each = <Value>(make: (name: OnThePage) => Value) =>
  Object.fromEntries(ON_THE_PAGE.map((name) => [name, make(name)])) as Record<OnThePage, Value>;

const Value = z
  .object({
    ...{ value: z.int(), least: z.int(), most: z.int() },
    next: z
      .object({ value: z.int(), startsAt: z.iso.datetime() })
      .meta({ id: 'NextSettingValue' })
      .nullable()
      .describe(
        'Saved, and not counting yet: what makes a ride dearer begins at the next midnight in Syria.',
      ),
  })
  .meta({ id: 'CitySettingValue' });
const CitySettings = z
  .object({
    numbers: z.object(each(() => Value)),
    supportPhone: z.string().nullable(),
    policePhone: z.string().nullable(),
    announcement: z.object({ text: z.string(), until: z.iso.datetime() }).nullable(),
    ordersPaused: z.object({ reason: z.enum(PAUSE_REASONS) }).nullable(),
  })
  .meta({ id: 'CitySettings' });
type CitySettings = z.infer<typeof CitySettings>;

/** With the spaces and signs that people write. */
const TypedPhone = z
  .string()
  .max(40)
  .transform((typed) => typed.replace(/[\s().-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{3,15}$/));

const CitySettingsChange = z
  .strictObject({
    numbers: z.strictObject(each((name) => z.int().min(RANGES[name][0]).max(RANGES[name][1]))).partial(),
    supportPhone: TypedPhone.nullable(),
    policePhone: TypedPhone.nullable().describe('Without it nobody sees the emergency button'),
    announcement: z.string().trim().min(1).max(90).nullable().describe('Until the next midnight in Syria'),
    ordersPaused: z.enum(PAUSE_REASONS).nullable(),
  })
  .partial()
  .meta({ id: 'CitySettingsChange', description: 'Only what changes. All of it is saved, or nothing.' });
type CitySettingsChange = z.infer<typeof CitySettingsChange>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

async function settingsNow(db: Kysely<DB>): Promise<CitySettings> {
  const { now } = await clockOf(db, 'now');
  const values = {} as Record<OnThePage, Pick<z.infer<typeof Value>, 'value' | 'next'>>;
  for (const name of ON_THE_PAGE) {
    const next = await pendingOf(db, name);
    values[name] = {
      value: await settingAt(db, name),
      next: next && { value: next.value, startsAt: next.startsAt.toISOString() },
    };
  }
  const announcement = await settingAt(db, 'announcement');
  return {
    numbers: each((name) => ({ ...values[name], least: RANGES[name][0], most: RANGES[name][1] })),
    supportPhone: await settingAt(db, 'supportPhone'),
    policePhone: await settingAt(db, 'policePhone'),
    announcement: announcement && new Date(announcement.until) > now ? announcement : null,
    ordersPaused: await settingAt(db, 'ordersPaused'),
  };
}

@Controller('v1/admin/settings')
export class SettingsController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'readCitySettings' })
  @ApiResponse({ status: 200, description: 'The values of now', standardSchema: CitySettings })
  @Failure()
  read(): Promise<CitySettings> {
    return this.#database.transaction().setAccessMode('read only').execute(settingsNow);
  }

  @Post()
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'changeCitySettings' })
  @ApiResponse({
    status: 200,
    description: 'They count for new orders, and what is dearer from midnight on',
    standardSchema: CitySettings,
  })
  @Failure()
  change(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: CitySettingsChange }) asked: CitySettingsChange,
  ): Promise<CitySettings> {
    return once(this.#database, { key, staffId: person.id, asked: { settings: asked } }, async (trx) => {
      const { numbers, supportPhone, policePhone, announcement, ordersPaused } = asked;
      const { startsAt: midnight } = await clockOf(trx, 'midnight');
      const wanted: Partial<Settings> = {
        ...numbers,
        ...(supportPhone !== undefined && { supportPhone }),
        ...(policePhone !== undefined && { policePhone }),
        ...(announcement !== undefined && {
          announcement: announcement === null ? null : { text: announcement, until: midnight.toISOString() },
        }),
        ...(ordersPaused !== undefined && {
          ordersPaused: ordersPaused === null ? null : { reason: ordersPaused },
        }),
      };
      // Always in the same order, so that two people never wait for each other.
      for (const name of (Object.keys(wanted) as (keyof Settings)[]).sort()) {
        const value = wanted[name] as Settings[typeof name];
        await lockSetting(trx, name);
        const change = { name, value, madeBy: person.id, reason: 'On the page «الإعدادات»' };
        const saved = await saveSetting(trx, change);
        if (!saved) continue;
        const by = { staffId: person.id, channel: 'panel' } as const;
        await writeLog(trx, { action: 'setting_changed', setting: name, old: saved.old, new: value, ...by });
      }
      return settingsNow(trx);
    });
  }
}
