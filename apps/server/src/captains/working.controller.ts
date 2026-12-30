import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { Database } from '../database/database.ts';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { ProblemError } from '../http/problem.ts';
import { PhoneSessions } from '../phone/sessions.ts';
import { Bearer, ForPhones, personIn } from '../rides/person.ts';
import { Work, workOf } from '../rides/shapes.ts';
import { AboutCaptain, aboutCaptain } from './about.ts';
import { CAR_PAPERS, DATED, RENEWABLE } from './papers.ts';
import { Car } from './shapes.ts';
import { WorkingOnPhone } from './working.ts';

const OtherCar = z.object({ car: Car }).meta({ id: 'OtherCar' });
type OtherCar = z.infer<typeof OtherCar>;
const Picture = z.base64().min(1).describe('JPEG or WebP of at most 600 KB, a portrait 200 KB, in Base64.');
const CaptainPicture = z.object({ picture: Picture }).meta({ id: 'CaptainPicture' });
type CaptainPicture = z.infer<typeof CaptainPicture>;
const ShownReminder = z.object({ kind: z.enum(DATED) }).meta({ id: 'ShownReminder' });
type ShownReminder = z.infer<typeof ShownReminder>;
/** As people talk: with line breaks, and nothing that turns the writing around. */
export const Told = (least: number) =>
  z
    .string()
    .trim()
    .min(least)
    .max(1_000)
    .regex(/^(?:\n|[^\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069])*$/u, 'Letters only');
const NewAppeal = z.object({ words: Told(4), picture: Picture.nullable() }).meta({ id: 'NewAppeal' });
type NewAppeal = z.infer<typeof NewAppeal>;

const Now = () =>
  ApiResponse({ status: 200, description: 'What the app keeps, as it is now', standardSchema: AboutCaptain });
const Part = new ParseIntPipe({
  exceptionFactory: () => new ProblemError(400, 'validation_failed', 'part: a whole number'),
});
const PartParam = () => ApiParam({ name: 'part', schema: { type: 'integer', minimum: 1, maximum: 4 } });
function oneOf<Kind extends string>(kinds: readonly Kind[], kind: string, part: number): Kind {
  const found = kinds.find((one) => one === kind);
  if (!found) throw new ProblemError(400, 'validation_failed', 'kind: no such paper is sent here');
  if (part < 1) throw new ProblemError(400, 'validation_failed', 'part: from 1');
  return found;
}

/** What a captain who works says about papers, car and a suspension (F047). No answer holds a picture. */
@Controller('v1/captain')
export class WorkingController {
  readonly #database: Database;
  readonly #sessions: PhoneSessions;
  readonly #working: WorkingOnPhone;

  constructor(
    @Inject(Database) database: Database,
    @Inject(PhoneSessions) sessions: PhoneSessions,
    @Inject(WorkingOnPhone) working: WorkingOnPhone,
  ) {
    this.#database = database;
    this.#sessions = sessions;
    this.#working = working;
  }

  @Get('about')
  @ForPhones()
  @ApiOperation({ operationId: 'getAboutCaptain' })
  @Now()
  async about(@Bearer() token: string | undefined): Promise<AboutCaptain> {
    return aboutCaptain(this.#database, await this.#who(token));
  }

  @Put('documents/:kind/pictures/:part')
  @ForPhones()
  @ApiParam({ name: 'kind', schema: { type: 'string', enum: [...RENEWABLE] } })
  @PartParam()
  @ApiOperation({
    operationId: 'sendNewerPaper',
    description:
      'The same key with the same picture does its work once. The old paper counts until a person accepts.',
  })
  @Now()
  async renew(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('kind') kind: string,
    @Param('part', Part) part: number,
    @Body({ schema: CaptainPicture }) { picture }: CaptainPicture,
  ): Promise<AboutCaptain> {
    const captainId = await this.#who(token);
    const side = { kind: oneOf(RENEWABLE, kind, part), part, picture: Buffer.from(picture, 'base64') };
    await this.#working.renew({ captainId, key }, side);
    return aboutCaptain(this.#database, captainId);
  }

  @Put('car-change')
  @ForPhones()
  @ApiOperation({
    operationId: 'nameOtherCar',
    description: 'Another plate, type or owner erases the papers that were sent for it.',
  })
  @Now()
  async nameCar(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: OtherCar }) { car }: OtherCar,
  ): Promise<AboutCaptain> {
    const captainId = await this.#who(token);
    await this.#working.nameCar({ captainId, key }, car);
    return aboutCaptain(this.#database, captainId);
  }

  @Put('car-change/documents/:kind/pictures/:part')
  @ForPhones()
  @ApiParam({ name: 'kind', schema: { type: 'string', enum: [...CAR_PAPERS] } })
  @PartParam()
  @ApiOperation({ operationId: 'sendOtherCarPaper' })
  @Now()
  async photographCar(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Param('kind') kind: string,
    @Param('part', Part) part: number,
    @Body({ schema: CaptainPicture }) { picture }: CaptainPicture,
  ): Promise<AboutCaptain> {
    const captainId = await this.#who(token);
    const side = { kind: oneOf(CAR_PAPERS, kind, part), part, picture: Buffer.from(picture, 'base64') };
    await this.#working.photographCar({ captainId, key }, side);
    return aboutCaptain(this.#database, captainId);
  }

  @Post('car-change/send')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'sendOtherCar' })
  @Now()
  async sendCar(@IdempotencyKey() key: string, @Bearer() token: string | undefined): Promise<AboutCaptain> {
    const captainId = await this.#who(token);
    await this.#working.sendCar({ captainId, key });
    return aboutCaptain(this.#database, captainId);
  }

  /** The key only for the rule: a step that was shown twice is shown once. */
  @Post('reminders')
  @HttpCode(204)
  @ForPhones()
  @ApiOperation({ operationId: 'showedReminder', description: 'The app has shown that this paper ends.' })
  @ApiResponse({ status: 204, description: 'Counted, when a step was due' })
  async reminded(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: ShownReminder }) { kind }: ShownReminder,
  ): Promise<void> {
    await this.#working.reminded({ captainId: await this.#who(token), key }, kind);
  }

  @Post('appeals')
  @HttpCode(200)
  @ForPhones()
  @ApiOperation({ operationId: 'appeal', description: 'One waits at a time (CAP-20).' })
  @ApiResponse({ status: 200, description: 'Everything this app shows', standardSchema: Work })
  async appeal(
    @IdempotencyKey() key: string,
    @Bearer() token: string | undefined,
    @Body({ schema: NewAppeal }) { words, picture }: NewAppeal,
  ): Promise<Work> {
    const captainId = await this.#who(token);
    await this.#working.appeal(
      { captainId, key },
      words,
      picture === null ? null : Buffer.from(picture, 'base64'),
    );
    return workOf(this.#database, captainId);
  }

  #who = (token: string | undefined) => personIn(this.#sessions, token, 'captain');
}
