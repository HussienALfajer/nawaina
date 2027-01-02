import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Module,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { isMoved } from '../city/place.ts';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem } from '../http/problem.ts';
import { agentNumber } from '../money/agent-home.ts';
import { numberOf } from '../rides/shapes.ts';
import { type LoggedAleppo, type LoggedTerms, readLog } from './audit-log.ts';
import { base32, phoneAddress } from './changing-code.ts';
import { giveCookie, Staff, StaffOnly, takeCookie, tokenIn } from './gate.ts';
import { LONGEST_PASSWORD, lengthOf, SHORTEST_PASSWORD } from './password.ts';
import { People } from './people.ts';
import { Permission, permissionsOf, Role } from './roles.ts';
import { Secrets } from './secrets.ts';
import { type Person, Sessions } from './sessions.ts';
import { SignIn } from './sign-in.ts';
import { TeamController } from './team.ts';

const StaffPerson = z
  .object({
    id: z.uuid(),
    name: z.string(),
    role: Role,
    permissions: z.array(Permission).describe('The panel hides what is not in here. The server refuses it.'),
  })
  .meta({ id: 'StaffPerson' });
type StaffPerson = z.infer<typeof StaffPerson>;
const shown = async (db: Database, { id, name, role }: Person): Promise<StaffPerson> => ({
  id,
  name,
  role,
  permissions: await permissionsOf(db, role),
});

const Code = z.string().max(40).describe('Six digits of the phone, or ten of a paper code.');
const NewStaffSession = z
  .object({ email: z.string().max(254), password: z.string().max(LONGEST_PASSWORD), code: Code })
  .meta({ id: 'NewStaffSession' });
type NewStaffSession = z.infer<typeof NewStaffSession>;

const Token = z.string().max(100);
const StaffLink = z.object({ token: Token }).meta({ id: 'StaffLink' });
type StaffLink = z.infer<typeof StaffLink>;
const OpenedStaffLink = z
  .object({
    name: z.string(),
    email: z.string(),
    role: Role,
    secret: z.string().describe('For an app that is given the key by hand.'),
    phoneAddress: z.string().describe('The same as an address that such an app opens or photographs.'),
  })
  .meta({ id: 'OpenedStaffLink' });
type OpenedStaffLink = z.infer<typeof OpenedStaffLink>;
const UsedStaffLink = z
  .object({
    token: Token,
    password: z
      .string()
      .max(LONGEST_PASSWORD)
      .refine(
        (password) => lengthOf(password) >= SHORTEST_PASSWORD,
        `${SHORTEST_PASSWORD} characters or more`,
      ),
    code: Code,
  })
  .meta({ id: 'UsedStaffLink' });
type UsedStaffLink = z.infer<typeof UsedStaffLink>;
const OpenedStaffAccount = z
  .object({
    person: StaffPerson,
    paperCodes: z.array(z.string()).describe('Shown once. Empty but for an owner.'),
  })
  .meta({ id: 'OpenedStaffAccount' });
type OpenedStaffAccount = z.infer<typeof OpenedStaffAccount>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });

/** How the staff enter and leave the panel (D-049). */
@Controller('v1/staff')
export class StaffController {
  readonly #signIn: SignIn;
  readonly #sessions: Sessions;
  readonly #people: People;
  readonly #database: Database;

  constructor(
    @Inject(SignIn) signIn: SignIn,
    @Inject(Sessions) sessions: Sessions,
    @Inject(People) people: People,
    @Inject(Database) database: Database,
  ) {
    this.#signIn = signIn;
    this.#sessions = sessions;
    this.#people = people;
    this.#database = database;
  }

  @Post('sessions')
  @ApiOperation({ operationId: 'createStaffSession' })
  @ApiResponse({ status: 201, description: 'Inside, by a cookie', standardSchema: StaffPerson })
  @Failure()
  async enter(
    @IdempotencyKey() key: string,
    @Body({ schema: NewStaffSession }) credentials: NewStaffSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StaffPerson> {
    const { person, token } = await this.#signIn.signIn(credentials, key);
    giveCookie(response, token);
    return shown(this.#database, person);
  }

  @Get('sessions/current')
  @StaffOnly()
  @ApiOperation({ operationId: 'getStaffSession' })
  @ApiResponse({ status: 200, description: 'Who is inside', standardSchema: StaffPerson })
  @Failure()
  current(@Staff() person: Person): Promise<StaffPerson> {
    return shown(this.#database, person);
  }

  @Delete('sessions/current')
  @HttpCode(204)
  @ApiOperation({ operationId: 'endStaffSession' })
  @ApiResponse({ status: 204, description: 'Outside, also when nobody was inside' })
  @Failure()
  async leave(
    // Another website cannot send this header, so it cannot throw anybody out either.
    @IdempotencyKey() _key: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.#sessions.leave(tokenIn(request));
    takeCookie(response);
  }

  /** Changes nothing. The token is in the body, because addresses are written into logs. */
  @Post('links/open')
  @HttpCode(200)
  @ApiOperation({ operationId: 'openStaffLink' })
  @ApiResponse({ status: 200, description: 'What the person needs', standardSchema: OpenedStaffLink })
  @Failure()
  async open(@Body({ schema: StaffLink }) { token }: StaffLink): Promise<OpenedStaffLink> {
    const { name, email, role, secret } = await this.#people.openLink(token);
    return { name, email, role, secret: base32(secret), phoneAddress: phoneAddress(secret, email) };
  }

  @Post('links/use')
  @ApiOperation({ operationId: 'openStaffAccount' })
  @ApiResponse({ status: 201, description: 'Inside, by a cookie', standardSchema: OpenedStaffAccount })
  @Failure()
  async use(
    @IdempotencyKey() key: string,
    @Body({ schema: UsedStaffLink }) { token, password, code }: UsedStaffLink,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OpenedStaffAccount> {
    const opened = await this.#people.useLink(token, password, code, key);
    giveCookie(response, opened.token);
    return { person: await shown(this.#database, opened.person), paperCodes: opened.paperCodes };
  }
}

const Named = z.object({ id: z.uuid(), name: z.string() });
const AleppoChange = z
  .object({
    point: z.string().nullable().describe('Null for a kilometre and for the penalty.'),
    part: z
      .enum(['taxi', 'private', 'furtherKm', 'penalty', 'place'])
      .describe('With `place` the point stands somewhere else now, and there are no amounts.'),
    old: z.int().nullable().describe('In minor units. Null for a point that is new.'),
    new: z.int().nullable().describe('Null for a point that is gone.'),
  })
  .meta({ id: 'LoggedAleppoChange' });
const LogKind = z.enum(['access', 'settings', 'city', 'people', 'team', 'money']);
const LogQuery = z.object({
  kind: LogKind.optional(),
  who: z.uuid().optional(),
  before: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
});
type LogQuery = z.infer<typeof LogQuery>;
const LogPage = z
  .object({
    lines: z.array(
      z.object({
        id: z.string(),
        at: z.iso.datetime(),
        who: Named.nullable().describe('Null for whoever works on the server itself.'),
        channel: z.string().describe('panel or command. More are added later.'),
        kind: z.string(),
        action: z.string().describe('Show an unknown one as it is: more are added later.'),
        permission: z.string().optional(),
        subject: Named.optional(),
        setting: z.string().optional(),
        old: z.number().optional(),
        new: z.number().optional(),
        oldText: z.string().optional().describe('The name of a place, or a setting that is no number.'),
        newText: z.string().optional(),
        role: z.string().optional().describe('With permission_changed: whose permission it is.'),
        isOn: z
          .boolean()
          .optional()
          .describe(
            'With permission_changed, face_matched, car_checked and lost_item_answered. With door_changed: shown again or hidden.',
          ),
        about: z
          .string()
          .optional()
          .describe('C-104 or J-31. The name of the same person is in subject, until it is erased.'),
        document: z.string().optional().describe('Which paper, with those about one.'),
        area: z.string().optional().describe('With area_approved: cityBorder, serviceArea or aleppo.'),
        aleppo: z.array(AleppoChange).optional().describe('With aleppo_approved: what changed.'),
        startsAt: z.iso.datetime().optional().describe('From when the new prices, borders or terms count.'),
        reason: z.string().optional(),
        ride: z
          .string()
          .optional()
          .describe('With number_shown, a commission given back, a complaint and a forgotten thing: N-1041.'),
        complaint: z.string().optional().describe('S-207. With everything that was done about one.'),
        objection: z.string().optional().describe('T-31. With everything that was done about one.'),
        minutesAgo: z
          .int()
          .optional()
          .describe('With ride_cancelled: so long before, the customer had called.'),
        signal: z.string().optional().describe('G-12. With everything that was done about one.'),
        whose: z
          .string()
          .optional()
          .describe('With number_shown and alarm_number_shown: customer or captain.'),
        amount: z
          .int()
          .optional()
          .describe(
            'With a settlement, a payout, a correction, a penalty or a ride that was cancelled: in minor units.',
          ),
        corrected: z
          .string()
          .optional()
          .describe(
            'With a correction: amount, topUp, settlement, payout, commission, refund or refundBack, as in Correction.',
          ),
        changed: z
          .array(z.string())
          .optional()
          .describe('With agent_changed: phone, shop, address, hours, share, office. More are added later.'),
        share: z
          .object({ old: z.int().nullable(), new: z.int().nullable() })
          .optional()
          .describe('With agent_changed, in tenths of a percent. Null is what everybody gets.'),
        terms: z
          .array(z.object({ part: z.string(), old: z.int(), new: z.int() }))
          .optional()
          .describe(
            'With terms_announced and terms_taken_back: rate in hundredths of a percent, capRide, capDay, capMonth and margin in minor units.',
          ),
      }),
    ),
    next: z.string().nullable().describe('For `before`, to read on. Null at the end.'),
    people: z.array(Named).describe('Everybody who may be filtered by.'),
  })
  .meta({ id: 'LogPage' });
type LogPage = z.infer<typeof LogPage>;

/** What stands in the line about a value that is no number: the word of it that a person reads. */
function textOf(value: unknown): string {
  if (typeof value !== 'object' || value === null) return String(value ?? '');
  const { name, text, reason } = value as Record<string, unknown>;
  return String(name ?? text ?? reason ?? '');
}
type Row = Awaited<ReturnType<typeof readLog>>['rows'][number];
function teamOf({ action, subject, old, new: now }: Row) {
  const [before, after] = [old, now] as ({ role?: string; isOn?: boolean } | null)[];
  if (action === 'permission_changed') {
    return { permission: subject ?? '', role: after?.role ?? '', isOn: after?.isOn ?? false };
  }
  return { ...(before?.role && { oldText: before.role }), ...(after?.role && { newText: after.role }) };
}
/** What became another one, and from when. Whatever was announced last stands for what is coming. */
function termsOf({ action, old, new: now }: Row) {
  const [before, after] = [old, now] as [LoggedTerms, LoggedTerms];
  if (action === 'terms_free_until') return { ...(after.freeUntil && { startsAt: after.freeUntil }) };
  const last = ({ terms, announced }: LoggedTerms) => announced.at(-1)?.terms ?? terms;
  const [was, is] = [last(before), last(after)];
  const parts = (Object.keys(is) as (keyof typeof is)[]).filter((part) => is[part] !== was[part]);
  // Without a date it began at once.
  const start = after.announced.find(({ terms }) => parts.every((part) => terms[part] === is[part]));
  const waits = parts.some((part) => after.terms[part] !== is[part]);
  return {
    terms: parts.map((part) => ({ part, old: was[part], new: is[part] })),
    ...(waits && start && { startsAt: start.from }),
  };
}
const KINDS = {
  top_up: 'topUp',
  settlement: 'settlement',
  payout: 'payout',
  refund_back: 'refundBack',
} as const;
/** Which agent, by the name that their shop has now. */
function moneyOf({
  subject,
  agent,
  shop,
  captain,
  person,
  corrected,
  corrected_why,
  corrected_kind,
  handed,
  corrected_ride,
  complaint,
  words,
  old,
  new: now,
}: Row) {
  type Logged = { amount?: number; changed?: string[]; ownShare?: number | null };
  const {
    amount = corrected === null ? undefined : Number(corrected),
    changed,
    ownShare,
  } = (now ?? {}) as Logged;
  const reason = words ?? corrected_why;
  return {
    ...(agent && { about: agentNumber(agent), subject: { id: subject ?? '', name: shop ?? '' } }),
    ...(captain && { about: `C-${captain}`, subject: { id: subject ?? '', name: person ?? '' } }),
    ...(reason && { reason }),
    ...(corrected_kind && {
      corrected: KINDS[(handed ?? corrected_kind) as keyof typeof KINDS] ?? corrected_kind,
    }),
    ...(corrected_ride && { ride: numberOf(corrected_ride) }),
    ...(complaint && { complaint: `S-${complaint}` }),
    ...(amount !== undefined && { amount }),
    ...(changed && { changed }),
    ...(changed?.includes('share') && {
      share: { old: ((old ?? {}) as Logged).ownShare ?? null, new: ownShare ?? null },
    }),
  };
}
/** An erased applicant has only the number of the application left. */
function applicantOf({ subject, application, captain, person, signal, new: now }: Row) {
  const { kind, isDone, reason } = (now ?? {}) as { kind?: string; isDone?: boolean; reason?: string };
  return {
    // A customer has no short number.
    ...((captain || application) && { about: captain ? `C-${captain}` : `J-${application}` }),
    ...(signal && { signal: `G-${signal}` }),
    ...(reason && { reason }),
    ...(person && { subject: { id: subject ?? '', name: person } }),
    ...(kind && { document: kind }),
    ...(isDone !== undefined && { isOn: isDone }),
  };
}
/** Of a phone number that was shown. Whose ID is kept too, and nobody needs it on the page. */
function shownNumberOf(value: unknown): { ride: string; whose: string } {
  const { ride, whose } = value as { ride: string; whose: string };
  return { ride, whose };
}
/** Of a complaint or a forgotten thing: which one, and on which ride. */
const CASE = /^(ride_chat|complaint|lost_item|penalty)_|^(captain_warned|ride_cancelled)$/;
function caseOf({ complaint, objection, corrected_ride: ride, is_found, new: now }: Row) {
  const { reason, costs, minutesAgo } = (now ?? {}) as {
    reason?: string;
    costs?: number;
    minutesAgo?: number;
  };
  return {
    ...(objection && { objection: `T-${objection}` }),
    ...(reason && { reason }),
    ...(costs !== undefined && { amount: costs }),
    ...(minutesAgo !== undefined && { minutesAgo }),
    ...(ride && { ride: numberOf(ride) }),
    ...(complaint && { complaint: `S-${complaint}` }),
    ...(is_found !== null && { isOn: is_found }),
  };
}
/** Whether the line is about hiding it, showing it again, or moving it. */
function doorOf({ old, new: now }: Row) {
  const [was, is] = [old, now] as { isHidden: boolean }[];
  return was?.isHidden === is?.isHidden ? {} : { isOn: !is?.isHidden };
}
/** Only the amounts that are others than before. */
function aleppoOf({ old, new: now }: Row): z.infer<typeof AleppoChange>[] {
  const amountsOf = (table: LoggedAleppo | null) =>
    new Map<
      string,
      { point: string | null; part: 'taxi' | 'private' | 'furtherKm' | 'penalty'; amount: number }
    >([
      ...(table?.points ?? []).flatMap(({ landmarkId, name, taxi, private: own }) => [
        [`${landmarkId} taxi`, { point: name, part: 'taxi', amount: taxi }] as const,
        [`${landmarkId} private`, { point: name, part: 'private', amount: own }] as const,
      ]),
      ...(table
        ? ([
            ['furtherKm', { point: null, part: 'furtherKm', amount: table.furtherKm }],
            ['penalty', { point: null, part: 'penalty', amount: table.penalty }],
          ] as const)
        : []),
    ]);
  const [before, after] = [old, now] as { table: LoggedAleppo | null }[];
  const [was, is] = [amountsOf(before?.table ?? null), amountsOf(after?.table ?? null)];
  const moved = (after?.table?.points ?? []).filter((point) => {
    const old = before?.table?.points.find(({ landmarkId }) => landmarkId === point.landmarkId);
    return old && isMoved(old, point);
  });
  const places = moved.map(({ name }) => ({ point: name, part: 'place' as const, old: null, new: null }));
  const amounts = [...new Set([...is.keys(), ...was.keys()])].flatMap((key) => {
    const [one, other] = [was.get(key), is.get(key)];
    const { point = null, part = 'taxi' } = other ?? one ?? {};
    return one?.amount === other?.amount
      ? []
      : [{ point, part, old: one?.amount ?? null, new: other?.amount ?? null }];
  });
  return [...places, ...amounts];
}
/** Of approved prices and borders: from when they count, and which border it is. */
function valuesOf(value: unknown): { startsAt?: string; area?: string } {
  const { startsAt, kind } = (value ?? {}) as { startsAt?: string; kind?: string };
  return { ...(startsAt && { startsAt }), ...(kind && { area: kind }) };
}

@Controller('v1/admin/log')
export class LogController {
  readonly #database: Database;

  constructor(@Inject(Database) database: Database) {
    this.#database = database;
  }

  @Get()
  @StaffOnly('readLog')
  @ApiOperation({ operationId: 'readLog' })
  // NestJS writes only bodies and answers into the contract by itself.
  @ApiQuery({ name: 'kind', required: false, enum: LogKind.options })
  @ApiQuery({ name: 'who', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @ApiResponse({ status: 200, description: 'Newest first', standardSchema: LogPage })
  @Failure()
  async read(@Query({ schema: LogQuery }) query: LogQuery): Promise<LogPage> {
    const [{ rows, next }, people] = await Promise.all([
      readLog(this.#database, query),
      this.#database.selectFrom('staff').select(['id', 'name']).orderBy('name').orderBy('id').execute(),
    ]);
    const lines = rows.map((row) => ({
      id: row.id,
      at: row.happened_at.toISOString(),
      who: row.staff_id ? { id: row.staff_id, name: row.by_name ?? '' } : null,
      channel: row.channel,
      kind: row.kind,
      action: row.action,
      ...(row.action === 'refused' && { permission: row.subject ?? '' }),
      ...((row.action === 'link_made' || row.kind === 'team') &&
        row.about_name !== null && { subject: { id: row.subject ?? '', name: row.about_name } }),
      ...(row.action === 'setting_changed' && {
        setting: row.subject ?? '',
        ...(typeof row.new === 'number' || typeof row.old === 'number'
          ? { old: Number(row.old), new: Number(row.new) }
          : { oldText: textOf(row.old), newText: textOf(row.new) }),
        ...(row.reason && { reason: row.reason }),
      }),
      ...(/^(landmark|door)_/.test(row.action) && { oldText: textOf(row.old), newText: textOf(row.new) }),
      ...(row.kind === 'city' && valuesOf(row.new)),
      ...(row.action === 'door_changed' && doorOf(row)),
      ...(row.action === 'aleppo_approved' && { aleppo: aleppoOf(row) }),
      ...(row.kind === 'team' && teamOf(row)),
      ...(row.kind === 'money' && (row.action.startsWith('terms_') ? termsOf(row) : moneyOf(row))),
      ...(row.action === 'number_shown' && shownNumberOf(row.new)),
      ...(row.action === 'alarm_number_shown' && { whose: (row.new as { whose: string }).whose }),
      ...(CASE.test(row.action) && caseOf(row)),
      ...(row.kind === 'people' &&
        (!CASE.test(row.action) || row.signal) &&
        !/^(number|alarm)_/.test(row.action) &&
        applicantOf(row)),
    }));
    return { lines, next, people };
  }
}

@Module({
  controllers: [StaffController, LogController, TeamController],
  providers: [Secrets, Sessions, SignIn, People],
  exports: [Sessions, Secrets],
})
export class StaffModule {}
