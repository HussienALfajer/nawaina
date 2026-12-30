import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql, type Transaction } from 'kysely';
import { z } from 'zod';
import { idIn } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { cleanNumber } from '../phone/number.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { Words } from '../rides/shapes.ts';
import { changeSetting, lockSetting, RANGES, settingAt } from '../settings/settings.ts';
import { type AgentPart, writeLog } from '../staff/audit-log.ts';
import { ByItself, Staff, StaffOnly } from '../staff/gate.ts';
import { may } from '../staff/roles.ts';
import type { Person } from '../staff/sessions.ts';
import { Cash, Page } from './agent.controller.ts';
import { hasBegun } from './captain-money.ts';
import { Alone, aloneOn } from './corrections.controller.ts';
import { cancel, cancelWaitingSettlement, cancelWaitingTopUps, writeSettlement } from './handovers.ts';
import {
  MoneyPage,
  MoneyQuery,
  moneyPage,
  OfficeCash,
  officeCash,
  panelAgent,
  panelAgents,
} from './office.ts';
import { AgentStatement, Balance, PanelAgent } from './shapes.ts';
import { agentStatement, balanceStatement } from './statement.ts';
import {
  changeTerms,
  endTheFreePeriod,
  FreeUntil,
  NewTerms,
  SeenTerms,
  TermsPage,
  takeTermsBack,
  termsPage,
} from './terms.ts';

const Shop = z
  .strictObject({
    shop: Words(40),
    phone: z.string().max(40).describe('With it the agent signs in, and captains call it.'),
    address: Words(80),
    opensAt: z.int().min(0).max(23),
    closesAt: z.int().min(1).max(24),
    closedDay: z.int().min(0).max(6).nullable(),
    ownShare: z.int().min(RANGES.agentShare[0]).max(RANGES.agentShare[1]).nullable(),
    staffId: z.uuid().nullable().describe('Whoever takes the cash there, when it is an office of ours.'),
  })
  .refine(({ opensAt, closesAt }) => opensAt < closesAt, 'It closes after it opens')
  .meta({ id: 'NewAgent' });
type Shop = z.infer<typeof Shop>;
const Version = { version: z.int().describe('The one that was on the page.') };
const ChangedShop = z
  .strictObject({ ...Shop.shape, ...Version })
  .refine(({ opensAt, closesAt }) => opensAt < closesAt, 'It closes after it opens')
  .meta({ id: 'ChangedAgent' });
type ChangedShop = z.infer<typeof ChangedShop>;
const Seen = z.strictObject(Version).meta({ id: 'SeenAgent' });
type Seen = z.infer<typeof Seen>;
const Received = z.strictObject({ amount: Cash }).meta({ id: 'NewSettlement' });
type Received = z.infer<typeof Received>;

const OneAgent = z.object({ agent: PanelAgent }).meta({ id: 'OneAgent' });
type OneAgent = z.infer<typeof OneAgent>;
const Agents = z
  .object({
    agents: z.array(PanelAgent).describe('Whoever is late stands first.'),
    staff: z
      .array(z.object({ id: z.uuid(), name: z.string() }).meta({ id: 'OfficeMember' }))
      .describe('Who may take cash in an office of ours.'),
    share: z.int().describe('What everybody without a share of their own gets.'),
    shareMost: z.int().describe('No own share may be higher.'),
  })
  .meta({ id: 'Agents' });
type Agents = z.infer<typeof Agents>;
const AgentFile = z
  .object({ agent: PanelAgent, ...AgentStatement.shape, ...Alone })
  .meta({ id: 'AgentFile' });
type AgentFile = z.infer<typeof AgentFile>;

const Limited = z.object({ value: z.int(), least: z.int(), most: z.int() }).meta({ id: 'SettingValue' });
const AgentSettings = z
  .object({ share: Limited, topUpMax: Limited, topUpsOpen: z.boolean(), hasBegun: z.boolean() })
  .meta({ id: 'AgentSettings' });
type AgentSettings = z.infer<typeof AgentSettings>;
const AgentSettingsChange = z
  .strictObject({
    share: z.int().min(RANGES.agentShare[0]).max(RANGES.agentShare[1]),
    topUpMax: z.int().min(RANGES.topUpMax[0]).max(RANGES.topUpMax[1]).multipleOf(10_00),
    topUpsOpen: z.boolean(),
  })
  .partial()
  .meta({ id: 'AgentSettingsChange', description: 'Only what changes. It counts from the next top-up on.' });
type AgentSettingsChange = z.infer<typeof AgentSettingsChange>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const PolledPage = Page.extend({ byItself: ByItself });
type PolledPage = z.infer<typeof PolledPage>;
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
const Before = () =>
  ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' });

@Controller('v1/admin')
export class MoneyController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;

  constructor(@Inject(Database) database: Database, @Inject(PhoneSessions) sessions: PhoneSessions) {
    this.#database = database;
    this.#sessions = sessions;
  }

  @Get('money')
  @StaffOnly('readMoney')
  @ApiOperation({ operationId: 'readMoney' })
  @ApiQuery({ name: 'find', required: false, type: String })
  @ApiQuery({ name: 'show', required: false, enum: ['paused', 'belowZero', 'low'] })
  @Before()
  @ApiResponse({
    status: 200,
    description: 'What captains and agents have of ours',
    standardSchema: MoneyPage,
  })
  @Failure()
  money(@Query({ schema: MoneyQuery }) query: MoneyQuery): Promise<MoneyPage> {
    return moneyPage(this.#database, query);
  }

  @Get('captains/:id/balance')
  @StaffOnly('readMoney')
  @OneId()
  @ApiOperation({ operationId: 'readCaptainBalance' })
  @Before()
  @ApiResponse({ status: 200, description: 'What the captain reads too', standardSchema: Balance })
  @Failure()
  async balance(@Param('id') id: string, @Query({ schema: Page }) { before }: Page): Promise<Balance> {
    const captain = await this.#database
      .selectFrom('captains')
      .select('id')
      .where('id', '=', idIn(id))
      .executeTakeFirst();
    if (!captain) throw new ProblemError(404, 'not_found', 'No captain has this ID');
    return balanceStatement(this.#database, id, before);
  }

  @Get('agents')
  @StaffOnly('readMoney')
  @ApiOperation({ operationId: 'readAgents' })
  @ApiResponse({ status: 200, description: 'Who tops captains up', standardSchema: Agents })
  @Failure()
  async agents(): Promise<Agents> {
    const [agents, staff, share] = await Promise.all([
      panelAgents(this.#database),
      this.#database
        .selectFrom('staff')
        .select(['id', 'name'])
        .where('stopped_at', 'is', null)
        .orderBy('name')
        .orderBy('id')
        .execute(),
      settingAt(this.#database, 'agentShare'),
    ]);
    return { agents, staff, share, shareMost: RANGES.agentShare[1] };
  }

  @Get('agents/:id')
  @StaffOnly('readMoney')
  @OneId()
  @ApiOperation({ operationId: 'readAgent' })
  @Before()
  @ApiQuery({ name: 'byItself', required: false, enum: ['true'], description: ByItself.description ?? '' })
  @ApiResponse({
    status: 200,
    description: 'With what the agent took and brought',
    standardSchema: AgentFile,
  })
  @Failure()
  async agent(
    @Staff() person: Person,
    @Param('id') id: string,
    @Query({ schema: PolledPage }) { before }: PolledPage,
  ): Promise<AgentFile> {
    const agent = await panelAgent(this.#database, idIn(id));
    const [statement, alone] = await Promise.all([
      agentStatement(this.#database, id, before),
      aloneOn(this.#database, person, { agentId: id }),
    ]);
    return { agent, ...statement, ...alone };
  }

  @Get('office-cash')
  @StaffOnly('readMoney')
  @ApiOperation({ operationId: 'readOfficeCash' })
  @ApiResponse({ status: 200, description: 'What came in and went out today', standardSchema: OfficeCash })
  @Failure()
  cash(): Promise<OfficeCash> {
    return officeCash(this.#database);
  }

  /** The owner's: whoever could invent a shop could also confirm for it. */
  @Post('agents')
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'addAgent' })
  @ApiResponse({ status: 201, description: 'The number can sign in now', standardSchema: OneAgent })
  @Failure()
  add(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: Shop }) asked: Shop,
  ): Promise<OneAgent> {
    return this.#once(key, person, { addAgent: asked }, async (trx) => {
      const { id } = await trx
        .insertInto('agents')
        .values(columnsOf(asked))
        .returning('id')
        .executeTakeFirstOrThrow();
      const { ownShare, staffId } = asked;
      await writeLog(trx, { action: 'agent_added', subject: id, new: { ownShare, staffId }, ...by(person) });
      return id;
    });
  }

  @Post('agents/:id')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'changeAgent' })
  @ApiResponse({ status: 200, description: 'A new number signs the old phone out', standardSchema: OneAgent })
  @Failure()
  async change(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: ChangedShop }) { version, ...asked }: ChangedShop,
  ): Promise<OneAgent> {
    const work = async (trx: Kysely<DB>) => {
      const old = await this.#held(trx, id, version);
      const now = columnsOf(asked);
      const columns = (Object.keys(now) as (keyof typeof now)[]).filter((name) => old[name] !== now[name]);
      const changed = [...new Set(columns.map((name) => PARTS[name]))];
      if (!changed.length) return id;
      // Cash needs two people (MON-18). Whoever writes settlements chooses neither whose phone confirms them, nor
      // who may not write them, nor how much of the cash stays there.
      if (OWNERS_PARTS.some((part) => changed.includes(part)) && !(await may(trx, person.role, OWNERS))) {
        throw new OwnersAlone();
      }
      await trx
        .updateTable('agents')
        .set({ ...now, version: version + 1 })
        .where('id', '=', id)
        .execute();
      if (changed.includes('phone')) await this.#sessions.end(trx, { id, app: 'agent' });
      if (changed.includes('phone') || changed.includes('office')) {
        await cancelWaitingSettlement(trx, person.id, id);
      }
      const before = {
        ...(changed.includes('share') && { ownShare: old.own_share }),
        ...(changed.includes('office') && { staffId: old.staff_id }),
      };
      const after = {
        ...(changed.includes('share') && { ownShare: asked.ownShare }),
        ...(changed.includes('office') && { staffId: asked.staffId }),
      };
      const written = { old: before, new: { changed, ...after }, ...by(person) };
      await writeLog(trx, { action: 'agent_changed', subject: id, ...written });
      return id;
    };
    try {
      return await this.#once(key, person, { changeAgent: id, version, ...asked }, work);
    } catch (error) {
      // Behind the transaction, which takes back all that it wrote.
      if (error instanceof OwnersAlone) {
        await writeLog(this.#database, { action: 'refused', permission: OWNERS, ...by(person) });
      }
      throw error;
    }
  }

  @Post('agents/:id/stop')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'stopAgent' })
  @ApiResponse({
    status: 200,
    description: 'What waited for captains is cancelled',
    standardSchema: OneAgent,
  })
  @Failure()
  stop(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<OneAgent> {
    return this.#once(key, person, { stopAgent: id, version }, async (trx) => {
      await this.#turn(trx, { id, version }, false, person);
      await cancelWaitingTopUps(trx, person.id, id);
      return id;
    });
  }

  @Post('agents/:id/return')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'returnAgent' })
  @ApiResponse({ status: 200, description: 'Tops up again', standardSchema: OneAgent })
  @Failure()
  return(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<OneAgent> {
    return this.#once(key, person, { returnAgent: id, version }, async (trx) => {
      await this.#turn(trx, { id, version }, true, person);
      return id;
    });
  }

  @Post('agents/:id/settlements')
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'writeSettlement' })
  @ApiResponse({ status: 201, description: 'It waits for the agent', standardSchema: OneAgent })
  @Failure()
  settle(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Received }) { amount }: Received,
  ): Promise<OneAgent> {
    return this.#once(key, person, { settle: id, amount }, async (trx) => {
      const handover = await writeSettlement(trx, { agentId: idIn(id), amount, staffId: person.id });
      const written = { action: 'settlement_written', subject: id, new: { handover, amount } } as const;
      await writeLog(trx, { ...written, ...by(person) });
      return id;
    });
  }

  @Post('settlements/:id/cancel')
  @HttpCode(200)
  @StaffOnly('changeMoney')
  @OneId()
  @ApiOperation({ operationId: 'cancelSettlement' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: OneAgent })
  @Failure()
  cancel(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<OneAgent> {
    return this.#once(key, person, { cancelSettlement: id }, async (trx) => {
      const row = await cancel(trx, idIn(id), { staffId: person.id, kind: 'settlement' });
      const [subject, amount] = [row.agent_id as string, row.amount];
      const written = { action: 'settlement_cancelled', subject, new: { handover: id, amount } } as const;
      await writeLog(trx, { ...written, ...by(person) });
      return subject;
    });
  }

  @Get('agent-settings')
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'readAgentSettings' })
  @ApiResponse({ status: 200, description: 'The values of now', standardSchema: AgentSettings })
  @Failure()
  settings(): Promise<AgentSettings> {
    return agentSettings(this.#database);
  }

  @Post('agent-settings')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'changeAgentSettings' })
  @ApiResponse({ status: 200, description: 'Closing cancels what waits', standardSchema: AgentSettings })
  @Failure()
  changeSettings(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: AgentSettingsChange }) { share, topUpMax, topUpsOpen }: AgentSettingsChange,
  ): Promise<AgentSettings> {
    const asked = { agentSettings: { share, topUpMax, topUpsOpen } };
    return once(this.#database, { key, staffId: person.id, asked }, async (trx) => {
      const by_ = by(person);
      const change = { madeBy: person.id, reason: 'On the page «المال»' };
      const numbers = { agentShare: share, topUpMax };
      for (const name of ['agentShare', 'topUpMax'] as const) {
        const value = numbers[name];
        if (value === undefined) continue;
        await lockSetting(trx, name);
        const old = await settingAt(trx, name);
        if (old === value) continue;
        await changeSetting(trx, { name, value, ...change });
        await writeLog(trx, { action: 'setting_changed', setting: name, old, new: value, ...by_ });
      }
      if (topUpsOpen === undefined) return agentSettings(trx);
      // Whoever writes a top-up holds this lock too, so none slips in behind the closing.
      await lockSetting(trx, 'topUpsOpen');
      if ((await settingAt(trx, 'topUpsOpen')) !== topUpsOpen) {
        await changeSetting(trx, { name: 'topUpsOpen', value: topUpsOpen, ...change });
        if (!topUpsOpen) await cancelWaitingTopUps(trx, person.id);
        const action = topUpsOpen ? 'top_ups_opened' : 'top_ups_closed';
        await writeLog(trx, { action, subject: 'topUpsOpen', ...by_ });
      }
      return agentSettings(trx);
    });
  }

  @Get('commission-terms')
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'readCommissionTerms' })
  @ApiResponse({ status: 200, description: 'What we take, now and next', standardSchema: TermsPage })
  @Failure()
  terms(): Promise<TermsPage> {
    return termsPage(this.#database);
  }

  @Post('commission-terms')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'changeCommissionTerms' })
  @ApiResponse({ status: 200, description: 'At once, or after seven days', standardSchema: TermsPage })
  @Failure()
  changeTerms(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewTerms }) asked: NewTerms,
  ): Promise<TermsPage> {
    return this.#terms(key, person, { commissionTerms: asked }, 'terms_announced', (trx) =>
      changeTerms(trx, person.id, asked),
    );
  }

  @Post('commission-terms/free-until')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'endFreePeriod' })
  @ApiResponse({ status: 200, description: 'Every captain reads it', standardSchema: TermsPage })
  @Failure()
  freeUntil(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: FreeUntil }) asked: FreeUntil,
  ): Promise<TermsPage> {
    return this.#terms(key, person, { freeUntil: asked }, 'terms_free_until', (trx) =>
      endTheFreePeriod(trx, person.id, asked),
    );
  }

  @Post('commission-terms/take-back')
  @HttpCode(200)
  @StaffOnly('changeSettings')
  @ApiOperation({ operationId: 'takeTermsBack' })
  @ApiResponse({ status: 200, description: 'Everything stays as it is', standardSchema: TermsPage })
  @Failure()
  takeTermsBack(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: SeenTerms }) asked: SeenTerms,
  ): Promise<TermsPage> {
    return this.#terms(key, person, { takeTermsBack: asked }, 'terms_taken_back', (trx) =>
      takeTermsBack(trx, person.id, asked),
    );
  }

  #terms(
    key: string,
    person: Person,
    asked: object,
    action: 'terms_announced' | 'terms_free_until' | 'terms_taken_back',
    work: (trx: Transaction<DB>) => Promise<void>,
  ): Promise<TermsPage> {
    const logged = ({ terms, isFree, freeUntil, announced }: TermsPage) => ({
      ...{ terms, isFree, freeUntil, announced },
    });
    return once(this.#database, { key, staffId: person.id, asked }, async (trx) => {
      const before = await termsPage(trx);
      await work(trx);
      const after = await termsPage(trx);
      if (after.seen !== before.seen) {
        const written = {
          action,
          subject: 'commissionTerms',
          old: logged(before),
          new: logged(after),
        } as const;
        await writeLog(trx, { ...written, ...by(person) });
      }
      return after;
    });
  }

  #once(
    key: string,
    person: Person,
    asked: object,
    work: (trx: Kysely<DB>) => Promise<string>,
  ): Promise<OneAgent> {
    return once(this.#database, { key, staffId: person.id, asked }, async (trx) => ({
      agent: await panelAgent(trx, await work(trx)),
    }));
  }

  /** Locked, and still as somebody saw it on the page. */
  async #held(trx: Kysely<DB>, id: string, version: number) {
    const agent = await trx
      .selectFrom('agents')
      .selectAll()
      .where('id', '=', idIn(id))
      .forUpdate()
      .executeTakeFirst();
    if (!agent) throw new ProblemError(404, 'not_found', 'No agent has this ID');
    if (agent.version !== version) {
      throw new ProblemError(409, 'transition_refused', 'Somebody else has changed this agent');
    }
    return agent;
  }

  async #turn(
    trx: Kysely<DB>,
    { id, version }: { id: string; version: number },
    isOn: boolean,
    person: Person,
  ) {
    const agent = await this.#held(trx, id, version);
    if (agent.is_active === isOn) throw new ProblemError(409, 'transition_refused', 'It is so already');
    await trx
      .updateTable('agents')
      .set({ is_active: isOn, version: version + 1 })
      .where('id', '=', id)
      .execute();
    await writeLog(trx, { action: isOn ? 'agent_returned' : 'agent_stopped', subject: id, ...by(person) });
  }
}

const by = ({ id }: Person) => ({ staffId: id, channel: 'panel' }) as const;

/** What the owner alone changes on an agent (D-074). */
const OWNERS = 'changeSettings';
const OWNERS_PARTS: AgentPart[] = ['phone', 'share', 'office'];
class OwnersAlone extends ProblemError {
  constructor() {
    super(403, 'not_allowed', 'Only the owner changes the number, the share and the office of an agent');
  }
}
const PARTS = {
  ...{ number: 'phone', shop: 'shop', address: 'address', own_share: 'share', staff_id: 'office' },
  ...{ opens_at: 'hours', closes_at: 'hours', closed_day: 'hours' },
} as const satisfies Record<keyof ReturnType<typeof columnsOf>, AgentPart>;
function columnsOf(asked: Shop) {
  const { is, number } = cleanNumber(asked.phone, 'SY');
  // A landline may be what captains call, but no code reaches it, and with the number the agent signs in.
  if (is !== 'good' || !number) {
    throw new ProblemError(400, 'validation_failed', 'This is not a clean mobile number');
  }
  return {
    ...{
      number,
      shop: asked.shop,
      address: asked.address,
      opens_at: asked.opensAt,
      closes_at: asked.closesAt,
    },
    ...{ closed_day: asked.closedDay, own_share: asked.ownShare, staff_id: asked.staffId },
  };
}
async function agentSettings(db: Kysely<DB>): Promise<AgentSettings> {
  const limited = async (name: 'agentShare' | 'topUpMax') => ({
    value: await settingAt(db, name),
    least: RANGES[name][0],
    most: RANGES[name][1],
  });
  const { rows } = await sql<{ has_begun: boolean }>`select ${hasBegun} as has_begun`.execute(db);
  return {
    share: await limited('agentShare'),
    topUpMax: await limited('topUpMax'),
    topUpsOpen: await settingAt(db, 'topUpsOpen'),
    hasBegun: rows[0]?.has_begun ?? false,
  };
}
