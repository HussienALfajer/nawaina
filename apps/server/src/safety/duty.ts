// «من يجيب هذا الأسبوع؟»: a week of duty that repeats, in whole hours of Syria. Without anybody an alarm rings at
// everybody, so an empty hour is a warning and never an error.
import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import type { Trx } from '../rides/ride.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import { Role } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';

const HOURS_OF_THE_WEEK = 7 * 24;
const Hours = {
  staffId: z.uuid(),
  weekday: z.int().min(0).max(6).describe('0 is Sunday. The day on which it begins.'),
  from: z.int().min(0).max(23),
  to: z.int().min(1).max(24).describe('Not later than `from`: the next morning. 24 is midnight.'),
};
const NewShift = z
  .object(Hours)
  .refine(({ from, to }) => from !== to, { message: 'It begins and ends at the same hour', path: ['to'] })
  .meta({ id: 'NewShift' });
type NewShift = z.infer<typeof NewShift>;
const DutyWeek = z
  .object({
    now: z.object({ weekday: z.int(), hour: z.int() }).describe('In Syria.'),
    shifts: z.array(
      z
        .object({
          id: z.uuid(),
          ...Hours,
          name: z.string(),
          counts: z.boolean().describe('False for somebody who may not follow alarms any more.'),
        })
        .meta({ id: 'DutyShift' }),
    ),
    emptyHours: z.int().describe('Hours of the week without anybody who counts.'),
    people: z
      .array(z.object({ id: z.uuid(), name: z.string(), role: Role }).meta({ id: 'DutyPerson' }))
      .describe('Who may be on duty.'),
  })
  .meta({ id: 'DutyWeek' });
export type DutyWeek = z.infer<typeof DutyWeek>;

export async function dutyWeek(db: Kysely<DB>): Promise<DutyWeek> {
  const [rows, people, clock] = await Promise.all([
    db
      .selectFrom('duty_hours as d')
      .innerJoin('staff as s', 's.id', 'd.staff_id')
      .select(['d.shift', 'd.staff_id', 'd.weekday', 'd.first_hour', 'd.end_hour', 's.name'])
      .select(sql<boolean>`d.staff_id in (select who_follows_alarms())`.as('counts'))
      .orderBy('d.weekday')
      .orderBy('d.first_hour')
      .orderBy('d.id')
      .execute(),
    db
      .selectFrom('staff')
      .select(['id', 'name', 'role'])
      .where(sql<boolean>`id in (select who_follows_alarms())`)
      .orderBy('name')
      .execute(),
    sql<{ weekday: number; hour: number }>`
      select extract(dow from at)::int as weekday, extract(hour from at)::int as hour
      from (select clock_timestamp() at time zone 'Asia/Damascus' as at) as syria`.execute(db),
  ]);
  const covered = new Set<number>();
  const byShift = new Map<string, typeof rows>();
  for (const row of rows) {
    byShift.set(row.shift, [...(byShift.get(row.shift) ?? []), row]);
    if (!row.counts) continue;
    for (let hour = row.first_hour; hour < row.end_hour; hour += 1) covered.add(row.weekday * 24 + hour);
  }
  return {
    now: clock.rows[0] as { weekday: number; hour: number },
    shifts: [...byShift].map(([id, parts]) => {
      // Of a night the part before midnight is where it begins, also from Saturday to Sunday.
      const [evening = parts[0]] =
        parts.length === 2 ? parts.filter(({ end_hour }) => end_hour === 24) : parts;
      const morning = parts.find((part) => part !== evening);
      const first = evening as (typeof rows)[number];
      return {
        ...{ id, staffId: first.staff_id, name: first.name, counts: first.counts, weekday: first.weekday },
        ...{ from: first.first_hour, to: (morning ?? first).end_hour },
      };
    }),
    emptyHours: HOURS_OF_THE_WEEK - covered.size,
    people: people.map((person) => ({ ...person, role: person.role as Role })),
  };
}

async function write(trx: Trx, shift: string | null, { staffId, weekday, from, to }: NewShift) {
  const { rows } = await sql<{ may: boolean }>`
    select ${staffId}::uuid in (select who_follows_alarms()) as may`.execute(trx);
  if (!rows[0]?.may) throw new ProblemError(409, 'transition_refused', 'This person may not follow alarms');
  const { rows: ids } = await sql<{ id: string }>`select coalesce(${shift}::uuid, uuidv7()) as id`.execute(
    trx,
  );
  const of = { shift: (ids[0] as { id: string }).id, staff_id: staffId };
  const parts =
    to > from
      ? [{ ...of, weekday, first_hour: from, end_hour: to }]
      : [
          { ...of, weekday, first_hour: from, end_hour: 24 },
          { ...of, weekday: (weekday + 1) % 7, first_hour: 0, end_hour: to },
        ];
  await trx.insertInto('duty_hours').values(parts).execute();
}
/** Gone already, when somebody else was quicker. */
async function remove(trx: Trx, shift: string): Promise<string> {
  const [gone] = await trx
    .deleteFrom('duty_hours')
    .where('shift', '=', shift)
    .returning('staff_id')
    .execute();
  if (!gone) throw new ProblemError(404, 'not_found', 'There is no such shift');
  return gone.staff_id;
}

const Shown = () => ApiResponse({ status: 200, description: 'The whole week', standardSchema: DutyWeek });
const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

@Controller('v1/admin/duty')
export class DutyController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('followAlarms')
  @ApiOperation({ operationId: 'readDuty' })
  @Shown()
  @Failure()
  read(): Promise<DutyWeek> {
    return dutyWeek(this.#database);
  }

  @Post()
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'addShift' })
  @Shown()
  @Failure()
  add(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewShift }) shift: NewShift,
  ): Promise<DutyWeek> {
    return this.#write(key, person, { add: shift }, async (trx) => {
      await write(trx, null, shift);
      return [shift.staffId, 'added'];
    });
  }

  @Post(':id')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @OneRide()
  @ApiOperation({ operationId: 'changeShift' })
  @Shown()
  @Failure()
  change(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewShift }) shift: NewShift,
  ): Promise<DutyWeek> {
    return this.#write(key, person, { id, shift }, async (trx) => {
      await remove(trx, idIn(id));
      await write(trx, id, shift);
      return [shift.staffId, 'changed'];
    });
  }

  @Post(':id/remove')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @OneRide()
  @ApiOperation({ operationId: 'removeShift' })
  @Shown()
  @Failure()
  remove(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<DutyWeek> {
    return this.#write(key, person, { remove: id }, async (trx) => [await remove(trx, idIn(id)), 'removed']);
  }

  async #write(
    key: string,
    person: Person,
    duty: object,
    work: (trx: Trx) => Promise<[string, 'added' | 'changed' | 'removed']>,
  ): Promise<DutyWeek> {
    await once(this.#database, { key, staffId: person.id, asked: { duty } }, async (trx) => {
      const [subject, what] = await work(trx);
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'duty_changed', subject, new: { what }, ...by });
      return {};
    });
    return dutyWeek(this.#database);
  }
}

/** Until when each person who is on duty now stays there, over midnight and from one shift into the next. */
export function hoursLeft({ now, shifts }: Pick<DutyWeek, 'now' | 'shifts'>, staffId: string): number {
  const mine = new Set<number>();
  for (const shift of shifts.filter((one) => one.staffId === staffId)) {
    const length = shift.to > shift.from ? shift.to - shift.from : 24 - shift.from + shift.to;
    for (let hour = 0; hour < length; hour += 1) {
      mine.add((shift.weekday * 24 + shift.from + hour) % HOURS_OF_THE_WEEK);
    }
  }
  let left = 0;
  const from = now.weekday * 24 + now.hour;
  while (left < HOURS_OF_THE_WEEK && mine.has((from + left) % HOURS_OF_THE_WEEK)) left += 1;
  return left;
}
