import { applyDecorators, Body, Controller, Get, HttpCode, Inject, Param, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem } from '../http/problem.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import type { Person } from '../staff/sessions.ts';
import { AcceptedPaper, Refusal, Seen } from './application.controller.ts';
import { PaperKind } from './papers.ts';
import { idIn } from './shapes.ts';
import { Watch } from './watch.ts';
import {
  ChangeList,
  changesNow,
  ExpiringList,
  expiringNow,
  Suspension,
  SuspensionList,
  suspensionsNow,
} from './watching.ts';
import { Told } from './working.controller.ts';

const NewSuspension = z
  .object({
    reason: Refusal.shape.reason.describe('The captain reads it as it is written, without a name.'),
    paper: PaperKind.nullable().describe('Which one has ended, when it is for that.'),
    signalId: z.uuid().optional().describe('The signal that this decides.'),
  })
  .meta({ id: 'NewSuspension' });
type NewSuspension = z.infer<typeof NewSuspension>;
const Answer = Seen.extend({ words: Told(1) }).meta({ id: 'AppealAnswer' });
type Answer = z.infer<typeof Answer>;
const OpenedAppeal = z
  .object({ id: z.uuid(), words: z.string(), picture: z.string().nullable().describe('In Base64.') })
  .meta({ id: 'OpenedAppeal' });
type OpenedAppeal = z.infer<typeof OpenedAppeal>;
/** Accepting the paper for which somebody is suspended asks whether they come back (spec, Suspension 4). */
const DecidedPaper = z
  .object({ captainId: z.uuid(), suspension: Suspension.nullable() })
  .meta({ id: 'DecidedPaper' });
type DecidedPaper = z.infer<typeof DecidedPaper>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
const Decision = (operationId: string, description: string) =>
  applyDecorators(
    HttpCode(204),
    OneId(),
    StaffOnly('reviewCaptains'),
    ApiOperation({ operationId, description }),
    ApiResponse({ status: 204, description: 'It is so now' }),
    Failure(),
  );
const PaperDecision = (operationId: string, description: string) =>
  applyDecorators(
    HttpCode(200),
    OneId(),
    StaffOnly('reviewCaptains'),
    ApiOperation({ operationId, description }),
    ApiResponse({
      status: 200,
      description: 'Whose it is, and the suspension that was for this paper, once it is accepted',
      standardSchema: DecidedPaper,
    }),
    Failure(),
  );

/** Suspensions, papers that end and changes. Whoever only sees captains hears none of it. */
@Controller('v1/admin')
export class WatchController {
  readonly #database: Database;
  readonly #watch: Watch;

  constructor(@Inject(Database) database: Database, @Inject(Watch) watch: Watch) {
    this.#database = database;
    this.#watch = watch;
  }

  @Get('suspensions')
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readSuspensions' })
  @ApiResponse({ status: 200, description: 'The appeals that wait first', standardSchema: SuspensionList })
  @Failure()
  async suspensions(): Promise<SuspensionList> {
    return { now: new Date().toISOString(), suspensions: await suspensionsNow(this.#database) };
  }

  @Post('captains/:id/suspend')
  @Decision('suspendCaptain', 'No offer reaches them from now on. A ride runs to its end.')
  suspend(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: NewSuspension }) about: NewSuspension,
  ): Promise<void> {
    return this.#watch.suspend(idIn(id), about, { key, person });
  }

  @Post('captains/:id/restore')
  @Decision(
    'restoreCaptain',
    'Answers an appeal that waits, and starts no work. After 48 hours only the owner.',
  )
  restore(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<void> {
    return this.#watch.restore(idIn(id), version, { key, person });
  }

  @Get('appeals/:id')
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'openAppeal', description: 'Writes a line in the log before it answers.' })
  @ApiResponse({ status: 200, description: 'With its picture', standardSchema: OpenedAppeal })
  @Failure()
  async appeal(
    @Staff() person: Person,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OpenedAppeal> {
    const opened = await this.#watch.openAppeal(idIn(id), person);
    response.setHeader('Cache-Control', 'no-store');
    return opened;
  }

  @Post('appeals/:id/answer')
  @Decision('keepSuspension', 'The suspension stays. After 48 hours only the owner (CAP-24).')
  answer(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Answer }) { version, words }: Answer,
  ): Promise<void> {
    return this.#watch.keep(idIn(id), version, words, { key, person });
  }

  @Get('expiring')
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readExpiring' })
  @ApiResponse({ status: 200, description: 'The first to end on top', standardSchema: ExpiringList })
  @Failure()
  expiring(): Promise<ExpiringList> {
    return expiringNow(this.#database);
  }

  @Get('changes')
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readChanges' })
  @ApiResponse({ status: 200, description: 'Other cars and portraits', standardSchema: ChangeList })
  @Failure()
  changes(): Promise<ChangeList> {
    return changesNow(this.#database);
  }

  @Post('changes/:id/accept')
  @Decision('acceptOtherCar', 'Papers and car are good. During a ride it waits for the end.')
  acceptCar(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<void> {
    return this.#watch.acceptCar(idIn(id), version, { key, person });
  }

  @Post('changes/:id/reject')
  @Decision('rejectOtherCar', 'Its papers go at once.')
  rejectCar(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Refusal }) { version, reason }: Refusal,
  ): Promise<void> {
    return this.#watch.rejectCar(idIn(id), version, reason, { key, person });
  }

  @Post('captain-papers/:id/accept')
  @PaperDecision('acceptNewerPaper', 'It takes the place of the old one, which is erased.')
  async accept(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: AcceptedPaper }) { version, date }: AcceptedPaper,
  ): Promise<DecidedPaper> {
    const { captain, kind } = await this.#watch.accept(idIn(id), version, date, { key, person });
    const [suspension = null] = kind ? await suspensionsNow(this.#database, captain) : [];
    return { captainId: captain, suspension: suspension?.paper === kind ? suspension : null };
  }

  @Post('captain-papers/:id/send-back')
  @PaperDecision('sendNewerPaperBack', 'The old one counts on.')
  async sendBack(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Refusal }) { version, reason }: Refusal,
  ): Promise<DecidedPaper> {
    const { captain } = await this.#watch.sendBack(idIn(id), version, reason, { key, person });
    return { captainId: captain, suspension: null };
  }
}
