import { Body, Controller, Delete, Get, HttpCode, Inject, Module, Post, Req } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { IdempotencyKey } from '../http/idempotency-key.ts';
import { Problem } from '../http/problem.ts';
import { Secrets } from '../staff/secrets.ts';
import { oneAddress } from './address.ts';
import { CodeChannel } from './channel.ts';
import { Codes } from './codes.ts';
import { CONSENTS } from './consent.ts';
import { Customers, type Entered } from './customers.ts';
import { type PhonePerson, PhoneSessions } from './sessions.ts';

const App = z.enum(['customer', 'captain']);
const Number_ = z.string().max(20).describe('In its clean form, such as +963944000123.');
const NewSignInCode = z.object({ number: Number_, app: App }).meta({ id: 'NewSignInCode' });
type NewSignInCode = z.infer<typeof NewSignInCode>;
const SignInCode = z
  .object({ number: z.string(), expiresAt: z.iso.datetime() })
  .meta({ id: 'SignInCode' });
type SignInCode = z.infer<typeof SignInCode>;

const NewPhoneSession = z
  .object({ number: Number_, app: App, code: z.string().regex(/^\d{6}$/) })
  .meta({ id: 'NewPhoneSession' });
type NewPhoneSession = z.infer<typeof NewPhoneSession>;
const Me = z
  .object({ firstName: z.string(), lastName: z.string(), number: z.string() })
  .meta({ id: 'Me' });
type Me = z.infer<typeof Me>;
const PhoneSession = z
  .object({
    token: z.string().describe('For `Authorization`, after the word Bearer.'),
    person: Me.nullable().describe(
      'Null for somebody new. The token then opens only `POST /v1/me`, for half an hour.',
    ),
  })
  .meta({ id: 'PhoneSession' });
type PhoneSession = z.infer<typeof PhoneSession>;

/** Printed on seats and tickets later, so nothing that breaks a line or turns the writing around. */
const Name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^\p{Cc}\p{Cs}\u200e\u200f\u202a-\u202e\u2066-\u2069]*$/u, 'Letters only');
const isBirthDate = (date: string) => date >= '1900-01-01' && date <= new Date().toISOString().slice(0, 10);
const NewCustomer = z
  .object({
    firstName: Name,
    lastName: Name,
    gender: z.enum(['man', 'woman']),
    birthDate: z.iso.date().refine(isBirthDate, 'A day since 1900').optional(),
    consentVersion: z
      .string()
      .refine((version) => Object.hasOwn(CONSENTS, version), 'No consent has this version')
      .describe('Of the text that the person has agreed to.'),
  })
  .meta({ id: 'NewCustomer' });
type NewCustomer = z.infer<typeof NewCustomer>;

const Failure = () =>
  ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem });
const Authorization = () =>
  ApiHeader({ name: 'Authorization', required: true, description: 'Bearer and the token of this phone' });

export const bearerOf = (request: Request): string | undefined =>
  /^Bearer (\S{1,100})$/.exec(request.header('Authorization') ?? '')?.[1];

const shown = ({ firstName, lastName, number }: PhonePerson): Me => ({ firstName, lastName, number });
const answer = ({ token, person }: Entered): PhoneSession => ({ token, person: person && shown(person) });

/** How customers and captains enter their app with a number and a code (D-047, D-050). */
@Controller('v1')
export class PhoneSignInController {
  readonly #codes: Codes;
  readonly #customers: Customers;
  readonly #sessions: PhoneSessions;

  constructor(
    @Inject(Codes) codes: Codes,
    @Inject(Customers) customers: Customers,
    @Inject(PhoneSessions) sessions: PhoneSessions,
  ) {
    this.#codes = codes;
    this.#customers = customers;
    this.#sessions = sessions;
  }

  @Post('sign-in/codes')
  @ApiOperation({ operationId: 'createSignInCode' })
  @ApiResponse({ status: 201, description: 'A code is on its way', standardSchema: SignInCode })
  @Failure()
  async send(
    @IdempotencyKey() key: string,
    @Body({ schema: NewSignInCode }) { number, app }: NewSignInCode,
    @Req() request: Request,
  ): Promise<SignInCode> {
    const until = await this.#codes.send(number, app, oneAddress(request.ip ?? ''), key);
    return { number, expiresAt: until.toISOString() };
  }

  @Post('sign-in/sessions')
  @ApiOperation({ operationId: 'createPhoneSession' })
  @ApiResponse({ status: 201, description: 'The code was right', standardSchema: PhoneSession })
  @Failure()
  async enter(
    @IdempotencyKey() key: string,
    @Body({ schema: NewPhoneSession }) typed: NewPhoneSession,
  ): Promise<PhoneSession> {
    return answer(await this.#customers.enter(typed, key));
  }

  @Delete('sign-in/sessions/current')
  @HttpCode(204)
  @Authorization()
  @ApiOperation({ operationId: 'endPhoneSession' })
  @ApiResponse({ status: 204, description: 'Outside, also when nobody was inside' })
  @Failure()
  async leave(@IdempotencyKey() _key: string, @Req() request: Request): Promise<void> {
    await this.#sessions.leave(bearerOf(request));
  }

  @Get('me')
  @Authorization()
  @ApiOperation({ operationId: 'getMe' })
  @ApiResponse({ status: 200, description: 'Who is signed in on this phone', standardSchema: Me })
  @Failure()
  async me(@Req() request: Request): Promise<Me> {
    return shown(await this.#sessions.use(bearerOf(request)));
  }

  @Post('me')
  @Authorization()
  @ApiOperation({ operationId: 'createCustomer' })
  @ApiResponse({ status: 201, description: 'An account, and signed in', standardSchema: PhoneSession })
  @Failure()
  async signUp(
    @IdempotencyKey() key: string,
    @Body({ schema: NewCustomer }) about: NewCustomer,
    @Req() request: Request,
  ): Promise<PhoneSession> {
    return answer(await this.#customers.signUp(bearerOf(request), about, key));
  }
}

@Module({
  controllers: [PhoneSignInController],
  providers: [Secrets, CodeChannel, Codes, Customers, PhoneSessions],
  exports: [PhoneSessions],
})
export class PhoneModule {}
