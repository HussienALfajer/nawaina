import { Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem } from '../http/problem.ts';
import { daysLeft } from '../rides/account.ts';
import { ShownNumber } from '../rides/admin.ts';
import { VehicleType } from '../rides/shapes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { DocumentKind, dayOn } from './papers.ts';
import { captainNumber, fullName, hidden, idIn, Moment, notFound, sameCar } from './shapes.ts';
import { NewerInOffice, Suspension, suspensionsNow } from './watching.ts';

const State = z
  .enum(['free', 'ride', 'off', 'stopped'])
  .describe('free: at work and without a ride. stopped: suspended, also while a ride still runs.');
const Row = {
  id: z.uuid(),
  number: z.string(),
  name: z.string(),
  model: z.string(),
  plate: z.string(),
  vehicleType: VehicleType,
  state: State,
  rides: z.int().describe('Completed ones.'),
  since: Moment,
};
const CaptainsQuery = z.object({
  search: z.string().max(80).default(''),
  before: z
    .string()
    .regex(/^\d{1,15}$/)
    .optional(),
});
type CaptainsQuery = z.infer<typeof CaptainsQuery>;
const CaptainList = z
  .object({
    captains: z.array(z.object(Row).meta({ id: 'CaptainRow' })),
    next: z.string().nullable().describe('For `before`, to read on. Null at the end.'),
    total: z.int().describe('All captains, whatever is searched for.'),
  })
  .meta({ id: 'CaptainList' });
type CaptainList = z.infer<typeof CaptainList>;
const CaptainFile = z
  .object({
    ...Row,
    colour: z.string(),
    isGone: z.boolean().describe('The account was deleted. Rides and money are left, without a name.'),
    hiddenNumber: z.string(),
    activatedBy: z.string().nullable().describe('Null for the invented ones of development.'),
    sameCar: z.array(
      z.object({ id: z.uuid(), name: z.string(), since: Moment }).meta({ id: 'OtherCaptain' }),
    ),
  })
  .meta({ id: 'CaptainFile' });
type CaptainFile = z.infer<typeof CaptainFile>;
const CaptainHistory = z
  .object({
    today: z.iso.date().describe('In Syria.'),
    suspension: Suspension.nullable().describe('The open one.'),
    papers: z.array(
      z
        .object({
          id: z.uuid(),
          kind: DocumentKind,
          date: z.iso.date().nullable(),
          isValid: z.boolean(),
          hasPicture: z.boolean(),
          acceptedBy: z.string(),
          acceptedAt: Moment,
          daysLeft: z.int().nullable().describe('In Syrian days, for one that ends.'),
          endsSoon: z.boolean().describe('The app warns of it, or it has ended.'),
          newer: NewerInOffice.nullable(),
        })
        .meta({ id: 'CaptainPaper' }),
    ),
    events: z
      .array(
        z
          .object({
            id: z.string(),
            at: Moment,
            who: z.string(),
            action: z.string().describe('As in the log. Show an unknown one as it is.'),
            document: z.string().nullable().describe('Which paper, with those about one.'),
            words: z.string().nullable().describe('Why, or what the captain or somebody of us wrote.'),
          })
          .meta({ id: 'CaptainEvent' }),
      )
      .describe('Newest first, the application included.'),
  })
  .meta({ id: 'CaptainHistory' });
type CaptainHistory = z.infer<typeof CaptainHistory>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });

const PAGE = 100;
const EVENTS = 200;
type Event = Omit<CaptainHistory['events'][number], 'at'> & { at: Date };

const rows = (db: Kysely<DB>) =>
  db
    .selectFrom('captains as k')
    .leftJoin('captain_work as w', 'w.captain_id', 'k.id')
    .select(['k.id', 'k.short_number', 'k.first_name', 'k.last_name', 'k.model', 'k.plate', 'k.vehicle_type'])
    .select(['k.created_at', 'k.number', 'k.colour', 'k.gone_at'])
    .select([
      sql<z.infer<typeof State>>`case
        when exists (select from suspensions s where s.captain_id = k.id and s.ended_at is null) then 'stopped'
        when exists (select from rides r where r.captain_id = k.id and r.ended_by is null) then 'ride'
        when w.at_work_since is not null then 'free' else 'off' end`.as('state'),
      sql<number>`(select count(*)::int from rides r where r.captain_id = k.id and r.state = 'completed')`.as(
        'rides',
      ),
    ]);
type Found = Awaited<ReturnType<ReturnType<typeof rows>['execute']>>[number];
const shown = (row: Found) => ({
  ...{ id: row.id, number: captainNumber(row.short_number), name: fullName(row.first_name, row.last_name) },
  ...{ model: row.model, plate: row.plate, vehicleType: row.vehicle_type as 'taxi', state: row.state },
  ...{ rides: row.rides, since: row.created_at.toISOString() },
});

/** By name, plate, or the end of the phone number, in whichever digits it is typed. */
export function matching(words: string) {
  const typed = words.trim();
  const plain = sql`plate_key(${typed})`;
  // Whatever somebody types is looked for as it is, also a percent sign.
  const like = (text: ReturnType<typeof sql>, before = '%', after = '%') =>
    sql`${before}::text || replace(replace(replace(${text}, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || ${after}::text`;
  const digits = sql`regexp_replace(regexp_replace(${plain}, '^(\\+|00)', ''), '^0', '')`;
  return sql<boolean>`(k.first_name || ' ' || k.last_name ilike ${like(sql`${typed}::text`)}
    or plate_key(k.plate) like ${like(plain)}
    or ${digits} ~ '^\\d{3,}$' and k.number like ${like(digits, '%', '')})`;
}

@Controller('v1/admin/captains')
export class CaptainController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('readCaptains')
  @ApiOperation({ operationId: 'readCaptains' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @ApiResponse({ status: 200, description: 'The newest first', standardSchema: CaptainList })
  @Failure()
  async list(@Query({ schema: CaptainsQuery }) { search, before }: CaptainsQuery): Promise<CaptainList> {
    const [found, { total }] = await Promise.all([
      rows(this.#database)
        .where('k.gone_at', 'is', null)
        .$if(search.trim() !== '', (query) => query.where(matching(search)))
        .$if(before !== undefined, (query) => query.where('k.short_number', '<', before as string))
        .orderBy('k.short_number', 'desc')
        .limit(PAGE + 1)
        .execute(),
      this.#database
        .selectFrom('captains')
        .select(sql<number>`count(*)::int`.as('total'))
        .where('gone_at', 'is', null)
        .executeTakeFirstOrThrow(),
    ]);
    const page = found.slice(0, PAGE);
    return {
      captains: page.map(shown),
      next: found.length > PAGE ? (page.at(-1)?.short_number ?? null) : null,
      total,
    };
  }

  @Get(':id')
  @OneId()
  @StaffOnly('readCaptains')
  @ApiOperation({ operationId: 'readCaptain' })
  @ApiResponse({ status: 200, description: 'One captain', standardSchema: CaptainFile })
  @Failure()
  async one(@Param('id') id: string): Promise<CaptainFile> {
    const row = await rows(this.#database).where('k.id', '=', idIn(id)).executeTakeFirst();
    if (!row) throw notFound();
    const activated = await this.#database
      .selectFrom('applications as a')
      .innerJoin('staff as p', 'p.id', 'a.decided_by')
      .select('p.name')
      .where('a.captain_id', '=', id)
      .executeTakeFirst();
    return {
      ...shown(row),
      ...{ colour: row.colour, isGone: row.gone_at !== null },
      hiddenNumber: hidden(row.number ?? ''),
      activatedBy: activated?.name ?? null,
      sameCar: await sameCar(this.#database, { type: row.vehicle_type, plate: row.plate }, id),
    };
  }

  @Post(':id/number')
  @HttpCode(200)
  @OneId()
  @StaffOnly('readCaptains')
  @ApiOperation({ operationId: 'showCaptainNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The whole number', standardSchema: ShownNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<ShownNumber> {
    const captain = await this.#database
      .selectFrom('captains')
      .select('number')
      .where('id', '=', idIn(id))
      .executeTakeFirst();
    if (!captain?.number) throw notFound();
    // The number is not in the saved answer, which would be one more place that holds it.
    await once(this.#database, { key, staffId: person.id, asked: { captainNumber: id } }, async (trx) => {
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'captain_number_shown', subject: id, ...by });
      return {};
    });
    return { number: captain.number };
  }

  @Get(':id/history')
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readCaptainHistory' })
  @ApiResponse({ status: 200, description: 'Papers, and what happened', standardSchema: CaptainHistory })
  @Failure()
  async history(@Param('id') id: string): Promise<CaptainHistory> {
    const there = await this.#database
      .selectFrom('captains')
      .select('id')
      .where('id', '=', idIn(id))
      .executeTakeFirst();
    if (!there) throw notFound();
    const papers = await this.#database
      .selectFrom('documents as d')
      .innerJoin('staff as p', 'p.id', 'd.decided_by')
      .select(['d.id', 'd.kind', 'd.decided_at', 'p.name'])
      .select([
        sql<string | null>`d.printed_date::text`.as('date'),
        // A criminal record is looked at once. Nobody asks later whether it is still new.
        sql<boolean>`d.kind = 'criminalRecord' or is_paper_valid(d.kind, d.printed_date)`.as('is_valid'),
        sql<boolean>`exists (select from document_pictures where document_id = d.id)`.as('has_picture'),
      ])
      .leftJoin('documents as n', (join) =>
        join
          .onRef('n.captain_id', '=', 'd.captain_id')
          .onRef('n.kind', '=', 'd.kind')
          .on('n.state', 'in', ['sent', 'sentBack']),
      )
      .select(['n.id as newer_id', 'n.version as newer_version', 'n.state as newer_state'])
      .select(daysLeft(sql.ref('d.printed_date')).as('days_left'))
      .select(
        sql<boolean>`coalesce(${daysLeft(sql.ref('d.printed_date'))}
          <= (setting_at('documentWarningDays') ->> 0)::integer, false)`.as('ends_soon'),
      )
      .where('d.captain_id', '=', id)
      .where('d.state', '=', 'accepted')
      .execute();
    // What was written about a person stands in its own table and never in the log, which nobody can erase.
    const { rows: events } = await sql<Event>`
      select l.id::text as id, l.happened_at as at, p.name as who, l.action, l.new ->> 'kind' as document,
        coalesce(s.reason, a.answer) as words
      from audit_log l
        join staff p on p.id = l.staff_id
        left join suspensions s on l.action = 'captain_suspended' and s.id::text = l.new ->> 'suspension'
        left join appeals a on l.action = 'appeal_answered' and a.id::text = l.new ->> 'appeal'
      where l.kind = 'people' and (l.subject = ${id}::text
        or l.subject in (select a.id::text from applications a where a.captain_id = ${id}::uuid))
      union all
      select a.id::text, a.created_at, rtrim(k.first_name || ' ' || k.last_name), 'appealed', null, a.words
      from appeals a join suspensions s on s.id = a.suspension_id join captains k on k.id = s.captain_id
      where s.captain_id = ${id}::uuid
      order by at desc limit ${EVENTS}`.execute(this.#database);
    const { rows: days } = await sql<{ today: string }>`
      select (clock_timestamp() at time zone 'Asia/Damascus')::date::text as today`.execute(this.#database);
    const order: string[] = DocumentKind.options;
    return {
      today: days[0]?.today ?? '',
      papers: papers
        .sort((one, other) => order.indexOf(one.kind) - order.indexOf(other.kind))
        .map((row) => ({
          ...{ id: row.id, kind: row.kind as DocumentKind, date: row.date, isValid: row.is_valid },
          ...{ hasPicture: row.has_picture, acceptedBy: row.name },
          acceptedAt: (row.decided_at as Date).toISOString(),
          ...(dayOn(row.kind as DocumentKind) === 'ends'
            ? { daysLeft: row.days_left, endsSoon: row.ends_soon }
            : { daysLeft: null, endsSoon: false }),
          newer: row.newer_id
            ? { id: row.newer_id, version: row.newer_version ?? 0, state: row.newer_state as 'sent' }
            : null,
        })),
      events: events.map((event) => ({ ...event, at: event.at.toISOString() })),
      suspension: (await suspensionsNow(this.#database, id))[0] ?? null,
    };
  }
}
