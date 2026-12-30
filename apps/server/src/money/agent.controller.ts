// What the page of an agent asks for. Whoever has no session of an agent finds nothing here.
import {
  Body,
  Controller,
  createParamDecorator,
  Delete,
  type ExecutionContext,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { Transaction } from 'kysely';
import { z } from 'zod';
import { idIn } from '../captains/shapes.ts';
import { Database } from '../database/database.ts';
import type { DB } from '../database/schema.generated.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem, ProblemError } from '../http/problem.ts';
import { oneAddress } from '../phone/address.ts';
import { Codes } from '../phone/codes.ts';
import { countryCodeOf } from '../phone/number.ts';
import { notAnAgent, PhoneSessions } from '../phone/sessions.ts';
import { Number_ } from '../phone/sign-in.ts';
import { Live } from '../rides/live.ts';
import { type Outcome, onceForPhone } from '../rides/once.ts';
import { agentTokenIn, giveAgentCookie, takeAgentCookie } from './agent-cookie.ts';
import { agentHomeOf } from './agent-home.ts';
import { answer, cancel, foundCaptain, lookUp, writeTopUp } from './handovers.ts';
import { AgentHome, AgentStatement, CaptainSearch } from './shapes.ts';
import { agentStatement, BEFORE } from './statement.ts';

const NewCode = z.strictObject({ number: Number_ }).meta({ id: 'NewAgentCode' });
type NewCode = z.infer<typeof NewCode>;
const SentCode = z.object({ number: z.string(), expiresAt: z.iso.datetime() }).meta({ id: 'AgentCode' });
type SentCode = z.infer<typeof SentCode>;
const NewSession = z
  .strictObject({ number: Number_, code: z.string().regex(/^\d{6}$/) })
  .meta({ id: 'NewAgentSession' });
type NewSession = z.infer<typeof NewSession>;
const AskedNumber = z.strictObject({ number: Number_ }).meta({ id: 'AskedNumber' });
type AskedNumber = z.infer<typeof AskedNumber>;
/** Above zero and in tens of pounds: no note is smaller (MON-3). */
export const Cash = z
  .int()
  .min(10_00)
  .max(1_000_000_000_00)
  .multipleOf(10_00)
  .describe('In minor units, a multiple of 10 SYP.');
const NewTopUp = z.strictObject({ captainId: z.uuid(), amount: Cash }).meta({ id: 'NewTopUp' });
type NewTopUp = z.infer<typeof NewTopUp>;
export const Page = z.object({ before: z.string().regex(BEFORE).optional() });
export type Page = z.infer<typeof Page>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
const Cookie = createParamDecorator((_: unknown, context: ExecutionContext) =>
  agentTokenIn(context.switchToHttp().getRequest<Request>()),
);
type Token = string | undefined;

@Controller('v1/agent')
@ApiCookieAuth()
export class AgentController {
  readonly #database: Database;
  readonly #codes: Codes;
  readonly #sessions: PhoneSessions;
  readonly #live: Live;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Codes) codes: Codes,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(Live) live: Live,
  ) {
    this.#database = database;
    this.#codes = codes;
    this.#sessions = sessions;
    this.#live = live;
  }

  @Post('sign-in/codes')
  @ApiOperation({ operationId: 'createAgentCode' })
  @ApiResponse({ status: 201, description: 'A code is on its way', standardSchema: SentCode })
  @Failure()
  async send(
    @IdempotencyKey() key: string,
    @Body({ schema: NewCode }) { number }: NewCode,
    @Req() request: Request,
  ): Promise<SentCode> {
    const until = await this.#codes.send(number, 'agent', oneAddress(request.ip ?? ''), key);
    return { number, expiresAt: until.toISOString() };
  }

  @Post('sign-in/sessions')
  @ApiOperation({ operationId: 'createAgentSession' })
  @ApiResponse({ status: 201, description: 'Inside. The secret is in the cookie', standardSchema: AgentHome })
  @Failure()
  async enter(
    @IdempotencyKey() key: string,
    @Body({ schema: NewSession }) { number, code }: NewSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AgentHome> {
    const { id, token } = await this.#codes.take(
      { number, code, app: 'agent' },
      key,
      async (db, { codeId }) => {
        const agent = await db
          .selectFrom('agents')
          .select('id')
          .where('number', '=', number)
          // Whoever changes the number at this moment is waited for, and then it is another one.
          .forShare()
          .executeTakeFirst();
        if (!agent) throw notAnAgent();
        return { id: agent.id, token: await this.#sessions.open(db, { id: agent.id, app: 'agent' }, codeId) };
      },
    );
    giveAgentCookie(response, token);
    return agentHomeOf(this.#database, id);
  }

  @Delete('sign-in/sessions/current')
  @HttpCode(204)
  @ApiOperation({ operationId: 'endAgentSession' })
  @ApiResponse({ status: 204, description: 'Outside, also when nobody was inside' })
  @Failure()
  async leave(
    @IdempotencyKey() _key: string,
    @Cookie() token: Token,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.#sessions.leave(token);
    takeAgentCookie(response);
  }

  @Get('home')
  @ApiOperation({ operationId: 'readAgentHome' })
  @ApiResponse({ status: 200, description: 'What `GET /v1/agent/live` sends too', standardSchema: AgentHome })
  @Failure()
  async home(@Cookie() token: Token): Promise<AgentHome> {
    return agentHomeOf(this.#database, await this.#sessions.useAgent(token));
  }

  /** Not in the contract, whose clients know no answer without an end. */
  @Get('live')
  @ApiExcludeEndpoint()
  live(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.#live.openForAgent(request, response);
  }

  @Get('statement')
  @ApiOperation({ operationId: 'readAgentStatement' })
  @ApiQuery({ name: 'before', required: false, type: String, description: '`next` of the page before' })
  @ApiResponse({ status: 200, description: 'The newest first', standardSchema: AgentStatement })
  @Failure()
  async statement(
    @Cookie() token: Token,
    @Query({ schema: Page }) { before }: Page,
  ): Promise<AgentStatement> {
    return agentStatement(this.#database, await this.#sessions.useAgent(token), before);
  }

  /** The number travels in the body, because addresses end up in logs. */
  @Post('captains')
  @HttpCode(200)
  @ApiOperation({ operationId: 'findCaptain' })
  @ApiResponse({
    status: 200,
    description: 'Whose number it is. Written down',
    standardSchema: CaptainSearch,
  })
  @Failure()
  async find(
    @IdempotencyKey() key: string,
    @Cookie() token: Token,
    @Body({ schema: AskedNumber }) { number }: AskedNumber,
  ): Promise<CaptainSearch> {
    if (!countryCodeOf(number)) {
      throw new ProblemError(400, 'validation_failed', 'This is not a clean phone number');
    }
    const agentId = await this.#sessions.useAgent(token);
    const request = { key, personId: agentId, asked: { find: number } };
    const { captainId } = await onceForPhone(this.#database, request, (trx) => lookUp(trx, agentId, number));
    return foundCaptain(this.#database, captainId);
  }

  @Post('top-ups')
  @ApiOperation({ operationId: 'writeTopUp' })
  @ApiResponse({ status: 201, description: 'It waits for the captain', standardSchema: AgentHome })
  @Failure()
  topUp(
    @IdempotencyKey() key: string,
    @Cookie() token: Token,
    @Body({ schema: NewTopUp }) asked: NewTopUp,
  ): Promise<AgentHome> {
    return this.#do(key, token, { topUp: asked }, async (trx, agentId) => ({
      handoverId: await writeTopUp(trx, agentId, asked),
    }));
  }

  @Post('top-ups/:id/cancel')
  @HttpCode(200)
  @OneId()
  @ApiOperation({ operationId: 'cancelTopUp' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: AgentHome })
  @Failure()
  cancel(@IdempotencyKey() key: string, @Cookie() token: Token, @Param('id') id: string): Promise<AgentHome> {
    return this.#do(key, token, { cancel: id }, async (trx, agentId) => {
      await cancel(trx, idIn(id), { agentId, kind: 'top_up' });
      return { handoverId: id };
    });
  }

  @Post('settlements/:id/confirm')
  @HttpCode(200)
  @OneId()
  @ApiOperation({ operationId: 'confirmSettlement' })
  @ApiResponse({ status: 200, description: 'The agent owes less by it now', standardSchema: AgentHome })
  @Failure()
  confirm(
    @IdempotencyKey() key: string,
    @Cookie() token: Token,
    @Param('id') id: string,
  ): Promise<AgentHome> {
    return this.#do(key, token, { confirm: id }, (trx, agentId) =>
      answer(trx, idIn(id), { agentId, kind: 'settlement' }, 'confirm'),
    );
  }

  @Post('settlements/:id/decline')
  @HttpCode(200)
  @OneId()
  @ApiOperation({ operationId: 'declineSettlement' })
  @ApiResponse({ status: 200, description: 'Nothing was posted', standardSchema: AgentHome })
  @Failure()
  decline(
    @IdempotencyKey() key: string,
    @Cookie() token: Token,
    @Param('id') id: string,
  ): Promise<AgentHome> {
    return this.#do(key, token, { decline: id }, (trx, agentId) =>
      answer(trx, idIn(id), { agentId, kind: 'settlement' }, 'decline'),
    );
  }

  /** Once, and then the page as it is now. */
  async #do(
    key: string,
    token: Token,
    asked: object,
    work: (trx: Transaction<DB>, agentId: string) => Promise<Outcome>,
  ): Promise<AgentHome> {
    const agentId = await this.#sessions.useAgent(token);
    await onceForPhone(this.#database, { key, personId: agentId, asked }, (trx) => work(trx, agentId));
    return agentHomeOf(this.#database, agentId);
  }
}
