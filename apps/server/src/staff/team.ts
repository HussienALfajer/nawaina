import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { type Kysely, sql } from 'kysely';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { requiredSetting } from '../environment.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { once } from '../http/once.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { Words } from '../rides/shapes.ts';
import { writeLog } from './audit-log.ts';
import { Staff, StaffOnly } from './gate.ts';
import { People } from './people.ts';
import { GivenRole, Role, Switched } from './roles.ts';
import type { Person } from './sessions.ts';

const TeamMember = z
  .object({
    id: z.uuid(),
    name: z.string(),
    role: Role,
    state: z.enum(['active', 'invited', 'stopped']).describe('invited: has not opened the link yet.'),
    isYou: z.boolean(),
    lastSeenAt: z.iso.datetime().nullable().describe('Null for somebody who was never inside.'),
  })
  .meta({ id: 'TeamMember' });
const Team = z.object({ people: z.array(TeamMember) }).meta({ id: 'Team' });
type Team = z.infer<typeof Team>;

const NewTeamMember = z
  .object({ name: Words(60), email: z.email().max(254), role: GivenRole })
  .meta({ id: 'NewTeamMember' });
type NewTeamMember = z.infer<typeof NewTeamMember>;
const NewRole = z.object({ role: GivenRole }).meta({ id: 'NewRole' });
type NewRole = z.infer<typeof NewRole>;
const TeamLink = z
  .object({ id: z.uuid(), link: z.string().describe('Shown once. It opens the account within 24 hours.') })
  .meta({ id: 'TeamLink' });
type TeamLink = z.infer<typeof TeamLink>;

const PermissionSwitch = z
  .object({
    role: GivenRole,
    permission: Switched,
    isOn: z.boolean(),
    version: z.int().describe('Send back the one that you saw.'),
  })
  .meta({ id: 'PermissionSwitch' });
type PermissionSwitch = z.infer<typeof PermissionSwitch>;
const PermissionTable = z
  .object({
    switches: z.array(PermissionSwitch).describe('Everything that is not in here is the owner’s alone.'),
  })
  .meta({ id: 'PermissionTable' });
type PermissionTable = z.infer<typeof PermissionTable>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OnePerson = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
const notFound = () => new ProblemError(404, 'not_found', 'Nobody has this ID');
const idIn = (id: string): string => {
  if (!z.uuid().safeParse(id).success) throw notFound();
  return id;
};

const team = async (db: Kysely<DB>, you: string): Promise<Team> => {
  const rows = await db
    .selectFrom('staff as p')
    .select(['p.id', 'p.name', 'p.role', 'p.stopped_at'])
    .select(sql<boolean>`p.password_hash is not null`.as('is_open'))
    .select((select) =>
      select
        .selectFrom('staff_sessions as s')
        .select(({ fn }) => fn.max('s.last_used_at').as('last'))
        .whereRef('s.staff_id', '=', 'p.id')
        .as('last_seen_at'),
    )
    .orderBy(sql`p.role <> 'owner'`)
    .orderBy(sql`p.stopped_at is not null`)
    .orderBy('p.name')
    .orderBy('p.id')
    .execute();
  return {
    people: rows.map((row) => ({
      id: row.id,
      name: row.name,
      role: row.role as Role,
      state: row.stopped_at ? 'stopped' : row.is_open ? 'active' : 'invited',
      isYou: row.id === you,
      lastSeenAt: row.last_seen_at?.toISOString() ?? null,
    })),
  };
};

/** In the order of the page. */
const switches = async (db: Kysely<DB>): Promise<PermissionTable> => {
  const rows = await db.selectFrom('role_permissions').selectAll().execute();
  return {
    switches: Switched.options.flatMap((permission) =>
      GivenRole.options.flatMap((role) =>
        rows
          .filter((row) => row.role === role && row.permission === permission)
          .map(({ is_on, version }) => ({ role, permission, isOn: is_on, version })),
      ),
    ),
  };
};

type Row = { id: string; role: string; stopped_at: Date | null };

/** Who works for Nawaina and what they may do (F073). Only the owner is here, and nobody changes the owner. */
@Controller('v1/admin')
export class TeamController {
  readonly #database: Database;
  readonly #people: People;
  readonly #panel: string;

  constructor(@Inject(Database) database: Database, @Inject(People) people: People) {
    this.#database = database;
    this.#people = people;
    // Before the first link is needed.
    this.#panel = requiredSetting('ADMIN_URL');
  }

  @Get('staff')
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'readTeam' })
  @ApiResponse({ status: 200, description: 'Everybody, the owner first', standardSchema: Team })
  @Failure()
  read(@Staff() person: Person): Promise<Team> {
    return team(this.#database, person.id);
  }

  @Post('staff')
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'inviteTeamMember' })
  @ApiResponse({ status: 201, description: 'The person and their link', standardSchema: TeamLink })
  @Failure()
  async invite(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewTeamMember }) added: NewTeamMember,
  ): Promise<TeamLink> {
    const request = { key, staffId: person.id, asked: { invite: added } };
    const { id, linkId } = await once(this.#database, request, async (trx) => {
      const made = await this.#people.insert(trx, added);
      if (!made) throw new ProblemError(409, 'email_taken', 'This e-mail has an account');
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'staff_invited', subject: made.id, new: { role: added.role }, ...by });
      return made;
    });
    return this.#linkOf(id, linkId);
  }

  @Post('staff/:id/role')
  @HttpCode(200)
  @OnePerson()
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'changeTeamRole' })
  @ApiResponse({ status: 200, description: 'The team as it is now', standardSchema: Team })
  @Failure()
  async role(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewRole }) { role }: NewRole,
  ): Promise<Team> {
    await this.#change(key, person, id, { role }, async (trx, member) => {
      if (member.role === role) return {};
      await trx.updateTable('staff').set({ role }).where('id', '=', member.id).execute();
      const [old, now] = [{ role: member.role as Role }, { role }];
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'staff_role_changed', subject: member.id, old, new: now, ...by });
      return {};
    });
    return team(this.#database, person.id);
  }

  @Post('staff/:id/new-phone')
  @HttpCode(200)
  @OnePerson()
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'renewTeamPhone' })
  @ApiResponse({ status: 200, description: 'The only link that opens the account', standardSchema: TeamLink })
  @Failure()
  async newPhone(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<TeamLink> {
    const { linkId } = await this.#change(key, person, id, { newPhone: true }, async (trx, member) => {
      if (member.stopped_at) throw new ProblemError(409, 'transition_refused', 'This person was stopped');
      const link = await this.#people.beginAgain(trx, member.id);
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'staff_new_phone', subject: member.id, ...by });
      return { linkId: link };
    });
    return this.#linkOf(id, linkId);
  }

  @Post('staff/:id/stop')
  @HttpCode(200)
  @OnePerson()
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'stopTeamMember' })
  @ApiResponse({ status: 200, description: 'Outside from this moment on', standardSchema: Team })
  @Failure()
  async stop(@IdempotencyKey() key: string, @Staff() person: Person, @Param('id') id: string): Promise<Team> {
    await this.#change(key, person, id, { stop: true }, async (trx, member) => {
      if (member.stopped_at) return {};
      const now = sql<Date>`clock_timestamp()`;
      await trx.updateTable('staff').set({ stopped_at: now }).where('id', '=', member.id).execute();
      await this.#people.shutOut(trx, member.id, 'stopped');
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'staff_stopped', subject: member.id, ...by });
      return {};
    });
    return team(this.#database, person.id);
  }

  @Post('staff/:id/return')
  @HttpCode(200)
  @OnePerson()
  @StaffOnly('changeTeam')
  @ApiOperation({
    operationId: 'returnTeamMember',
    description: 'With the password and the phone they had. Links that were open before stay gone.',
  })
  @ApiResponse({ status: 200, description: 'May enter again', standardSchema: Team })
  @Failure()
  async return(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<Team> {
    await this.#change(key, person, id, { return: true }, async (trx, member) => {
      if (!member.stopped_at) return {};
      await trx.updateTable('staff').set({ stopped_at: null }).where('id', '=', member.id).execute();
      const by = { staffId: person.id, channel: 'panel' } as const;
      await writeLog(trx, { action: 'staff_returned', subject: member.id, ...by });
      return {};
    });
    return team(this.#database, person.id);
  }

  @Get('permissions')
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'readPermissions' })
  @ApiResponse({ status: 200, description: 'What the owner may switch', standardSchema: PermissionTable })
  @Failure()
  permissions(): Promise<PermissionTable> {
    return switches(this.#database);
  }

  @Put('permissions')
  @StaffOnly('changeTeam')
  @ApiOperation({ operationId: 'changePermission' })
  @ApiResponse({ status: 200, description: 'Counts from the next request', standardSchema: PermissionTable })
  @Failure()
  async change(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: PermissionSwitch }) wanted: PermissionSwitch,
  ): Promise<PermissionTable> {
    const { role, permission, isOn, version } = wanted;
    await once(this.#database, { key, staffId: person.id, asked: { permission: wanted } }, async (trx) => {
      const changed = await trx
        .updateTable('role_permissions')
        .set({ is_on: isOn, version: version + 1 })
        .where('role', '=', role)
        .where('permission', '=', permission)
        .where('version', '=', version)
        .where('is_on', '!=', isOn)
        .returning('version')
        .executeTakeFirst();
      if (!changed) throw new ProblemError(409, 'permission_changed', 'Somebody changed this permission');
      const by = { staffId: person.id, channel: 'panel' } as const;
      const [old, now] = [
        { role, isOn: !isOn },
        { role, isOn },
      ];
      await writeLog(trx, { action: 'permission_changed', subject: permission, old, new: now, ...by });
      return {};
    });
    return switches(this.#database);
  }

  /** Holds the row of the person, as signing in does, so that nobody slips in while they are stopped. */
  #change<Answer extends object>(
    key: string,
    by: Person,
    id: string,
    what: object,
    work: (trx: Kysely<DB>, member: Row) => Promise<Answer>,
  ): Promise<Answer> {
    const request = { key, staffId: by.id, asked: { staff: idIn(id), ...what } };
    return once(this.#database, request, async (trx) => {
      const member = await trx
        .selectFrom('staff')
        .select(['id', 'role', 'stopped_at'])
        .where('id', '=', id)
        .forNoKeyUpdate()
        .executeTakeFirst();
      if (!member) throw notFound();
      if (member.role === 'owner') {
        throw new ProblemError(409, 'transition_refused', 'Nobody changes the owner here');
      }
      return work(trx, member);
    });
  }

  #linkOf(id: string, linkId: string): TeamLink {
    // After the # nothing is sent to a server or written into its log.
    const address = new URL('/open', this.#panel);
    return { id, link: `${address}#${this.#people.linkToken(linkId)}` };
  }
}
