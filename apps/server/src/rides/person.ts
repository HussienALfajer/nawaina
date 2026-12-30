import { applyDecorators, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { Problem, ProblemError } from '../http/problem.ts';
import type { PhoneApp } from '../phone/channel.ts';
import { notACaptain, type PhoneSessions } from '../phone/sessions.ts';
import { bearerOf } from '../phone/sign-in.ts';
import { notFound } from './ride.ts';

export const Bearer = createParamDecorator((_: unknown, context: ExecutionContext) =>
  bearerOf(context.switchToHttp().getRequest<Request>()),
);

/** Who asks. The other app has nothing at this address. */
export async function personIn(
  sessions: PhoneSessions,
  token: string | undefined,
  app: PhoneApp,
): Promise<string> {
  const person = await sessions.use(token);
  if (person.app === 'applicant' && app === 'captain') throw notACaptain('This application is not decided');
  if (person.app !== app) throw notFound();
  return person.id;
}

/**
 * The same for a request about one ride. AC-18: somebody whose session has ended hears what every stranger
 * hears. That they are out, and why, they learn from every other request.
 */
export async function personAtRide(
  sessions: PhoneSessions,
  token: string | undefined,
  app: PhoneApp,
): Promise<string> {
  try {
    return await personIn(sessions, token, app);
  } catch (error) {
    if (token && error instanceof ProblemError && error.code === 'signed_out') throw notFound();
    throw error;
  }
}

export const ForPhones = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiResponse({ status: 'default', description: 'Refused or failed', standardSchema: Problem }),
  );
