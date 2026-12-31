import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  Param,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem } from '../http/problem.ts';
import { oneAddress } from '../phone/address.ts';
import { Number_ } from '../phone/sign-in.ts';
import { ShownNumber } from '../rides/admin.ts';
import { Words } from '../rides/shapes.ts';
import { Staff, StaffOnly } from '../staff/gate.ts';
import { Secrets } from '../staff/secrets.ts';
import type { Person } from '../staff/sessions.ts';
import { Applications } from './applications.ts';
import { DocumentKind } from './papers.ts';
import {
  AboutApplicant,
  Application,
  ApplicationList,
  idIn,
  Moment,
  readApplication,
  readApplications,
} from './shapes.ts';

const Version = z.int().min(1);
const Reason = Words(300).describe('The applicant reads it as it is written.');
export const Seen = z.object({ version: Version }).meta({ id: 'SeenVersion' });
export type Seen = z.infer<typeof Seen>;
const ApplicantNumber = z.object({ number: Number_ }).meta({ id: 'ApplicantNumber' });
type ApplicantNumber = z.infer<typeof ApplicantNumber>;
const ApplicantCode = z.object({ expiresAt: Moment }).meta({ id: 'ApplicantCode' });
type ApplicantCode = z.infer<typeof ApplicantCode>;
const NewApplication = z
  .object({
    ...AboutApplicant,
    number: Number_,
    code: z.string().regex(/^\d{6}$/),
    hasConsented: z.literal(true).describe('The applicant agreed that we keep their papers (INV-12).'),
  })
  .meta({ id: 'NewApplication' });
type NewApplication = z.infer<typeof NewApplication>;
const CorrectedApplication = Seen.extend(AboutApplicant).meta({ id: 'CorrectedApplication' });
type CorrectedApplication = z.infer<typeof CorrectedApplication>;
const Interview = Seen.extend({
  at: z.iso.datetime({ offset: true }),
  note: Words(200).nullable().describe('What the applicant brings or repairs before.'),
}).meta({ id: 'NewInterview' });
type Interview = z.infer<typeof Interview>;
const Tick = Seen.extend({ isDone: z.boolean() }).meta({ id: 'ApplicationTick' });
type Tick = z.infer<typeof Tick>;
const ReadRecord = Seen.extend({ date: z.iso.date().describe('When it was issued.') }).meta({
  id: 'ReadCriminalRecord',
});
type ReadRecord = z.infer<typeof ReadRecord>;
export const Refusal = Seen.extend({ reason: Reason }).meta({ id: 'RefusalReason' });
export type Refusal = z.infer<typeof Refusal>;

const NewPicture = z
  .object({
    applicationId: z.uuid(),
    kind: DocumentKind,
    part: z.int().min(1).max(4),
    picture: z.base64().min(1).describe('JPEG or WebP of at most 600 KB, a portrait 200 KB, in Base64.'),
  })
  .meta({ id: 'NewPaperPicture' });
type NewPicture = z.infer<typeof NewPicture>;
const OpenedPaper = z
  .object({
    id: z.uuid(),
    kind: DocumentKind,
    version: z.int(),
    pictures: z.array(z.string()).describe('In Base64, in the order of their parts.'),
  })
  .meta({ id: 'OpenedPaper' });
type OpenedPaper = z.infer<typeof OpenedPaper>;
export const AcceptedPaper = Seen.extend({
  date: z.iso.date().nullable().describe('As it is printed on the paper. Null for a paper without one.'),
}).meta({ id: 'AcceptedPaper' });
export type AcceptedPaper = z.infer<typeof AcceptedPaper>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const OneId = () => ApiParam({ name: 'id', schema: { type: 'string', format: 'uuid' } });
/** What every step of a review has in common: one application goes in, and the same one comes back. */
const Step = (operationId: string, description: string) =>
  applyDecorators(
    HttpCode(200),
    OneId(),
    StaffOnly('reviewCaptains'),
    ApiOperation({ operationId, description }),
    ApiResponse({ status: 200, description: 'As it is now', standardSchema: Application }),
    Failure(),
  );

/** «طلبات الانضمام». Whoever is here may open the papers of people, so nobody else gets even a name. */
@Controller('v1/admin/applications')
export class ApplicationController {
  readonly #database: Database;
  readonly #applications: Applications;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Applications) applications: Applications,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#secrets = secrets;
    this.#database = database;
    this.#applications = applications;
  }

  @Get()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readApplications' })
  @ApiResponse({ status: 200, description: 'The oldest first', standardSchema: ApplicationList })
  @Failure()
  list(): Promise<ApplicationList> {
    return readApplications(this.#database);
  }

  @Post('codes')
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'sendApplicantCode' })
  @ApiResponse({ status: 201, description: 'It is on its way', standardSchema: ApplicantCode })
  @Failure()
  async code(
    @IdempotencyKey() key: string,
    @Ip() address: string,
    @Body({ schema: ApplicantNumber }) { number }: ApplicantNumber,
  ): Promise<ApplicantCode> {
    const expiresAt = await this.#applications.sendCode(number, oneAddress(address), key);
    return { expiresAt: expiresAt.toISOString() };
  }

  @Post()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'openApplication' })
  @ApiResponse({ status: 201, description: 'Opened in the office', standardSchema: Application })
  @Failure()
  async open(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewApplication }) about: NewApplication,
  ): Promise<Application> {
    return this.#show(await this.#applications.open(about, { key, person }));
  }

  @Get(':id')
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'readApplication' })
  @ApiResponse({ status: 200, description: 'As it is now', standardSchema: Application })
  @Failure()
  one(@Param('id') id: string): Promise<Application> {
    return this.#show(idIn(id));
  }

  @Put(':id')
  @Step('correctApplication', 'Another plate, type or owner of the car erases the papers of the car.')
  async correct(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: CorrectedApplication }) { version, ...about }: CorrectedApplication,
  ): Promise<Application> {
    await this.#applications.correct(idIn(id), version, about, { key, person });
    return this.#show(id);
  }

  @Post(':id/number')
  @HttpCode(200)
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'showApplicantNumber', description: 'Writes a line in the log.' })
  @ApiResponse({ status: 200, description: 'The whole number', standardSchema: ShownNumber })
  @Failure()
  async number(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
  ): Promise<ShownNumber> {
    return { number: await this.#applications.showNumber(idIn(id), { key, person }) };
  }

  @Post(':id/interview')
  @Step('setInterview', 'A new time takes the tick of the face away, and nothing else.')
  async interview(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Interview }) { version, at, note }: Interview,
  ): Promise<Application> {
    await this.#applications.interview(idIn(id), version, { at, note }, { key, person });
    return this.#show(id);
  }

  @Post(':id/face')
  @Step('matchFace', 'The person is the one on the identity card (CAP-2).')
  async face(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Tick }) { version, isDone }: Tick,
  ): Promise<Application> {
    await this.#applications.face(idIn(id), version, isDone, { key, person });
    return this.#show(id);
  }

  @Post(':id/car')
  @Step('checkCar', 'After the face.')
  async car(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Tick }) { version, isDone }: Tick,
  ): Promise<Application> {
    await this.#applications.car(idIn(id), version, isDone, { key, person });
    return this.#show(id);
  }

  @Post(':id/criminal-record')
  @Step('readCriminalRecord', 'For a person who refuses that a picture is kept: read and given back.')
  async criminalRecord(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: ReadRecord }) { version, date }: ReadRecord,
  ): Promise<Application> {
    await this.#applications.criminalRecord(idIn(id), version, date, { key, person });
    return this.#show(id);
  }

  @Post(':id/activate')
  @Step('activateApplication', 'The captain comes into being, and the application keeps nothing of them.')
  async activate(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<Application> {
    await this.#applications.activate(idIn(id), version, { key, person });
    return this.#show(id);
  }

  @Post(':id/reject')
  @Step('rejectApplication', 'The criminal record goes at once, everything else after some days.')
  async reject(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Refusal }) { version, reason }: Refusal,
  ): Promise<Application> {
    await this.#applications.reject(idIn(id), version, reason, { key, person });
    return this.#show(id);
  }

  @Post(':id/erase')
  @HttpCode(204)
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'eraseApplication', description: 'When the person asks for it.' })
  @ApiResponse({ status: 204, description: 'Nothing of the person is left' })
  @Failure()
  async erase(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Seen }) { version }: Seen,
  ): Promise<void> {
    await this.#applications.erase(idIn(id), version, { key, person });
  }

  #show(id: string): Promise<Application> {
    return readApplication(this.#database, this.#secrets, id);
  }
}

/** The papers themselves. Its address takes larger requests than the others (`app.ts`). */
@Controller('v1/admin/documents')
export class DocumentController {
  readonly #database: Database;
  readonly #applications: Applications;
  readonly #secrets: Secrets;

  constructor(
    @Inject(Database) database: Database,
    @Inject(Applications) applications: Applications,
    @Inject(Secrets) secrets: Secrets,
  ) {
    this.#secrets = secrets;
    this.#database = database;
    this.#applications = applications;
  }

  @Post()
  @HttpCode(200)
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'photographPaper', description: 'One picture. The last one completes it.' })
  @ApiResponse({ status: 200, description: 'The application as it is now', standardSchema: Application })
  @Failure()
  async photograph(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Body({ schema: NewPicture }) { applicationId, kind, part, picture }: NewPicture,
  ): Promise<Application> {
    const bytes = Buffer.from(picture, 'base64');
    await this.#applications.photograph({ id: applicationId, kind, part, picture: bytes }, { key, person });
    return readApplication(this.#database, this.#secrets, applicationId);
  }

  @Get(':id')
  @OneId()
  @StaffOnly('reviewCaptains')
  @ApiOperation({ operationId: 'openPaper', description: 'Writes a line in the log before it answers.' })
  @ApiResponse({ status: 200, description: 'All pictures of one paper', standardSchema: OpenedPaper })
  @Failure()
  async read(
    @Staff() person: Person,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OpenedPaper> {
    const opened = await this.#applications.openDocument(idIn(id), person);
    response.setHeader('Cache-Control', 'no-store');
    return opened;
  }

  @Post(':id/accept')
  @Step('acceptPaper', 'Also to correct the date of an accepted one.')
  async accept(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: AcceptedPaper }) { version, date }: AcceptedPaper,
  ): Promise<Application> {
    const application = await this.#applications.accept(idIn(id), version, date, { key, person });
    return readApplication(this.#database, this.#secrets, application);
  }

  @Post(':id/send-back')
  @Step('sendPaperBack', 'Also an accepted one, when the original shows that it is wrong.')
  async sendBack(
    @IdempotencyKey() key: string,
    @Staff() person: Person,
    @Param('id') id: string,
    @Body({ schema: Refusal }) { version, reason }: Refusal,
  ): Promise<Application> {
    const application = await this.#applications.sendBack(idIn(id), version, reason, { key, person });
    return readApplication(this.#database, this.#secrets, application);
  }
}
