import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { answer, PhoneSession } from '../phone/sign-in.ts';
import { Bearer, ForPhones } from '../rides/person.ts';
import { JoiningOnPhone } from './joining.ts';
import { Joining } from './joining-shapes.ts';
import { CRIMINAL_RECORD_CONSENTS, JOINING_CONSENTS, PaperKind } from './papers.ts';
import { AboutApplicant, Car } from './shapes.ts';

const versionOf = (consents: Readonly<Record<string, string>>) =>
  z
    .string()
    .refine((version) => Object.hasOwn(consents, version), 'No consent has this version')
    .describe('Of the text that the person has agreed to.');
const JoiningStart = z.object({ consentVersion: versionOf(JOINING_CONSENTS) }).meta({ id: 'JoiningStart' });
type JoiningStart = z.infer<typeof JoiningStart>;
const AboutMe = z.object({ ...AboutApplicant, car: Car.nullable() }).meta({ id: 'JoiningAbout' });
type AboutMe = z.infer<typeof AboutMe>;
const RecordConsent = z
  .object({
    isGiven: z.boolean().describe('False when the person brings the paper to the interview.'),
    version: versionOf(CRIMINAL_RECORD_CONSENTS),
  })
  .meta({ id: 'RecordConsent' });
type RecordConsent = z.infer<typeof RecordConsent>;
const JoiningPicture = z
  .object({
    picture: z.base64().min(1).describe('JPEG or WebP of at most 600 KB, a portrait 200 KB, in Base64.'),
  })
  .meta({ id: 'JoiningPicture' });
type JoiningPicture = z.infer<typeof JoiningPicture>;

const Now = () => ApiResponse({ status: 200, description: 'As it is now', standardSchema: Joining });
const Part = new ParseIntPipe({
  exceptionFactory: () => new ProblemError(400, 'validation_failed', 'part: a whole number'),
});

/** «انضم إلى نوينا». Which application it is says the session, and never the request. */
@Controller('v1/joining')
export class JoiningController {
  readonly #joining: JoiningOnPhone;

  constructor(@Inject(JoiningOnPhone) joining: JoiningOnPhone) {
    this.#joining = joining;
  }

  @Post()
  @ApiOperation({
    operationId: 'startJoining',
    description:
      'With the token of a number without a captain. Agrees that we keep names and papers (INV-12).',
  })
  @ApiResponse({ status: 201, description: 'A draft, and signed in', standardSchema: PhoneSession })
  @ForPhones()
  async start(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: JoiningStart }) { consentVersion }: JoiningStart,
  ): Promise<PhoneSession> {
    return answer(await this.#joining.start(token, consentVersion, key));
  }

  @Get()
  @ApiOperation({ operationId: 'readJoining' })
  @Now()
  @ForPhones()
  read(@Bearer() token: string | undefined): Promise<Joining> {
    return this.#joining.read(token);
  }

  @Put()
  @ApiOperation({
    operationId: 'sayAboutMe',
    description: 'Another plate, type or owner of the car erases the papers of the car.',
  })
  @Now()
  @ForPhones()
  say(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: AboutMe }) about: AboutMe,
  ): Promise<Joining> {
    return this.#joining.say({ token, key }, about);
  }

  @Post('consents')
  @HttpCode(200)
  @ApiOperation({ operationId: 'answerRecordConsent' })
  @Now()
  @ForPhones()
  consent(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: RecordConsent }) { isGiven, version }: RecordConsent,
  ): Promise<Joining> {
    return this.#joining.consent({ token, key }, isGiven, version);
  }

  @Put('documents/:kind/pictures/:part')
  @ApiParam({ name: 'kind', schema: { type: 'string', enum: PaperKind.options } })
  @ApiParam({ name: 'part', schema: { type: 'integer', minimum: 1, maximum: 4 } })
  @ApiOperation({
    operationId: 'sendPaperPicture',
    description: 'The same key with the same picture does its work once, also long after a newer one.',
  })
  @Now()
  @ForPhones()
  photograph(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('kind') kind: string,
    @Param('part', Part) part: number,
    @Body({ schema: JoiningPicture }) { picture }: JoiningPicture,
  ): Promise<Joining> {
    const paper = PaperKind.safeParse(kind);
    if (!paper.success) throw new ProblemError(400, 'validation_failed', 'kind: no paper is called this');
    if (part < 1) throw new ProblemError(400, 'validation_failed', 'part: from 1');
    return this.#joining.photograph(
      { token, key },
      { kind: paper.data, part, picture: Buffer.from(picture, 'base64') },
    );
  }

  @Post('send')
  @HttpCode(200)
  @ApiOperation({ operationId: 'sendJoining' })
  @Now()
  @ForPhones()
  send(@IdempotencyKey() key: string, @Bearer() token: string | undefined): Promise<Joining> {
    return this.#joining.send({ token, key });
  }

  @Post('again')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'joinAgain',
    description: 'After a rejection: a new draft with the names, the car and the papers that are still good.',
  })
  @Now()
  @ForPhones()
  again(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: JoiningStart }) { consentVersion }: JoiningStart,
  ): Promise<Joining> {
    return this.#joining.again({ token, key }, consentVersion);
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ operationId: 'withdrawJoining', description: 'Erases it at once, and ends the session.' })
  @ApiResponse({ status: 204, description: 'Nothing of it is here any more' })
  @ForPhones()
  withdraw(@IdempotencyKey() key: string, @Bearer() token: string | undefined): Promise<void> {
    return this.#joining.withdraw({ token, key });
  }
}
