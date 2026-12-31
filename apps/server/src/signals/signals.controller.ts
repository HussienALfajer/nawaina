// «الإشارات» in the panel (F081): what the server noticed, its evidence, and what a person makes of it (CAP-22).
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { onceForOffice } from '../captains/office.ts';
import { fullName } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { idIn, OneRide } from '../rides/customer.controller.ts';
import { Paragraph } from '../rides/shapes.ts';
import { writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import { decideSignal } from './deciding.ts';

const Moment = z.iso.datetime();
const Side = z.enum(['customer', 'captain']);
const Pattern = z.enum(['drives', 'pair', 'phone', 'place', 'cancels', 'average']);
const State = z.enum(['new', 'asked', 'warned', 'suspended', 'nothing']);
/** Besides everything that is open. */
const DECIDED = 50;

const SignalRow = z
  .object({
    id: z.uuid(),
    number: z.string().describe('«G-12».'),
    pattern: Pattern,
    state: State,
    foundAt: Moment,
    person: z.object({ id: z.uuid(), side: Side, name: z.string() }).meta({ id: 'SignalPerson' }),
  })
  .meta({ id: 'SignalRow' });
const Signals = z
  .object({
    now: Moment,
    fresh: z.int().describe('Those that nobody has looked into yet.'),
    signals: z.array(SignalRow).describe('Open ones first, then the last ones that were decided.'),
  })
  .meta({ id: 'Signals' });
type Signals = z.infer<typeof Signals>;

const Evidence = z
  .object({
    at: Moment.nullable(),
    ride: z.string().nullable().describe('«N-1041».'),
    rideId: z.uuid().nullable(),
    metres: z.int().nullable().describe('`drives`: driven towards the destination after the cancellation.'),
    kmh: z.int().nullable().describe('`place`: how fast that would have been.'),
    isFaked: z.boolean().describe('`place`: the system of the phone said so itself.'),
    why: z.string().nullable().describe('`cancels`: the reason that a captain gave.'),
    other: z.string().nullable().describe('`pair`: with whom.'),
    average: z.number().nullable(),
    counted: z.int().nullable().describe('`average`: from so many ratings.'),
  })
  .meta({ id: 'SignalEvidence' });
const SignalPage = SignalRow.extend({
  now: Moment,
  evidence: z.array(Evidence).describe('The oldest first.'),
  accounts: z
    .array(
      z
        .object({ id: z.uuid(), side: Side, name: z.string(), at: Moment, isSuspended: z.boolean() })
        .extend({ isGone: z.boolean() })
        .meta({ id: 'SignalAccount' }),
    )
    .describe('`phone`: everybody who came in on it, whoever was first on top.'),
  isSuspended: z.boolean().describe('The person of this signal, now.'),
  isGone: z
    .boolean()
    .describe('The person of this signal has deleted the account. Nobody can be asked any more.'),
  conversationId: z.uuid().nullable().describe('With the team, when there is one.'),
  askedBy: z.string().nullable(),
  reason: z.string().nullable().describe('What was written with the decision.'),
  by: z.string().nullable(),
  decidedAt: Moment.nullable(),
}).meta({ id: 'SignalPage' });
type SignalPage = z.infer<typeof SignalPage>;

const Closing = z.object({ reason: Paragraph(300) }).meta({ id: 'ClosingSignal' });
type Closing = z.infer<typeof Closing>;
const Warning = z
  .object({ words: Paragraph(500).describe('The captain reads them as they are.') })
  .meta({ id: 'SignalWarning' });
type Warning = z.infer<typeof Warning>;
const OneQuery = z.object({ byItself: ByItself });

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const Shown = () =>
  ApiResponse({ status: 200, description: 'The signal as it is now', standardSchema: SignalPage });
const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;

const rowsOf = (db: Kysely<DB>) =>
  db
    .selectFrom('signals as g')
    .leftJoin('customers as u', 'u.id', 'g.customer_id')
    .leftJoin('captains as k', 'k.id', 'g.captain_id')
    .select(['g.id', 'g.short_number', 'g.pattern', 'g.state', 'g.found_at', 'g.customer_id', 'g.person_id'])
    .select([
      sql<string>`coalesce(u.first_name, k.first_name)`.as('first_name'),
      sql<string>`coalesce(u.last_name, k.last_name)`.as('last_name'),
      sql<Date>`clock_timestamp()`.as('now'),
    ]);
type Row = Awaited<ReturnType<ReturnType<typeof rowsOf>['executeTakeFirstOrThrow']>>;
const shown = (row: Row): z.infer<typeof SignalRow> => ({
  ...{ id: row.id, number: `G-${row.short_number}`, pattern: row.pattern as 'pair' },
  ...{ state: row.state as 'new', foundAt: row.found_at.toISOString() },
  person: {
    id: row.person_id as string,
    side: row.customer_id ? 'customer' : 'captain',
    name: fullName(row.first_name, row.last_name),
  },
});

@Controller('v1/admin/signals')
export class SignalController {
  readonly #database: Database;
  readonly #secrets: Secrets;

  constructor(@Inject(Database) database: Database, @Inject(Secrets) secrets: Secrets) {
    this.#secrets = secrets;
    this.#database = database;
  }

  @Get()
  @StaffOnly('readSignals')
  @ApiOperation({ operationId: 'readSignals' })
  @ApiResponse({ status: 200, description: 'The page «الإشارات»', standardSchema: Signals })
  @Failure()
  async list(@Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>): Promise<Signals> {
    const OPEN = ['new', 'asked'];
    const [open, decided] = await Promise.all([
      rowsOf(this.#database)
        .where('g.state', 'in', OPEN)
        .orderBy(sql`g.state = 'asked'`)
        .orderBy('g.found_at', 'desc')
        .limit(500)
        .execute(),
      rowsOf(this.#database)
        .where('g.state', 'not in', OPEN)
        .orderBy('g.decided_at', 'desc')
        .limit(DECIDED)
        .execute(),
    ]);
    // One may have been decided between the two questions.
    const all = [...open, ...decided.filter(({ id }) => !open.some((row) => row.id === id))];
    return {
      now: (all[0]?.now ?? new Date()).toISOString(),
      fresh: open.filter(({ state }) => state === 'new').length,
      signals: all.map(shown),
    };
  }

  @Get(':id')
  @StaffOnly('readSignals')
  @OneRide()
  @ApiOperation({ operationId: 'readSignal' })
  @Shown()
  @Failure()
  one(
    @Param('id') id: string,
    @Query({ schema: OneQuery }) _query: z.infer<typeof OneQuery>,
  ): Promise<SignalPage> {
    return signalPage(this.#database, idIn(id));
  }

  /** The conversation is opened, and nothing is written in it: the words are the team's. */
  @Post(':id/ask')
  @HttpCode(200)
  @StaffOnly('answerPeople')
  @OneRide()
  @ApiOperation({ operationId: 'askAboutSignal', description: 'Colleagues see that somebody asks.' })
  @Shown()
  @Failure()
  ask(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<SignalPage> {
    return this.#once(key, person, id, { ask: true }, async (trx) => {
      const signal = await trx
        .selectFrom('signals')
        .select(['state', 'customer_id', 'captain_id', 'person_id'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!signal) throw new ProblemError(404, 'not_found', 'There is no such signal');
      const { customer_id, captain_id } = signal;
      const { rows } = await sql<{
        is_gone: boolean;
      }>`select is_gone(${signal.person_id}) as is_gone`.execute(trx);
      if (rows[0]?.is_gone) {
        throw new ProblemError(409, 'transition_refused', 'This person has deleted the account');
      }
      await trx
        .insertInto('conversations')
        .values(customer_id ? { customer_id } : { captain_id })
        .onConflict((on) => on.doNothing())
        .execute();
      // Two who press at once ask together.
      if (signal.state === 'asked') return;
      if (signal.state !== 'new') throw new ProblemError(409, 'signal_closed', 'This signal was decided');
      await trx
        .updateTable('signals')
        .set({ state: 'asked', asked_by: person.id })
        .where('id', '=', id)
        .execute();
      const subject = signal.person_id as string;
      await writeLog(trx, { action: 'signal_asked', subject, new: { signal: id }, ...by(person) });
    });
  }

  @Post(':id/warning')
  @HttpCode(200)
  @StaffOnly('readSignals')
  @OneRide()
  @ApiOperation({
    operationId: 'warnFromSignal',
    description: 'Only captains read warnings. It stops nothing.',
  })
  @Shown()
  @Failure()
  warn(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Warning }) { words }: Warning,
  ): Promise<SignalPage> {
    return this.#once(key, person, id, { warn: words }, async (trx) => {
      // The database takes the captain from the signal, and refuses one that is about a customer.
      const captain_id = sql<string>`(select captain_id from signals where id = ${id})`;
      await trx
        .insertInto('warnings')
        .values({ signal_id: id, captain_id, words, sent_by: person.id })
        .execute();
      const { person: subject } = await decideSignal(trx, id, 'warned', words, person);
      await writeLog(trx, { action: 'captain_warned', subject, new: { signal: id }, ...by(person) });
    });
  }

  @Post(':id/close')
  @HttpCode(200)
  @StaffOnly('readSignals')
  @OneRide()
  @ApiOperation({ operationId: 'closeSignal', description: '«لا شيء فيها». The person never hears of it.' })
  @Shown()
  @Failure()
  close(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Closing }) { reason }: Closing,
  ): Promise<SignalPage> {
    return this.#once(key, person, id, { close: reason }, async (trx) => {
      const { person: subject } = await decideSignal(trx, id, 'nothing', reason, person);
      await writeLog(trx, { action: 'signal_closed', subject, new: { signal: id, reason }, ...by(person) });
    });
  }

  async #once(
    key: string,
    person: Person,
    id: string,
    asked: object,
    work: (trx: Transaction<DB>) => Promise<void>,
  ): Promise<SignalPage> {
    const whole = { signal: idIn(id), ...asked };
    await onceForOffice(this.#database, this.#secrets, { key, person }, whole, work);
    return signalPage(this.#database, id);
  }
}

type Line = {
  at: string | null;
  rideId?: string;
  otherId?: string;
  personId?: string;
  side?: string;
} & Partial<Pick<z.infer<typeof Evidence>, 'metres' | 'kmh' | 'isFaked' | 'why' | 'average' | 'counted'>>;
const isoOf = (at: string | null) => (at ? new Date(at).toISOString() : null);

async function signalPage(db: Kysely<DB>, id: string): Promise<SignalPage> {
  const row = await rowsOf(db)
    .leftJoin('staff as a', 'a.id', 'g.asked_by')
    .leftJoin('staff as d', 'd.id', 'g.decided_by')
    .select(['g.evidence', 'g.reason', 'g.decided_at', 'g.captain_id', 'a.name as asked_by', 'd.name as by'])
    .where('g.id', '=', id)
    .executeTakeFirst();
  if (!row) throw new ProblemError(404, 'not_found', 'There is no such signal');
  const lines = row.evidence as unknown as Line[];
  const isPhone = row.pattern === 'phone';
  const people = [
    row.person_id as string,
    ...lines.flatMap(({ otherId, personId }) => otherId ?? personId ?? []),
  ];
  const rides = lines.flatMap(({ rideId }) => rideId ?? []);
  // The evidence holds only IDs, so whoever left has no name here either.
  const [named, numbered, conversation] = await Promise.all([
    sql<{ id: string; first_name: string; last_name: string; is_suspended: boolean; is_gone: boolean }>`
      select id, first_name, last_name, is_customer_suspended(id) as is_suspended, gone_at is not null as is_gone
        from customers where id = any (${people}::uuid[])
      union all select id, first_name, last_name,
          exists (select from suspensions s where s.captain_id = captains.id and s.ended_at is null), gone_at is not null
        from captains where id = any (${people}::uuid[])`.execute(db),
    rides.length ? db.selectFrom('rides').select(['id', 'number']).where('id', 'in', rides).execute() : [],
    db
      .selectFrom('conversations')
      .select('id')
      .where('ride_id', 'is', null)
      .where(row.customer_id ? 'customer_id' : 'captain_id', '=', row.person_id)
      .executeTakeFirst(),
  ]);
  const personOf = (whom: string | undefined) => named.rows.find((one) => one.id === whom);
  const nameOf = (whom: string | undefined) => {
    const person = personOf(whom);
    return person ? fullName(person.first_name, person.last_name) : null;
  };
  const numberOf = (ride: string | undefined) => {
    const found = numbered.find((one) => one.id === ride);
    return found ? `N-${found.number}` : null;
  };
  return {
    ...{ ...shown(row), now: row.now.toISOString() },
    evidence: isPhone
      ? []
      : lines.map((line) => ({
          ...{ at: isoOf(line.at), rideId: line.rideId ?? null, ride: numberOf(line.rideId) },
          ...{ metres: line.metres ?? null, kmh: line.kmh ?? null, isFaked: line.isFaked ?? false },
          ...{ why: line.why ?? null, other: nameOf(line.otherId) },
          ...{ average: line.average ?? null, counted: line.counted ?? null },
        })),
    accounts: isPhone
      ? lines.map((line) => ({
          ...{ id: line.personId ?? '', side: line.side as 'customer', name: nameOf(line.personId) ?? '' },
          ...{ at: isoOf(line.at) ?? '', isSuspended: personOf(line.personId)?.is_suspended ?? false },
          isGone: personOf(line.personId)?.is_gone ?? true,
        }))
      : [],
    isSuspended: personOf(row.person_id as string)?.is_suspended ?? false,
    isGone: personOf(row.person_id as string)?.is_gone ?? true,
    ...{ conversationId: conversation?.id ?? null, askedBy: row.asked_by, reason: row.reason, by: row.by },
    decidedAt: row.decided_at?.toISOString() ?? null,
  };
}
